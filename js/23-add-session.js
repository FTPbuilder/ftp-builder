"use strict";
/* ============ Ajouter une séance librement (bouton + de l'accueil, « + Ajouter une séance » du calendrier) ============
   Vélo : toute la bibliothèque WORKOUTS, rangée par famille (Récup → Tests), watts sur la FTP.
   Course / natation : les séances du plan tri / course / nat autour d'aujourd'hui (± 4 semaines), dédoublonnées par nom :
   on clone une séance du plan (mêmes réglages de phase et d'allures), donc elle reste juste pour le mode en cours.
   Recherche texte, date (aujourd'hui, demain ou au choix). La séance ajoutée porte added:true : elle compte dans la semaine,
   survit à une régénération du plan et peut être supprimée depuis son détail. */
const AddSession = (() => {
  let sp = null, fam = 'all', q = '', date = null;
  const SP = [['bike', '🚴', 'Vélo'], ['run', '🏃', 'Course'], ['swim', '🏊', 'Natation']];
  const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const hit = name => !q || norm(name).includes(norm(q));
  const triMine = () => triOn() ? (S.triPlan || []) : [];
  const has = k => k === 'bike' ? bikeOn() && !!S.profile : triMine().some(x => x.sport === k);
  // course / nat : séances du plan autour d'aujourd'hui, une par nom (la plus proche d'aujourd'hui)
  function triCands(k){
    const t = todayISO(), by = new Map();
    for (const x of triMine()) {
      if (x.sport !== k || Math.abs(diffDays(t, x.date)) > 28) continue;
      let W; try { W = triWorkout(x); } catch { continue; } if (!W) continue;
      const o = by.get(W.name), d = Math.abs(diffDays(t, x.date));
      if (!o || d < o.d) by.set(W.name, { x, W, d });
    }
    return [...by.values()].sort((a, b) => triEst(a.x, a.W).sec - triEst(b.x, b.W).sec);
  }
  function body(){
    const t = todayISO(), tm = addDays(t, 1), avail = SP.filter(([k]) => has(k));
    if (!sp || !has(sp)) sp = avail[0]?.[0] || 'bike';
    const dchip = (d, l) => `<button type="button" class="${date === d ? 'on' : ''}" data-asd="${d}">${l}</button>`;
    let list = '';
    if (sp === 'bike') {
      const row = w => { const ms = mainStep(w);
        return `<div class="wl-row"><div class="wl-prof">${profileBars(w)}</div><div class="wl-m"><b>${esc(WORKOUTS[w].name)}</b><span class="tiny muted">${fmtDur(wDur(w))} · TSS ${wTSS(w)}${ms ? ` · ${watts(ms.p)} W` : ''}</span></div><button class="btn sm" data-aspick="${w}">Ajouter</button></div>`; };
      const chip = (k, l) => `<button type="button" class="${fam === k ? 'on' : ''}" data-asf="${k}">${l}</button>`;
      const fams = WLIB_FAM.filter(([f]) => fam === 'all' || fam === f).map(([f, l]) => [l, famList(f).filter(w => hit(WORKOUTS[w].name))]).filter(([, ws]) => ws.length);
      list = `<div class="seg wl-chips">${chip('all', 'Toutes')}${WLIB_FAM.map(([f, l]) => chip(f, l)).join('')}</div>`
        + (fams.length ? fams.map(([l, ws]) => `<div class="wl-sec"><span>${l}</span><span>${ws.length}</span></div>${ws.map(row).join('')}`).join('') : '<p class="muted small">Aucune séance ne correspond.</p>');
    } else if (!has(sp)) {
      list = `<p class="muted small">Pas encore de séances ${sp === 'run' ? 'de course' : 'de natation'} : active le plan triathlon, course ou natation dans Profil pour en avoir une bibliothèque.</p>`;
    } else {
      const cs = triCands(sp).filter(c => hit(c.W.name));
      list = cs.length ? cs.map(c => { const E = triEst(c.x, c.W);
        return `<div class="wl-row"><div class="as-ic">${TRI_IC[sp]}</div><div class="wl-m"><b>${esc(c.W.name)}</b><span class="tiny muted">${fmtDur(E.sec)} · ${sp === 'swim' ? E.m + ' m' : '~' + (E.m/1000).toFixed(1).replace('.', ',') + ' km'}</span></div><button class="btn sm" data-aspick="${c.x.id}">Ajouter</button></div>`; }).join('')
        : '<p class="muted small">Aucune séance ne correspond.</p>';
    }
    return `<h2 style="margin:0 0 10px">Ajouter une séance</h2>
      <div class="seg as-sp">${SP.map(([k, ic, l]) => `<button type="button" class="${sp === k ? 'on' : ''}" data-asp="${k}">${ic} ${l}</button>`).join('')}</div>
      <input type="search" id="asQ" placeholder="Chercher : seuil, VO2, footing, CSS…" value="${esc(q)}" autocomplete="off" style="margin:10px 0 0;width:100%">
      <div class="row as-date"><div class="seg">${dchip(t, "Aujourd'hui")}${dchip(tm, 'Demain')}</div><input type="date" id="asDate" value="${date}" aria-label="Date de la séance"></div>
      <div id="asList">${list}</div>`;
  }
  function draw(keepFocus){
    const pos = keepFocus ? $('#asQ')?.selectionStart : null;
    openDlg(body());
    if (keepFocus) { const i = $('#asQ'); i.focus(); try { i.setSelectionRange(pos, pos); } catch {} }
    $('#asQ').oninput = e => { q = e.target.value; draw(true); };
    $('#asDate').onchange = e => { if (e.target.value) { date = e.target.value; draw(); } };
  }
  function open(k){ sp = k || sp; fam = 'all'; q = ''; date = todayISO(); draw(); }
  const weekOf = d => S.profile?.startDate ? Math.floor(diffDays(monday(S.profile.startDate), d)/7) : 0;
  function pick(id){
    const when = date || todayISO(), lab = when === todayISO() ? "aujourd'hui" : when === addDays(todayISO(), 1) ? 'demain' : fmtDate(when);
    if (sp === 'bike') {
      if (!WORKOUTS[id]) return;
      const s = { id: uid(), date: when, week: weekOf(when), block: 'Ajoutée', kind: 'key', workoutId: id, status: 'planned', added: true };
      S.plan.push(s); S.plan.sort((a, b) => a.date.localeCompare(b.date)); save(); closeDlg(); render();
      toast(`Séance ajoutée ${lab} : ${WORKOUTS[id].name}`); return;
    }
    const src = (S.triPlan || []).find(x => x.id === id); if (!src) return;
    const c = { ...src, id: uid(), date: when, week: weekOf(when), block: 'Ajoutée', kind: 'key', status: 'planned', added: true };
    for (const k of ['swap', 'origin', 'feel', 'movedFrom', 'rideInvite']) delete c[k];
    S.triPlan.push(c); S.triPlan.sort((a, b) => a.date.localeCompare(b.date)); save(); closeDlg(); render();
    toast(`Séance ajoutée ${lab} : ${triWorkout(c).name}`);
  }
  document.addEventListener('click', e => {
    const t = e.target.closest('[data-addsess],[data-asp],[data-asf],[data-asd],[data-aspick],[data-trdel]'); if (!t) return;
    if (t.dataset.addsess != null) { e.stopPropagation(); open(t.dataset.addsess || null); }
    else if (t.dataset.asp) { sp = t.dataset.asp; fam = 'all'; draw(); }
    else if (t.dataset.asf) { fam = t.dataset.asf; draw(); }
    else if (t.dataset.asd) { date = t.dataset.asd; draw(); }
    else if (t.dataset.aspick) { e.stopPropagation(); pick(t.dataset.aspick); }
    else if (t.dataset.trdel) { S.triPlan = (S.triPlan || []).filter(x => x.id !== t.dataset.trdel); save(); closeDlg(); render(); toast('Séance supprimée'); }
  });
  return { open };
})();
function addSessionDlg(){ AddSession.open('bike'); }
