// Coach IA : résumé de séance envoyé à l'IA, bouton « Proposer avec l'IA » dans la recomposition (IA simulée),
// vitesse critique sur les blocs de travail recomposés et son usage dans la prédiction (seuil course, CSS).
const pw = (await import('module')).createRequire(process.env.PW_REQUIRE || '/opt/npm-tools/node_modules/x.js')('playwright');
const b = await pw.chromium.launch(); const ctx = await b.newContext({ ...pw.devices['iPhone 13'] });
const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
await pg.clock.setFixedTime(new Date('2026-11-29T20:00:00+01:00'));
await pg.addInitScript(() => {
  const days = {0:{avail:false,max:75},1:{avail:true,max:75},2:{avail:false,max:75},3:{avail:true,max:75},4:{avail:false,max:75},5:{avail:true,max:120},6:{avail:false,max:120}};
  const ts = s => Math.floor(Date.parse(s)/1000);
  // recompositions déjà enregistrées : 400 m en 75 s et 1000 m en 217 s (course), 200 en 3'10 et 400 en 6'40 (nat), + un vieux bloc hors fenêtre
  const R = (sport, date, sum) => ({ sport, date, ts: ts(date + 'T12:00:00+01:00'), text: 'x', planned: 0, measured: 0, rows: [], sum, at: 1 });
  const recomp = {
    'w:a': R('run', '2026-11-10', [{ k:'r1', d:400, int:'rapide', tags:[], pace:187.5 }, { k:'r1', d:400, int:'rapide', tags:[], pace:192 }, { k:'r0', d:2000, int:'calme', tags:[], pace:330 }]),
    'w:b': R('run', '2026-11-18', [{ k:'r2', d:1000, int:'rapide', tags:[], pace:217 }]),
    'w:c': R('run', '2026-08-01', [{ k:'r3', d:3000, int:'rapide', tags:[], pace:200 }]),
    'w:d': R('swim', '2026-11-17', [{ k:'s1', d:200, int:'rapide', tags:[], pace:95 }, { k:'s2', d:400, int:'rapide', tags:[], pace:100 }, { k:'s3', d:50, int:'max', tags:[], pace:70 }]),
  };
  localStorage.setItem('ftpb_state_v1', JSON.stringify({ version:2, updatedAt:Date.now(), profile:{ name:'Arnaud', sex:'M', age:36, weightKg:83, heightCm:181, ftp:270, hrMax:195, goalFtp:300, goalDate:'2027-03-05', endDate:'2027-03-15', minSessions:35, startDate:'2026-10-21', days, keyPerWeek:2, optionalPerWeek:0, testProtocol:'ramp', intensityAdj:1, ctl0:40 },
    plan:[], activities:[], ftpHistory:[{ date:'2026-10-20', ftp:270, source:'initial' }], settings:{ theme:'auto', tourSeen:true }, recomp }));
  localStorage.setItem('ftpb_health_v1', JSON.stringify({ daily:[], sleep:[], workouts:[{ start_at:'2026-11-24T07:04:00+01:00', type:'Natation', duration_min:20, distance_km:1, source:'Intervals.icu' }], token:null }));
});
await pg.goto(new URL('../index.html', import.meta.url).href); await pg.waitForTimeout(400);
let ok = true; const assert = (c, m) => { if (!c) { ok = false; console.error('ÉCHEC', m); } else console.log('ok', m); };

// vitesse critique
const cs = await pg.evaluate(() => ({ run: CoachAI.critSpeed('run'), swim: CoachAI.critSpeed('swim'), g: triGuess() }));
assert(cs.run && Math.abs(cs.run.cs - 600/142) < 0.01 && cs.run.n === 2, 'course : CS = (1000 − 400) / (217 − 75) s, blocs calmes et blocs de plus de 8 semaines exclus');
assert(Math.round(cs.run.pace) === 237 && cs.g.runThr === 237 && cs.g.thrSrc === 'cs', 'seuil course = 1000/CS ≈ 3\'57 /km, utilisé par la prédiction');
assert(cs.swim && Math.abs(cs.swim.cs - 200/210) < 0.01 && cs.g.cssSrc === 'cs', 'nat : CSS = (400 − 200) / (400 − 190) s (sprint de 50 m exclu)');
assert(Math.round(cs.swim.pace) === 105 && cs.g.css === 105, 'CSS ≈ 1\'45 /100 m');
const one = await pg.evaluate(() => { const keep = S.recomp; S.recomp = { a: keep['w:b'] }; const r = CoachAI.critSpeed('run'); S.recomp = keep; return r; });
assert(one === null, 'un seul bloc : pas de vitesse critique (repli sur l\'ancienne estimation)');

// résumé envoyé à l'IA + bouton (IA simulée)
const ref = await pg.evaluate(() => sportSessions().find(x => x.sport === 'swim').ref);
const sent = await pg.evaluate(ref => {
  // flux : 400 souple, arrêt 20 s, 4 × 100 rapides avec 15 s d'arrêt, 200 calme
  const t = [0], d = [0], hr = [110]; let T = 0, D = 0;
  const swim = (m, v, h) => { let left = m; while (left > 0) { const s = Math.min(left, v*3); D += s; left -= s; T += 3; t.push(T); d.push(+D.toFixed(1)); hr.push(h); } };
  const stop = sec => { for (let k = 0; k < sec/3; k++) { T += 3; t.push(T); d.push(+D.toFixed(1)); hr.push(120); } };
  swim(400, 0.8, 125); stop(21); for (let i = 0; i < 4; i++) { swim(100, 1.3, 155); stop(15); } swim(200, 0.75, 120);
  _lapsCache[ref] = { v: 2, intervals: [], s: { t, d, hr } };
  const x = sportSessions().find(y => y.ref === ref);
  window._sent = null;
  CoachAI.check = async () => true;
  CoachAI.propose = async (xx, laps) => { window._sent = CoachAI.summary(xx.sport, laps, xx); return { text: "400 échauffement\n4x100 rapide 15'' récup\n200 calme", note: '4 × 100 rapides repérés' }; };
  return CoachAI.summary('swim', _lapsCache[ref], x);
}, ref);
console.log(sent);
assert(/39\d m · 8'\d\d · 2'0\d\/100m/.test(sent) && (sent.match(/100 m · 1'1\d · 1'1\d\/100m · FC 15\d\/155 · arrêt/g) || []).length >= 3, 'résumé : segments entre arrêts avec temps, allure, FC et arrêt');
assert(!/Arnaud|lat|lon/i.test(sent), 'résumé anonyme (ni prénom ni GPS)');
await pg.evaluate(ref => recompDlg(ref), ref); await pg.waitForSelector('#rcAI', { timeout: 3000 });
await pg.click('#rcAI'); await pg.waitForTimeout(300);
assert((await pg.inputValue('#rcText')).startsWith('400 échauffement'), 'bouton IA : texte proposé dans la zone de saisie');
const outTxt = await pg.locator('#rcOut').innerText();
assert(/Proposition de l'IA/.test(outTxt) && /3 blocs|6 blocs/.test(outTxt) && /Enregistrer/.test(outTxt), 'recomposition analysée et prête à enregistrer après vérification');
assert(!errs.length, 'aucune erreur JS ' + errs.join(' | '));
await b.close(); process.exit(ok ? 0 : 1);
