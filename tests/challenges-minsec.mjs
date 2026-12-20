// Défis en minutes : saisie minutes + secondes (au lieu de 1,5), affichage « 1 min 30 », pas de dérive des secondes
const pw = (await import('module')).createRequire(process.env.PW_REQUIRE || '/opt/npm-tools/node_modules/x.js')('playwright');
const b = await pw.chromium.launch(); const ctx = await b.newContext({ ...pw.devices['iPhone 13'] });
const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
await pg.clock.setFixedTime(new Date('2026-12-19T12:00:00+01:00'));
await pg.goto('file://' + new URL('../index.html', import.meta.url).pathname);
await pg.waitForFunction(() => typeof Onboard !== 'undefined' && Cloud.ready); await pg.evaluate(o => Onboard.finish({ ...Onboard.draft(), ...o }, { quick:true }), { age:28, weightKg:83, ftp:255, goalFtp:300, startDate:'2026-10-21' });
await pg.waitForSelector('#tabs:not(.hidden)');
// défi au nom avec « ~ » (comme un défi relancé) : l'ancien sélecteur CSS cassait sur cet id
await pg.evaluate(() => { FTPB.S.challenges.push({ id:'chaise~123', name:'Chaise bis', unit:'min', target:200, step:[1,2,5], start:'2026-12-01', end:'2027-03-01', entries:{}, noLink:true }); FTPB.S.challenges.find(c => c.id === 'chaise').noLink = true; FTPB.save(); render(); });
await pg.click('.home [data-pane=defis]');
const fail = [], tot = id => pg.evaluate(id => Object.values(FTPB.S.challenges.find(c => c.id === id).entries).reduce((a, v) => a + v, 0), id);
await pg.click('[data-dsel="chaise"]');
await pg.fill('#chIn-chaise', '1'); await pg.fill('#chIn-chaises', '20'); await pg.click('[data-chadd="chaise"]:not([data-v])');
await pg.fill('#chIn-chaise', '1'); await pg.fill('#chIn-chaises', '20'); await pg.click('[data-chadd="chaise"]:not([data-v])');
await pg.fill('#chIn-chaise', ''); await pg.fill('#chIn-chaises', '45'); await pg.click('[data-chadd="chaise"]:not([data-v])');
await pg.fill('#chIn-chaise', '1:35'); await pg.click('[data-chadd="chaise"]:not([data-v])');
const t = await tot('chaise'); if (Math.abs(t*60 - (80 + 80 + 45 + 95)) > 0.1) fail.push('total ' + t*60 + ' s');
const txt = await pg.locator('.dcard.open').innerText(); if (!/5 min( 00)? \/ 5 h 00/.test(txt) && !/5 min \//.test(txt)) fail.push('affichage : ' + txt.slice(0, 120));
if (/\d,\d+ min|\d\.\d+ min/.test(txt)) fail.push('décimales encore affichées : ' + txt.slice(0, 120));
await pg.click('[data-dsel="chaise~123"]'); await pg.fill('[id="chIn-chaise~123"]', '2'); await pg.fill('[id="chIn-chaise~123s"]', '30'); await pg.click('[data-chadd="chaise~123"]:not([data-v])');
if (Math.abs(await tot('chaise~123') - 2.5) > 1e-6) fail.push('id avec ~');
// correction d'un jour en min + s
await pg.click('[data-dsel="chaise"]'); await pg.click('.chhead[data-chedit="chaise"]'); await pg.click('#dlg details summary');
await pg.fill('#chV', '3'); await pg.fill('#chVs', '15'); await pg.click('#chSet');
if (Math.abs(await tot('chaise') - 3.25) > 1e-6) fail.push('correction ' + await tot('chaise'));
if (!/3 min 15/.test(await pg.locator('#dlg').innerText())) fail.push('détail sans « 3 min 15 »');
if (errs.length) fail.push('erreurs : ' + errs.join(' | '));
await b.close(); if (fail.length) { console.log('✘ ' + fail.join('\n')); process.exit(1); } console.log('✔ défis en min + s');
