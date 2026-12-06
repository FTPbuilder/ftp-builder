// Sport privilégié (spec 003, US1) : le questionnaire s'aiguille selon le sport choisi.
// Course à pied et natation : aucune question vélo, pas de plan vélo ; triathlon : étape « Tes allures » ; vélo : inchangé ;
// « je ne sais pas » → test VMA programmé ; changement de sport depuis Profil sans perdre l'historique ; app utilisable sans plan vélo.
const pw = (await import('module')).createRequire(process.env.PW_REQUIRE || '/opt/npm-tools/node_modules/x.js')('playwright');
let ok = true; const assert = (c, m) => { if (!c) { ok = false; console.error('ÉCHEC', m); } else console.log('ok', m); };
const b = await pw.chromium.launch();
const NOW = '2026-12-07T08:30:00+01:00';
async function page(state){
  const ctx = await b.newContext({ ...pw.devices['iPhone 13'] }); const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.clock.setFixedTime(new Date(NOW));
  await pg.route('**/*supabase*', r => r.abort()); // hors ligne : pas de compte, le questionnaire s'affiche directement (file://)
  if (state) await pg.addInitScript(s => { if (!localStorage.getItem('ftpb_state_v1')) localStorage.setItem('ftpb_state_v1', s); }, JSON.stringify(state));
  await pg.goto(new URL('../index.html', import.meta.url).href); await pg.waitForTimeout(400);
  return { pg, errs, ctx };
}
const seg = (pg, k, v) => pg.click(`.seg[data-k="${k}"] button[data-v="${v}"]`);
const next = async pg => { await pg.click('#wzNext'); await pg.waitForTimeout(60); };
const toi = async (pg, sport) => { await next(pg); // intro → toi
  await pg.fill('[name=birthDate]', '1990-04-12'); await pg.fill('[name=weightKg]', '72'); await seg(pg, 'sport', sport); await next(pg); };
const BIKE_FIELDS = '[name=ftp], .seg[data-k=ftpKnown], .seg[data-k=trainer], .seg[data-k=pm], [name=goalFtp], [name=goalKmh]';
const kicker = pg => pg.textContent('.tr-kick');

// 1 · Trail / Running : VMA 15, 25 km/sem, trail 30 km 1 500 m D+
{ const { pg, errs, ctx } = await page();
  await toi(pg, 'run');
  let bikeSeen = await pg.locator(BIKE_FIELDS).count();
  assert(/Ta course à pied/.test(await pg.textContent('.tr-body h1')) && /Étape 2 sur 4/.test(await kicker(pg)), `run : étape « Ta course à pied », 4 étapes (${await kicker(pg)})`);
  await seg(pg, 'runLevel', 'inter'); await seg(pg, 'runBase', 'vma'); await pg.fill('[name=vma]', '15'); await pg.fill('[name=runVolumeKm]', '25'); await seg(pg, 'terrain', 'trail');
  await next(pg); bikeSeen += await pg.locator(BIKE_FIELDS).count();
  assert(/Ta semaine/.test(await pg.textContent('.tr-body h1')) && !(await pg.locator('.seg[data-k=keyPerWeek]').count()), 'run : semaine sans réglages vélo');
  for (const d of [2, 4]) await pg.click(`.day[data-day="${d}"] button`); // mar, jeu + lun, mer, ven par défaut → 5 jours ; on décoche ven
  await pg.click('.day[data-day="5"] button');
  await next(pg); bikeSeen += await pg.locator(BIKE_FIELDS).count();
  assert(await pg.locator('.seg[data-k=kind] button[data-v=trail].on').count() === 1, 'run + terrain trail : type de course « Trail » présélectionné');
  assert(!(await pg.locator('.seg[data-k=kind] button[data-v=tri]').count()), 'run : pas de triathlon proposé');
  await pg.fill('[name=rname]', 'Éco Trail'); await pg.fill('[name=rkm]', '30'); await pg.fill('[name=rdp]', '1500'); await pg.fill('[name=rdate]', '2027-03-21');
  await next(pg); await pg.waitForTimeout(300);
  assert(bikeSeen === 0, `run : aucune question vélo (${bikeSeen})`);
  const v = await pg.evaluate(() => ({ sport: S.profile.sport, lvl: S.profile.runLevel, vol: S.profile.runVolumeKm, plan: S.plan.length, mode: S.tri?.mode, trail: S.tri?.trail, dist: S.tri?.dist, km: S.tri?.race.run, dp: S.tri?.race.runDp,
    vma: S.tri?.vma, days: S.tri?.runDays, n: S.triPlan.filter(x => x.sport === 'run').length, race: S.triPlan.find(x => x.sport === 'race')?.date, raceName: triWorkout(S.triPlan.find(x => x.sport === 'race')).name,
    thr: rnPace('t'), longDp: Math.max(...S.triPlan.filter(x => x.wid === 'long').map(x => x.dp || 0)), draft: localStorage.getItem('ftpb_onb_draft') }));
  assert(v.sport === 'run' && v.lvl === 'inter' && v.vol === 25, `profil : sport run, niveau, volume (${v.sport}, ${v.lvl}, ${v.vol})`);
  assert(v.plan === 0, `pas de plan vélo (${v.plan} séances)`);
  assert(v.mode === 'run' && v.trail === true && v.dist === 42 && v.km === 30 && v.dp === 1500 && v.vma === 15, `plan trail 30 km 1 500 m D+ depuis la VMA (${v.mode}, ${v.dist}, ${v.km}, ${v.dp}, ${v.vma})`);
  assert(JSON.stringify(v.days) === '[1,2,3,4]' && v.n >= 40 && v.race === '2027-03-21', `séances course sur les jours cochés (${v.days}, ${v.n} séances, course le ${v.race})`);
  assert(/Éco Trail/.test(v.raceName) && v.thr > 240 && v.thr < 290 && v.longDp >= 200, `jour J, allure seuil ${Math.round(v.thr)} s/km (VMA 15), sorties longues avec D+ (${v.longDp} m)`);
  assert(!v.draft, 'brouillon effacé');
  // l'app tourne sans plan vélo : chaque onglet s'affiche, aucune carte FTP
  await pg.evaluate(() => { S.settings.onbStep = null; save(); render(); });
  for (const tab of ['today', 'cal', 'prog', 'profile']) { await pg.evaluate(t => { TAB = t; render(); }, tab); await pg.waitForTimeout(150); }
  const txt = await pg.evaluate(() => { const o = []; for (const t of ['today', 'cal', 'prog', 'profile']) { TAB = t; render(); o.push(document.querySelector('#app').innerText); } TAB = 'today'; render(); return o.join('\n').replace(/FTP\s*·\s*BUILDER|FTP Builder/gi, ''); });
  assert(!/\bFTP\b/.test(txt), `aucune mention de FTP pour un coureur${/\bFTP\b/.test(txt) ? ' : « ' + txt.split('\n').filter(l => /\bFTP\b/.test(l)).slice(0, 4).join(' | ') + ' »' : ''}`);
  assert(!errs.length, `run : aucune erreur JS ${errs.join(' | ')}`); await ctx.close(); }

// 2 · Course à pied « je ne sais pas » : test VMA dans les 2 premières semaines, pas de course → entretien 10 km
{ const { pg, errs, ctx } = await page();
  await toi(pg, 'run'); await seg(pg, 'runLevel', 'deb'); await seg(pg, 'runBase', 'unk'); await pg.fill('[name=runVolumeKm]', '0'); await next(pg); await next(pg);
  await pg.click('[data-wz=norace]'); await pg.waitForTimeout(300);
  const v = await pg.evaluate(() => ({ g: S.tri?.levelGuess, vd: runVdot(), dist: S.tri?.dist, name: S.tri?.race.name, plan: S.plan.length, test: S.triPlan.filter(x => x.wid === 'test_vma').map(x => x.date) }));
  assert(v.g === true && Math.round(v.vd) === 32 && v.dist === 10 && /Entretien/.test(v.name) && v.plan === 0, `niveau estimé (VDOT ${v.vd?.toFixed(1)}), plan d'entretien 10 km (${v.name})`);
  assert(v.test.length === 1 && v.test[0] <= '2026-12-20', `test VMA programmé dans les 2 premières semaines (${v.test})`);
  assert(!errs.length, `run inconnu : aucune erreur JS ${errs.join(' | ')}`); await ctx.close(); }

// 3 · Chrono et VMA incohérents : l'app demande lequel garder
{ const { pg, errs, ctx } = await page();
  await toi(pg, 'run'); await seg(pg, 'runBase', 'chrono'); await seg(pg, 'refDist', '10');
  await pg.fill('[name=rref_min]', '40'); await pg.fill('[name=vma]', '12'); await pg.fill('[name=runVolumeKm]', '30'); await next(pg);
  assert(/ne collent pas/.test(await pg.textContent('#wzMsg')), 'chrono 10 km en 40 min et VMA 12 : incohérence signalée');
  await pg.fill('[name=runVolumeKm]', '30'); await seg(pg, 'runKeep', 'chrono'); await next(pg);
  assert(/Ta semaine/.test(await pg.textContent('.tr-body h1')), 'choix « le chrono » : on passe à la suite');
  assert(!errs.length, `incohérence : aucune erreur JS ${errs.join(' | ')}`); await ctx.close(); }

// 4 · Natation eau libre
{ const { pg, errs, ctx } = await page();
  await toi(pg, 'swim');
  let bikeSeen = await pg.locator(BIKE_FIELDS).count();
  assert(/Ta nage/.test(await pg.textContent('.tr-body h1')), 'natation : étape « Ta nage »');
  await pg.fill('[name=t400_min]', '7'); await pg.fill('[name=t400_s]', '20'); await seg(pg, 'openPerWeek', '1'); await seg(pg, 'wetsuit', '1');
  await next(pg); bikeSeen += await pg.locator(BIKE_FIELDS).count(); await next(pg); bikeSeen += await pg.locator(BIKE_FIELDS).count();
  assert(await pg.locator('.seg[data-k=kind]').count() === 0 && await pg.locator('[name=rswim]').count() === 1, 'natation : course « eau libre » directement, distance en mètres');
  await pg.fill('[name=rswim]', '3000'); await pg.fill('[name=rdate]', '2027-06-20'); await next(pg); await pg.waitForTimeout(300);
  const v = await pg.evaluate(() => ({ sport: S.profile.sport, acc: S.profile.swimAccess, plan: S.plan.length, mode: S.tri?.mode, css: S.tri?.css, swim: S.tri?.race.swim,
    n: S.triPlan.filter(x => x.sport === 'swim').length, other: S.triPlan.filter(x => !['swim', 'race'].includes(x.sport)).length, race: S.triPlan.find(x => x.sport === 'race')?.date,
    name: triWorkout(S.triPlan.find(x => x.sport === 'swim')).name }));
  assert(bikeSeen === 0 && v.sport === 'swim' && v.plan === 0 && v.mode === 'swim', `natation : aucune question vélo, pas de plan vélo (${bikeSeen}, ${v.plan})`);
  assert(v.css === 113 && v.swim === 3000 && v.acc.openPerWeek === 1 && v.acc.wetsuit === true, `CSS depuis le 400 m (${v.css} s/100 m), 3 km en eau libre`);
  assert(v.n >= 20 && v.other === 0 && v.race === '2027-06-20' && /Nat/.test(v.name), `plan natation seul (${v.n} séances, ${v.other} autres, course le ${v.race})`);
  await pg.evaluate(() => { S.settings.onbStep = null; save(); });
  for (const tab of ['today', 'cal', 'prog', 'profile']) { await pg.evaluate(t => { TAB = t; render(); }, tab); await pg.waitForTimeout(150); }
  assert(!errs.length, `natation : aucune erreur JS ${errs.join(' | ')}`); await ctx.close(); }

// 5 · Triathlon : étape « Tes allures »
{ const { pg, errs, ctx } = await page();
  await toi(pg, 'tri'); await pg.fill('[name=ftp]', '240'); await next(pg); await next(pg); await next(pg);
  assert(/Tes allures/.test(await pg.textContent('.tr-body h1')) && /Étape 5 sur 6/.test(await kicker(pg)), `tri : étape « Tes allures » (${await kicker(pg)})`);
  await pg.fill('[name=ref_min]', '42'); await pg.fill('[name=css_min]', '1'); await pg.fill('[name=css_s]', '45'); await next(pg);
  assert(await pg.locator('.seg[data-k=kind]').count() === 0 && await pg.locator('[name=css_min]').count() === 0, 'tri : course A sans redemander les allures');
  await pg.fill('[name=rdate]', '2027-06-05'); await next(pg); await pg.waitForTimeout(300);
  const v = await pg.evaluate(() => ({ sport: S.profile.sport, plan: S.plan.length, mode: S.tri?.mode, css: S.tri?.css, thr: S.tri?.runThr, sw: S.triPlan.filter(x => x.sport === 'swim').length }));
  assert(v.sport === 'tri' && v.plan > 20 && v.mode === 'tri' && v.css === 105 && v.thr > 230 && v.thr < 260 && v.sw > 10, `tri : plan vélo + tri, CSS ${v.css}, seuil ${v.thr} s/km`);
  assert(!errs.length, `tri : aucune erreur JS ${errs.join(' | ')}`); await ctx.close(); }

// 6 · Vélo : parcours inchangé (5 étapes, FTP demandée)
{ const { pg, errs, ctx } = await page();
  await toi(pg, 'bike');
  assert(/Ton vélo/.test(await pg.textContent('.tr-body h1')) && /Étape 2 sur 5/.test(await kicker(pg)), 'vélo : étape « Ton vélo », 5 étapes');
  await pg.fill('[name=ftp]', '250'); await next(pg); await next(pg); await next(pg); await pg.click('[data-wz=norace]'); await pg.waitForTimeout(300);
  const v = await pg.evaluate(() => ({ sport: S.profile.sport, plan: S.plan.length, tri: !!S.tri?.enabled }));
  assert(v.sport === 'bike' && v.plan >= 30 && !v.tri, `vélo : plan vélo seul (${v.plan} séances)`);
  assert(!errs.length, `vélo : aucune erreur JS ${errs.join(' | ')}`); await ctx.close(); }

// 7 · Profil › sport privilégié : coureur → vélo, seules les étapes vélo manquantes, historique course conservé
{ const { pg, errs, ctx } = await page();
  await toi(pg, 'run'); await seg(pg, 'runBase', 'vma'); await pg.fill('[name=vma]', '16'); await pg.fill('[name=runVolumeKm]', '30'); await next(pg); await next(pg); await pg.click('[data-wz=norace]'); await pg.waitForTimeout(300);
  await pg.evaluate(() => { S.settings.onbStep = null; S.triPlan[0].date = '2026-12-01'; S.triPlan[0].status = 'done'; save(); TAB = 'profile'; render(); });
  await pg.evaluate(() => SportSwitch.open('bike')); await pg.waitForTimeout(200);
  const st = await pg.evaluate(() => [...document.querySelectorAll('#dlg h1, #dlg h2')].map(x => x.textContent).join(' | '));
  assert(/Il manque 2 infos/.test(await pg.evaluate(() => document.querySelector('#dlg')?.innerText || '')) && await pg.locator('#dlg [name=ftp]').count() === 1, `vélo : il manque le vélo et l'objectif (${st})`);
  await pg.fill('#dlg [name=ftp]', '230'); await pg.click('#dlg [data-sw=next]'); await pg.waitForTimeout(100);
  assert(await pg.locator('#dlg [name=goalFtp]').count() === 1, 'puis l’objectif vélo');
  await pg.click('#dlg [data-sw=next]'); await pg.waitForTimeout(100);
  assert(/Régénérer mon plan/.test(await pg.evaluate(() => document.querySelector('#dlg').innerText)), 'confirmation « Régénérer mon plan à partir de demain »');
  await pg.click('#dlg [data-sw=go]'); await pg.waitForTimeout(300);
  const v = await pg.evaluate(() => ({ sport: S.profile.sport, ftp: S.profile.ftp, plan: S.plan.length, past: S.triPlan.filter(x => x.date === '2026-12-01').length, future: S.triPlan.filter(x => x.date >= '2026-12-08').length }));
  assert(v.sport === 'bike' && v.ftp === 230 && v.plan >= 30, `sport vélo, FTP 230, plan vélo (${v.plan})`);
  assert(v.past === 1 && v.future === 0, `historique course conservé, plus de séances course à venir (${v.past}, ${v.future})`);
  assert(!errs.length, `changement de sport : aucune erreur JS ${errs.join(' | ')}`); await ctx.close(); }

console.log(ok ? 'OK' : 'ÉCHEC'); await b.close(); process.exit(ok ? 0 : 1);
