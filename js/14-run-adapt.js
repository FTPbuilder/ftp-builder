"use strict";
// FTP Builder · recalage du plan course à pied (spec 003, US2)
// Une fois par semaine (le lundi, ou à la 1re ouverture qui suit) et dès qu'un ressenti « très dur », une douleur ou une absence est saisi,
// la semaine à venir (demain → J+7) est recalée selon la semaine écoulée (J-7 → hier). Règles, dans l'ordre :
//   1. douleur → volume −20 %, qualité remplacée par du footing, aucune hausse
//   2. 2 séances notées ≥ 9/10 (ou forme basse 3 jours de suite) → volume −10 %, qualité allégée d'un cran (allures un peu plus lentes)
//   3. séance clé manquée → recasée dans la semaine si un jour libre existe (jamais deux séances clés de suite), sinon abandonnée
//   4. 3 séances de qualité de suite « trop rapides » (analyse de course) → allures relevées (VDOT +0,5), prédiction recalculée
//   5. absence → séances tombant pendant l'absence recasées après, ou retirées
//   6. plafond : volume de la semaine à venir ≤ volume réalisé × 1,10 (débutant, intermédiaire) ou × 1,15 (confirmé, expert)
// Jamais la séance du jour. Chaque recalage est journalisé (S.runAdapt) avec un instantané des séances modifiées : « Annuler » le restaure.
const RunAdapt = (() => {
  const capPct = (lvl = S.profile?.runLevel) => runCapPct(lvl);
  const r5 = x => Math.round(x/5)*5;
  const log = () => (S.runAdapt ||= []);
  const runs = () => (S.triPlan || []).filter(x => x.sport === 'run');
  const QUAL = ['qual', 'hills', 'walkrun', 'downhill', 'test_vma'];
  const isQual = x => QUAL.includes(x.wid);
  // km réalisés d'une séance faite (montre) ou estimés si elle a été cochée sans données
  const doneKm = x => { const d = triDone(x); return d ? (+d.w.distance_km || triEst(x).m/1000) : x.swap && x.swap.sp === 'run' ? (x.swap.min || 0)/6 : 0; };
  const formLow = t => { try { return [0, 1, 2].every(k => Health.readiness(addDays(t, -k)).level === 'bad'); } catch (e) { return false; } };

  function check(reason = 'semaine', { force = false } = {}){
    if (!runOn() || !S.triPlan?.length) return null;
    const t = todayISO(), wk = monday(t);
    if (reason === 'semaine') { if (!force && S.runAdaptWeek === wk) return null; S.runAdaptWeek = wk; }
    const past = runs().filter(x => x.date >= addDays(t, -7) && x.date < t);
    const next = runs().filter(x => x.date > t && x.date <= addDays(t, 7) && x.status === 'planned' && !x.swap);
    const changes = [], snap = new Map(), reasons = [], txt = [];
    const touch = x => { if (!snap.has(x.id)) snap.set(x.id, JSON.parse(JSON.stringify(x))); if (!x.origin) x.origin = { date: x.date, wid: x.wid, min: x.min ?? null, vd: x.vd ?? null }; };
    const set = (x, field, to) => { if (x[field] === to) return; touch(x); changes.push({ id: x.id, field, from: x[field] ?? null, to }); x[field] = to; };
    const flag = (x, r) => (x.adapted ||= {})[r];
    const mark = (x, r) => { (x.adapted ||= {})[r] = true; };
    const scale = (f, r) => { for (const x of next) if ((x.wid === 'easy' || x.wid === 'long') && !flag(x, r)) { set(x, 'min', Math.max(x.wid === 'long' ? 30 : 20, r5(x.min*f))); mark(x, r); } };

    // 1 · douleur (semaine écoulée ou séance du jour)
    // un ressenti ne sert qu'une fois : les séances qui ont déclenché un recalage sont marquées (pas de double baisse le lundi suivant)
    const painX = runs().filter(x => x.feel?.pain && x.date >= addDays(t, -7) && x.date <= t && !x.adapted?.painUsed), pain = painX.length > 0;
    if (pain) { reasons.push('pain'); painX.forEach(x => mark(x, 'painUsed')); scale(0.8, 'pain');
      for (const x of next) if (isQual(x) && !flag(x, 'pain')) { set(x, 'wid', 'easy'); set(x, 'min', 30); set(x, 'strides', false); mark(x, 'pain'); }
      txt.push('douleur signalée : volume −20 %, séances de qualité remplacées par du footing'); }
    // 2 · très dur / forme basse
    const hardX = runs().filter(x => x.feel?.rpe >= 9 && x.date >= addDays(t, -7) && x.date <= t && !x.adapted?.hardUsed), hard = hardX.length >= 2, low = !hard && reason === 'semaine' && formLow(t);
    if (!pain && (hard || low)) { const r = hard ? 'hard' : 'form'; reasons.push(r); if (hard) hardX.forEach(x => mark(x, 'hardUsed')); scale(0.9, r);
      for (const x of next) if (isQual(x) && x.wid !== 'test_vma' && !flag(x, r)) { set(x, 'vd', Math.round(((x.vd ?? runVdot()) - 0.5)*10)/10); mark(x, r); }
      txt.push(hard ? '2 séances très dures : volume −10 %, allures de qualité un cran plus douces' : 'forme basse 3 jours de suite : volume −10 %, allures de qualité un cran plus douces'); }
    // 3 · séances clés manquées → recasées
    if (reason === 'semaine' || reason === 'manuel') {
      // une seule séance recasée (la plus récente) : les autres séances clés manquées sont abandonnées, on ne rattrape pas une semaine entière
      const missed = past.filter(x => x.kind === 'key' && triStatus(x) === 'missed' && !x.swap && !x.recased && x.wid !== 'easy').sort((a, b) => b.date.localeCompare(a.date));
      for (const [k, m] of missed.entries()) {
        const busy = d => runs().some(y => y.date === d && y.status !== 'skipped' && y.id !== m.id);
        const keyAt = d => runs().some(y => y.date === d && y.status !== 'skipped' && y.kind === 'key' && (isQual(y) || y.wid === 'long'));
        let slot = null;
        for (let j = 1; j <= 6 && !slot && k === 0; j++) { const d = addDays(t, j);
          if (d >= tri().race.date || busy(d) || keyAt(addDays(d, -1)) || keyAt(addDays(d, 1))) continue;
          if ((S.profile.absences || []).some(a => d >= a.from && d <= a.to)) continue;
          slot = d; }
        touch(m); m.recased = true;
        if (slot) { set(m, 'date', slot); set(m, 'status', 'planned'); m.wasMissed = true; txt.push(`« ${triWorkout(m).name} » manquée : recasée le ${fmtShort(slot)}`); }
        else { set(m, 'status', 'skipped'); txt.push(`« ${triWorkout(m).name} » manquée : pas de créneau propre, on passe à la suite`); }
        if (!reasons.includes('missed')) reasons.push('missed');
      }
    }
    // 4 · trop rapide 3 fois de suite (analyse de course)
    const ev = runs().filter(x => isQual(x) && x.eval?.verdict && x.date < t).sort((a, b) => a.date.localeCompare(b.date)).slice(-3);
    if (!pain && ev.length === 3 && ev.every(x => x.eval.verdict === 'fast') && !ev.some(x => x.adapted?.fastUsed)) {
      reasons.push('fast'); ev.forEach(x => mark(x, 'fastUsed'));
      for (const x of runs().filter(y => y.date > t && y.status === 'planned')) set(x, 'vd', Math.round(((x.vd ?? runVdot()) + 0.5)*10)/10);
      txt.push('3 séances de qualité plus rapides que prévu : allures relevées (VDOT +0,5)'); }
    // 5 · absences
    // la sortie longue et la qualité d'abord ; les footings ne sont pas rattrapés
    const prio = x => x.wid === 'long' ? 0 : isQual(x) ? 1 : 2;
    for (const a of S.profile.absences || []) for (const x of runs().filter(y => y.date >= a.from && y.date <= a.to && y.date > t && y.status === 'planned' && !y.swap).sort((p, q) => prio(p) - prio(q) || p.date.localeCompare(q.date))) {
      let slot = null;
      if (prio(x) < 2) for (let k = 1; k <= 4 && !slot; k++) { const d = addDays(a.to, k); if (d >= tri().race.date) break; if (!runs().some(y => y.date === d && y.status !== 'skipped')) slot = d; }
      if (slot) { set(x, 'date', slot); txt.push(`absence : « ${triWorkout(x).name} » déplacée au ${fmtShort(slot)}`); } else { set(x, 'status', 'skipped'); txt.push(`absence : « ${triWorkout(x).name} » retirée`); }
      if (!reasons.includes('absence')) reasons.push('absence');
    }
    // 6 · plafond de hausse sur le réalisé
    const realKm = past.reduce((s, x) => s + doneKm(x), 0), planPast = runKmOf(past.filter(x => x.status !== 'skipped')), cap = capPct();
    const nextNow = runs().filter(x => x.date > t && x.date <= addDays(t, 7) && x.status === 'planned');
    const nextKm = runKmOf(nextNow), base = Math.max(realKm, 0.5*planPast);
    if (base > 0 && nextKm > base*(1 + cap/100) + 0.5) {
      const sc = nextNow.filter(x => (x.wid === 'easy' || x.wid === 'long') && !flag(x, 'cap')), skm = runKmOf(sc), q = nextKm - skm, f = skm > 0 ? Math.max(0.5, (base*(1 + cap/100) - q)/skm) : 1;
      if (f < 0.98) { for (const x of sc) { set(x, 'min', Math.max(x.wid === 'long' ? 30 : 20, Math.floor(x.min*f/5)*5)); mark(x, 'cap'); }
        reasons.push('cap'); txt.push(`volume ramené à +${cap} % de ta semaine réelle (${Math.round(realKm)} km)`); }
    }
    if (!changes.length) { save(); return null; }
    S.triPlan.sort((a, b) => a.date.localeCompare(b.date));
    const e = { id: uid(), date: t, reason, reasons, text: txt.join(' · '), changes, snapshot: [...snap.values()], undone: false, capPct: cap, seen: false };
    log().push(e); S.runAdapt = log().slice(-26); save();
    return e;
  }
  function undo(id){
    const e = log().find(x => x.id === id); if (!e || e.undone) return false;
    for (const o of e.snapshot) { const i = S.triPlan.findIndex(x => x.id === o.id); if (i >= 0) S.triPlan[i] = JSON.parse(JSON.stringify(o)); }
    S.triPlan.sort((a, b) => a.date.localeCompare(b.date)); e.undone = true; save(); return true;
  }
  const last = () => log().filter(e => !e.undone).slice(-1)[0] || null;
  const RL = { pain:'douleur', hard:'séances très dures', form:'forme basse', missed:'séance manquée', fast:'allures dépassées', absence:'absence', cap:'plafond de volume' };
  const FL = { min:'durée', vd:'allures', wid:'séance', date:'date', status:'statut', strides:'lignes droites' };
  const fmtV = (c) => c.field === 'min' ? `${c.from} → ${c.to} min` : c.field === 'date' ? `${fmtShort(c.from)} → ${fmtShort(c.to)}` : c.field === 'vd' ? `VDOT ${String(c.from).replace('.', ',')} → ${String(c.to).replace('.', ',')}`
    : c.field === 'status' ? (c.to === 'skipped' ? 'retirée' : 'rétablie') : c.field === 'wid' ? `→ ${c.to === 'easy' ? 'footing' : c.to}` : `${c.from} → ${c.to}`;
  // bandeau d'accueil le jour du recalage (et tant qu'il n'a pas été vu)
  function bannerHTML(){
    const e = last(); if (!e || (e.seen && e.date !== todayISO())) return '';
    return `<div class="card radapt"><div class="row between" style="align-items:flex-start"><div><b>🔁 Semaine recalée</b><div class="small" style="margin-top:4px">${esc(e.text.charAt(0).toUpperCase() + e.text.slice(1))}.</div></div></div>
      <div class="row" style="margin-top:8px;gap:8px"><button class="btn sm" data-radapt="view:${e.id}">Voir</button><button class="btn sm ghost" data-radapt="undo:${e.id}">Annuler</button></div></div>`;
  }
  function detailHTML(e){
    const byId = {}; for (const c of e.changes) (byId[c.id] ||= []).push(c);
    return `<h2>Recalage du ${fmtDate(e.date)}</h2><p class="small muted">${esc(e.text)}.</p>
      ${Object.entries(byId).map(([id, cs]) => { const o = e.snapshot.find(x => x.id === id), x = S.triPlan.find(y => y.id === id) || o; let n = '—'; try { n = triWorkout(o).name; } catch (err) {}
        return `<div class="hist"><div style="flex:1"><b>${esc(n)}</b><div class="tiny muted">${fmtShort(o.date)} · ${cs.map(c => `${FL[c.field] || c.field} : ${fmtV(c)}`).join(' · ')}</div></div></div>`; }).join('')}
      <p class="tiny muted">Plafond appliqué : +${e.capPct} % par semaine (${({ deb:'débutant', inter:'intermédiaire', conf:'confirmé', expert:'expert' })[S.profile?.runLevel] || 'intermédiaire'}).</p>
      ${e.undone ? '<div class="note">Recalage annulé.</div>' : `<div class="row"><button class="btn" data-radapt="undo:${e.id}">Annuler ce recalage</button></div>`}`;
  }
  // historique (Profil)
  function historyHTML(){
    if (!runOn() || !log().length) return '';
    return `<div class="card"><h2>Recalages du plan course</h2>${log().slice().reverse().slice(0, 8).map(e => `<div class="hist" data-radapt="view:${e.id}" role="button" tabindex="0" style="cursor:pointer"><div style="flex:1"><b>${fmtDate(e.date)}</b>${e.undone ? ' <span class="chip tiny">annulé</span>' : ''}<div class="tiny muted">${esc(e.reasons.map(r => RL[r] || r).join(', '))} · ${e.changes.length} changement${e.changes.length > 1 ? 's' : ''}</div></div></div>`).join('')}</div>`;
  }
  // pastille sur une séance recalée
  const why = x => { const e = log().slice().reverse().find(e => !e.undone && e.changes.some(c => c.id === x.id)); return e ? e.reasons.map(r => RL[r] || r).join(', ') : null; };
  document.addEventListener('click', ev => { const b = ev.target.closest('[data-radapt]'); if (!b) return; const [a, id] = b.dataset.radapt.split(':'), e = log().find(x => x.id === id); if (!e) return;
    if (a === 'view') { e.seen = true; save(); openDlg(detailHTML(e)); }
    else if (a === 'undo') { if (undo(id)) { e.seen = true; save(); closeDlg(); render(); toast('Recalage annulé : la semaine est revenue comme avant'); } } });
  return { check, undo, last, capPct, bannerHTML, historyHTML, why, log, ready: true };
})();
