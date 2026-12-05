"use strict";
// FTP Builder · Roule avec un pote (spec 002) : invitations entre amis (séance prévue ou free ride), réponse dans l'app,
// association de la sortie du jour et partage d'une trace minimale pour rejouer la sortie à deux sur le vélodrome (23-velodrome.js).
/* ============ Ride ============
   Invitations : table ride_invites, écrites seulement par les RPC (ride_invite_create / _respond / _cancel).
   Pas de notification push : pastille sur l'onglet Aujourd'hui + fenêtre à l'ouverture de l'app.
   Traces : table ride_tracks, une ligne par participant d'une invitation acceptée (échantillons déjà calculés pour la fiche séance :
   puissance, FC, vitesse ≤ 300 points, poids du profil, maquette du vélo). Lisible par l'autre participant tant que vous êtes amis.
   La séance acceptée vit dans S.plan (rideInvite = id de l'invitation) ; la sortie associée dans S.rideLinks[id]. */
const Ride = (() => {
  // Masqué pour le moment (choix d'Arnaud, 05/12/2026) : code, tables et tests restent prêts.
  // Réactivable sur un appareil avec localStorage 'ftpb_ride' = '1' (sert aussi aux tests).
  const ON = () => { try { return localStorage.getItem('ftpb_ride') === '1'; } catch (e) { return false; } };
  const EXP_DAYS = 7;
  let D = { inv: [], tracks: [], loaded: false, busy: false, err: null, asked: new Set() };
  const sb = () => Cloud.sb, me = () => Cloud.user?.id;
  const SD = () => Social.data;
  const nameOf = id => SD().members?.[id]?.display_name || 'Ton pote';
  const myName = () => SD().me?.display_name || 'Moi';
  const friends = () => (SD().friends || []).filter(f => f.status === 'accepted').map(f => f.a === me() ? f.b : f.a);
  const isFriend = id => friends().includes(id);
  const other = i => i.from_user === me() ? i.to_user : i.from_user;
  const mine = i => i.from_user === me();
  const accepted = i => i.status === 'accepted_workout' || i.status === 'accepted_free';
  const expired = i => i.status === 'pending' && i.ride_date < addDays(todayISO(), -EXP_DAYS);
  const links = () => (S.rideLinks ||= {});
  const hasTrack = (i, u) => D.tracks.some(t => t.invite_id === i.id && t.user_id === u);
  const toAnswer = () => D.inv.filter(i => i.to_user === me() && i.status === 'pending' && !expired(i) && isFriend(i.from_user));
  const planFor = d => S.plan.find(s => s.date === d && s.status === 'planned' && WORKOUTS[s.workoutId]);
  const err = e => toast('Sortie à deux : ' + (e?.message || e));

  async function load(){
    if (!ON() || !sb() || !me() || D.busy) return; D.busy = true;
    try {
      if (!SD().loaded) { await Social.load(); for (let k = 0; k < 40 && !SD().loaded; k++) await new Promise(r => setTimeout(r, 150)); }
      const { data, error } = await sb().from('ride_invites').select('*').order('ride_date', { ascending: false }).limit(80);
      if (error) throw error;
      D.inv = data || [];
      const acc = D.inv.filter(accepted).map(i => i.id);
      if (acc.length) { const t = await sb().from('ride_tracks').select('invite_id, user_id, start_ts, updated_at').in('invite_id', acc); if (t.error) throw t.error; D.tracks = t.data || []; }
      else D.tracks = [];
      D.loaded = true; D.err = null;
      reconcile(); await publishAll(); badge(); maybeAsk();
    } catch (e) { console.warn('ride', e); D.err = e?.message || String(e); } finally { D.busy = false; }
  }

  /* ---------- séance acceptée : dans le plan, à la FTP de chacun ---------- */
  function addToPlan(i){
    if (!S.profile || !WORKOUTS[i.workout_id] || S.plan.some(s => s.rideInvite === i.id) || i.ride_date < todayISO()) return null;
    let moved = null;
    for (const x of S.plan.filter(s => s.date === i.ride_date && s.status === 'planned')) { const r = postpone(x); if (r.ok) moved = { s: x, to: r.to }; else x.status = 'skipped'; }
    const s = { id: uid(), date: i.ride_date, week: Math.max(0, Math.floor(diffDays(monday(S.profile.startDate), i.ride_date)/7)), block: 'Sortie à deux', kind: 'key', workoutId: i.workout_id, status: 'planned', rideInvite: i.id };
    S.plan.push(s); S.plan.sort((a, b) => a.date.localeCompare(b.date)); save();
    return { s, moved };
  }
  // acceptation faite sur un autre appareil : la séance arrive aussi ici
  function reconcile(){
    let ch = false;
    for (const i of D.inv) if (i.status === 'accepted_workout' && i.to_user === me() && !S.plan.some(s => s.rideInvite === i.id) && addToPlan(i)) ch = true;
    if (ch) render();
  }

  /* ---------- sortie associée et trace partagée ---------- */
  const bikeActs = d => S.activities.filter(a => a.date === d && !isVelotaf(a) && (a.pwSample || a.spdSample) && (a.durationS || 0) > 300);
  function linkedAct(i){
    const L = links()[i.id]; if (L?.manual) { const a = S.activities.find(x => x.id === L.activityId); if (a) return a; }
    const pl = S.plan.find(s => s.rideInvite === i.id && s.activityId), pa = pl && S.activities.find(a => a.id === pl.activityId);
    if (pa && (pa.pwSample || pa.spdSample)) return pa;
    const xs = bikeActs(i.ride_date); if (!xs.length) return null;
    const ot = D.tracks.find(t => t.invite_id === i.id && t.user_id === other(i));
    if (ot?.start_ts) return xs.slice().sort((a, b) => Math.abs((a.startTs || 0) - ot.start_ts) - Math.abs((b.startTs || 0) - ot.start_ts))[0];
    return xs.slice().sort((a, b) => (b.durationS || 0) - (a.durationS || 0))[0];
  }
  function myBike(){
    const bs = (S.garage?.bikes || []).filter(b => !b.retired), b = bs.find(x => x.id === S.garage.sel) || bs[0];
    return b ? { model: b.model || null, look: b.look || null } : null;
  }
  function trackOf(i, a){
    const base = a.pwSample || a.spdSample, n = base.length, ds = arr => arr ? (arr.length > 300 ? downsample(arr, 300) : arr) : null;
    const int = v => Number.isFinite(+v) ? Math.max(0, Math.round(+v)) : 0, dec = v => Number.isFinite(+v) ? Math.max(0, Math.round(+v*10)/10) : 0;
    const bike = myBike();
    return { invite_id: i.id, user_id: me(), start_ts: a.startTs || Math.floor(parseD(a.date).getTime()/1000),
      sample_secs: Math.max(1, Math.round(a.sampleSecs || a.durationS || n)), duration_s: Math.max(1, Math.round(a.durationS || a.sampleSecs || n)),
      distance_km: a.distanceKm != null && Number.isFinite(+a.distanceKm) ? Math.round(+a.distanceKm*100)/100 : null, weight_kg: clamp(+S.profile?.weightKg || 75, 30, 200),
      pw: a.pwSample ? ds(a.pwSample).map(int) : null, hr: a.hrSample ? ds(a.hrSample).map(int) : null, spd: a.spdSample ? ds(a.spdSample).map(dec) : null,
      bike: bike && JSON.stringify(bike).length < 1500 ? bike : null, updated_at: new Date().toISOString() };
  }
  async function publish(i){
    const a = linkedAct(i); if (!a) return false;
    const sig = `${a.id}:${(a.pwSample || []).length}:${(a.spdSample || []).length}:${(a.hrSample || []).length}`, L = links()[i.id] || {};
    if (L.pub === sig && hasTrack(i, me())) return false;
    const row = trackOf(i, a), { invite_id, user_id, ...rest } = row;
    // pas d'« upsert » : il réécrirait aussi les colonnes clés, que la base interdit de modifier
    let { error } = hasTrack(i, me()) ? await sb().from('ride_tracks').update(rest).eq('invite_id', i.id).eq('user_id', me()) : await sb().from('ride_tracks').insert(row);
    if (error?.code === '23505') ({ error } = await sb().from('ride_tracks').update(rest).eq('invite_id', i.id).eq('user_id', me()));
    if (error) { console.warn('ride track', error); return false; }
    links()[i.id] = { ...L, activityId: L.manual ? L.activityId : a.id, pub: sig }; save();
    if (!hasTrack(i, me())) D.tracks.push({ invite_id: i.id, user_id: me(), start_ts: row.start_ts }); else Object.assign(D.tracks.find(t => t.invite_id === i.id && t.user_id === me()), { start_ts: row.start_ts });
    return true;
  }
  async function publishAll(){
    const t = todayISO(); let n = 0;
    for (const i of D.inv) if (accepted(i) && i.ride_date <= t && isFriend(other(i))) { try { if (await publish(i)) n++; } catch (e) { console.warn('ride publish', e); } }
    return n;
  }

  /* ---------- état d'une invitation ---------- */
  function stateOf(i){
    const o = nameOf(other(i)), t = todayISO();
    if (expired(i)) return { k: 'expired', l: 'Expirée' };
    if (i.status === 'pending') return mine(i) ? { k: 'wait', l: `En attente de la réponse de ${o}` } : { k: 'ask', l: 'À toi de répondre' };
    if (i.status === 'declined') return { k: 'declined', l: mine(i) ? `${o} a décliné` : 'Déclinée' };
    if (i.status === 'cancelled') return { k: 'cancelled', l: 'Annulée' };
    if (!isFriend(other(i))) return { k: 'gone', l: "Vous n'êtes plus amis" };
    const how = i.status === 'accepted_workout' ? 'même séance' : 'en free';
    if (i.ride_date > t) return { k: 'soon', l: `Acceptée · ${how}` };
    const a = hasTrack(i, me()), b = hasTrack(i, other(i));
    if (a && b) return { k: 'ready', l: 'Prête à rejouer' };
    if (!a && !b) return { k: 'ride', l: i.ride_date === t ? `C'est aujourd'hui · ${how}` : 'En attente de vos deux sorties' };
    return a ? { k: 'him', l: `En attente de la sortie de ${o}` } : { k: 'me', l: 'En attente de ta sortie' };
  }
  const progLabel = i => i.kind === 'workout' ? `${esc(i.workout_name || WORKOUTS[i.workout_id]?.name || 'Séance')}${i.duration_s ? ` · ${fmtDur(i.duration_s)}` : ''}` : 'Free ride';

  /* ---------- pastille et fenêtre d'invitation reçue ---------- */
  function badge(){ document.querySelector('#tabs button[data-tab="today"]')?.classList.toggle('dot', toAnswer().length > 0); }
  function maybeAsk(){
    if (dlg.open || document.getElementById('fsDlg')?.open || window.SPLASH_ON) { if (window.SPLASH_ON) setTimeout(maybeAsk, 1200); return; }
    const i = toAnswer().find(x => !D.asked.has(x.id)); if (i) askDlg(i);
  }
  function askDlg(i){
    D.asked.add(i.id);
    const W = i.kind === 'workout' ? WORKOUTS[i.workout_id] : null, cur = W ? S.plan.filter(s => s.date === i.ride_date && s.status === 'planned') : [];
    openDlg(`<div class="ride-inv" data-inv="${i.id}"><div class="ride-big" aria-hidden="true">🚴‍♂️🚴‍♀️</div>
      <h2>${esc(nameOf(i.from_user))} te propose une sortie à deux</h2>
      <p class="ride-when"><b>${esc(fmtDate(i.ride_date))}</b> · ${progLabel(i)}</p>
      ${W ? `${profileBars(i.workout_id)}<p class="tiny muted" style="margin:6px 0 0">La même séance, avec tes cibles à toi (FTP ${ftp()} W).</p>` : ''}
      ${i.kind === 'workout' && !W ? `<p class="tiny muted">Cette séance n'existe pas dans ta version de l'app : vous pouvez rouler ensemble en free.</p>` : ''}
      ${cur.length ? `<p class="tiny" style="color:var(--warn);margin:8px 0 0">Tu as déjà « ${esc(WORKOUTS[cur[0].workoutId].name)} » ce jour-là : si tu acceptes la séance, elle sera reportée.</p>` : ''}
      <p class="tiny muted" style="margin:10px 0 0">Après la sortie, vous pourrez la rejouer côte à côte sur le vélodrome.</p>
      <div class="ride-answers">
        ${W ? `<button class="btn primary" data-ride-answer="workout" data-id="${i.id}">Accepter la séance</button>` : ''}
        <button class="btn${W ? '' : ' primary'}" data-ride-answer="free" data-id="${i.id}">On roule ensemble, en free</button>
        <button class="btn ghost" data-ride-answer="decline" data-id="${i.id}">Pas cette fois</button>
      </div></div>`);
  }
  async function answer(id, ans){
    const i = D.inv.find(x => x.id === id); if (!i) return;
    const { data, error } = await sb().rpc('ride_invite_respond', { p_id: id, p_answer: ans });
    if (error) { closeDlg(); err(error); await load(); render(); return; }
    i.status = data; i.responded_at = new Date().toISOString();
    let msg = 'Invitation déclinée';
    if (data === 'accepted_workout') { const r = addToPlan(i); msg = r ? `Séance ajoutée le ${fmtShort(i.ride_date)}${r.moved ? ` · « ${WORKOUTS[r.moved.s.workoutId].name} » reportée au ${fmtShort(r.moved.to)}` : ''}` : 'Séance acceptée'; }
    else if (data === 'accepted_free') msg = `C'est noté : vous roulez ensemble le ${fmtShort(i.ride_date)}`;
    closeDlg(); toast(msg); badge();
    // sortie déjà faite (invitation du jour ou de la veille) : on partage tout de suite sa trace, le rejeu est prêt sans attendre
    if (data !== 'declined' && i.ride_date <= todayISO()) { try { await publish(i); } catch (e) { console.warn('ride publish', e); } }
    render(); setTimeout(maybeAsk, 400);
  }

  /* ---------- inviter ---------- */
  function inviteDlg(date, sid){
    if (!me()) return Cloud.authDlg();
    if (!SD().loaded) { toast('Chargement de tes amis…'); Social.load().then(() => SD().loaded && inviteDlg(date, sid)); return; }
    const fr = friends(), t = todayISO(), pl0 = sid && S.plan.find(s => s.id === sid);
    let day = pl0?.date || (date && date >= t ? date : t), to = fr.length === 1 ? fr[0] : null, kind = null;
    if (!fr.length) return openDlg(`<h2>🚴 Roule avec un pote</h2><p class="small muted">Pour inviter quelqu'un à rouler avec toi, ajoute-le d'abord en ami : il doit accepter ta demande.</p>
      <div class="row" style="margin-top:12px"><button class="btn primary" data-ride="friends">Ajouter un ami</button></div>`);
    openDlg(`<div class="ride-new"><h2>🚴 Roule avec un pote</h2>
      <label class="f" for="rideDate">Jour</label><input type="date" id="rideDate" value="${day}" min="${t}">
      <h3>Avec</h3><div class="ride-pick" id="rideTo">${fr.map(id => `<button type="button" data-ride-to="${id}" class="${id === to ? 'on' : ''}">${esc(nameOf(id))}</button>`).join('')}</div>
      <h3>Programme</h3><div class="ride-pick col" id="rideKinds"></div>
      <div class="row" style="margin-top:14px"><button class="btn primary" id="rideSend">Envoyer l'invitation</button></div>
      <p class="tiny muted" style="margin:8px 0 0">Ton pote la verra à sa prochaine ouverture de l'app. Après la sortie, vous pourrez la rejouer côte à côte sur le vélodrome.</p></div>`);
    const kinds = () => { const p = planFor(day); if (!p && kind === 'workout') kind = null; kind ||= p ? 'workout' : 'free';
      $('#rideKinds').innerHTML = (p ? `<button type="button" data-ride-kind="workout" class="${kind === 'workout' ? 'on' : ''}"><b>La séance prévue</b><span>${esc(WORKOUTS[p.workoutId].name)} · ${fmtDur(wDur(p.workoutId))}</span></button>` : '')
        + `<button type="button" data-ride-kind="free" class="${kind === 'free' ? 'on' : ''}"><b>Free ride</b><span>${p ? 'Chacun roule comme il veut' : 'Pas de séance prévue ce jour-là : chacun roule comme il veut'}</span></button>`; };
    kinds();
    $('#rideDate').onchange = e => { day = e.target.value || t; kinds(); };
    $('#rideTo').onclick = e => { const b = e.target.closest('[data-ride-to]'); if (!b) return; to = b.dataset.rideTo; $('#rideTo').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); };
    $('#rideKinds').onclick = e => { const b = e.target.closest('[data-ride-kind]'); if (!b) return; kind = b.dataset.rideKind; kinds(); };
    $('#rideSend').onclick = async () => {
      if (!to) return toast('Choisis avec qui tu roules'); if (!day || day < t) return toast('Choisis un jour à venir');
      const p = kind === 'workout' ? planFor(day) : null, k = p ? 'workout' : 'free', b = $('#rideSend'); b.disabled = true;
      const { error } = await sb().rpc('ride_invite_create', { p_to: to, p_date: day, p_kind: k, p_workout_id: p ? p.workoutId : null, p_workout_name: p ? WORKOUTS[p.workoutId].name : null, p_duration_s: p ? Math.round(wDur(p.workoutId)) : null });
      if (error) { b.disabled = false; return err(error); }
      closeDlg(); toast(`Invitation envoyée à ${nameOf(to)}`); await load(); render();
    };
  }

  /* ---------- rejeu ---------- */
  async function play(id){
    const i = D.inv.find(x => x.id === id); if (!i) return;
    try { await publish(i); } catch (e) {}
    const { data, error } = await sb().from('ride_tracks').select('*').eq('invite_id', id);
    if (error) return err(error);
    const a = (data || []).find(r => r.user_id === me()), b = (data || []).find(r => r.user_id === other(i));
    if (!a || !b) { toast(!a ? "Ta sortie de ce jour n'est pas encore arrivée dans l'app" : `En attente de la sortie de ${nameOf(other(i))}`); return; }
    Velodrome.open({ title: `${fmtDate(i.ride_date)} · ${i.kind === 'workout' ? i.workout_name || 'Séance' : 'Free ride'}`, riders: [Velodrome.source(a, myName(), 0), Velodrome.source(b, nameOf(other(i)), 1)] });
  }
  function pickDlg(id){
    const i = D.inv.find(x => x.id === id); if (!i) return;
    const xs = bikeActs(i.ride_date), cur = linkedAct(i);
    if (!xs.length) return toast('Aucune sortie vélo ce jour-là');
    openDlg(`<h2>Quelle sortie ?</h2><p class="small muted">Celle que tu as faite avec ${esc(nameOf(other(i)))} le ${esc(fmtDate(i.ride_date))}.</p><div class="ride-pick col">${xs.map(a => {
      const t = a.startTs ? new Date(a.startTs*1000) : null; return `<button type="button" data-ride-act="${a.id}" data-id="${i.id}" class="${a === cur ? 'on' : ''}"><b>${esc(a.name || (isIndoor(a) ? 'Home trainer' : 'Vélo'))}</b><span>${t ? `${t.getHours()}h${pad(t.getMinutes())} · ` : ''}${fmtDur(a.durationS || 0)}${a.distanceKm ? ` · ${(+a.distanceKm).toFixed(1).replace('.', ',')} km` : ''}${a.np ? ` · NP ${a.np} W` : ''}</span></button>`; }).join('')}</div>`);
  }

  /* ---------- carte « Sorties à deux » (volet Défis) ---------- */
  function rowHTML(i){
    const s = stateOf(i), o = nameOf(other(i)), btn = [];
    if (s.k === 'ask') btn.push(`<button class="btn sm primary" data-ride="ask" data-id="${i.id}">Répondre</button>`);
    if (s.k === 'wait') btn.push(`<button class="btn sm ghost" data-ride="cancel" data-id="${i.id}">Annuler</button>`);
    if (s.k === 'ready') btn.push(`<button class="btn sm primary" data-ride="play" data-id="${i.id}">▶ Voir notre sortie</button>`);
    if (['ready', 'him', 'me'].includes(s.k) && bikeActs(i.ride_date).length > 1) btn.push(`<button class="btn sm ghost" data-ride="pick" data-id="${i.id}">Changer de sortie</button>`);
    return `<div class="ride-row ${s.k}"><div class="ride-d"><span>${DOW[dowMon(i.ride_date)]}</span><b class="num">${parseD(i.ride_date).getDate()}</b></div>
      <div style="flex:1;min-width:0"><b>${!mine(i) && i.status === 'pending' ? `${esc(o)} t'invite` : `Avec ${esc(o)}`}</b><div class="tiny muted">${progLabel(i)}</div><div class="tiny ride-st">${esc(s.l)}</div>${btn.length ? `<div class="row" style="gap:6px;margin-top:6px">${btn.join('')}</div>` : ''}</div></div>`;
  }
  function html(){
    if (!ON() || !me()) return '';
    if (!D.loaded) { if (!D.busy && !D.err) load().then(() => render()); if (!D.err) return ''; }
    const head = `<div class="row between" style="align-items:center"><h2 style="margin:0">🚴‍♂️ Sorties à deux</h2><button class="btn sm primary" data-ride="new">+ Inviter un pote</button></div>`;
    if (!D.loaded) return `<div class="card ride-card">${head}<p class="small muted" style="margin:10px 0 0">Indisponible pour l'instant.</p><button class="btn sm" data-ride="retry" style="margin-top:8px">Réessayer</button></div>`;
    const t = todayISO(), live = D.inv.filter(i => !['declined', 'cancelled'].includes(i.status) && !expired(i) && (i.status !== 'pending' || i.ride_date >= addDays(t, -1)) && (accepted(i) ? isFriend(other(i)) : true));
    const next = live.filter(i => i.ride_date >= t).sort((a, b) => a.ride_date.localeCompare(b.ride_date)), past = live.filter(i => i.ride_date < t && accepted(i)).slice(0, 12);
    const old = D.inv.filter(i => !live.includes(i)).slice(0, 10);
    return `<div class="card ride-card" id="rideList">${head}
      ${!live.length ? `<p class="small muted" style="margin:10px 0 0">Invite un ami à rouler la même séance que toi (chacun à sa FTP) ou en free ride, puis rejouez vos deux sorties côte à côte sur le vélodrome.</p>` : ''}
      ${next.length ? `<h3 style="margin-top:12px">À venir</h3>${next.map(rowHTML).join('')}` : ''}
      ${past.length ? `<h3 style="margin-top:12px">Vos sorties à deux</h3>${past.map(rowHTML).join('')}` : ''}
      ${old.length ? `<details class="more" style="margin-top:10px"><summary>Historique (${old.length})</summary>${old.map(rowHTML).join('')}</details>` : ''}</div>`;
  }

  /* ---------- actions ---------- */
  document.addEventListener('click', async e => {
    const an = e.target.closest('[data-ride-answer]'); if (an) { an.disabled = true; return answer(an.dataset.id, an.dataset.rideAnswer); }
    const pk = e.target.closest('[data-ride-act]'); if (pk) { links()[pk.dataset.id] = { activityId: pk.dataset.rideAct, manual: true }; save(); closeDlg(); const i = D.inv.find(x => x.id === pk.dataset.id); if (i) await publish(i); render(); toast('Sortie associée'); return; }
    const el = e.target.closest('[data-ride]'); if (!el) return;
    const a = el.dataset.ride, id = el.dataset.id;
    try {
      if (a === 'new') return inviteDlg(el.dataset.date, el.dataset.sid);
      if (a === 'friends') { closeDlg(); TAB = 'today'; TODAY_PANE = 'defis'; render(); window.scrollTo(0, 0); const sq = document.querySelector('[data-socsq="friends"]'); if (sq && sq.getAttribute('aria-expanded') !== 'true') sq.click(); return; }
      if (a === 'ask') { const i = D.inv.find(x => x.id === id); if (i) askDlg(i); return; }
      if (a === 'play') return play(id);
      if (a === 'pick') return pickDlg(id);
      if (a === 'retry') { D.err = null; await load(); render(); return; }
      if (a === 'cancel') { const { error } = await sb().rpc('ride_invite_cancel', { p_id: id }); if (error) return err(error); toast('Invitation annulée'); await load(); render(); }
    } catch (x) { err(x); }
  });
  // retour sur l'app : nouvelles invitations, sorties arrivées entre-temps
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && D.loaded && me()) load().then(() => { if (TAB === 'today' && TODAY_PANE === 'defis') render(); }); });

  // fiche séance : bouton d'invitation et mention de la sortie à deux
  function sessionHTML(s){
    if (!ON() || !me() || s.status !== 'planned' || s.date < todayISO()) return '';
    const i = D.inv.find(x => x.id === s.rideInvite) || D.inv.find(x => x.ride_date === s.date && mine(x) && (x.status === 'pending' || accepted(x)));
    if (i) return `<div class="note ok ride-note" style="margin:10px 0 0">🚴 Sortie à deux avec <b>${esc(nameOf(other(i)))}</b> · ${esc(stateOf(i).l)}</div>`;
    return `<button class="btn ride-btn" data-ride="new" data-sid="${s.id}">🚴 Roule avec un pote</button>`;
  }

  return { load, html, sessionHTML, inviteDlg, answer, play, publishAll, stateOf, get on(){ return ON(); }, get data(){ return D; } };
})();
