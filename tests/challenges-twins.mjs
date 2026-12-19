// Défis jumeaux : une saisie dans un défi chaise s'ajoute aux autres défis chaise en cours (dont un défi entre amis), sauf si on décoche le lien
const pw = (await import('module')).createRequire(process.env.PW_REQUIRE || '/opt/npm-tools/node_modules/x.js')('playwright');
const b = await pw.chromium.launch(); const ctx = await b.newContext({ ...pw.devices['iPhone 13'] });
const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
await pg.clock.setFixedTime(new Date('2026-12-19T12:00:00+01:00'));
await pg.goto('file://' + new URL('../index.html', import.meta.url).pathname);
await pg.waitForFunction(() => typeof Onboard !== 'undefined' && Cloud.ready); await pg.evaluate(o => Onboard.finish({ ...Onboard.draft(), ...o }, { quick:true }), { age:28, weightKg:83, ftp:255, goalFtp:300, startDate:'2026-10-21' });
await pg.waitForSelector('#tabs:not(.hidden)');
await pg.evaluate(() => { FTPB.S.challenges.push({ id:'sh-abc', shared:'abc', name:'Défi chaise', unit:'min', target:200, step:[1,2,5], start:'2026-12-01', end:'2027-03-01', entries:{} }); FTPB.save(); render(); });
await pg.click('.home [data-pane=defis]');
const tot = () => pg.evaluate(() => Object.fromEntries(FTPB.S.challenges.map(c => [c.id, Object.values(c.entries).reduce((a, v) => a + v, 0)])));
const fail = [];
await pg.click('[data-dsel="chaise"]'); await pg.click('[data-chadd="chaise"][data-v="5"]');
let t = await tot(); if (t.chaise !== 5 || t['sh-abc'] !== 5 || t.bulgares !== 0) fail.push('lien ' + JSON.stringify(t));
// correction d'un jour : l'écart suit aussi
await pg.click('.chhead[data-chedit="chaise"]'); if (!(await pg.locator('#chLink').isChecked())) fail.push('case cochée');
await pg.click('#dlg details summary'); await pg.fill('#chV', '8'); await pg.click('#chSet'); t = await tot(); if (t.chaise !== 8 || t['sh-abc'] !== 8) fail.push('correction ' + JSON.stringify(t));
// décoché : chacun pour soi
await pg.uncheck('#chLink'); await pg.evaluate(() => closeDlg());
await pg.click('[data-chadd="chaise"][data-v="2"]'); t = await tot(); if (t.chaise !== 10 || t['sh-abc'] !== 8) fail.push('délié ' + JSON.stringify(t));
console.log(fail.length ? 'ÉCHEC ' + fail.join(' | ') : 'OK', 'erreurs', errs); await b.close(); process.exit(!fail.length && !errs.length ? 0 : 1);
