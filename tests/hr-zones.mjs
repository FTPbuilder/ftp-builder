// Zones de fréquence cardiaque : temps et plages par zone dans les fiches course et vélo.
const pw = (await import('module')).createRequire(process.env.PW_REQUIRE || '/opt/npm-tools/node_modules/x.js')('playwright');
const assert = (c, m) => { if (!c) { console.error('ÉCHEC', m); process.exitCode = 1; } else console.log('ok', m); };
const b = await pw.chromium.launch(); const ctx = await b.newContext({ ...pw.devices['iPhone 13'] });
const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
await pg.clock.setFixedTime(new Date('2027-01-01T14:00:00+01:00'));
await pg.addInitScript(() => {
  const days = Object.fromEntries([0,1,2,3,4,5,6].map(d => [d, { avail: true, max: 75 }]));
  const hr = Array.from({ length: 300 }, (_, i) => i < 60 ? 110 : i < 180 ? 140 : i < 270 ? 165 : 175);
  localStorage.setItem('ftpb_state_v1', JSON.stringify({ version:1, updatedAt:Date.now(), profile:{ name:'A', sex:'M', age:28, weightKg:83, heightCm:180, ftp:260, hrMax:190, goalFtp:300, goalDate:'2027-03-05', endDate:'2027-03-15', minSessions:35, startDate:'2026-10-21', days, keyPerWeek:2, optionalPerWeek:0, testProtocol:'ramp', intensityAdj:1, ctl0:40 }, plan:[],
    activities:[{ id:'v1', date:'2026-12-30', name:'Sortie', durationS:3000, sampleSecs:3000, hasPower:false, indoor:true, source:'fit', startTs:1798614000, avgHr:147, maxHr:177, hrSample:hr }], ftpHistory:[{ date:'2026-10-20', ftp:255, source:'initial' }], settings:{ theme:'auto' } }));
  localStorage.setItem('ftpb_health_v1', JSON.stringify({ daily:[], sleep:[], workouts:[{ start_at:'2026-12-31T12:00:00+01:00', type:'Course à pied', duration_min:50, distance_km:8.3, avg_hr:150, source:'Strava' }], token:null }));
});
await pg.goto(new URL('../index.html', import.meta.url).href); await pg.waitForTimeout(300);
const rows = s => pg.$$eval(`${s} .hzrow`, rs => rs.map(r => [...r.children].filter(c => !c.classList.contains('hzbar')).map(c => c.textContent).join(' | ')));

// limites : 190 bpm -> 114 / 133 / 152 / 171 ; une pause de 10 min ne compte pas, une FC muette non plus
const u = await pg.evaluate(() => ({ r: [0,1,2,3,4].map(i => HrZones.range(i, 190)), z: HrZones.times([0,10,20,30,40,640,650,660], [113,113,114,132,133,171,0,171], 190), none: HrZones.html([0,1,2], [0,0,0]) }));
assert(u.r.join(' ') === '< 114 114–132 133–151 152–170 ≥ 171', 'plages en bpm : ' + u.r.join(' '));
assert(u.z.join() === '10,20,10,0,10', 'limites, pause et FC muette : ' + u.z.join()); assert(u.none === '', 'sans FC : rien');

await pg.evaluate(() => activityDlg('v1')); await pg.waitForTimeout(200);
const v = await rows('#dlg'); console.log(v);
assert(v.length === 5 && /09:50 \| 20 % \| < 114/.test(v[0]) && /20:00 \| 40 % \| 133–151/.test(v[2]) && /^Z2 \| 00:00 \| 0 %/.test(v[1]), 'fiche vélo : temps par zone');
if (process.env.SHOT) await pg.locator('#dlg .hzones').screenshot({ path: process.env.SHOT + '/bike.png' });
await pg.evaluate(() => closeDlg());

await pg.evaluate(() => { const x = sportSessions().find(s => s.sport === 'run'), t = Array.from({ length: 1001 }, (_, i) => i*3);
  _lapsCache[x.ref] = { v:2, intervals:[], s:{ t, d: t.map(s => s*2.77), hr: t.map(s => Math.round(Math.min(150, 105 + s/8) + 22*Math.sin(s/260) + 3*Math.sin(s/17))) } }; sportSessionDlg(x.ref); });
await pg.waitForSelector('#rcViz .hzones'); const r = await rows('#rcViz'); console.log(r);
const sum = r.map(l => l.split(' | ')[1].split(':').reduce((a, n) => a*60 + +n, 0)).reduce((a, c) => a + c, 0);
assert(r.length === 5 && Math.abs(sum - 3000) <= 3, `fiche course : les zones font la durée (${sum} s)`);
assert(await pg.locator('#rcViz .hzb').count() === 100, 'fiche course : courbe en bâtonnets');
assert(await pg.evaluate(() => { const d = document.querySelector('#dlg'); return d.scrollWidth <= d.clientWidth; }), 'pas de débordement sur iPhone');
if (process.env.SHOT) { await pg.locator('#rcViz').screenshot({ path: process.env.SHOT + '/run.png' });
  await pg.evaluate(() => { document.documentElement.dataset.theme = 'dark'; }); await pg.locator('#rcViz .hzones').screenshot({ path: process.env.SHOT + '/dark.png' }); }
await pg.evaluate(() => { S.profile.hrMax = ''; });
assert(/estimée sur tes séances/.test(await pg.evaluate(() => HrZones.ofActivity(S.activities[0]))), 'sans FC max au profil : estimation signalée');
assert(!errs.length, 'aucune erreur JS ' + errs.join()); await b.close();
