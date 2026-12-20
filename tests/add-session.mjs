// Ajouter une séance librement : bouton + de l accueil, vélo (bibliothèque + recherche), course et natation (séances du plan), date, régénération, suppression.
const pw = (await import('module')).createRequire(process.env.PW_REQUIRE || '/opt/npm-tools/node_modules/x.js')('playwright');
const assert = (c, m) => { if (!c) { console.error('ÉCHEC', m); process.exitCode = 1; } else console.log('ok', m); };
const b = await pw.chromium.launch(); const ctx = await b.newContext({ ...pw.devices['iPhone 13'] });
const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
await pg.clock.setFixedTime(new Date('2026-11-05T21:00:00+01:00'));
await pg.addInitScript(() => {
  if (localStorage.getItem('ftpb_state_v1')) return;
  const days = { 0:{avail:false,max:75}, 1:{avail:true,max:75}, 2:{avail:false,max:75}, 3:{avail:true,max:75}, 4:{avail:false,max:75}, 5:{avail:true,max:120}, 6:{avail:false,max:120} };
  localStorage.setItem('ftpb_state_v1', JSON.stringify({ version:1, updatedAt:Date.now(), profile:{ name:'A', sex:'M', age:28, weightKg:84, heightCm:181, ftp:260, hrMax:201, goalFtp:300, goalDate:'2027-03-05', endDate:'2027-03-15', minSessions:35, startDate:'2026-10-21', days, keyPerWeek:2, optionalPerWeek:0, holidays:true, testProtocol:'ramp', intensityAdj:1, ctl0:40 }, plan:[], activities:[], ftpHistory:[], settings:{ theme:'auto' } }));
  const W = (start_at, type, duration_min, distance_km) => ({ start_at, type, duration_min, distance_km, avg_hr:140, source:'Intervals.icu' });
  localStorage.setItem('ftpb_health_v1', JSON.stringify({ daily:[], sleep:[], token:null, workouts:[W('2026-10-27T06:04:55Z','Natation',45.5,2.625), W('2026-11-03T05:57:39Z','Natation',53.1,3.025), W('2026-10-21T10:14:32Z','Course à pied',39.3,8.29), W('2026-10-30T11:13:34Z','Course à pied',44.3,8.27)] }));
});
await pg.goto('file://' + new URL('../index.html', import.meta.url).pathname); await pg.waitForTimeout(300);
await pg.evaluate(() => { S.plan = generatePlan(S.profile); S.tri = { ...TRI_DEF(), enabled: true }; applyTri(S.tri); save(); render(); });
await pg.waitForTimeout(200);
// accueil : bouton +
assert(await pg.locator('.home .hplus').count() === 1, 'accueil : bouton + présent');
await pg.locator('.home').screenshot({ path: (process.env.SCRATCH || '.') + '/add-home.png' });
const wk0 = await pg.evaluate(() => weekCount());
await pg.tap('.home .hplus'); await pg.waitForSelector('#dlg[open] .as-sp');
const tabs = await pg.$$eval('.as-sp button', bs => bs.map(b => b.textContent.trim()));
assert(tabs.join() === '🚴 Vélo,🏃 Course,🏊 Natation', 'onglets Vélo / Course / Natation');
const nBike = await pg.locator('#asList .wl-row').count(); assert(nBike > 20, `vélo : bibliothèque complète (${nBike})`);
await pg.fill('#asQ', 'seuil'); await pg.waitForTimeout(100);
const f = await pg.$$eval('#asList .wl-row b', bs => bs.map(b => b.textContent));
assert(f.length > 0 && f.length < nBike && f.every(n => /seuil/i.test(n)), `recherche « seuil » : ${f.length} séances`);
await pg.screenshot({ path: (process.env.SCRATCH || '.') + '/add-bike.png' });
await pg.locator('#asList [data-aspick]').first().tap(); await pg.waitForTimeout(150);
const b1 = await pg.evaluate(() => S.plan.filter(s => s.added).map(s => ({ d: s.date, w: s.workoutId, k: s.kind })));
assert(b1.length === 1 && b1[0].d === '2026-11-05' && /thr|ou_/.test(b1[0].w), 'vélo ajouté aujourd\'hui ' + JSON.stringify(b1));
const wk1 = await pg.evaluate(() => weekCount());
assert(wk1.total === wk0.total + 1, `semaine : ${wk0.total} → ${wk1.total} séances prévues`);
// course, demain
await pg.tap('.home .hplus'); await pg.tap('[data-asp="run"]'); await pg.tap('[data-asd="2026-11-06"]'); await pg.waitForTimeout(100);
const runs = await pg.$$eval('#asList .wl-row b', bs => bs.map(b => b.textContent)); assert(runs.length >= 2, 'course : ' + runs.join(' | '));
await pg.screenshot({ path: (process.env.SCRATCH || '.') + '/add-run.png' });
await pg.locator('#asList [data-aspick]').first().tap(); await pg.waitForTimeout(150);
// natation
await pg.tap('.home .hplus'); await pg.tap('[data-asp="swim"]'); await pg.waitForTimeout(100);
const sw = await pg.$$eval('#asList .wl-row b', bs => bs.map(b => b.textContent)); assert(sw.length >= 1 && sw.every(n => /nat/i.test(n)), 'natation : ' + sw.join(' | '));
await pg.locator('#asList [data-aspick]').first().tap(); await pg.waitForTimeout(150);
const tr = await pg.evaluate(() => S.triPlan.filter(x => x.added).map(x => ({ d: x.date, s: x.sport, n: triWorkout(x).name })));
assert(tr.length === 2 && tr[0].d === '2026-11-05' && tr.some(x => x.s === 'run' && x.d === '2026-11-06'), 'course demain + nat aujourd\'hui ' + JSON.stringify(tr));
// régénération du plan : les séances ajoutées restent
await pg.evaluate(() => { applyTri(S.tri); render(); });
const kept = await pg.evaluate(() => [S.plan.filter(s => s.added).length, S.triPlan.filter(x => x.added).length]);
assert(kept.join() === '1,2', 'séances ajoutées gardées après régénération ' + kept);
// suppression depuis le détail
const id = await pg.evaluate(() => S.triPlan.find(x => x.added && x.sport === 'swim').id);
await pg.evaluate(id => triDlg(id), id); await pg.tap('[data-trdel]'); await pg.waitForTimeout(100);
assert(await pg.evaluate(() => S.triPlan.filter(x => x.added).length) === 1, 'séance nat ajoutée supprimée');
// calendrier : « + Ajouter une séance » ouvre le même écran
await pg.tap('button[data-tab="cal"]'); await pg.waitForTimeout(150); await pg.locator('[data-add]').first().tap();
assert(await pg.locator('#dlg[open] .as-sp').count() === 1, 'calendrier : même écran d\'ajout');
console.log('errs', errs); if (errs.length) process.exitCode = 1; await b.close();
