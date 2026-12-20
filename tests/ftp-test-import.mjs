// Test FTP importé (Strava) : une rampe coupée avant le retour au calme (20 min 17 s) se rattache au test prévu, et l'app propose d'adopter la FTP
const pw = (await import('module')).createRequire(process.env.PW_REQUIRE || '/opt/npm-tools/node_modules/x.js')('playwright');
const b = await pw.chromium.launch(); const ctx = await b.newContext({ ...pw.devices['iPhone 13'] });
const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
await pg.clock.setFixedTime(new Date('2026-12-20T18:00:00+01:00'));
await pg.goto('file://' + new URL('../index.html', import.meta.url).pathname);
await pg.waitForFunction(() => typeof Onboard !== 'undefined' && Cloud.ready); await pg.evaluate(o => Onboard.finish({ ...Onboard.draft(), ...o }, { quick:true }), { age:28, weightKg:83, ftp:270, goalFtp:300, startDate:'2026-10-21' });
await pg.waitForSelector('#tabs:not(.hidden)');
const fail = [];
const r = await pg.evaluate(() => {
  const S = FTPB.S, pl = { id:'tst1', date:'2026-12-19', kind:'test', week:8, block:'Retest', status:'planned', workoutId:'ramp' };
  S.plan = S.plan.filter(s => s.date !== '2026-12-19'); S.plan.push(pl);
  const mk = (id, dur, m1) => ({ id, date:'2026-12-19', name:'Sortie vélo le midi', source:'strava', durationS:dur, hasPower:true, indoor:true, best:{ m1, m5:300, s5:400 }, feel:null, planId:null, startTs: 1797675419 + (id === 'cd' ? 1300 : 0) });
  S.activities.push(mk('rampe', 1217, 342), mk('cd', 940, 176));
  const fits = planFits(S.activities.find(a => a.id === 'rampe'), pl), cdFits = planFits(S.activities.find(a => a.id === 'cd'), pl);
  const n = repairAutoLinks(); FTPB.save(); render();
  return { fits, cdFits, n, status: pl.status, act: pl.activityId };
});
if (!r.fits || r.cdFits) fail.push('planFits ' + JSON.stringify(r));
if (r.status !== 'done' || r.act !== 'rampe') fail.push('rattachement ' + JSON.stringify(r));
await pg.click('.home [data-pane=jour]').catch(() => {});
const btn = pg.locator('[data-testres="rampe"]'); if (!(await btn.count())) fail.push('pas de bandeau test sur l\'accueil');
else {
  if (!/257 W/.test(await btn.locator('xpath=..').innerText())) fail.push('valeur du bandeau');
  await btn.first().click(); await pg.waitForSelector('#tAdopt');
  const txt = await pg.locator('#dlg').innerText(); if (!/342 W × 0,75/.test(txt) || !/−13 W/.test(txt)) fail.push('boîte test : ' + txt.slice(0, 200));
  await pg.click('#tAdopt');
  const st = await pg.evaluate(() => ({ ftp: FTPB.S.profile.ftp, h: FTPB.S.ftpHistory.find(h => h.actId === 'rampe') }));
  if (st.ftp !== 257 || !st.h || st.h.protocol !== 'ramp') fail.push('adoption ' + JSON.stringify(st));
  if (await pg.locator('#tAdopt').count()) fail.push('bouton encore là après adoption');
  await pg.evaluate(() => { closeDlg(); render(); }); if (await pg.locator('[data-testres]').count()) fail.push('bandeau encore là');
}
if (errs.length) fail.push('erreurs : ' + errs.join(' | '));
await b.close(); if (fail.length) { console.log('✘ ' + fail.join('\n')); process.exit(1); } console.log('✔ test FTP importé');
