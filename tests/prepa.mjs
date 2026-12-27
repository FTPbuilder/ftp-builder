// Défis : prépa physique — carte, réglages gardés, séance (relais, séries, fermeture et reprise), enregistrement et ajout aux défis, style isolé
const pw = (await import('module')).createRequire(process.env.PW_REQUIRE || '/opt/npm-tools/node_modules/x.js')('playwright');
const out = process.env.SCRATCH || '.';
const b = await pw.chromium.launch(); const ctx = await b.newContext({ ...pw.devices['iPhone 13'], timezoneId: 'Europe/Paris' });
const pg = await ctx.newPage(); pg.setDefaultTimeout(15000); const errs = []; pg.on('pageerror', e => errs.push(e.message));
await pg.clock.install({ time: new Date('2026-12-27T11:00:00+01:00') });
const url = 'file://' + new URL('../index.html', import.meta.url).pathname; await pg.goto(url);
await pg.waitForFunction(() => typeof Onboard !== 'undefined' && Cloud.ready); await pg.evaluate(o => Onboard.finish({ ...Onboard.draft(), ...o }, { quick:true }), { name:'Léa Martin', age:28, weightKg:83, ftp:255, goalFtp:300, startDate:'2026-10-21' });
await pg.waitForSelector('#tabs:not(.hidden)');
const fail = [], ok = (c, m) => { if (!c) fail.push(m); }, txt = s => pg.locator(s).innerText();
await pg.evaluate(() => { const mk = (id, name, unit, x = {}) => ({ id, name, unit, target: 3000, step: [10], start: '2026-12-01', end: '2027-03-15', entries: {}, ...x });
  FTPB.S.challenges = [mk('fentes', 'Fentes', 'reps'), mk('squats~1', 'Squats', 'reps'), mk('sh-a', 'Squats entre amis', 'reps', { shared: 'a' }), mk('gainage', 'Gainage', 'min')]; FTPB.save(); render(); });
await pg.click('.home [data-pane=defis]'); const font = await pg.evaluate(() => getComputedStyle(document.querySelector('.dstack')).fontFamily);
await pg.click('[data-dsel="prepa"]'); await pg.screenshot({ path: out + '/prepa-card.png' });
const openIt = () => pg.click('.dcard.open .btn[data-prepago]');
await openIt(); await pg.waitForSelector('#fsDlg[open] #start'); await pg.clock.runFor(500); await pg.screenshot({ path: out + '/prepa-home.png' });
ok(await pg.locator('#list li').count() === 7, '7 stations'); ok(await pg.locator('#na').getAttribute('placeholder') === 'Léa', 'prénom du profil');
// réglages : exercice renommé, chiffre changé, binôme ; gardés après fermeture
await pg.click('[data-o="0"]'); await pg.fill('#q-0-0', '44'); await pg.fill('#n-1', 'Squats <b>x'); await pg.fill('#nb', 'Max');
ok(/Squats <b>x/.test(await txt('#d0')), 'nom affiché tel quel'); await pg.click('#pp');
await pg.click('[data-p="3"]'); ok(/Rowing/.test(await txt('#dn')), 'démo'); await pg.clock.runFor(300); await pg.keyboard.press('Escape');
ok(await pg.locator('#demo').isHidden() && await pg.evaluate(() => document.getElementById('fsDlg').open), 'Échap ferme la démo seule');
await pg.click('#close'); ok(await pg.evaluate(() => !document.getElementById('fsDlg').open && FTPB.S.prepaCfg.pct === 65), 'réglages dans S');
await openIt(); ok(/44 air squats/.test(await txt('#d0')) && await pg.inputValue('#nb') === 'Max', 'réglages relus');
ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.getElementById('fsDlg').scrollWidth <= innerWidth), 'pas de débordement');
// séance : échauffement, station 1 du binôme, station 1 de l'utilisateur
await pg.click('#start'); await pg.clock.runFor(5600); ok(/Relais 1 sur 16/.test(await txt('#where')) && await pg.locator('#swap').isHidden(), 'transition 5 s');
const next = async () => { await pg.click('#next'); await pg.click('#sgo'); };
await next(); ok(/Max/.test(await txt('#wn')), 'station du binôme'); await next(); ok(/Léa/.test(await txt('#wn')), "station de l'utilisateur");
for (let i = 0; i < 5; i++) await pg.locator('#sets button').nth(i).click();
await pg.clock.runFor(60000); const t1 = await txt('#clock'); await pg.screenshot({ path: out + '/prepa-live.png' });
// app fermée une heure : la séance reprend où elle en était
await pg.reload(); await pg.waitForFunction(() => typeof Onboard !== 'undefined' && Cloud.ready); await pg.clock.fastForward(3600000);
await pg.click('.home [data-pane=defis]'); if (await pg.locator('[data-dsel="prepa"]').count()) await pg.click('[data-dsel="prepa"]');
ok(/séance en cours/.test(await txt('.dcard.open')), 'carte : séance en cours'); await openIt(); await pg.click('#res');
const sec = t => { const [m, s] = t.split(':'); return m*60 + +s; }; ok(Math.abs(sec(await txt('#clock')) - sec(t1)) <= 4, `reprise ${t1} → ${await txt('#clock')}`);
// fin : pompes puis fentes, puis on termine
await next(); await next(); await next(); await next(); ok(/Fentes/.test(await txt('#wt')), 'station fentes');
for (let i = 0; i < 5; i++) await pg.locator('#sets button').nth(i).click();
await pg.click('#pause'); await pg.click('#quit'); await pg.click('#quit'); await pg.clock.runFor(300);
const cr = await txt('#cr'); ok(/Ajouter 100 reps au défi « Fentes »/.test(cr) && /Ajouter 164 reps au défi « Squats »/.test(cr) && !/amis|Gainage/.test(cr), 'défis proposés ' + cr);
await pg.screenshot({ path: out + '/prepa-end.png' }); await pg.click('#save'); await pg.waitForTimeout(100);
const st = await pg.evaluate(() => ({ open: document.getElementById('fsDlg').open, h: FTPB.S.prepa, e: FTPB.S.challenges.map(c => c.entries['2026-12-27'] || 0), run: localStorage.getItem('ftpb_prepa_run') }));
ok(!st.open && st.h.length === 1 && st.h[0].reps === 264 && !st.run, 'historique ' + JSON.stringify(st.h)); ok(JSON.stringify(st.e) === '[100,164,164,0]', 'défis ' + st.e);
ok(await pg.evaluate(() => getComputedStyle(document.querySelector('.dstack')).fontFamily) === font, 'style de l’app inchangé');
// gainage : secondes → minutes, défi délié sans jumeau lié
const g = await pg.evaluate(() => Prepa.credits([['Planche', 60, 1], ['Latéral gauche', 60, 1], ['Hollow', 30, 1]])); ok(g.length === 1 && g[0].id === 'gainage' && g[0].v === 2.5, 'gainage ' + JSON.stringify(g));
console.log(fail.length ? 'ÉCHEC ' + fail.join(' | ') : 'OK', 'erreurs', errs); await b.close(); process.exit(!fail.length && !errs.length ? 0 : 1);
