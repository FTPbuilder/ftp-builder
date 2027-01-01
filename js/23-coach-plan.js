"use strict";
// FTP Builder · Coach du plan (spec 006) : ce que le coach a le droit de changer dans le programme.
// L'IA ne touche jamais au plan : elle rend des contraintes (« pas dispo jeudi ») ou choisit une option. Ici, des règles calculent les
// changements valides (48 h entre deux séances dures, 2 séances par jour, veille de test ou de course, absences), l'utilisateur les voit, accepte, annule.
// Un changement : { k:'b'|'t', id, op:'move'|'skip'|'easier'|'harder'|'adj'|'short'|'soft', to, sig } ; journal : S.coachLog (instantané avant / après).
const CoachPlan = (() => {
  const log = () => (S.coachLog ||= []);
  const clone = o => JSON.parse(JSON.stringify(o));
  const live = (k, x) => !!x && x.status === 'planned' && !x.swap && x.sport !== 'race' && (k === 'b' || ['planned', 'missed'].includes(triStatus(x)));
  const sig = (k, x) => JSON.stringify([x.date, x.workoutId || x.wid, x.adj || 1, x.min ?? null, x.f ?? null, x.status]);
  const isTest = (k, x) => k === 'b' ? WORKOUTS[x.workoutId]?.type === 'test' : x.wid === 'test_vma';
  const nameOf = (k, x) => pInfo(k, x).name;
  const upcoming = (from, to) => [...S.plan.map(x => ['b', x]), ...(triOn() ? (S.triPlan || []).map(x => ['t', x]) : [])]
    .filter(([k, x]) => x.date >= from && x.date <= to && live(k, x) && (k === 'b' || triStatus(x) === 'planned')).sort((a, b) => a[1].date.localeCompare(b[1].date));

  // ce jour convient-il à cette séance ? '' si oui, sinon la raison
  function slotWhy(k, x, d, ban = () => false){
    const t = todayISO(), info = pInfo(k, x), race = triOn() ? tri().race?.date : null;
    if (d < t) return 'ce jour est passé';
    if (d > (k === 't' ? race || d : S.profile.endDate || d)) return 'après la fin du programme';
    if (ban(d) || (S.profile.absences || []).some(a => d >= a.from && d <= a.to)) return 'tu es absent ce jour-là';
    if (race && d === race) return 'jour de course';
    const L = dayLoad(d, x.id);
    if (L.length >= 2) return 'déjà deux séances ce jour-là';
    if (L.some(o => o.i.sport === info.sport)) return 'déjà une séance de ce sport ce jour-là';
    if (info.hard) {
      const near = [-1, 0, 1].flatMap(o => dayLoad(addDays(d, o), x.id)).find(o => o.i.hard); if (near) return `« ${near.i.name} » est à moins de 48 h`;
      if (race && diffDays(d, race) === 1) return 'veille de course';
    }
    return '';
  }
  // meilleur jour pour recaser : au plus près, de 3 jours avant à 4 jours après l'empêchement, sur un jour d'entraînement habituel si possible
  function findDay(k, x, ban, from = x.date, to = x.date){
    const t = todayISO(), c = [];
    for (let j = 1; j <= 4; j++) { c.push([addDays(to, j), j]); if (j <= 3) c.push([addDays(from, -j), j + 0.5]); }
    return c.filter(([d]) => d > t && !slotWhy(k, x, d, ban)).map(([d, s]) => [d, s + (k === 'b' && S.profile.days?.[dowMon(d)]?.avail === false ? 3 : 0) + (dayLoad(d, x.id).length ? 1 : 0)])
      .sort((a, b) => a[1] - b[1])[0]?.[0] || null;
  }
  // version plus courte : vélo = même famille plus courte, course = durée, natation = volume
  function shorter(k, x, maxMin){
    if (isTest(k, x)) return null;
    if (k === 'b') { const w = fitTo(x.workoutId, maxMin); return w && w !== x.workoutId && wDur(w) <= maxMin*60 ? w : wDur('rec_45') <= maxMin*60 && x.workoutId !== 'rec_45' ? 'rec_45' : null; }
    if (x.sport === 'swim') { for (let f = Math.round((x.f || 1)*20)/20 - 0.05; f >= 0.5; f = Math.round((f - 0.05)*100)/100) if (triEst({ ...x, f }).sec <= maxMin*60) return f; return null; }
    if (x.min > 0 && ['easy', 'long', 'brick'].includes(x.wid)) { const over = Math.max(0, triEst(x).sec/60 - x.min), m = Math.floor((maxMin - over)/5)*5; return m >= 20 && m < x.min ? m : null; }
    return null;
  }
  const op = (k, x, o, to = null) => ({ k, id: x.id, op: o, to, sig: sig(k, x) });
  const keep = x => { x.origin ||= { date: x.date, wid: x.wid, min: x.min ?? null, vd: x.vd ?? null }; };
  function mutate(c){
    const x = pItem(c.k, c.id); if (!x) return;
    if (c.op === 'move') { if (c.k === 't') keep(x); x.date = c.to; const s0 = c.k === 'b' ? S.profile.startDate : null; if (s0) x.week = Math.floor(diffDays(monday(s0), c.to)/7); }
    else if (c.op === 'skip') x.status = 'skipped';
    else if (c.op === 'adj') { if (c.to === 1) delete x.adj; else x.adj = c.to; }
    else if (c.op === 'easier' || c.op === 'harder' || (c.op === 'short' && c.k === 'b')) { x.origWorkoutId ||= x.workoutId; x.workoutId = c.to; delete x.adj; }
    else if (c.op === 'short') { keep(x); if (x.sport === 'swim') x.f = c.to; else x.min = c.to; }
    else if (c.op === 'soft') { keep(x); x.wid = c.to; if (x.sport === 'run') { x.min = 30; x.strides = false; } }
    (c.k === 'b' ? S.plan : S.triPlan).sort((a, b) => a.date.localeCompare(b.date));
  }
  // encore valable ? (le plan a pu bouger depuis la proposition) — '' si oui
  function why(c){
    const x = pItem(c.k, c.id); if (!live(c.k, x)) return 'cette séance n\'est plus au programme';
    if (sig(c.k, x) !== c.sig) return 'la séance a changé entre-temps';
    if (c.op === 'move') return slotWhy(c.k, x, c.to);
    if (c.op === 'harder') { const r = SessionCheck.rules(x, c.to); return r.verdict === 'ok' ? '' : r.reasons[0]; }
    return '';
  }
  // calcule sur une copie du plan : chaque changement tient compte des précédents, rien n'est appliqué
  function sandbox(fn){
    const P = S.plan, T = S.triPlan; S.plan = clone(P); if (T) S.triPlan = clone(T);
    try { return fn(); } finally { S.plan = P; if (T) S.triPlan = T; }
  }
  // libellé à calculer AVANT le changement
  function label(c){
    const x = pItem(c.k, c.id); if (!x) return ''; const i = pInfo(c.k, x), n = `« ${i.name} »`, d = fmtDate(x.date);
    const t = { move: () => `${n} : ${d} → ${fmtDate(c.to)}`, skip: () => `${n} du ${d} : retirée`, adj: () => `${n} du ${d} : cibles ${c.to > 1 ? '+' : '−'}${Math.round(Math.abs(c.to - 1)*100)} %`,
      easier: () => `${n} du ${d} → « ${WORKOUTS[c.to].name} », plus facile`, harder: () => `${n} du ${d} → « ${WORKOUTS[c.to].name} », un cran au-dessus`,
      short: () => c.k === 'b' ? `${n} du ${d} → « ${WORKOUTS[c.to].name} » (${fmtDur(wDur(c.to))})` : `${n} du ${d} : raccourcie à ${fmtDur(triEst({ ...x, ...(x.sport === 'swim' ? { f: c.to } : { min: c.to }) }).sec)}`,
      soft: () => `${n} du ${d} → ${x.sport === 'swim' ? 'nage technique' : 'footing facile'}` }[c.op]();
    return `${i.ic} ${t}`;
  }

  // contraintes lues par l'IA → changements proposés par les règles : { ops:[{…, label}], notes, absences }
  function resolve(L){
    const t = todayISO();
    return sandbox(() => {
      const ops = [], notes = [], absences = [], done = new Set();
      const put = c => { c.label = label(c); mutate(c); ops.push(c); done.add(c.k + c.id); };
      const order = { indispo: 0, duree_max: 1, deplacer: 2, douleur: 3, fatigue: 4 };
      const bans = L.filter(c => c.type === 'indispo'), banned = (k, x) => d => bans.some(b => d >= b.du && d <= b.au && (!b.sports?.length || b.sports.includes(pInfo(k, x).sport)));
      for (const c of [...L].sort((a, b) => order[a.type] - order[b.type])) {
        if (c.type === 'indispo') {
          const hit = upcoming(c.du, c.au).filter(([k, x]) => !c.sports?.length || c.sports.includes(pInfo(k, x).sport));
          const rank = ([k, x]) => isTest(k, x) ? 0 : pInfo(k, x).key && pInfo(k, x).hard ? 1 : pInfo(k, x).key ? 2 : 3;
          for (const [k, x] of hit.sort((a, b) => rank(a) - rank(b))) { const d = pInfo(k, x).key ? findDay(k, x, banned(k, x), c.du, c.au) : null; put(d ? op(k, x, 'move', d) : op(k, x, 'skip')); }
          if (!c.sports?.length) absences.push({ from: c.du, to: c.au });
          if (!hit.length) notes.push(`Aucune séance prévue ${c.du === c.au ? fmtDate(c.du) : `du ${fmtDate(c.du)} au ${fmtDate(c.au)}`} : rien à déplacer.`);
        } else if (c.type === 'duree_max') {
          const day = upcoming(c.du, c.du); let left = c.minutes, n = 0;
          for (const [k, x] of day.sort((a, b) => pInfo(b[0], b[1]).key - pInfo(a[0], a[1]).key)) {
            const min = pInfo(k, x).sec/60; if (min <= left + 2) { left -= min; continue; }
            // une séance dure garde son contenu si elle peut changer de jour ; sinon version courte, et en dernier recours on la retire
            const i = pInfo(k, x), s0 = left >= 20 ? shorter(k, x, left) : null, cut = k === 'b' && s0 === 'rec_45' && i.hard, d = (s0 == null || cut) && i.key ? findDay(k, x, banned(k, x)) : null, s = d ? null : s0;
            n++; put(s != null ? op(k, x, 'short', s) : d ? op(k, x, 'move', d) : op(k, x, 'skip')); left = s != null ? 0 : left; }
          if (!day.length) notes.push(`Aucune séance prévue ${fmtDate(c.du)}.`); else if (!n) notes.push(`Ce qui est prévu ${fmtDate(c.du)} tient déjà en ${c.minutes} min.`);
        } else if (c.type === 'deplacer') {
          const e = upcoming(t, addDays(t, 60)).find(([, x]) => x.id === c.seance); if (!e || done.has(e[0] + e[1].id)) continue; const [k, x] = e;
          if (x.date === c.du) { notes.push(`« ${nameOf(k, x)} » est déjà prévue ${fmtDate(c.du)}.`); continue; }
          const w = slotWhy(k, x, c.du, banned(k, x)); if (!w) { put(op(k, x, 'move', c.du)); continue; }
          const d = findDay(k, x, y => y === x.date || banned(k, x)(y), c.du, c.du);
          notes.push(`« ${nameOf(k, x)} » ne va pas ${fmtDate(c.du)} : ${w}.${d ? ` Le plus proche possible : ${fmtDate(d)}.` : ''}`); if (d) put(op(k, x, 'move', d));
        } else if (c.type === 'douleur') {
          const L2 = upcoming(t, addDays(t, 3)).filter(([k, x]) => c.sports.includes(pInfo(k, x).sport) && !done.has(k + x.id));
          for (const [k, x] of L2) put(op(k, x, 'skip'));
          notes.push(`${L2.length ? 'Repos 3 jours sur le sport qui fait mal.' : 'Rien de prévu dans les 3 jours sur le sport qui fait mal.'} Si la douleur dure ou augmente, vois un médecin ou un kiné avant de reprendre.`);
        } else if (c.type === 'fatigue') {
          const e = upcoming(t, addDays(t, 2)).find(([k, x]) => pInfo(k, x).hard && !done.has(k + x.id));
          if (!e) { notes.push('Pas de séance dure dans les 2 jours : garde l\'allure facile et dors.'); continue; }
          const [k, x] = e, d = c.niveau === 'forte' || isTest(k, x) ? findDay(k, x, y => diffDays(t, y) < 2 || banned(k, x)(y)) : null;
          if (d) put(op(k, x, 'move', d));
          else if (isTest(k, x)) notes.push('Un test se fait frais : si tu n\'as pas récupéré le jour même, reporte-le.');
          else if (c.niveau === 'forte') put(k === 'b' ? op(k, x, 'easier', 'end_60') : x.sport === 'swim' ? op(k, x, 'soft', 'tech') : op(k, x, 'soft', 'easy'));
          else if (k === 'b') put(op(k, x, 'adj', Math.round(sAdj(x)*0.95*100)/100));
          else notes.push(`Garde « ${nameOf(k, x)} », mais reste dans le bas des allures et coupe si les jambes ne répondent pas.`);
        }
      }
      return { ops, notes: notes.map(n => n.replace(/\.\.(?=\s|$)/g, '.')), absences };
    });
  }
  // options de la séance dure qui suit, selon le verdict de celle qui vient d'être faite : les règles donnent le sens, l'IA choisit
  function nextOptions(cause){
    const t = todayISO(), e = upcoming(addDays(t, 1), addDays(t, 10)).find(([k, x]) => k === 'b' && isHard(x.workoutId) && !isTest(k, x)), out = { next: null, ops: {} }; if (!e) return out;
    const [k, x] = e; out.next = x; if (sAdj(x) !== 1 || x.origWorkoutId) return out; // déjà ajustée : on n'empile pas
    if (['missed', 'hard', 'fatigue', 'cost'].includes(cause)) { out.ops.moins3 = op(k, x, 'adj', 0.97); const w = neighbor(x.workoutId, -1); if (w && cause !== 'cost') out.ops.plus_facile = op(k, x, 'easier', w); }
    if (cause === 'easy') out.ops.plus3 = op(k, x, 'adj', 1.03);
    for (const c of Object.values(out.ops)) c.label = label(c);
    return out;
  }
  // options de la semaine à venir pour le bilan : toutes vérifiées, l'IA en garde 3 au plus
  function weekOptions(w0, v){
    const t = todayISO(), a = addDays(w0, 7), b = addDays(w0, 13), out = [], from = a > t ? a : addDays(t, 1);
    const low = v === 'over' || [0, 1].every(j => { try { return (Health.score(addDays(t, -j))?.v ?? 100) < 45; } catch (e) { return false; } });
    const add = (c, type) => { if (!c || c.to === undefined || why(c)) return; c.label = label(c); c.type = type; c.oid = `o${out.length + 1}`; out.push(c); };
    for (const [k, x] of upcoming(from, b)) {
      if (isTest(k, x)) continue; const i = pInfo(k, x);
      if (!i.key) { add(op(k, x, 'skip'), 'retirer'); continue; }
      if (k === 'b' && i.hard && !x.origWorkoutId && sAdj(x) === 1) {
        const ez = neighbor(x.workoutId, -1), hd = neighbor(x.workoutId, 1);
        if (ez) add(op(k, x, 'easier', ez), 'alléger'); add(op(k, x, 'adj', 0.95), 'alléger');
        if (!low && v === 'ok') { add(op(k, x, 'adj', 1.03), 'durcir'); if (hd) add(op(k, x, 'harder', hd), 'durcir'); }
      }
      if (k === 't' && x.wid === 'long' && x.min >= 50) add(op(k, x, 'short', Math.round(x.min*0.8/5)*5), 'alléger');
      if (k === 't' && x.sport === 'swim' && x.wid === 'qual') add(op(k, x, 'soft', 'tech'), 'alléger');
      if (k === 't' && x.sport === 'run' && x.wid === 'qual' && !runOn()) add(op(k, x, 'soft', 'easy'), 'alléger');
    }
    // séances clés manquées : recasées si un jour convient (le plan course seul a déjà son recalage du lundi)
    if (v !== 'over' && !low) for (const [k, x] of [...S.plan.map(x => ['b', x]), ...(triOn() && !runOn() ? (S.triPlan || []).map(x => ['t', x]) : [])]) {
      if (x.date < w0 || x.date >= t || x.date > addDays(w0, 6) || !live(k, x) || !pInfo(k, x).key || !pInfo(k, x).hard) continue;
      for (let j = 0; j < 7; j++) { const d = addDays(from, j); if (d <= b && !slotWhy(k, x, d)) { add(op(k, x, 'move', d), 'recaser'); break; } }
    }
    return out.slice(0, 24);
  }

  function apply(ops, { src, text, absences = [] }){
    const e = { id: uid(), at: Date.now(), date: todayISO(), src, text, labels: [], snap: [], undone: false }; let bad = 0;
    for (const c of ops) { if (why(c)) { bad++; continue; } const x = pItem(c.k, c.id), l = label(c); e.snap.push({ k: c.k, x: clone(x) }); mutate(c); e.labels.push(l); }
    for (const a of absences) { const r = { id: uid(), ...a, label: 'dit au coach', moves: [], coach: e.id, n: e.labels.length }; (S.profile.absences ||= []).push(r); }
    if (!e.labels.length && !absences.length) return { ok: false, bad };
    S.coachLog = [...log(), e].slice(-20); save(); send(); return { ok: true, id: e.id, n: e.labels.length, bad };
  }
  // remet les séances touchées dans leur état d'avant (sauf celles faites depuis)
  function undo(id){
    const e = log().find(x => x.id === id); if (!e || e.undone) return false;
    for (const { k, x } of e.snap) { const L = k === 'b' ? S.plan : S.triPlan || [], i = L.findIndex(y => y.id === x.id); if (i < 0 || L[i].status === 'done' || L[i].swap || (k === 't' && triStatus(L[i]) === 'done')) continue; L[i] = clone(x); }
    S.plan.sort((a, b) => a.date.localeCompare(b.date)); S.triPlan?.sort((a, b) => a.date.localeCompare(b.date));
    S.profile.absences = (S.profile.absences || []).filter(a => a.coach !== id); e.undone = true; save(); send(); return true;
  }
  const send = () => { if (Cloud.icu?.connected) Promise.resolve(Cloud.pushPlan(false)).catch(() => {}); }; // montre et compteur suivent
  return { resolve, nextOptions, weekOptions, apply, undo, why, label, log, upcoming, slotWhy };
})();
