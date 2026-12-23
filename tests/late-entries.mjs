// Saisie d'un défi pour un jour passé (« Hier », « Autre jour ») et foot dans les heures de sport (durée du match, carte « Autres sports »)
const pw = (await import('module')).createRequire(process.env.PW_REQUIRE || '/opt/npm-tools/node_modules/x.js')('playwright');
const out = process.env.SCRATCH || '.';
const b = await pw.chromium.launch(); const ctx = await b.newContext({ ...pw.devices['iPhone 13'] });
const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
await pg.clock.setFixedTime(new Date('2026-12-23T08:35:00+01:00'));
await pg.addInitScript(() => localStorage.setItem('ftpb_health_v1', JSON.stringify({ daily:[], sleep:[], token:null, workouts:[
  { start_at:'2026-12-22T18:01:18+00:00', end_at:'2026-12-22T18:59:59+00:00', type:'Football', source:'Intervals.icu', duration_min:48.67, avg_hr:157 },
  { start_at:'2026-12-16T18:00:00+00:00', end_at:'2026-12-16T23:00:00+00:00', type:'Tennis', source:'Intervals.icu', duration_min:60 }] })));
await pg.goto('file://' + new URL('../index.html', import.meta.url).pathname);
await pg.waitForFunction(() => typeof Onboard !== 'undefined' && Cloud.ready); await pg.evaluate(o => Onboard.finish({ ...Onboard.draft(), ...o }, { quick:true }), { age:28, weightKg:83, ftp:255, goalFtp:300, startDate:'2026-10-21' });
await pg.waitForSelector('#tabs:not(.hidden)');
await pg.evaluate(() => { FTPB.S.challenges.push({ id:'sh-abc', shared:'abc', name:'Défi chaise', unit:'min', target:180, step:[1,2,5], start:'2026-12-19', end:'2027-02-18', entries:{} }); FTPB.save(); render(); });
const fail = [], ok = (c, m) => { console.log(c ? 'ok' : 'ÉCHEC', m); if (!c) fail.push(m); };
const ent = id => pg.evaluate(id => FTPB.S.challenges.find(c => c.id === id).entries, id);
// foot
const min = await pg.evaluate(() => sportSessions().map(x => [x.name, Math.round(x.min)])); ok(JSON.stringify(min.sort()) === '[["Football",59],["Tennis",60]]', 'match : début → fin (59 min) ; montre oubliée : temps en mouvement ' + JSON.stringify(min));
await pg.click('.home [data-pane=heures]'); const card = await pg.locator('#todayPane .card', { hasText:'Autres sports' }).innerText();
ok(/Football/.test(card) && /0h59/.test(card), 'carte Autres sports : ' + card.replace(/\s+/g, ' '));
await pg.locator('#todayPane .card', { hasText:'Autres sports' }).screenshot({ path: out + '/autres-sports.png' });
await pg.click('[data-paneback]');
// défi : hier, durée déjà tapée conservée, jumeau suivi, retour à aujourd'hui
await pg.click('.home [data-pane=defis]'); await pg.click('[data-dsel="chaise"]');
await pg.fill('#chIn-chaise', '3'); await pg.click('[data-chday="y"]'); await pg.locator('.dcard.open').screenshot({ path: out + '/defi-hier.png' });
await pg.click('[data-chadd="chaise"]:not([data-v])');
ok(JSON.stringify([await ent('chaise'), await ent('sh-abc')]) === '[{"2026-12-22":3},{"2026-12-22":3}]', 'hier : 3 min, défi jumeau compris ' + JSON.stringify(await ent('chaise')));
await pg.click('[data-chadd="chaise"][data-v="2"]'); ok((await ent('chaise'))['2026-12-23'] === 2, "l'ajout suivant repart sur aujourd'hui");
// autre jour, avant le début du défi entre amis
await pg.click('[data-chday="o"]'); await pg.fill('[data-chdate="chaise"]', '2026-12-10'); await pg.click('[data-chadd="chaise"][data-v="5"]');
ok((await ent('chaise'))['2026-12-10'] === 5 && !(await ent('sh-abc'))['2026-12-10'], 'autre jour, hors période du défi jumeau');
await pg.click('[data-chday="o"]'); await pg.fill('[data-chdate="chaise"]', '2026-12-25'); await pg.click('[data-chadd="chaise"][data-v="5"]');
ok(!(await ent('chaise'))['2026-12-25'], 'jour futur refusé');
// le journal reste rangé au bon jour (la synchro relit la date dans l'horodatage)
ok(await pg.evaluate(() => { const c = FTPB.S.challenges.find(c => c.id === 'chaise'), s = {}; for (const e of c.log) { const d = iso(new Date(e.ts)); s[d] = (s[d] || 0) + e.v; } return Object.keys(c.entries).every(d => s[d] === c.entries[d]); }), 'journal = totaux par jour');
await pg.click('.chhead[data-chedit="chaise"]'); ok(/\+3 min ajouté après coup/.test(await pg.locator('#dlg').innerText()), 'détail : « ajouté après coup »');
ok(!errs.length, 'erreurs JS ' + errs.join(' | ')); await b.close(); process.exit(fail.length ? 1 : 0);
