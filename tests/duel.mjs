// Progression › Duel contre moi-même : mois en cours face au même mois de l'an dernier, jour pour jour ;
// historique léger (S.duelHist) avant sa date de chargement, séances de l'app après ; vélotaf, trajets et marche exclus ; allure : plus bas = mieux.
const pw = (await import('module')).createRequire(process.env.PW_REQUIRE || '/opt/npm-tools/node_modules/x.js')('playwright');
const b = await pw.chromium.launch(); const ctx = await b.newContext({ ...pw.devices['iPhone 13'] });
const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
await pg.clock.setFixedTime(new Date('2026-11-29T20:00:00+01:00'));
await pg.addInitScript(() => {
  const days = {0:{avail:false,max:75},1:{avail:true,max:75},2:{avail:false,max:75},3:{avail:true,max:75},4:{avail:false,max:75},5:{avail:true,max:120},6:{avail:false,max:120}};
  const A = (d, t, min, km, dp = 0, x = {}) => ({ d, t, s: min*60, km, dp, tr: !!x.tr, cm: !!x.cm, w: null });
  const acts = [
    // novembre 2025 (adversaire) : 2 sorties, 1 course lente, 1 nat ; une course le 30 (après le 29 : hors duel), un trajet et une marche (exclus)
    A('2025-11-08', 'Ride', 120, 60, 500), A('2025-11-16', 'Ride', 90, 42, 200), A('2025-11-12', 'Run', 50, 9, 40), A('2025-11-20', 'Swim', 40, 2),
    A('2025-11-30', 'Run', 60, 12), A('2025-11-10', 'Ride', 15, 6.5, 30), A('2025-11-11', 'Walk', 60, 4), A('2025-11-13', 'Ride', 20, 12, 0, { cm: true }),
    // novembre 2026 (toi) : sorties plus rapides, course plus rapide, plus de nat ; vélotaf exclu
    A('2026-11-07', 'Ride', 120, 66, 450), A('2026-11-21', 'Ride', 63, 38, 108), A('2026-11-14', 'VirtualRide', 75, 40, 0, { tr: true }),
    A('2026-11-10', 'Run', 45, 9.5, 30), A('2026-11-18', 'Run', 50, 10.4, 40), A('2026-11-12', 'Swim', 40, 2.3), A('2026-11-19', 'Swim', 38, 2.2),
    A('2026-11-04', 'Ride', 14, 5.7, 60),
    // avril 2026 (pour la courbe)
    A('2026-04-12', 'Ride', 186, 100.2, 908), A('2026-04-05', 'Ride', 205, 65.2, 1983), A('2026-04-19', 'Run', 48, 10.3),
  ];
  localStorage.setItem('ftpb_state_v1', JSON.stringify({ version:2, updatedAt:Date.now(), profile:{ name:'Arnaud', sex:'M', age:36, weightKg:83, heightCm:181, ftp:270, hrMax:195, goalFtp:300, goalDate:'2027-03-05', endDate:'2027-03-15', minSessions:35, startDate:'2026-10-21', days, keyPerWeek:2, optionalPerWeek:0, testProtocol:'ramp', intensityAdj:1, ctl0:40 },
    plan:[], activities:[], ftpHistory:[{ date:'2025-10-01', ftp:240, source:'initial' }, { date:'2026-11-25', ftp:270, source:'test' }], settings:{ theme:'auto', tourSeen:true },
    duelHist:{ at:'2026-11-29', source:'strava', days:400, acts } }));
});
await pg.goto(new URL('../index.html', import.meta.url).href); await pg.waitForTimeout(400);
const out = process.env.SCRATCH || '.'; let ok = true; const assert = (c, m) => { if (!c) { ok = false; console.error('ÉCHEC', m); } else console.log('ok', m); };
const d = await pg.evaluate(() => { const x = Duel.duel('2026-11'); return { A: x.A, B: x.B, me: x.me, him: x.him, rows: x.rows.map(r => [r.l, r.a, r.b, r.win]) }; });
console.log(JSON.stringify(d.rows));
assert(d.B.n === 4 && Math.abs(d.B.bikeKm - 102) < 0.01, 'nov. 2025 jusqu\'au 29 : 4 séances, 102 km vélo (trajet, vélotaf, marche et course du 30 exclus)');
assert(d.A.n === 7 && Math.abs(d.A.bikeKm - 144) < 0.01, 'nov. 2026 : 7 séances, 144 km vélo (vélotaf exclu, home trainer compté)');
assert(Math.abs(d.A.spd - 104/(183/60)) < 0.01, 'vitesse dehors : sorties extérieures de 20 km et plus seulement');
assert(d.A.ftp === 270 && d.B.ftp === 240, 'FTP : dernier test connu à la fin de chaque période');
const pace = d.rows.find(r => /Allure course/.test(r[0])); assert(pace && pace[3] === 1, 'allure course : la plus basse gagne');
const dp = d.rows.find(r => /Dénivelé/.test(r[0])); assert(dp && dp[3] === -1, 'dénivelé : l\'an dernier gagne (700 m contre 558 m)');
await pg.click('#tabs [data-tab="prog"]'); await pg.waitForTimeout(300);
const txt = await pg.locator('.duel').innerText();
assert(/Duel contre moi-même/i.test(txt) && /nov\. 2026\s*vs\s*nov\. 2025/.test(txt) && /du 1er au 29/.test(txt), 'carte affichée dans Progression, mois en cours jour pour jour');
assert(new RegExp(`${d.me}\\s*–\\s*${d.him}`).test(txt) && d.me > d.him, `score ${d.me}–${d.him} en faveur de 2026`);
assert(/Arnaud de nov\. 2025/.test(txt), 'verdict avec le prénom et le mois de l\'adversaire');
await pg.locator('.duel').screenshot({ path: out + '/duel.png' });
await pg.click('[data-duel="prev"]'); await pg.waitForTimeout(150);
assert(/oct\. 2026\s*vs\s*oct\. 2025/.test(await pg.locator('.duel').innerText()), 'navigation : mois précédent');
assert(await pg.locator('[data-duel="next"]').isEnabled(), 'mois suivant possible depuis octobre');
await pg.click('[data-duel="next"]'); await pg.waitForTimeout(150);
assert(!(await pg.locator('[data-duel="next"]').isEnabled()), 'pas de mois futur');
assert(!errs.length, 'aucune erreur JS ' + errs.join(' | '));
await b.close(); process.exit(ok ? 0 : 1);
