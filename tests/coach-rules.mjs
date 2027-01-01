// Spec 006 : règles du coach sur un vrai plan triathlon et un vrai plan course, contraintes tirées au sort —
// jamais deux séances dures à moins de 48 h créées, 2 séances par jour au plus, rien pendant l'indisponibilité ni après la course, annulation à l'identique
const pw = (await import('module')).createRequire(process.env.PW_REQUIRE || '/opt/npm-tools/node_modules/x.js')('playwright');
let ok = true; const assert = (c, m) => { if (!c) { ok = false; console.error('ÉCHEC', m); } else console.log('ok', m); };
const b = await pw.chromium.launch(); const pg = await (await b.newContext()).newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message)); await pg.route('**/*supabase*', r => r.abort());
await pg.clock.setFixedTime(new Date('2027-01-04T09:00:00+01:00')); await pg.goto(new URL('../index.html', import.meta.url).href); await pg.waitForTimeout(400);
for (const mode of ['tri', 'run']) {
  const r = await pg.evaluate(mode => {
    let seed = 7; const rnd = n => { seed = (seed*1103515245 + 12345) % 2147483648; return seed % n; };
    const days = {}; for (let i = 0; i < 7; i++) days[i] = { avail: true, max: 120 };
    S.profile = { ...defaultProfile(), name:'A', sex:'M', age:36, weightKg:80, ftp:270, hrMax:190, startDate:'2026-11-02', endDate:'2027-05-20', goalDate:'2027-05-10', days, sport:mode, runLevel:'inter', runVolumeKm:30 };
    Object.assign(S.settings, { tourSeen: true, onbStep: null });
    if (mode === 'tri') { S.plan = generatePlan(S.profile); S.tri = { ...TRI_DEF(), enabled:true }; S.tri.race = { ...S.tri.race, date:'2027-05-16' }; S.triPlan = generateTri(S.profile, S.tri); }
    else { S.plan = []; S.tri = { ...RUN_DEF(), enabled:true, dist:21, start:'2026-12-28', runDays:[1, 3, 5, 6], runPerWeek:4, vma:15, race:{ name:'Semi', date:'2027-03-21', run:21.1, runDp:0, swim:0, bike:0, bikeDp:0 } }; S.triPlan = generateRun(S.tri, '2026-12-28'); }
    const items = () => [...S.plan.map(x => ['b', x]), ...S.triPlan.map(x => ['t', x])].filter(([, x]) => x.status !== 'skipped' && x.sport !== 'race');
    const pairs = () => { const H = items().filter(([k, x]) => pInfo(k, x).hard).map(([k, x]) => [x.id, x.date]), s = new Set(); for (const [i, d] of H) for (const [j, e] of H) if (i < j && Math.abs(diffDays(d, e)) < 2) s.add(i + j); return s; };
    const nDay = d => items().filter(([, x]) => x.date === d).length;
    const bad = [], stats = {}; let changed = 0;
    for (let n = 0; n < 150; n++) {
      const d = addDays('2027-01-04', rnd(40)), up = CoachPlan.upcoming('2027-01-04', '2027-02-20'), e = up[rnd(up.length)];
      const c = [{ type:'indispo', du:d, au:addDays(d, rnd(6)), sports: rnd(4) ? [] : ['swim'] }, { type:'duree_max', du:d, minutes: 20 + rnd(60) }, { type:'deplacer', seance:e[1].id, du:d }, { type:'fatigue', niveau: rnd(2) ? 'forte' : 'legere' }, { type:'douleur', sports:['run'] }][n % 5];
      const P = JSON.stringify([S.plan, S.triPlan, S.profile.absences || []]), h0 = pairs(), R = CoachPlan.resolve([c]);
      if (JSON.stringify([S.plan, S.triPlan, S.profile.absences || []]) !== P) bad.push('plan touché avant accord ' + JSON.stringify(c));
      const o = CoachPlan.apply(R.ops, { src:'say', text:'', absences: R.absences }); if (!R.ops.length && !R.absences.length) continue; changed++;
      if (!o.ok || o.bad) bad.push('non appliqué ' + JSON.stringify([c, o, R.ops]));
      for (const p of pairs()) if (!h0.has(p)) bad.push('48 h ' + JSON.stringify([c, R.ops.map(x => x.label)]));
      for (const q of R.ops) { stats[q.op] = (stats[q.op] || 0) + 1; if (/undefined|NaN|null/.test(q.label)) bad.push('libellé ' + q.label); if (q.op === 'move' && (nDay(q.to) > 2 || q.to >= S.tri.race.date || q.to < '2027-01-04')) bad.push('jour ' + q.to); }
      if (c.type === 'indispo' && items().some(([k, x]) => x.date >= c.du && x.date <= c.au && (!c.sports.length || c.sports.includes(pInfo(k, x).sport)))) bad.push('séance pendant l\'absence ' + JSON.stringify(c));
      if (c.type === 'duree_max') { const m = items().filter(([, x]) => x.date === c.du).reduce((a, [k, x]) => a + pInfo(k, x).sec/60, 0); if (m > c.minutes + 3) bad.push(`durée ${m} > ${c.minutes} ` + JSON.stringify(R.ops)); }
      if (o.id) CoachPlan.undo(o.id); if (JSON.stringify([S.plan, S.triPlan, S.profile.absences || []]) !== P) { bad.push('annulation incomplète ' + JSON.stringify(R.ops)); [S.plan, S.triPlan, S.profile.absences] = JSON.parse(P); }
    }
    const W = CoachPlan.weekOptions('2026-12-28', 'ok'), w = (() => { S.coachWeek = {}; return JSON.stringify(Coach.weekCtx('2026-12-28').ctx).length; })();
    return { bad: bad.slice(0, 6), n: bad.length, stats, changed, W: W.map(c => c.label), w };
  }, mode);
  console.log(mode, JSON.stringify(r.stats), r.changed, 'messages avec effet ·', r.W.length, 'options de semaine, ex.', r.W.slice(0, 3), r.w, 'car.');
  assert(!r.n && r.changed > 30, `${mode} : ${r.n} règle(s) enfreinte(s) ${r.bad.join('\n  ')}`); assert(r.w < 14000 && r.W.every(l => !/undefined|NaN|null/.test(l)), `${mode} : bilan sous la taille max, libellés propres`);
}
assert(!errs.length, 'aucune erreur JS ' + errs.join(' | ')); await b.close(); process.exit(ok ? 0 : 1);
