// Accueil : ordre des tuiles, tuile « Heures de sport » (7 j glissants, hors vélotaf et marche) et son volet à 3 graphiques.
const pw = (await import('module')).createRequire(process.env.PW_REQUIRE || '/opt/npm-tools/node_modules/x.js')('playwright');
const b = await pw.chromium.launch(); const ctx = await b.newContext({ ...pw.devices['iPhone 13'] });
const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
await pg.clock.setFixedTime(new Date('2026-11-01T20:00:00+01:00'));
await pg.addInitScript(() => {
  const days = {0:{avail:false,max:75},1:{avail:true,max:75},2:{avail:false,max:75},3:{avail:true,max:75},4:{avail:false,max:75},5:{avail:true,max:120},6:{avail:false,max:120}};
  const plan = [
    { id:'a', date:'2026-10-27', week:1, block:'Base', kind:'key', workoutId:'ss_3x12', status:'done', activityId:'x1' },
    { id:'b', date:'2026-11-03', week:2, block:'Base', kind:'key', workoutId:'ss_3x12', status:'planned' },
  ];
  const ts = s => Math.floor(Date.parse(s)/1000);
  const activities = [
    { id:'x1', date:'2026-10-27', name:'SS', durationS:3661, indoor:true, hasPower:true, tss:72, source:'intervals', planId:'a', startTs:ts('2026-10-27T19:00:00+01:00'), distanceKm:42.8 },
    { id:'x2', date:'2026-10-24', name:'Longue', durationS:12720, indoor:false, hasPower:false, tss:150, source:'fit', startTs:ts('2026-10-24T08:15:00+02:00'), distanceKm:98.6 },
    { id:'x3', date:'2026-10-28', name:'Ride', durationS:1096, indoor:false, hasPower:false, tss:11, source:'intervals', startTs:ts('2026-10-28T08:12:00+01:00'), distanceKm:5.4 }, // vélotaf
  ];
  localStorage.setItem('ftpb_state_v1', JSON.stringify({ version:1, updatedAt:Date.now(), profile:{ name:'A', sex:'M', age:28, weightKg:83, heightCm:181, ftp:260, hrMax:201, goalFtp:300, goalDate:'2027-03-05', endDate:'2027-03-15', minSessions:35, startDate:'2026-10-21', days, keyPerWeek:2, optionalPerWeek:0, testProtocol:'ramp', intensityAdj:1, ctl0:40 }, plan, activities, ftpHistory:[{date:'2026-10-20',ftp:255,source:'initial'}], settings:{theme:'auto'} }));
  const W = (start, type, min, km) => ({ start_at:start, type, duration_min:min, distance_km:km, source:'Intervals.icu' });
  localStorage.setItem('ftpb_health_v1', JSON.stringify({ daily:[], sleep:[], workouts:[
    W('2026-10-21T12:14:00+02:00','Course à pied',39,8.3), W('2026-10-23T11:01:00+02:00','Course à pied',44,6.3),
    W('2026-10-20T12:06:00+02:00','Natation',37,2.3), W('2026-10-24T17:10:00+02:00','Marche',102,1.8),
    W('2026-10-26T12:19:00+01:00','Renforcement musculaire',42,null), W('2026-10-27T07:04:00+01:00','Natation',46,2.6),
    W('2026-10-28T19:07:00+01:00','Course à pied',56,9.3), W('2026-10-30T12:13:00+01:00','Course à pied',44,8.3),
    W('2026-10-31T15:49:00+01:00','Natation',35,2.1),
    W('2026-10-17T09:25:00+02:00','Course à pied',382,49.1), W('2026-10-17T10:52:00+02:00','Course à pied',323,33.6), // doublon
  ], token:null }));
});
await pg.goto(new URL('../index.html', import.meta.url).href);
await pg.waitForTimeout(300);
const out = process.env.SCRATCH || '.'; let ok = true; const assert = (c, m) => { if (!c) { ok = false; console.error('ÉCHEC', m); } else console.log('ok', m); };
const order = await pg.$$eval('.home [data-pane]', ts => ts.map(t => t.dataset.pane));
const hc = (await pg.locator('.home [data-pane="heures"]').innerText()).replace(/\s+/g, ' ');
console.log('accueil', order.join(), '|', hc);
// 7 j (26/10→01/11) : SS 61 + renfo 42 + nat 46 + course 56 + course 44 + nat 35 = 284 min = 4h44 (vélotaf exclu)
// 7 j précédents (19→25/10) : course 39 + 44 + nat 37 + vélo 212 = 332 min = 5,5 h (marche exclue)
assert(order.join() === 'prog,heures,forme,defis', 'accueil : Programme, Heures sport, Énergie, Défi');
assert(/4 ?h ?44/i.test(hc) && /−0h48 vs 7 j/i.test(hc), 'Heures sport : 4h44 sur 7 j glissants, −0h48 vs les 7 j précédents');
await pg.locator('.home').screenshot({ path: out + '/tiles.png' });
await pg.tap('.home [data-pane="heures"]'); await pg.waitForTimeout(300);
const cards = await pg.$$eval('#todayPane .card h2', h => h.map(x => x.textContent)); console.log('heures cards', cards);
console.log('legend run', (await pg.locator('#todayPane .card').nth(3).locator('.mleg').innerText()).replace(/\s+/g, ' '));
await pg.screenshot({ path: out + '/heures.png', fullPage:true });
const h7 = async () => (await pg.locator('#h7').innerText()).replace(/\s+/g, ' ');
let g = await h7(); console.log('7 jours', g);
assert(await pg.locator('#h7 [data-h7]').count() === 7 && /4h44/.test(await pg.locator('#todayPane .pane-num').innerText()) && Math.abs(await pg.evaluate(() => { const t = todayISO(); return sportSessions().filter(x => x.date >= addDays(t, -6) && x.date <= t).reduce((s, x) => s + x.min, 0); }) - 284) < 1, 'graphique du haut : 7 jours, même total que la tuile');
assert(/Vélo 1h01/.test(g) && /Muscu 0h42/.test(g) && /Natation 1h21/.test(g) && /Course 1h40/.test(g), 'légende : temps par sport');
await pg.tap('[data-h7="2026-10-27"]'); g = await h7(); assert(/SS 1h01/.test(g) && /Natation 0h46/.test(g) && await pg.locator('[data-h7="2026-10-27"] .h7b i').count() === 2, 'jour touché : ses 2 séances');
await pg.tap('[data-h7="2026-10-29"]'); assert(/Pas de séance ce jour-là/.test(await h7()), 'jour de repos');
await pg.tap('[data-h7="2026-10-27"]'); await pg.locator('#h7').screenshot({ path: out + '/h7-dark.png' });
const mus = (await pg.locator('#todayPane .card').nth(4).innerText()).replace(/\s+/g, ' '); console.log('muscu', mus.slice(0, 200));
assert(/Muscu · renfo/i.test(mus) && /0h42/.test(mus) && /1 séance\b/.test(mus), 'volet Heures : carte Muscu (temps et séances ≥ 20 min)');
const wk = await pg.evaluate(() => { const w = weekCount(); return { w, st: strengthSessions().filter(x => x.date >= monday(todayISO()) && x.min >= STRENGTH_MIN).length }; }); console.log('semaine', JSON.stringify(wk));
assert(wk.st >= 1 && wk.w.done >= wk.st && wk.w.total >= wk.st, 'Programme : la muscu de 20 min et plus compte dans les séances de la semaine');
await pg.tap('[data-paneback]'); await pg.tap('.home [data-pane="prog"]'); await pg.waitForTimeout(300);
const prog = await pg.$$eval('#todayPane > *', els => els.map(e => e.classList.contains('arcs-wrap') ? 'carrousel' : (e.querySelector('h2')?.textContent || e.className).slice(0, 30))); console.log('prog order', prog);
assert(cards.join() === '🚴 Vélo,🏊 Natation,🏃 Course à pied,🏋️ Muscu · renfo', 'volet Heures : un graphique par sport');
assert(prog.includes('carrousel') && prog.includes('Dernières séances'), 'volet Programme : carrousel et dernières séances');
console.log(ok && !errs.length ? 'OK' : 'ÉCHEC', 'erreurs', errs); await b.close(); process.exit(ok && !errs.length ? 0 : 1);
