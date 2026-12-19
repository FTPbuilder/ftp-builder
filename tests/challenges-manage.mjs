// Défis : « + Nouveau défi », arrêter (archive avec historique), remettre à zéro (nouvel id, saisies effacées), relancer et supprimer un défi archivé
const pw = (await import('module')).createRequire(process.env.PW_REQUIRE || '/opt/npm-tools/node_modules/x.js')('playwright');
const out = process.env.SCRATCH || '.';
const b = await pw.chromium.launch(); const ctx = await b.newContext({ ...pw.devices['iPhone 13'] });
const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
pg.on('dialog', d => d.accept());
await pg.clock.setFixedTime(new Date('2026-12-19T12:00:00+01:00'));
await pg.goto('file://' + new URL('../index.html', import.meta.url).pathname);
await pg.waitForFunction(() => typeof Onboard !== 'undefined' && Cloud.ready); await pg.evaluate(o => Onboard.finish({ ...Onboard.draft(), ...o }, { quick:true }), { age:28, weightKg:83, ftp:255, goalFtp:300, startDate:'2026-10-21' });
await pg.waitForSelector('#tabs:not(.hidden)');
await pg.evaluate(() => { render(); const c = FTPB.S.challenges.find(x => x.id === 'chaise'); c.entries['2026-12-18'] = 12; FTPB.save(); render(); });
await pg.click('.home [data-pane=defis]');
const ids = () => pg.evaluate(() => FTPB.S.challenges.map(c => [c.id.split('~')[0], c.archived ? 'A' : '', Object.values(c.entries).reduce((a, v) => a + v, 0)]));
const fail = [];

// 1. nouveau défi : preset Fentes, objectif modifié
await pg.click('[data-chnew]'); await pg.click('[data-chpreset="fentes"]');
await pg.fill('#chNTarget', '1500'); await pg.click('#chNGo'); await pg.waitForTimeout(150);
const nf = await pg.evaluate(() => FTPB.S.challenges.find(c => c.id.startsWith('fentes~')));
if (!nf || nf.target !== 1500 || nf.start !== '2026-12-19' || nf.unit !== 'reps') fail.push('création ' + JSON.stringify(nf));
if (!(await pg.locator('.dcard.open').innerText()).includes('Fentes')) fail.push('carte ouverte');

// 2. remise à zéro de la chaise
await pg.click('[data-dsel="chaise"]'); await pg.click('.chhead[data-chedit="chaise"]'); await pg.click('#chReset'); await pg.waitForTimeout(150);
let st = await ids();
const ch = st.filter(x => x[0] === 'chaise');
if (ch.length !== 1 || ch[0][2] !== 0 || ch[0][1]) fail.push('reset ' + JSON.stringify(st));
const chId = await pg.evaluate(() => FTPB.S.challenges.find(c => c.id.startsWith('chaise')).id);
if (chId === 'chaise') fail.push('reset garde l\'ancien id');

// 3. arrêt des squats bulgares : archivés avec leur historique
await pg.evaluate(() => { FTPB.S.challenges.find(x => x.id === 'bulgares').entries['2026-12-18'] = 64; FTPB.save(); render(); });
await pg.click('[data-dsel="bulgares"]'); await pg.click('.chhead[data-chedit="bulgares"]'); await pg.click('#chStop'); await pg.waitForTimeout(150);
st = await ids();
if (!st.some(x => x[0] === 'bulgares' && x[1] === 'A' && x[2] === 64)) fail.push('arrêt ' + JSON.stringify(st));
const page = await pg.locator('body').innerText();
if (!/Défis archivés[\s\S]*Squats bulgares/i.test(page)) fail.push('archive visible ' + page.slice(-400).replace(/\n+/g, ' | '));

// 4. relancer puis supprimer l'archive
await pg.click('[data-chedit="bulgares"]'); await pg.click('#chRestart'); await pg.waitForTimeout(150);
await pg.click('[data-chedit="bulgares"]'); await pg.click('#chDel'); await pg.waitForTimeout(150);
st = await ids();
if (st.some(x => x[1] === 'A') || st.filter(x => x[0] === 'bulgares').length !== 1 || st.find(x => x[0] === 'bulgares')[2] !== 0) fail.push('relance/suppression ' + JSON.stringify(st));

// 5. tout arrêter : message vide + bouton toujours là
for (const id of await pg.evaluate(() => FTPB.S.challenges.filter(c => !c.archived).map(c => c.id))) {
  await pg.evaluate(i => chEditDlg(i), id); await pg.click('#chStop'); await pg.waitForTimeout(100);
}
const empty = await pg.locator('text=Aucun défi en cours').count(), btn = await pg.locator('[data-chnew]').count();
if (!empty || !btn) fail.push('état vide');
await pg.screenshot({ path: out + '/challenges-manage.png', fullPage: true });
console.log(fail.length ? 'ÉCHEC ' + fail.join(' | ') : 'OK', 'erreurs', errs); await b.close(); process.exit(!fail.length && !errs.length ? 0 : 1);
