// Défis de sport : km ou minutes de course, vélo, natation lus dans les séances ; saisie à la main sans double compte ; période ; partage et classement entre amis
const pw = (await import('module')).createRequire(process.env.PW_REQUIRE || '/opt/npm-tools/node_modules/x.js')('playwright');
const out = process.env.SCRATCH || '.';
const b = await pw.chromium.launch(); const ctx = await b.newContext({ ...pw.devices['iPhone 13'], timezoneId: 'Europe/Paris' });
const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('dialog', d => d.accept());
let ko = 0; const eq = (a, w, m) => { const x = JSON.stringify(a), y = JSON.stringify(w); if (x !== y) ko++; console.log(x === y ? '✔' : '✘', m, x === y ? '' : `${x} ≠ ${y}`); };
await pg.clock.install({ time: new Date('2026-12-30T21:00:00+01:00') });
await pg.goto('file://' + new URL('../index.html', import.meta.url).pathname);
await pg.waitForFunction(() => typeof Onboard !== 'undefined' && Cloud.ready); await pg.evaluate(o => Onboard.finish({ ...Onboard.draft(), ...o }, { quick:true }), { age:28, weightKg:83, ftp:255, goalFtp:300, startDate:'2026-10-21' });
await pg.waitForSelector('#tabs:not(.hidden)');
const W = (d, type, km, min) => ({ start_at: d + 'T11:00:00+00:00', end_at: null, type, distance_km: km, duration_min: min });
const tot = id => pg.evaluate(id => +chTotal(S.challenges.find(c => c.id.startsWith(id))).toFixed(2), id);

// 1. création : janvier proposé par défaut fin décembre, pas encore commencé
await pg.evaluate(() => { S.challenges = []; render(); }); await pg.click('.home [data-pane=defis]');
await pg.click('[data-chnew]'); eq(await pg.inputValue('#chNDur'), 'm1', 'fin de mois : mois suivant proposé');
await pg.selectOption('#chNUnit', 'min'); eq(await pg.inputValue('#chNTarget'), '600', 'objectif par défaut en minutes'); await pg.selectOption('#chNUnit', 'km');
await pg.fill('#chNName', 'Janvier course'); await pg.fill('#chNTarget', '120'); await pg.screenshot({ path: out + '/sport-new.png' }); await pg.click('#chNGo');
const c = await pg.evaluate(() => { const { start, end, sport, unit, target } = S.challenges[0]; return { start, end, sport, unit, target }; });
eq(c, { start:'2027-01-01', end:'2027-01-31', sport:'run', unit:'km', target:120 }, 'défi course de janvier');
eq(/Commence le/.test(await pg.locator('.dcard.open').innerText()), true, 'annonce le départ');

// 2. séances lues toutes seules : bon sport, bonne période
await pg.clock.setFixedTime(new Date('2027-01-10T20:00:00+01:00'));
await pg.evaluate(ws => { Health.H.workouts = ws; Health.H.loadedAt = 1; SportCh.refresh(); render(); }, [W('2026-12-31', 'Course à pied', 9, 50), W('2027-01-04', 'Course à pied', 8.2, 45), W('2027-01-06', 'Trail', 12.4, 80), W('2027-01-06', 'Natation', 2, 40), W('2027-01-07', 'Marche', 5, 60)]);
eq(await tot('run'), 20.6, 'km de course de janvier seulement');
eq(/20,6 km/.test(await pg.locator('.dcard.open').innerText()), true, 'carte à jour');
// 3. saisie à la main : autre jour ajouté ; même jour qu'une séance refusé ; séance importée ensuite non doublée
await pg.evaluate(() => { const id = S.challenges[0].id; chAdd(id, 5, '2027-01-08'); chAdd(id, 8, '2027-01-04'); }); eq(await tot('run'), 25.6, 'saisie à la main sans double compte');
await pg.evaluate(w => { Health.H.workouts.push(w); SportCh.refresh(); render(); }, W('2027-01-08', 'Course à pied', 5.3, 30)); eq(await tot('run'), 25.9, 'séance importée après la saisie : une seule fois');
await pg.evaluate(() => chEditDlg(S.challenges[0].id)); eq(/8,2 km · Course à pied/.test(await pg.locator('#dlg').innerText()), true, 'séances listées dans le détail');
await pg.screenshot({ path: out + '/sport-detail.png' }); await pg.evaluate(() => closeDlg());
// 4. séances pas chargées (autre appareil) puis sorties de la fenêtre de 130 jours : le total reste
await pg.evaluate(() => { Health.H.workouts = []; Health.H.loadedAt = 0; SportCh.refresh(); }); eq(await tot('run'), 25.9, 'séances pas encore chargées');
// séance supprimée : retirée du défi une fois les séances rechargées
await pg.evaluate(ws => { Health.H.workouts = ws; Health.H.loadedAt = 1; SportCh.refresh(); }, [W('2027-01-04', 'Course à pied', 8.2, 45), W('2027-01-06', 'Trail', 12.4, 80), W('2027-01-06', 'Natation', 2, 40)]); eq(await tot('run'), 25.6, 'séance supprimée retirée, saisie gardée');
// 5. natation en minutes et vélo en km (home trainer compris, vélotaf exclu)
await pg.evaluate(() => { const mk = (id, sport, unit) => ({ id, name:id, sport, unit, target:100, step:[1,2,3], start:'2027-01-01', end:'2027-01-31', entries:{} });
  S.challenges.push(mk('swim~1', 'swim', 'min'), mk('bike~1', 'bike', 'km'));
  const A = (id, date, km, cat) => ({ id, date, startTs: Date.parse(date + 'T09:00:00Z')/1000, name:id, durationS:3600, distanceKm:km, cat, indoor: cat === 'ht', source:'manual' });
  S.activities.push(A('x1', '2027-01-03', 60, 'out'), A('x2', '2027-01-05', 30, 'ht'), A('x3', '2027-01-06', 6, 'taf')); save(); render(); });
eq([await tot('swim'), await tot('bike')], [40, 90], 'natation en minutes, vélo en km');
await pg.screenshot({ path: out + '/sport-cards.png', fullPage: true });

// 6. partage : base simulée
await pg.evaluate(() => { const db = window._db = { members:[{ user_id:'me', display_name:'Arnaud' }, { user_id:'u2', display_name:'Titouan' }], friendships:[{ a:'me', b:'u2', status:'accepted' }], shared_challenges:[], challenge_members:[], rpc:[] };
  const q = t => { let rows = db[t] || [], upd = null, f = []; const run = () => { const r = rows.filter(x => f.every(([k, v]) => x[k] === v)); if (upd) r.forEach(x => Object.assign(x, upd)); return { data: r.map(x => ({ ...x })), error: null }; };
    const o = { select: () => o, order: () => o, gte: () => o, eq: (k, v) => (f.push([k, v]), o), update: u => (upd = u, o), insert: () => o, maybeSingle: async () => ({ data: run().data[0] || null }), then: (a, b) => Promise.resolve(run()).then(a, b) }; return o; };
  const sb = { from: q, rpc: async (fn, a) => { db.rpc.push([fn, a]); const id = 'c' + db.rpc.length; db.shared_challenges.push({ id, owner:'me', kind:a.p_kind, name:a.p_name, unit:a.p_unit, sport:a.p_sport || null, start_date:a.p_start, end_date:a.p_end });
    db.challenge_members.push({ challenge_id:id, user_id:'me', status:'joined', start_val:0, goal:a.p_goal, progress:0 }, ...a.p_invitees.map(u => ({ challenge_id:id, user_id:u, status:'invited' }))); return { data:id, error:null }; } };
  Object.defineProperty(Cloud, 'sb', { get: () => sb, configurable: true }); Object.defineProperty(Cloud, 'user', { get: () => ({ id:'me' }), configurable: true }); });
await pg.evaluate(() => Social.load()); await pg.evaluate(() => chEditDlg(S.challenges[0].id)); await pg.click('#chShare'); await pg.check('.socInv3'); await pg.click('#socShareOk'); await pg.waitForSelector('.soc-ch');
eq(await pg.evaluate(() => { const [fn, a] = _db.rpc[0]; return [fn, a.p_kind, a.p_sport, a.p_unit, a.p_goal, a.p_invitees]; }), ['social_create_challenge', 'sport', 'run', 'km', 120, ['u2']], 'défi envoyé');
eq(await pg.evaluate(() => [S.challenges.length, S.challenges[0].id, S.challenges[0].shared]), [3, 'sh-c1', 'c1'], 'pas de défi en double');
eq(await pg.evaluate(() => _db.challenge_members[0].progress), 25.6, 'total envoyé aux amis');
await pg.evaluate(async () => { Object.assign(_db.challenge_members[1], { status:'joined', goal:60, progress:30, start_val:0 }); await Social.load(); render(); });
const lb = await pg.locator('.soc-ch').innerText(); eq(/1[\s\S]*Titouan[\s\S]*50 %[\s\S]*30 km[\s\S]*Arnaud[\s\S]*21 %[\s\S]*25,6 km/.test(lb), true, 'classement en % de son objectif'); if (ko) console.log(lb);
await pg.locator('.soc-ch').screenshot({ path: out + '/sport-shared.png' });
// téléphone neuf : le total ne recule pas avant le chargement des séances
await pg.evaluate(async () => { Health.H.workouts = []; Health.H.loadedAt = 0; S.challenges = S.challenges.filter(c => !c.shared); await Social.load(); });
eq(await pg.evaluate(() => [_db.challenge_members[0].progress, S.challenges.find(c => c.shared).sport]), [25.6, 'run'], 'nouvel appareil : défi recréé, total gardé');
// invitation reçue : objectif de l'auteur proposé
await pg.evaluate(async () => { _db.shared_challenges.push({ id:'z', owner:'u2', kind:'sport', name:'Nat', unit:'km', sport:'swim', start_date:'2027-01-01', end_date:'2027-01-31' }); _db.challenge_members.push({ challenge_id:'z', user_id:'u2', status:'joined', goal:14, progress:1, start_val:0 }, { challenge_id:'z', user_id:'me', status:'invited' }); await Social.load(); render(); });
await pg.click('[data-soc="join"][data-c="z"]'); eq(await pg.inputValue('#socJG'), '14', "objectif de l'ami proposé"); await pg.click('#socJoin'); await pg.waitForFunction(() => S.challenges.some(c => c.id === 'sh-z'));
// nouveau défi depuis « Défis partagés »
await pg.click('[data-soc="new"]'); await pg.selectOption('#socSport', 'bike'); eq([await pg.inputValue('#socCName'), await pg.inputValue('#socSG')], ['Défi vélo', '400'], 'nom et objectif suivent le sport'); await pg.screenshot({ path: out + '/sport-shared-new.png' });
await pg.click('#socKind [data-k="renfo"]'); await pg.click('#socCreate'); await pg.waitForFunction(() => _db.rpc.length === 2); eq(await pg.evaluate(() => [_db.rpc[1][1].p_kind, 'p_sport' in _db.rpc[1][1]]), ['renfo', false], 'défi renfo inchangé');
// défi supprimé par son auteur : la carte redevient gérable
await pg.evaluate(async () => { _db.challenge_members = _db.challenge_members.filter(r => r.challenge_id !== 'c1'); _db.shared_challenges = _db.shared_challenges.filter(r => r.id !== 'c1'); await Social.load(); chEditDlg('sh-c1'); }); eq(await pg.locator('#chStop').count(), 1, 'défi supprimé par l\'auteur : arrêt possible');
await pg.evaluate(() => { closeDlg(); TODAY_PANE = null; render(); }); await pg.screenshot({ path: out + '/sport-home.png' });
console.log(ko ? 'ÉCHEC' : 'OK', 'erreurs', errs); await b.close(); process.exit(ko || errs.length ? 1 : 0);
