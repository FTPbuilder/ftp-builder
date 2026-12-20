// Défis : chrono EMOM en échelle — carte dans la pile, réglages, décompte minute par minute, fin, enregistrement et ajout au défi Burpees
const pw = (await import('module')).createRequire(process.env.PW_REQUIRE || '/opt/npm-tools/node_modules/x.js')('playwright');
const out = process.env.SCRATCH || '.';
const b = await pw.chromium.launch(); const ctx = await b.newContext({ ...pw.devices['iPhone 13'] });
const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
await pg.clock.install({ time: new Date('2026-12-20T11:00:00+01:00') });
await pg.goto('file://' + new URL('../index.html', import.meta.url).pathname);
await pg.waitForFunction(() => typeof Onboard !== 'undefined' && Cloud.ready); await pg.evaluate(o => Onboard.finish({ ...Onboard.draft(), ...o }, { quick:true }), { age:28, weightKg:83, ftp:255, goalFtp:300, startDate:'2026-10-21' });
await pg.waitForSelector('#tabs:not(.hidden)');
const fail = [];
// un défi Burpees en cours, pour l'ajout en fin de séance
await pg.click('.home [data-pane=defis]');
await pg.click('[data-chnew]'); await pg.click('[data-chpreset="burpees"]'); await pg.click('#chNGo'); await pg.waitForTimeout(100);
await pg.click('[data-dsel="emom"]');
const card = await pg.locator('.dcard.open').innerText();
if (!/Chrono EMOM/.test(card) || !/Lancer l'EMOM burpees/i.test(card)) fail.push('carte ' + card.slice(0, 200));
await pg.fill('#emPrep', '5'); await pg.fill('#emInc', '2'); await pg.click('[data-emomgo]');
await pg.waitForSelector('#fsDlg[open] .emom');
const txt = id => pg.locator('#' + id).innerText();
if (await txt('emLab') !== 'Préparation') fail.push('prépa');
await pg.clock.runFor(6000); // minute 1 : 1 rep
if (await txt('emLab') !== 'Minute 1' || await txt('emReps') !== '1' || await txt('emNext') !== '3') fail.push('minute 1 ' + await txt('emLab') + '/' + await txt('emReps'));
for (let k = 0; k < 6; k++) await pg.clock.runFor(10000); // minute 2 : 3 reps
if (await txt('emLab') !== 'Minute 2' || await txt('emReps') !== '3' || await txt('emTot') !== '1') fail.push('minute 2 ' + await txt('emLab') + '/' + await txt('emReps') + '/' + await txt('emTot'));
await pg.click('#emPause'); await pg.clock.runFor(30000);
if (await txt('emLab') !== 'En pause') fail.push('pause');
await pg.click('#emPause'); for (let k = 0; k < 12; k++) await pg.clock.runFor(10000); // minutes 3 et 4 (5 et 7 reps)
if (await txt('emLab') !== 'Minute 4' || await txt('emReps') !== '7' || await txt('emTot') !== '9') fail.push('minute 4 ' + await txt('emLab') + '/' + await txt('emTot'));
await pg.screenshot({ path: out + '/emom-run.png' });
await pg.click('#emStop');
const end = await pg.locator('#emEnd').innerText();
if (!/3 minutes tenues/.test(end) || !/Total : 9/.test(end) || !/Ajouter au défi « Burpees »/.test(end)) fail.push('fin ' + end.replace(/\n+/g, ' | '));
await pg.fill('#emPart', '4');
if (await txt('emTotal') !== '13') fail.push('total partiel');
await pg.screenshot({ path: out + '/emom-end.png' });
await pg.click('#emSave'); await pg.waitForTimeout(150);
const st = await pg.evaluate(() => ({ h: FTPB.S.emom, open: document.getElementById('fsDlg').open, ch: FTPB.S.challenges.find(c => c.id.startsWith('burpees~')) }));
if (st.open || st.h?.length !== 1 || st.h[0].min !== 3 || st.h[0].tot !== 13 || st.h[0].inc !== 2) fail.push('historique ' + JSON.stringify(st.h));
if (!st.ch || st.ch.entries['2026-12-20'] !== 13) fail.push('défi ' + JSON.stringify(st.ch?.entries));
if (!/record 3 min/.test(await pg.locator('[data-dsel="emom"], .dcard.open').filter({ hasText: 'Chrono EMOM' }).innerText())) fail.push('record');
console.log(fail.length ? 'ÉCHEC ' + fail.join(' | ') : 'OK', 'erreurs', errs); await b.close(); process.exit(!fail.length && !errs.length ? 0 : 1);
