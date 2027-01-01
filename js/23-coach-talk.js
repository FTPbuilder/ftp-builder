"use strict";
// FTP Builder · Coach IA dans l'app (spec 006) :
// (1) retour en deux phrases après une séance clé ; (2) « Dis-le au coach » : un message libre devient des changements proposés ;
// (3) bilan de la semaine avec 3 ajustements au plus, chacun à accepter ou refuser (compte admin pour le moment).
// Rien ne part vers l'IA sans accord explicite (S.settings.aiCoach), jamais de nom, d'âge ni de GPS. Les changements sont calculés par CoachPlan.
const Coach = (() => {
  const A = { uid: null, coach: false, week: false, asked: false }; let say = null, W = null;
  const LVL = { bike: 'vélo', run: 'course', swim: 'natation' };
  const on = () => A.coach && S.settings?.aiCoach === true, offer = () => A.coach && S.settings?.aiCoach == null;
  // disponible pour ce compte ? (ouvert côté serveur et 18 ans ou plus) — une vérification par compte et par ouverture
  async function boot(){
    const u = Cloud.user; if (!u || !Cloud.sb || A.uid === u.id) return; A.uid = u.id; A.coach = A.week = false;
    try { const { data } = await Cloud.sb.functions.invoke('coach-ai', { body: { action: 'status' } }); if (Cloud.user?.id !== u.id) return; A.coach = data?.coach === true; A.week = data?.week === true; } catch (e) { A.uid = null; return; }
    if (A.coach) render();
  }
  async function call(action, ctx){
    const { data, error } = await Cloud.sb.functions.invoke('coach-ai', { body: { action, consent: S.settings?.aiCoach === true, ctx } });
    let msg = data?.error || (error ? 'Le coach est injoignable, vérifie ta connexion' : null); if (error) { try { const c = await error.context?.json?.(); if (c?.error) msg = c.error; } catch (e) {} }
    if (msg || !data) throw new Error(msg || 'Le coach est injoignable'); return data;
  }

  /* ---------- accord ---------- */
  const TERMS = `<p class="small">Pour te répondre, l'app envoie à <b>Google Gemini</b> les chiffres de tes séances, ton programme, ton ressenti, ta forme du jour (sommeil, VFC) et ce que tu écris au coach. Jamais ton nom, ton e-mail, ton âge ni tes tracés GPS.</p>
    <p class="small">Le coach propose, tu décides : aucun changement sans ton accord. Il ne remplace pas un avis médical.</p>`;
  function consentDlg(then){
    openDlg(`<h2 style="margin:0 0 8px">Activer le coach IA</h2>${TERMS}<p class="tiny muted">Tu le coupes quand tu veux dans Profil › Réglages. <a href="confidentialite.html">Politique de confidentialité</a></p>
      <div class="row" style="gap:8px;margin-top:12px"><button class="btn primary" id="aiYes">J'accepte et j'active</button><button class="btn ghost" id="aiNo">Non merci</button></div>`);
    $('#aiYes').onclick = () => { Object.assign(S.settings ||= {}, { aiCoach: true, aiCoachAt: todayISO() }); save(); closeDlg(); render(); toast('Coach IA activé'); then?.(); };
    $('#aiNo').onclick = () => { (S.settings ||= {}).aiCoach = false; save(); closeDlg(); render(); };
  }
  function settingsHTML(){
    if (!Cloud.user || !A.coach) return '';
    return `<div class="card" id="aiCard"><h2>Coach IA</h2>${on() ? `<p class="small muted" style="margin:0 0 10px">Actif${S.settings.aiCoachAt ? ` depuis le ${fmtShort(S.settings.aiCoachAt)}` : ''} : retour après tes séances clés et messages au coach.</p><button class="btn sm" data-coachia="off">Désactiver</button>`
      : `<p class="small muted" style="margin:0 0 10px">Un retour après chaque séance clé, et un programme qui s'adapte à ce que tu lui dis.</p><button class="btn primary" data-coachia="on">Activer</button>`}</div>`;
  }

  /* ---------- (1) retour après une séance clé ---------- */
  const store = () => (S.coachBack ||= {});
  const txt = (s, n) => String(s || '').slice(0, n);
  const legs = ['vides', 'lourdes', 'normales', 'bonnes', 'top'];
  // de quoi parler : { k, x, date, key, ctx, ops } ou null (pas une séance clé, trop ancienne, pas encore de ressenti ni de détail)
  function subject(k, x){
    if (!x || diffDays(x.date, todayISO()) > 7 || x.date > todayISO() || !pInfo(k, x).key) return null;
    let did = null, cause = '', sgn = [];
    if (k === 'b') { const a = S.activities.find(y => y.id === x.activityId), e = a && sessionEval(a, x); if (!e || !e.rpe) return null; cause = e.cause; const f = a.feel || {};
      did = { verdict: e.title, explication: e.advice, min: Math.round((a.durationS || 0)/60), tss: a.tss ?? null, fc_moy: a.avgHr || null,
        blocs: e.units.slice(0, 12).map(u => ({ bloc: u.label, cible_w: u.target, tenu_w: u.cover < 0.5 ? null : u.got, pct: u.cover < 0.5 ? null : Math.round(u.r*100), fc: u.he ? Math.round(u.he) : null })),
        derive_cardiaque_pct: e.C.drift ? Math.round(e.C.drift.v*1000)/10 : null, effort: e.rpe, effort_attendu: e.rpeRange.join('-'), jambes: f.legs ? legs[f.legs - 1] : null, note: txt(f.note, 300) || null };
      sgn = [e.rpe, f.legs, f.note, e.cause, a.durationS]; }
    else { const d = triDone(x), rc = d && S.recomp?.['w:' + d.w.start_at], f = x.feel || {}; if (!d || !(rc || f.rpe)) return null; const per = x.sport === 'run' ? '/km' : '/100m';
      did = { min: Math.round(+d.w.duration_min || 0), km: +d.w.distance_km ? Math.round(d.w.distance_km*100)/100 : null, fc_moy: d.w.avg_hr ? Math.round(d.w.avg_hr) : null, effort: f.rpe || null, douleur: !!f.pain || null, note: txt(f.note, 300) || null,
        blocs: (rc?.sum || []).slice(0, 14).map(p => ({ distance_m: p.d || null, intensite: p.int, allure: p.pace ? Recomp.fmtSec(p.pace) + per : null, fc: p.hr || null })) };
      sgn = [f.rpe, f.pain, f.note, rc?.at]; }
    const N = CoachPlan.nextOptions(cause), i = pInfo(k, x), nx = N.next;
    return { k, x, id: k + ':' + x.id, key: JSON.stringify(sgn), ops: N.ops, ctx: { date: todayISO(), seance: { jour: fmtDate(x.date), sport: LVL[i.sport], nom: i.name, but: txt(k === 'b' ? WORKOUTS[x.workoutId].goal : triWorkout(x).goal, 200), min_prevu: Math.round(i.sec/60) }, realise: did,
      prochaine_seance_dure_velo: nx ? { jour: fmtDate(nx.date), nom: pInfo('b', nx).name } : null,
      options: [{ id: 'rien', effet: 'ne rien changer' }, ...Object.entries(N.ops).map(([id, c]) => ({ id, effet: c.label }))] } };
  }
  const busy = new Set();
  function bodyHTML(sb, r){
    const c = r.opt, done = r.applied && CoachPlan.log().some(e => e.id === r.applied && !e.undone);
    return `<b>💬 Le coach</b><div class="small" style="margin-top:4px">${esc(r.bilan)} ${esc(r.suite)}</div>
      ${done ? `<div class="row" style="margin-top:8px;gap:6px"><span class="small">✓ ${esc(c.label)}</span><button class="btn sm ghost" data-coachia="bundo:${esc(sb)}">Annuler</button></div>`
        : c && !CoachPlan.why(c) ? `<div class="row" style="margin-top:8px;gap:10px;flex-wrap:nowrap;align-items:center"><button class="btn sm primary" data-coachia="bapply:${esc(sb)}">Appliquer</button><span class="small" style="flex:1">${esc(c.label)}</span></div>` : ''}
      <div class="row tiny muted" style="margin-top:8px;gap:6px">${r.fb ? 'Merci, c\'est noté.' : `Utile ? <button class="btn sm ghost" data-coachia="up:${esc(sb)}" aria-label="Oui, utile">👍</button><button class="btn sm ghost" data-coachia="down:${esc(sb)}" aria-label="Non, pas utile">👎</button>`}</div>`;
  }
  // emplacement dans la fiche d'une séance faite ; rempli juste après l'ouverture
  const slotHTML = (k, x) => { const s = (on() || offer()) && subject(k, x); if (!s) { const r = x && store()[k + ':' + x.id]; return r && on() ? `<div class="note" data-back="${k}:${x.id}">${bodyHTML(k + ':' + x.id, r)}</div>` : ''; }
    if (!on()) return `<div class="note"><b>💬 Le coach IA peut commenter cette séance</b><div class="small" style="margin-top:4px">Deux phrases : ce qu'elle montre, et ce que ça change pour la suite.</div><div class="row" style="margin-top:8px;gap:6px"><button class="btn sm primary" data-coachia="consent:${s.id}">Voir comment</button><button class="btn sm ghost" data-coachia="no">Non merci</button></div></div>`;
    const r = store()[s.id]; if (r?.key === s.key) return `<div class="note" data-back="${s.id}">${bodyHTML(s.id, r)}</div>`;
    setTimeout(() => ask(s), 0); return `<div class="note" data-back="${s.id}"><b>💬 Le coach</b><div class="small muted" style="margin-top:4px">Il regarde ta séance…</div></div>`; };
  async function ask(s){
    if (busy.has(s.id)) return; busy.add(s.id);
    const paint = h => document.querySelectorAll(`[data-back="${CSS.escape(s.id)}"]`).forEach(el => { if (h) el.innerHTML = h; else el.remove(); });
    try { const d = await call('debrief', s.ctx), B = store(); B[s.id] = { key: s.key, at: Date.now(), date: s.x.date, name: pInfo(s.k, s.x).name, bilan: d.bilan, suite: d.suite, opt: s.ops[d.option] || null, seen: !!document.querySelector(`#dlg[open] [data-back="${CSS.escape(s.id)}"]`) };
      for (const [id] of Object.entries(B).sort((a, b) => b[1].at - a[1].at).slice(30)) delete B[id];
      save(); paint(bodyHTML(s.id, B[s.id])); if (!dlg.open) render(); }
    catch (e) { paint(`<b>💬 Le coach</b><div class="small muted" style="margin-top:4px">${esc(e.message)}.</div>`); }
    finally { busy.delete(s.id); }
  }
  // ressenti enregistré : le retour se prépare en fond, l'accueil l'affiche
  function afterFeel(k, x){ if (!on()) return; const s = subject(k, x); if (s && store()[s.id]?.key !== s.key) ask(s); }
  const itemOfAct = a => a?.planId ? S.plan.find(s => s.id === a.planId) : null;
  const itemOfRef = ref => triOn() ? (S.triPlan || []).find(x => { const d = ref.startsWith('w:') && x.date === localDay(ref.slice(2)) && triDone(x); return d && 'w:' + d.w.start_at === ref; }) : null;
  const localDay = ts => iso(new Date(ts));
  function bannerHTML(){
    let h = ''; const t = todayISO();
    if (on()) { const e = Object.entries(store()).filter(([, r]) => !r.seen && diffDays(r.date, t) <= 2).sort((a, b) => b[1].at - a[1].at)[0];
      if (e) h += `<div class="note" data-back="${esc(e[0])}"><div class="row between" style="flex-wrap:nowrap;align-items:flex-start"><span class="tiny muted">${esc(e[1].name)} · ${fmtShort(e[1].date)}</span><button class="btn sm ghost" data-coachia="seen:${esc(e[0])}" aria-label="Fermer">×</button></div>${bodyHTML(e[0], e[1])}</div>`; }
    const w = weekDue(); if (w) { const r = S.coachWeek?.[w], left = r ? r.choix.filter(c => !c.st).length : 0;
      if (!r || left) h += `<div class="card radapt"><b>📋 ${r ? `Bilan de la semaine : ${left} proposition${left > 1 ? 's' : ''} à voir` : 'Ta semaine est finie : on fait le bilan ?'}</b><div class="row" style="margin-top:8px;gap:8px"><button class="btn sm primary" data-coachia="week">${r ? 'Voir' : 'Faire le bilan'}</button></div></div>`; }
    return h;
  }

  /* ---------- (2) « Dis-le au coach » ---------- */
  function sayHTML(){
    if (!(on() || offer()) || freeOn()) return '';
    return `<form class="card coach-say" data-coachsay><label for="csIn"><b>💬 Dis-le au coach</b></label><div class="row" style="gap:8px;margin-top:8px;flex-wrap:nowrap"><input id="csIn" maxlength="300" autocomplete="off" enterkeyhint="send" placeholder="Pas dispo jeudi…" style="flex:1;min-width:0"><button class="btn primary">Envoyer</button></div></form>`;
  }
  // filet de sécurité local, même si l'IA ne le relève pas
  const ALERT = /(douleur|mal|serr|oppress|brûl|point)[^.!?]{0,25}(poitrine|thora|c(œ|oe)ur)|(poitrine|thora)[^.!?]{0,25}(douleur|mal|serr)|malaise|évanoui|perte de connaissance|perdu connaissance|syncope/i;
  const URG = `<div class="note bad"><b>Arrête l'effort</b><div class="small" style="margin-top:4px">Une douleur à la poitrine, un malaise ou un essoufflement au repos ne se gère pas avec un plan d'entraînement. Appelle le <b>15</b> ou le <b>112</b> si c'est en cours, sinon vois un médecin avant de reprendre.</div></div>`;
  async function tell(text){
    text = text.trim().slice(0, 300); if (!text) return;
    if (!on()) return consentDlg(() => tell(text));
    if (ALERT.test(text)) return openDlg(`<h2 style="margin:0 0 10px">Le coach</h2>${URG}`);
    const t = todayISO(), L = CoachPlan.upcoming(t, addDays(t, 21)).slice(0, 30), n = (say?.n || 0) + 1; say = { n };
    openDlg(`<h2 style="margin:0 0 6px">Le coach</h2><p class="small muted">« ${esc(text)} »</p><p class="small" id="csWait">Il lit ton message…</p>`);
    try {
      const d = await call('say', { date: t, jours: Object.fromEntries(Array.from({ length: 21 }, (_, j) => [addDays(t, j), DOW[dowMon(addDays(t, j))]])), message: text,
        seances: L.map(([k, x]) => { const i = pInfo(k, x); return { id: x.id, date: x.date, sport: i.sport, nom: i.name, min: Math.round(i.sec/60) }; }) });
      if (say.n !== n || !$('#csWait')) return; // fenêtre fermée entre-temps
      if (d.urgence) return openDlg(`<h2 style="margin:0 0 10px">Le coach</h2>${URG}`);
      const R = CoachPlan.resolve(d.contraintes || []); say = { n, text, R };
      const ask2 = !(d.contraintes || []).length;
      openDlg(`<h2 style="margin:0 0 6px">Le coach</h2><p class="small muted" style="margin:0 0 8px">« ${esc(text)} »</p>${d.compris && !ask2 ? `<p class="small" style="margin:0 0 10px">${esc(d.compris)}</p>` : ''}
        ${ask2 ? `<p class="small">${esc(d.question || 'Je n\'ai pas compris ce qui change pour ton programme. Dis-moi un jour, une durée ou comment tu te sens.')}</p>` : ''}
        ${R.ops.length ? `<h3 style="margin:0 0 4px;font-size:15px">Ce que je propose</h3>${R.ops.map(c => `<div class="hist"><div class="small" style="flex:1">${esc(c.label)}</div></div>`).join('')}` : ''}
        ${R.notes.map(x => `<div class="note" style="margin:10px 0 0">${esc(x)}</div>`).join('')}
        ${ask2 ? `<form data-coachsay class="row" style="gap:8px;margin-top:10px;flex-wrap:nowrap"><input maxlength="300" aria-label="Ta réponse" value="${esc(text)}" style="flex:1;min-width:0"><button class="btn primary">Envoyer</button></form>` : ''}
        <div class="row" style="gap:8px;margin-top:14px">${R.ops.length || R.absences.length ? `<button class="btn primary" data-coachia="sayok">${R.ops.length ? 'Appliquer' : 'Noter mon absence'}</button><button class="btn ghost" data-close>Ne rien changer</button>` : ask2 ? '' : '<button class="btn" data-close>Fermer</button>'}</div>`);
    } catch (e) { if (say.n === n && $('#csWait')) $('#csWait').textContent = e.message + '.'; }
  }

  /* ---------- (3) bilan de la semaine (admin) ---------- */
  // du dimanche 17 h au mercredi : la semaine dont on fait le bilan, sinon null
  function weekDue(){
    if (!on() || !A.week || freeOn()) return null; const t = todayISO(), d = dowMon(t), w = d === 6 ? (new Date().getHours() >= 17 ? monday(t) : null) : d <= 2 ? addDays(monday(t), -7) : null;
    return w && (S.plan.some(x => monday(x.date) === w) || (S.triPlan || []).some(x => monday(x.date) === w)) ? w : null;
  }
  const refusals = () => { const n = {}; for (const r of Object.values(S.coachWeek || {})) for (const c of r.choix) if (c.st === 'no') n[c.op.type] = (n[c.op.type] || 0) + 1; return n; };
  function weekCtx(w0){
    const R = weekReview(w0), opts = CoachPlan.weekOptions(w0, R.v), t = todayISO(), r1 = v => v == null ? null : Math.round(v*10)/10;
    const sc = Array.from({ length: 7 }, (_, j) => addDays(w0, j)).filter(d => d <= t).map(d => { try { return Health.score(d)?.v ?? null; } catch (e) { return null; } }).filter(v => v != null);
    const row = ([k, x]) => { const i = pInfo(k, x), a = k === 'b' && x.activityId ? S.activities.find(y => y.id === x.activityId) : null, e = a && sessionEval(a, x), f = (k === 'b' ? a?.feel : x.feel) || {};
      return { jour: fmtDate(x.date), sport: i.sport, nom: i.name, cle: i.key, statut: { done: 'faite', missed: 'manquée', skipped: 'sautée', swap: 'remplacée', rest: 'repos à la place', planned: 'pas encore faite' }[R.st([k, x])] || '', verdict: e?.title || null, effort: f.rpe || null, jambes: f.legs ? legs[f.legs - 1] : null, note: txt(f.note, 160) || null }; };
    const next = CoachPlan.upcoming(addDays(w0, 7), addDays(w0, 13)).map(([k, x]) => { const i = pInfo(k, x); return { jour: fmtDate(x.date), sport: i.sport, nom: i.name, min: Math.round(i.sec/60), dure: i.hard, cle: i.key }; });
    const ev = SessionCheck.eventAfter(t, 60);
    return { opts, ctx: { semaine: { verdict: { ok: 'dans les clous', over: 'trop chargée', under: 'pas assez chargée' }[R.v], raisons: R.why, phase: R.wk ? PHASE_INFO[R.wk.ph]?.l : null, allegee: !!R.wk && R.wk.kind !== 'load', tss_fait: R.real, tss_prevu: R.planned, ctl: r1(R.ctl), evolution_ctl: r1(R.ramp), forme_tsb: r1(R.tsb), minutes_par_sport: Object.fromEntries(Object.entries(R.bySp).map(([s, m]) => [s, Math.round(m)])), seances: R.items.slice(0, 20).map(row), energie_par_jour: sc },
      semaine_prochaine: next.slice(0, 20), prochain_evenement: ev ? { type: ev.kind === 'test' ? 'test FTP' : 'course', dans_jours: diffDays(t, ev.date) } : null, refus: refusals(), options: opts.map(c => ({ id: c.oid, type: c.type, effet: c.label })) } };
  }
  function weekHTML(w, r){
    const all = Object.values(S.coachWeek || {}).flatMap(y => y.choix).filter(c => c.st), yes = all.filter(c => c.st === 'yes').length;
    return `<span class="muted small">${fmtShort(w)} → ${fmtShort(addDays(w, 6))}</span><h2 style="margin:4px 0 8px">Bilan de la semaine</h2><p class="small">${esc(r.resume)}</p>${r.priorite ? `<div class="note ok"><b>Ta priorité</b><div class="small" style="margin-top:4px">${esc(r.priorite)}</div></div>` : ''}
      ${r.choix.length ? r.choix.map((c, i) => { const live = c.st === 'yes' && CoachPlan.log().some(e => e.id === c.log && !e.undone), w2 = c.st ? '' : CoachPlan.why(c.op);
        return `<div class="card" style="margin:0 0 10px;padding:12px"><b class="small">${esc(c.op.label)}</b><div class="small muted" style="margin-top:4px">${esc(c.raison)}</div><div class="row" style="margin-top:8px;gap:8px">${live ? `<span class="small">✓ Appliqué</span><button class="btn sm ghost" data-coachia="wundo:${w}:${i}">Annuler</button>` : c.st ? `<span class="small muted">${c.st === 'no' ? 'Refusé' : 'Annulé'}</span>` : w2 ? `<span class="small muted">Plus possible : ${esc(w2)}.</span>` : `<button class="btn sm primary" data-coachia="wyes:${w}:${i}">Accepter</button><button class="btn sm ghost" data-coachia="wno:${w}:${i}">Refuser</button>`}</div></div>`; }).join('')
        : '<p class="small">Aucun changement à faire : le programme de la semaine prochaine te va bien.</p>'}
      ${all.length ? `<p class="tiny muted">Depuis le début : ${yes} proposition${yes > 1 ? 's' : ''} acceptée${yes > 1 ? 's' : ''} sur ${all.length}.</p>` : ''}`;
  }
  async function week(){
    const w = weekDue() || Object.keys(S.coachWeek || {}).sort().pop(); if (!w) return; const r = S.coachWeek?.[w]; if (r) return openDlg(weekHTML(w, r)); if (W) return; W = w;
    openDlg(`<h2>Bilan de la semaine</h2><p class="small" id="cwWait">Le coach relit ta semaine…</p>`);
    try { await Promise.allSettled([Cloud.icu?.connected ? Cloud.autoIcu() : null, Cloud.importInbox?.()]); const { ctx, opts } = weekCtx(w), d = await call('week', ctx), used = new Set(), choix = [];
      for (const c of d.choix || []) { const o = opts.find(y => y.oid === c.id); if (!o || used.has(o.id)) continue; used.add(o.id); choix.push({ op: o, raison: c.raison, st: null }); }
      const all = { ...(S.coachWeek || {}), [w]: { at: Date.now(), resume: d.resume, priorite: d.priorite, choix } }; S.coachWeek = Object.fromEntries(Object.entries(all).sort((a, b) => b[0].localeCompare(a[0])).slice(0, 12)); save(); render();
      if ($('#cwWait')) openDlg(weekHTML(w, S.coachWeek[w]));
    } catch (e) { if ($('#cwWait')) $('#cwWait').textContent = e.message + '.'; } finally { W = null; }
  }

  document.addEventListener('submit', e => { const f = e.target.closest('[data-coachsay]'); if (!f) return; e.preventDefault(); const i = f.querySelector('input'); i.blur(); tell(i.value); });
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-coachia]'); if (!b) return; const v = b.dataset.coachia, j = v.indexOf(':'), a = j < 0 ? v : v.slice(0, j), id = j < 0 ? '' : v.slice(j + 1), r = store()[id];
    const back = () => { save(); render(); document.querySelectorAll(`#dlg [data-back="${CSS.escape(id)}"]`).forEach(el => { el.innerHTML = bodyHTML(id, r); }); };
    if (a === 'on') consentDlg(); else if (a === 'off' || a === 'no') { S.settings.aiCoach = false; save(); b.closest('#dlg .note')?.remove(); render(); if (a === 'off') toast('Coach IA désactivé'); }
    else if (a === 'consent') consentDlg(() => { const [k, x] = id.split(':'), it = pItem(k, x), s = it && subject(k, it); if (s) { toast('Le coach regarde ta séance : réponse sur l\'accueil'); ask(s); } });
    else if (a === 'seen' && r) { r.seen = true; save(); render(); }
    else if ((a === 'up' || a === 'down') && r) { r.fb = a === 'up' ? 1 : -1; back(); }
    else if (a === 'bapply' && r?.opt) { const o = CoachPlan.apply([r.opt], { src: 'debrief', text: r.suite }); if (o.ok) { r.applied = o.id; toast('Séance ajustée'); } else toast('Plus possible : la séance a changé'); back(); }
    else if (a === 'bundo' && r?.applied) { CoachPlan.undo(r.applied); r.applied = null; back(); toast('Séance remise comme prévu'); }
    else if (a === 'sayok' && say?.R) { const { R, text } = say, o = CoachPlan.apply(R.ops, { src: 'say', text, absences: R.absences }); say = { n: say.n }; closeDlg(); render();
      if (!o.ok) toast('Ton programme a changé entre-temps : redis-le au coach'); else toast(o.n ? `${o.n} séance${o.n > 1 ? 's' : ''} modifiée${o.n > 1 ? 's' : ''}${o.bad ? ` · ${o.bad} impossible${o.bad > 1 ? 's' : ''}` : ''}` : 'Absence notée', { label: 'Annuler', fn: () => { CoachPlan.undo(o.id); render(); toast('Programme remis comme avant'); } }); }
    else if (a === 'week') week();
    else if (a[0] === 'w') { const [w, n] = id.split(':'), c = S.coachWeek?.[w]?.choix[+n]; if (!c) return;
      if (a === 'wyes') { const o = CoachPlan.apply([c.op], { src: 'week', text: c.raison }); if (o.ok) { c.st = 'yes'; c.log = o.id; } else toast('Plus possible : ton programme a changé'); } else if (a === 'wno') c.st = 'no'; else if (a === 'wundo') CoachPlan.undo(c.log);
      save(); render(); openDlg(weekHTML(w, S.coachWeek[w])); }
  });
  return { boot, slotHTML, afterFeel, bannerHTML, sayHTML, settingsHTML, itemOfAct, itemOfRef, subject, weekCtx, weekDue, tell, week, get on(){ return on(); }, get state(){ return A; } };
})();
