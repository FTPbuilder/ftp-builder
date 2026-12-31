// « Ton année » : calculs (année entière, doublons, calories mesurées / estimées, renfo, watts), objectifs, dates d'affichage, pages, image ; fenêtre « Nouveautés » une seule fois
const pw = (await import('module')).createRequire(process.env.PW_REQUIRE || '/opt/npm-tools/node_modules/x.js')('playwright');
const out = process.env.SCRATCH || '.', b = await pw.chromium.launch(), errs = []; let ko = 0;
const eq = (a, w, m) => { const x = JSON.stringify(a), y = JSON.stringify(w); if (x !== y) ko++; console.log(x === y ? '✔' : '✘', m, x === y ? '' : `${x} ≠ ${y}`); };
const ctx = await b.newContext({ ...pw.devices['iPhone 13'], timezoneId: 'Europe/Paris', acceptDownloads: true }), pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(e.message)); pg.on('dialog', d => d.accept());
const day = d => pg.clock.setFixedTime(new Date(d + 'T10:00:00+01:00')); await day('2026-12-31');
await pg.goto(new URL('../index.html', import.meta.url).href); await pg.waitForFunction(() => typeof Onboard !== 'undefined' && Cloud.ready);
await pg.evaluate(() => {
  Onboard.finish({ ...Onboard.draft(), name:'Arnaud <b>L</b>', age:28, weightKg:80, ftp:255, goalFtp:300, startDate:'2026-10-21', goalDate:'2027-03-05', endDate:'2027-03-15' }, { quick:true });
  const W = (d, type, min, km, kcal) => ({ start_at: d + 'T11:00:00+00:00', type, duration_min: min, distance_km: km, energy_kcal: kcal, source:'Montre' });
  const ws = [W('2025-12-31', 'Course à pied', 60, 10, 700)]; // année d'avant : ignorée
  for (let m = 1; m <= 12; m++) for (let k = 1; k <= 6; k++) ws.push(W(`2026-${pad(m)}-${pad(k*4)}`, ['Course à pied', 'Natation', 'Renforcement musculaire'][k % 3], 60, k % 3 === 2 ? null : k % 3 ? 2 : 10, 600));
  ws.push({ ...W('2026-01-04', 'Natation', 55, 2, 500), start_at:'2026-01-04T11:05:00+00:00' }, W('2026-05-02', 'Marche', 90, 6, 300), W('2026-06-30', 'Tennis', 90, null, null), W('2026-06-29', 'HighIntensityIntervalTraining', 30, null, 300));
  window._ws = ws; window._st = [{ start_at:'2026-12-20T10:00:00Z', name:'Haut du corps', description:'Développé couché\nSérie 1: 60 kg x 10\nSérie 2: 60 kg x 8\n\nPompes\nSérie 1: 20 reps' }];
  S.ftpHistory = [{ date:'2026-10-21', ftp:250 }, { date:'2026-12-10', ftp:262 }]; S.profile.ftp = 262;
  const ts = d => Date.parse(d + 'T17:00:00Z')/1000;
  S.activities = [{ id:'a1', source:'fit', date:'2026-11-03', startTs: ts('2026-11-03'), name:'Seuil', durationS:3600, distanceKm:30, hasPower:true, avgPower:200, np:215, indoor:true, best:{ s5:700, m1:420, m5:320, m20:265 } }, { id:'a2', source:'fit', date:'2026-11-10', startTs: ts('2026-11-10'), name:'Sortie', durationS:7200, distanceKm:60, hasPower:true, avgPower:150, np:170, best:{ s5:810, m1:400, m5:300, m20:250 } }];
  S.challenges = [{ id:'pompes~1', name:'Pompes', unit:'reps', target:2000, step:[10], start:'2026-11-01', end:'2027-02-28', entries:{ '2026-11-05':200, '2026-12-20':20 }, log:[] }, { id:'chaise~1', name:'Chaise', unit:'min', target:300, step:[1], start:'2026-11-01', end:'2026-12-30', entries:{ '2026-11-05':12.5 }, log:[], archived:true },
    { id:'run~1', name:'Janvier course', sport:'run', unit:'km', target:120, step:[5], start:'2027-01-01', end:'2027-01-31', entries:{} }];
  Health.H.workouts = ws.filter(w => w.start_at > '2026-08-24'); Health.H.loadedAt = 1; save(); render(); });
eq(await pg.locator('[data-wr="open"]').count(), 0, 'décembre : pas de bannière pour un membre');
// base simulée : année entière
await pg.evaluate(() => { window._down = false; const q = rows => { let a = 0, z = 1e9; const o = { select: () => o, gte: () => o, lte: () => o, order: () => o, eq: () => o, limit: () => o, maybeSingle: async () => ({ data: null }), range: (x, y) => (a = x, z = y, o), then: (f, r) => Promise.resolve(_down ? { error:{ message:'hors ligne' } } : { data: rows().slice(a, z + 1), error: null }).then(f, r) }; return o; };
  const sb = { from: t => q(() => t === 'health_workouts' ? _ws : t === 'strength_sessions' ? _st : []), rpc: async () => ({ data: null }) };
  Object.defineProperty(Cloud, 'sb', { get: () => sb, configurable:true }); Object.defineProperty(Cloud, 'user', { get: () => ({ id:'me' }), configurable:true }); });
await pg.evaluate(() => { Garage.Adm.is = true; Garage.Adm.uid = 'me'; render(); }); eq(/Aperçu admin/.test(await pg.locator('.wr-ban').innerText()), true, 'décembre : aperçu pour l\'admin'); await pg.evaluate(() => { Garage.Adm.is = false; });

// nouveautés
eq(await pg.evaluate(() => News.due()), true, 'nouveautés à montrer'); await pg.evaluate(() => News.show()); eq([await pg.locator('#dlg [data-news]').count(), /janvier|2026|année/i.test(await pg.locator('#dlg').innerText())], [4, false], 'quatre nouveautés, sans dévoiler le récap'); await pg.waitForTimeout(300); await pg.screenshot({ path: out + '/news.png' });
await pg.click('[data-news="1"]'); eq(await pg.evaluate(() => [TAB, PROFILE_PANE, dlg.open, News.due()]), ['profile', 'settings', false, false], 'bouton suivi, fenêtre montrée une seule fois');

// janvier
await day('2027-01-01'); await pg.evaluate(() => { TAB = 'today'; TODAY_PANE = null; render(); }); eq(/Ton année 2026 est prête/.test(await pg.locator('.wr-ban').innerText()), true, '1er janvier : bannière pour tous'); await pg.locator('.wr-ban').screenshot({ path: out + '/wr-ban.png' });
eq(await pg.evaluate(() => News.due()), true, '1er janvier : proposé à l\'ouverture'); await pg.evaluate(() => News.show()); await pg.click('[data-news="wrap"]'); await pg.waitForSelector('.wr-p.on');
const D = await pg.evaluate(() => { const D = Wrapped.view.D; return { n: D.n, h: D.min/60, sp: D.sports.map(s => [s.l, s.n]).sort(), kcal: Math.round(D.kc.tot), est: +D.kc.est.toFixed(3), st: D.st.map(x => [x.n, x.t]), pw: [D.pw.f0, D.pw.f1, D.pw.kwh, D.pw.best[0][1], D.pw.avg], goals: D.goals.map(g => g[1]) }; });
eq([D.n, D.h], [76, 77], 'année entière, sans marche, doublon ni 2025'); eq(D.sp, [['Course à pied', 24], ['Natation', 24], ['Renfo', 25], ['Tennis', 1], ['Vélo', 2]], 'séances par sport');
eq([D.kcal, D.est], [72*600 + 300 + 720 + 1080 + 720, .016], 'calories : montre, capteur (kJ), estimation signalée'); eq([...D.st].sort(), [['Pompes', '220 reps'], ['Chaise', '12 min 30'], ['Développé couché', '18 reps']].sort(), 'exercices de renfo, Hevy compris, pompes non doublées');
eq(D.pw, [250, 262, .5, 810, 167], 'watts'); eq(D.goals, ['300 W de FTP', 'Pompes : 2\u202f000\u00a0reps', 'Janvier course : 120\u00a0km'], 'objectifs 2027');
const n = await pg.locator('.wr-p').count(); eq(n, 7, 'sept pages');
for (let i = 0; i < n; i++) { await pg.waitForTimeout(1100); await pg.screenshot({ path: out + `/wr-${i + 1}.png` }); const o = await pg.evaluate(() => { const p = document.querySelector('.wr-p.on'); return [p.scrollWidth <= p.clientWidth + 1, p.scrollHeight - p.clientHeight, p.querySelectorAll('h1 b').length]; }); eq([o[0], o[2]], [true, 0], `page ${i + 1} : rien ne dépasse, texte échappé (défilement ${o[1]} px)`); if (i < n - 1) await pg.touchscreen.tap(300, 300); }
await pg.evaluate(() => { const c = Wrapped.card(Wrapped.view.D); window._png = c.toDataURL('image/png'); }); (await import('fs')).writeFileSync(out + '/wr-card.png', Buffer.from((await pg.evaluate(() => _png)).split(',')[1], 'base64'));
await pg.touchscreen.tap(40, 300); eq(await pg.evaluate(() => Wrapped.view.i), n - 2, 'toucher à gauche : page précédente'); await pg.click('[data-wr="close"]'); eq(await pg.evaluate(() => [Wrapped.view, News.due(), /Revoir mon année/.test(document.querySelector('.wr-ban').innerText)]), [null, false, true], 'fermé, plus proposé, consultable');
// hors ligne : pas de chiffres tronqués
await pg.evaluate(() => { _down = true; }); await pg.click('[data-wr="open"]'); await pg.waitForFunction(() => !Wrapped.view); eq(await pg.locator('#wrapped.on').count(), 0, 'hors ligne : message plutôt que des chiffres faux'); await pg.evaluate(() => { _down = false; });
// sans objectif ni capteur
await pg.evaluate(() => { S.activities = []; S.challenges = []; S.profile.goalDate = '2028-01-01'; }); await pg.click('[data-wr="open"]'); await pg.waitForSelector('.wr-p.on'); eq([await pg.locator('.wr-p').count(), await pg.locator('[data-wr="goal"]').count()], [6, 1], 'sans capteur ni objectif : page watts retirée, invitation à se fixer un objectif'); await pg.keyboard.press('Escape');
await day('2027-02-01'); await pg.evaluate(() => render()); eq(await pg.locator('#app .wr-ban').count(), 0, 'février : bannière retirée');
console.log(ko ? 'ÉCHEC' : 'OK', 'erreurs', errs); await b.close(); process.exit(ko || errs.length ? 1 : 0);
