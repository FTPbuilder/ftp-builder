"use strict";
// FTP Builder · ajustement selon la forme du jour
/* ============ ajuster une séance selon la forme du jour ============ */
function adjustHTML(s, compact=false){
  if (s.status !== 'planned' || WORKOUTS[s.workoutId].type === 'test') return '';
  const easier = neighbor(s.workoutId, -1), harder = neighbor(s.workoutId, 1), k = sAdj(s);
  const chip = v => `<button type="button" class="${Math.abs(k - v) < 0.001 ? 'on' : ''}" data-sadj="${v}" data-sid="${s.id}">${v === 1 ? 'Prévu' : (v > 1 ? '+' : '−') + Math.round(Math.abs(v-1)*100) + ' %'}</button>`;
  return `<details class="adj" ${compact ? '' : 'open'} style="margin-top:12px"><summary class="small" style="cursor:pointer;color:var(--accent);font-weight:600">Ajuster : plus facile, plus dur, reporter</summary>
    <div class="row" style="margin-top:10px;gap:6px">
      ${easier ? `<button class="btn sm" data-sx="easier" data-sid="${s.id}" title="${esc(WORKOUTS[easier].name)}">⬇ Plus facile <span class="tiny muted">· ${esc(WORKOUTS[easier].name)}</span></button>` : ''}
      ${harder ? `<button class="btn sm" data-sx="harder" data-sid="${s.id}" title="${esc(WORKOUTS[harder].name)}">⬆ Plus dur <span class="tiny muted">· ${esc(WORKOUTS[harder].name)}</span></button>` : ''}
    </div>
    <div class="small muted" style="margin:10px 0 4px">Intensité de cette séance</div>
    <div class="seg">${[0.95, 0.97, 1, 1.03, 1.05].map(chip).join('')}</div>
    <div class="row" style="margin-top:10px;gap:6px">
      <button class="btn sm" data-wlib="${s.id}">📚 Choisir dans la bibliothèque</button>
      <button class="btn sm" data-sx="post" data-sid="${s.id}">Reporter</button>
      ${s.workoutId !== 'rec_45' ? `<button class="btn sm" data-wlib="${s.id}" data-wfam="rec">Remplacer par une récup</button>` : ''}
      ${s.date === todayISO() && !flatToday() ? `<button class="btn sm ghost" data-flat="${s.id}">🪫 Je me sens à plat</button>` : ''}
      ${s.origWorkoutId && s.origWorkoutId !== s.workoutId ? `<button class="btn sm ghost" data-sx="orig" data-sid="${s.id}">Revenir à « ${esc(WORKOUTS[s.origWorkoutId].name)} »</button>` : ''}
    </div></details><div style="height:12px"></div>`;
}
// suggestion du jour à partir de l'indice de forme et des ressentis récents
function formeHint(s){
  if (s.status !== 'planned' || !isHard(s.workoutId)) return '';
  const sc = (typeof Health !== 'undefined') ? Health.score() : null;
  const lastFeel = S.activities.filter(a => a.feel?.rpe).sort((a,b) => b.date.localeCompare(a.date))[0];
  let msg = '', btns = '';
  if (sc && sc.v < 40) { msg = `Énergie ${sc.v}/100 : ton corps n'a pas récupéré.`; btns = `<button class="btn sm" data-sx="post" data-sid="${s.id}">Reporter</button><button class="btn sm" data-sx="rec" data-sid="${s.id}">Récup à la place</button>`; }
  else if (sc && sc.v < 55) { msg = `Énergie ${sc.v}/100 : garde la séance mais lève un peu le pied.`; btns = `<button class="btn sm" data-sadj="0.95" data-sid="${s.id}">Cibles −5 %</button>${neighbor(s.workoutId,-1) ? `<button class="btn sm" data-sx="easier" data-sid="${s.id}">Version plus facile</button>` : ''}`; }
  else if (sc && sc.v >= 80 && (!lastFeel || lastFeel.feel.rpe <= 7)) { msg = `Énergie ${sc.v}/100 : tu es frais. Tu peux viser un cran au-dessus si les jambes répondent à l'échauffement.`; btns = `<button class="btn sm" data-sadj="1.03" data-sid="${s.id}">Cibles +3 %</button>${neighbor(s.workoutId,1) ? `<button class="btn sm" data-sx="harder" data-sid="${s.id}">Version plus dure</button>` : ''}`; }
  if (!msg) return '';
  return `<div class="note ${sc.v < 55 ? 'bad' : 'ok'}" style="margin:12px 0 0">${esc(msg)}<div class="row" style="margin-top:8px;gap:6px">${btns}</div></div>`;
}
function postpone(s, maxK = 3){
  for (let k = 1; k <= maxK; k++) {
    const d = addDays(s.date < todayISO() ? todayISO() : s.date, k);
    if (d > S.profile.endDate) break;
    if ((S.profile.absences || []).some(a => d >= a.from && d <= a.to)) continue;
    if (S.plan.some(x => x.id !== s.id && x.date === d && x.status === 'planned' && mandatory(x))) continue;
    if (hardConflict(s, d)) continue;
    for (const x of S.plan) if (x.date === d && x.status === 'planned' && !mandatory(x)) x.status = 'skipped'; // la sortie optionnelle cède sa place
    const from = s.date; s.date = d; s.week = Math.floor(diffDays(monday(S.profile.startDate), d)/7);
    S.plan.sort((a,b) => a.date.localeCompare(b.date));
    return { ok: true, from, to: d };
  }
  return { ok: false };
}
document.addEventListener('click', e => {
  const a = e.target.closest('[data-sx],[data-sadj]'); if (!a) return;
  const s = S.plan.find(x => x.id === a.dataset.sid); if (!s) return;
  const inDlg = !!a.closest('#dlg');
  if (a.dataset.sadj) { s.adj = +a.dataset.sadj; if (s.adj === 1) delete s.adj; toast(s.adj ? `Cibles ${s.adj > 1 ? '+' : '−'}${Math.round(Math.abs(s.adj-1)*100)} % pour cette séance` : 'Cibles prévues rétablies'); }
  else {
    const x = a.dataset.sx;
    if (x === 'easier' || x === 'harder' || x === 'rec') {
      const nw = x === 'rec' ? 'rec_45' : neighbor(s.workoutId, x === 'easier' ? -1 : 1); if (!nw) return;
      // contrôle de pertinence (spec 005) : veille de test, 48 h, semaine allégée, forme basse
      return SessionCheck.guard(s, nw, () => { replaceToast(replaceWorkout(s, nw)); save(); render(); if (inDlg) sessionDlg(s.id); });
    } else if (x === 'orig') { replaceWorkout(s, s.origWorkoutId); toast('Séance prévue rétablie'); }
    else if (x === 'post') { const r = postpone(s); if (!r.ok) { toast('Pas de créneau libre dans les 3 jours : choisis une date dans le détail de la séance'); if (!inDlg) sessionDlg(s.id); return; } toast(`Séance reportée au ${fmtDate(r.to)}`); }
  }
  save(); render(); if (inDlg) sessionDlg(s.id);
});

/* ============ bibliothèque de séances (spec 004) ============
   Ouverte depuis « Ajuster » (📚 Choisir dans la bibliothèque / Remplacer par une récup) et depuis le conseil du jour.
   Séances rangées par famille (type), watts calculés sur la FTP. Choisir remplace la séance du jour ; une séance clé
   remplacée par une séance facile est recasée au prochain jour compatible (≤ 7 jours), annulable par « Revenir à… ». */
const WLIB_FAM = [['rec','Récup'], ['end','Endurance'], ['tempo','Tempo'], ['ss','Sweet spot'], ['force','Force'], ['thr','Seuil'], ['vo2','VO2max'], ['test','Tests']];
const flatToday = () => S.settings?.flatDay === todayISO();
function famList(t){ const L = LADDER[t] || ALT[t] || []; return Object.keys(WORKOUTS).filter(w => WORKOUTS[w].type === t).sort((a, b) => (L.indexOf(a) + 1 || 99) - (L.indexOf(b) + 1 || 99) || wTSS(a) - wTSS(b)); }
function wlibDlg(sid, fam = 'all'){
  const s = S.plan.find(x => x.id === sid); if (!s) return;
  const chip = (k, l) => `<button type="button" class="${fam === k ? 'on' : ''}" data-wlib="${sid}" data-wfam="${k}">${l}</button>`;
  const row = w => { const ms = mainStep(w) || flat(WORKOUTS[w].steps).reduce((a, b) => b.d > a.d ? b : a), cur = w === s.workoutId, g = cur ? null : SessionCheck.rules(s, w);
    return `<div class="wl-row"><div class="wl-prof">${profileBars(w)}</div><div class="wl-m"><b>${esc(WORKOUTS[w].name)}</b><span class="tiny muted">${fmtDur(wDur(w))} · TSS ${wTSS(w)}${ms ? ` · ${watts(ms.p)} W` : ''}</span>${g && g.verdict !== 'ok' ? `<span class="tiny wl-warn ${g.verdict}">${g.verdict === 'block' ? '⛔' : '⚠️'} ${esc(g.tags.join(' · '))}</span>` : ''}</div>
      ${cur ? '<span class="tiny muted">Prévue</span>' : `<button class="btn sm" data-wpick="${w}" data-sid="${sid}">Choisir</button>`}</div>`; };
  const fams = WLIB_FAM.filter(([t]) => (fam === 'all' || fam === t) && famList(t).length);
  openDlg(`<h2 style="margin:0 0 4px">Bibliothèque de séances</h2><p class="muted small" style="margin:0 0 10px">Remplace « ${esc(WORKOUTS[s.workoutId].name)} » · ${fmtDate(s.date)}</p>
    <div class="seg wl-chips">${chip('all', 'Toutes')}${WLIB_FAM.map(([t, l]) => chip(t, l)).join('')}</div>
    ${fams.map(([t, l]) => `<div class="wl-sec"><span>${l}</span><span>${famList(t).length}</span></div>${famList(t).map(row).join('')}`).join('')}`);
}
// remplace la séance du plan ; garde l'originale (origWorkoutId) et recase la séance clé si on passe à une séance facile
function replaceWorkout(s, w){
  if (!w || !WORKOUTS[w]) return {};
  const orig = s.origWorkoutId || s.workoutId;
  const clone = () => S.plan.find(x => x.movedFrom === s.id && x.status === 'planned');
  const dropClone = () => { const c = clone(); if (c) S.plan = S.plan.filter(x => x !== c); };
  if (w === orig) { dropClone(); s.workoutId = orig; delete s.origWorkoutId; delete s.adj; return { w }; }
  s.origWorkoutId = orig; s.workoutId = w; delete s.adj;
  if (isHard(w) || !isHard(orig) || !mandatory(s) || s.status !== 'planned') { if (isHard(w)) dropClone(); return { w }; }
  if (clone()) return { w, moved: clone() };
  const c = { ...s, id: uid(), workoutId: orig, movedFrom: s.id, status: 'planned' }; delete c.origWorkoutId; delete c.adj; delete c.activityId; delete c.swap;
  const r = postpone(c, 7); if (!r.ok) return { w, lost: orig };
  S.plan.push(c); S.plan.sort((a, b) => a.date.localeCompare(b.date));
  return { w, moved: c };
}
function replaceToast(r){
  if (!r.w) return;
  toast(`Séance remplacée : ${WORKOUTS[r.w].name}${r.moved ? ` · « ${WORKOUTS[r.moved.workoutId].name} » recasée ${fmtDate(r.moved.date)}` : r.lost ? ` · pas de créneau sous 7 jours pour « ${WORKOUTS[r.lost].name} »` : ''}`);
}
document.addEventListener('click', e => {
  const l = e.target.closest('[data-wlib]'), p = e.target.closest('[data-wpick]'), f = e.target.closest('[data-flat]');
  if (l) { e.stopPropagation(); wlibDlg(l.dataset.wlib, l.dataset.wfam || 'all'); return; }
  if (p) {
    e.stopPropagation(); const s = S.plan.find(x => x.id === p.dataset.sid); if (!s) return;
    const fromLib = !!p.closest('.wl-row'), inDlg = fromLib || !!p.closest('#dlg'), w = p.dataset.wpick;
    SessionCheck.guard(s, w, () => { replaceToast(replaceWorkout(s, w)); save(); render(); if (inDlg) sessionDlg(s.id); });
    return;
  }
  if (f) { e.stopPropagation(); (S.settings ||= {}).flatDay = todayISO(); save(); render(); if (f.closest('#dlg')) sessionDlg(f.dataset.flat); toast('Compris : conseil du jour mis à jour'); }
});
