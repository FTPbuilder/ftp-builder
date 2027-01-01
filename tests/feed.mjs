// Onglet « Fil » : toutes les activités en publications, carré avec tracé et point mobile ; l'historique quitte Progression.
const pw = (await import('module')).createRequire(process.env.PW_REQUIRE || '/opt/npm-tools/node_modules/x.js')('playwright');
const assert = (c, m) => { if (!c) { console.error('ÉCHEC', m); process.exitCode = 1; } else console.log('ok', m); };
const b = await pw.chromium.launch(); const ctx = await b.newContext({ ...pw.devices['iPhone 13'] });
const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
// tuile factice : on vérifie l'assemblage du fond sans réseau
let tiles = 0; await pg.route('**/tile.openstreetmap.org/**', r => { tiles++; r.fulfill({ contentType: 'image/svg+xml', headers: { 'access-control-allow-origin': '*' }, body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#f2efe9"/><path d="M0 90L256 150M120 0V256" stroke="#f7c67a" stroke-width="6"/></svg>' }); });
// FONT = fichier woff2 de Barlow Condensed 800 italique : mesure les libellés avec la vraie police (Google Fonts absent hors ligne)
if (process.env.FONT) { const f = (await import('fs')).readFileSync(process.env.FONT).toString('base64'); await pg.route('**/fonts.googleapis.com/**', r => r.fulfill({ contentType: 'text/css', body: `@font-face{font-family:"Barlow Condensed";font-style:italic;font-weight:800;src:url(data:font/woff2;base64,${f})}` })); }
// fausse bibliothèque de carte : la première photo n'a rien reçu (réseau faible), les suivantes oui
await pg.route('**/maplibre-gl.css', r => r.fulfill({ contentType: 'text/css', body: '' }));
await pg.route('**/maplibre-gl.js', r => r.fulfill({ contentType: 'text/javascript', body: `window.SHOTS = 0; window.maplibregl = { Map: class { constructor(o){ if (window.NOGL) throw new Error('WebGL'); this.c = o.container; this.k = document.createElement('canvas'); this.k.width = this.k.height = 960; }
  on(){} jumpTo(){} triggerRepaint(){} once(e, f){ setTimeout(f, 20); } queryRenderedFeatures(){ return SHOTS++ ? [1] : []; } getCanvas(){ return this.k; } getContainer(){ return this.c; } remove(){} } };` }));
await pg.addInitScript(() => {
  const ts = s => Math.floor(Date.parse(s)/1000), days = Object.fromEntries([0,1,2,3,4,5,6].map(d => [d, { avail:true, max:75 }])), A = (id, d, o) => ({ id, date:d.slice(0, 10), startTs:ts(d), source:'intervals', ...o });
  localStorage.setItem('ftpb_state_v1', JSON.stringify({ version:1, updatedAt:Date.now(), profile:{ name:'A', sex:'M', age:28, weightKg:83, heightCm:180, ftp:260, hrMax:190, goalFtp:300, goalDate:'2027-03-05', endDate:'2027-03-15', minSessions:35, startDate:'2026-10-21', days, keyPerWeek:2, optionalPerWeek:0, testProtocol:'ramp', intensityAdj:1, ctl0:40 }, plan:[],
    activities:[
      A('v1', '2026-12-30T10:00:00+01:00', { name:'Sortie Chevreuse', durationS:9000, distanceKm:72.4, elevM:820, avgSpeed:29, avgHr:148, hasPower:false, indoor:false }),
      A('v2', '2026-12-29T19:00:00+01:00', { name:'Seuil <b>', durationS:3600, np:241, tss:78, avgHr:155, hasPower:true, indoor:true, pwSample:Array.from({ length:300 }, (_, i) => i % 60 < 40 ? 250 : 130), feel:{ rpe:8, note:'Dur mais propre' } }),
      ...Array.from({ length:12 }, (_, i) => A('o' + i, `2026-11-${10 + i}T08:00:00+01:00`, { name:'Vieille ' + i, durationS:1800, distanceKm:12, hasPower:false, indoor:false })),
    ], ftpHistory:[{ date:'2026-10-20', ftp:255, source:'initial' }], settings:{ theme:'dark' } }));
  const W = (start_at, type, duration_min, distance_km, avg_hr, o) => ({ start_at, type, duration_min, distance_km, avg_hr, source:'Strava', ...o });
  localStorage.setItem('ftpb_health_v1', JSON.stringify({ daily:[], sleep:[], workouts:[ W('2026-12-28T12:10:00+01:00', 'Natation', 46, 2.6, 135), W('2026-12-31T12:00:00+01:00', 'Course à pied', 50, 10, 152, { elevation_m:64 }), W('2026-12-31T12:20:00+01:00', 'Course à pied', 20, 4, 150) /* doublon */ ], token:null }));
  const n = 400, al = Array.from({ length:n }, (_, i) => i/n*2*Math.PI), T = (la, lo, r) => ({ v:1, lat:al.map(x => la + r*Math.sin(x)*(1 + .3*Math.cos(3*x))), lon:al.map(x => lo + 1.5*r*Math.cos(x)*(1 + .2*Math.sin(5*x))), alt:al.map(x => 100 + 70*Math.sin(2*x)), d:null, t:null, spd:null, hr:null });
  localStorage.setItem('ftpb-tracks', JSON.stringify({ [ts('2026-12-30T10:00:00+01:00')]:{ track:T(48.7, 2.03, .06), at:1 }, [ts('2026-12-31T12:00:00+01:00')]:{ track:T(48.865, 2.24, .012), at:1 } }));
});
await pg.goto(new URL('../index.html', import.meta.url).href); await pg.waitForTimeout(400);
assert((await pg.$$eval('#tabs button', x => x.map(y => y.dataset.tab))).join() === 'today,cal,feed,prog,profile', 'Fil au milieu de la barre');
for (const w of [390, 375, 320]) { await pg.setViewportSize({ width: w, height: 740 }); const o = await pg.$$eval('#tabs button', x => x.map(y => [y.querySelector('.lbl').offsetWidth, y.offsetWidth])); if (process.env.FONT) assert(o.every(([l, c]) => l <= c - 2), `libellés dans leur bouton à ${w} px : ${o.join(' ')}`); }
await pg.setViewportSize({ width: 390, height: 844 });
await pg.tap('#tabs [data-tab="feed"]'); await pg.waitForTimeout(700);
const P = await pg.$$eval('.fpost', x => x.map(y => y.innerText.replace(/\s+/g, ' '))); console.log(P.slice(0, 4));
assert(P.length === 10 && /Course à pied/.test(P[0]) && /Chevreuse/.test(P[1]) && /Seuil <b>/.test(P[2]) && /Natation/.test(P[3]), 'plus récente d\'abord, doublon retiré, 10 publications');
assert(/10 kilomètres/.test(P[0]) && /5'00 au kilomètre/.test(P[0]) && /64 mètres de D\+/.test(P[0]), 'course : distance, allure, D+'); assert(/2 600 mètres/.test(P[3]) && /241 watts/.test(P[2]) && /Dur mais propre/.test(P[2]), 'natation et home trainer');
assert((await pg.$$eval('.fbig', x => x.every(f => f.firstElementChild.offsetWidth <= f.clientWidth))) && await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'grands chiffres dans la largeur');
assert((await pg.$$eval('.fpost', x => x.slice(0, 4).map(y => y.classList[1]))).join() === 'fb,fa,fd,fc', 'une couleur par sport');
assert(await pg.locator('.fmap').count() === 2 && await pg.locator('.fspark').count() === 1, 'carré de trace sur les sorties GPS seulement, courbe sur le home trainer');
const r = await pg.locator('.fmap').first().boundingBox(); assert(Math.abs(r.width - r.height) < 1 && r.width > 300, `grand carré (${Math.round(r.width)} px)`);
const pos = () => pg.evaluate(() => document.querySelector('.fmap')._pos); const p0 = await pos(); await pg.waitForTimeout(500); const p1 = await pos();
assert(Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) > 5, 'le point avance sur le tracé'); await pg.waitForFunction(() => /OpenFreeMap/.test(document.querySelector('.fmap .fattr').textContent), null, { timeout: 15000 });
assert(tiles === 0, 'réseau faible : on réessaie le même fond, pas d\'ancien plan');
// style du fond : valide pour MapLibre, en clair et en sombre
if (process.env.SCRATCH) { const { createRequire } = await import('module'); let V = null; try { V = createRequire(process.env.SCRATCH + '/node_modules/x.js')('@maplibre/maplibre-gl-style-spec'); } catch {}
  if (V) { const e = V.validateStyleMin(await pg.evaluate(() => MapSnap.style())); assert(!e.length, `style de carte valide ${e.map(x => x.message).join(' ; ')}`); } }
// hors de l'écran, le carré rend ses canvas ; il revient en remontant
await pg.evaluate(() => scrollTo(0, 99999)); await pg.waitForTimeout(400); assert(await pg.evaluate(() => document.querySelector('.fmap').querySelectorAll('canvas').length) === 0, 'mémoire rendue hors écran');
await pg.evaluate(() => scrollTo(0, 0)); await pg.waitForTimeout(600); assert(await pg.evaluate(() => document.querySelector('.fmap').querySelectorAll('canvas').length) === 2, 'carré redessiné au retour');
if (process.env.SHOT) { await pg.waitForTimeout(1500); await pg.screenshot({ path: process.env.SHOT + '/feed.png' }); await pg.evaluate(() => scrollTo(0, 1050)); await pg.waitForTimeout(500); await pg.screenshot({ path: process.env.SHOT + '/feed2.png' }); await pg.evaluate(() => scrollTo(0, 0)); }
await pg.tap('.fpost .fhead'); await pg.waitForTimeout(200); assert(/Course à pied/.test(await pg.locator('#dlg.page').innerText()), 'toucher une publication ouvre sa page'); await pg.evaluate(() => closeDlg());
const op = await pg.evaluate(() => { const o = Feed.items().find(x => x.key === 'a:v1'); return !!o && o.gps; }); assert(op, 'sortie vélo GPS');
await pg.evaluate(() => document.querySelector('[data-feedmore]').click()); assert(await pg.locator('.fpost').count() === 16 && await pg.locator('[data-feedmore]').count() === 0, '« Voir plus » affiche le reste');
await pg.tap('#tabs [data-tab="prog"]'); await pg.waitForTimeout(200); const t = (await pg.$$eval('#app h2', x => x.map(y => y.textContent))).join(' | ');
assert(!/Historique/i.test(t) && !/Autres sports/i.test(t) && /Records de puissance/i.test(t), 'Progression : historique et autres sports retirés, le reste est là');
// compte connecté : le carré apparaît dès qu'un tracé existe, et se remplit même si la première demande échoue
const c = await pg.evaluate(async () => { let fail = 1; const T = Tracks.local(Math.floor(Date.parse('2026-12-30T10:00:00+01:00')/1000)), ts = Feed.items().filter(x => x.key.startsWith('a:o')).map(x => x.ts);
  const q = sel => { const o = { select: s => (sel = s, o), eq: () => o, order: () => o, limit: async () => sel === 'start_ts' ? { data: ts.map(start_ts => ({ start_ts })) } : fail-- > 0 ? { error: new Error('réseau') } : { data: [{ track: T }] } }; return o; };
  Object.defineProperty(Cloud, 'user', { get: () => ({ id: 'u1' }) }); Object.defineProperty(Cloud, 'sb', { get: () => ({ from: () => q() }) });
  TAB = 'feed'; Feed.reset(); render(); await new Promise(r => setTimeout(r, 300)); const k = '[data-feed="a:o11"] .fmap', sq = !!document.querySelector(k); document.querySelector(k)?.scrollIntoView(); await new Promise(r => setTimeout(r, 300));
  const wait = document.querySelector(k)?.classList.contains('load'); await new Promise(r => setTimeout(r, 4800)); return { sq, wait, cv: document.querySelector(k)?.querySelectorAll('canvas').length }; });
assert(c.sq && c.wait && c.cv === 2, 'tracé du cloud : carré immédiat, nouvel essai après un échec ' + JSON.stringify(c));
assert(!errs.length, 'aucune erreur JS ' + errs.join()); await b.close();
