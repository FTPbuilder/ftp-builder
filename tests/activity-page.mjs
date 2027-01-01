// Filtres du Fil et page d'une activité : couleurs, nom, amis, musique, retour depuis les fenêtres.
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
await pg.route(/spotify|apple\.com|deezer/, r => r.fulfill({ contentType: 'text/html', body: '<body style="background:#1db954">' }));
await pg.goto(new URL('../index.html', import.meta.url).href); await pg.waitForTimeout(300);
await pg.evaluate(() => { S.posts = undefined; const D = Social.data; D.friends = [{ a: 'u1', b: 'u2', status: 'accepted' }, { a: 'u3', b: 'u1', status: 'pending' }]; D.members = { u2: { display_name: 'Titouan <i>' }, u3: { display_name: 'Inconnu' } }; D.loaded = true; Object.defineProperty(Cloud, 'user', { get: () => ({ id: 'u1' }) }); });
await pg.tap('#tabs [data-tab="feed"]'); await pg.waitForTimeout(400);
const fil = () => pg.$$eval('.ffil button', x => x.map(y => y.innerText.replace(/\s+/g, ' ') + ':' + y.className)); const f0 = await fil(); console.log(f0);
assert(f0.length === 3 && /^14 Vélo:fa$/.test(f0[0]), 'filtres : sports du plus au moins pratiqué, à leur couleur');
await pg.evaluate(() => { const W = (d, type) => ({ start_at: `2026-12-${d}T18:00:00+01:00`, type, duration_min: 40, source: 'Strava' }); Health.H.workouts.push(W(20, 'Marche'), W(19, 'Marche'), W(18, 'Football'), W(17, 'Course à pied')); render(); });
const f1 = await fil(); console.log(f1); assert(f1.length === 4 && /^2 Autres:fx$/.test(f1[3]), 'quatrième bouton : tous les autres sports');
await pg.tap('.ffil button:nth-child(4)'); await pg.waitForTimeout(150); let t = await pg.$$eval('.fpost .fhead b', x => x.map(y => y.textContent)); assert(t.join() === 'Natation,Football', 'Autres : ' + t); 
await pg.tap('.ffil button:nth-child(1)'); await pg.waitForTimeout(150); assert(await pg.$$eval('.fpost', x => x.every(y => /f[ad]$/.test(y.classList[1]))), 'filtre Vélo'); await pg.tap('.ffil button:nth-child(1)'); await pg.waitForTimeout(150);
if (process.env.SHOT) await pg.screenshot({ path: process.env.SHOT + '/filtres.png' });
// page
await pg.evaluate(() => document.querySelector('[data-feed="a:v1"] .fhead').click()); await pg.waitForTimeout(700);
assert(await pg.evaluate(() => dlg.classList.contains('page') && dlg.offsetWidth === innerWidth && dlg.offsetHeight === innerHeight && dlgBody.scrollWidth <= dlgBody.clientWidth), 'page plein écran, sans débordement');
assert(await pg.evaluate(() => !!document.querySelector('.ppost.fa .fmap canvas') && !!document.querySelector('#editAct') && document.querySelectorAll('.pinfo .kpi').length >= 4), 'affiche, carte et toute la fiche');
await pg.tap('[data-pact="name"]'); await pg.fill('#pNameI', 'Chevreuse <b> au soleil'); await pg.tap('#pName .pbtn'); await pg.waitForTimeout(100);
assert(await pg.locator('.ppost .fhead b').innerText() === 'Chevreuse <b> au soleil', 'nom modifié');
const ch = await pg.$$eval('[data-ptag]', x => x.map(y => y.textContent)); assert(ch.join() === 'Titouan <i>', 'amis acceptés seulement : ' + ch); await pg.tap('[data-ptag]');
await pg.fill('#pMusI', 'https://example.com/x'); await pg.tap('#pMusic .pbtn'); assert(await pg.locator('.pmus').count() === 0, 'lien inconnu refusé');
await pg.fill('#pMusI', 'Écoute ça https://open.spotify.com/intl-fr/playlist/37i9dQZF1DX76Wlfdnj7AP?si=abc'); await pg.tap('#pMusic .pbtn'); await pg.waitForTimeout(200);
assert(await pg.locator('.pmus').getAttribute('src') === 'https://open.spotify.com/embed/playlist/37i9dQZF1DX76Wlfdnj7AP?theme=0', 'lecteur Spotify');
assert(await pg.locator('.ppost .fplus').innerText() === 'avec Titouan <i> · ♪ Playlist Spotify', 'amis et musique sur l\'affiche');
if (process.env.SHOT) { await pg.waitForTimeout(600); await pg.screenshot({ path: process.env.SHOT + '/page1.png' }); await pg.evaluate(() => { dlgBody.scrollTop = 760; }); await pg.waitForTimeout(300); await pg.screenshot({ path: process.env.SHOT + '/page2.png' }); await pg.evaluate(() => { dlgBody.scrollTop = 1500; }); await pg.waitForTimeout(300); await pg.screenshot({ path: process.env.SHOT + '/page3.png' }); }
// « Modifier » : fenêtre, puis retour à la page (annuler, fermer)
await pg.evaluate(() => document.querySelector('#editAct').click()); assert(await pg.evaluate(() => !dlg.classList.contains('page')), 'fenêtre Modifier'); await pg.evaluate(() => document.querySelector('#eCancel').click()); assert(await pg.evaluate(() => dlg.classList.contains('page') && !!document.querySelector('.ppost')), 'annuler : retour à la page');
await pg.evaluate(() => { document.querySelector('#editAct').click(); closeDlg(); }); await pg.waitForTimeout(200); assert(await pg.evaluate(() => dlg.open && !!document.querySelector('.ppost')), 'fermer la fenêtre : retour à la page');
await pg.evaluate(() => document.querySelector('#dlgBody > .x').click()); await pg.waitForTimeout(300);
assert(await pg.evaluate(() => !dlg.open && !document.querySelector('.pmus') && /Chevreuse <b> au soleil/.test(document.querySelector('[data-feed="a:v1"]').innerText) && document.querySelector('[data-feed="a:v1"] .fmap').querySelectorAll('canvas').length === 2), 'retour au fil : musique coupée, nom à jour, carte en place');
assert(await pg.evaluate(() => JSON.parse(localStorage.getItem('ftpb_state_v1')).posts['t' + S.activities.find(a => a.id === 'v1').startTs].tags[0].id) === 'u2', 'enregistré');
for (const k of ['w:2026-12-31T12:00:00+01:00', 'w:2026-12-28T12:10:00+01:00', 'a:v2', 'w:2026-12-18T18:00:00+01:00']) { const ok = await pg.evaluate(async k => { ActPage.open(k); await new Promise(r => setTimeout(r, 250)); const r = dlg.open && dlg.classList.contains('page') && !!document.querySelector('.ppost') && dlgBody.scrollWidth <= dlgBody.clientWidth && !!document.querySelector('.pinfo').innerText.trim(); closeDlg(); await new Promise(r => setTimeout(r, 120)); return r && !dlg.open; }, k); assert(ok, 'page ' + k); }
await pg.evaluate(() => activityDlg('v1')); assert(await pg.evaluate(() => !dlg.classList.contains('page') && !document.querySelector('.ppost')), 'ailleurs dans l\'app : fiche habituelle'); await pg.evaluate(() => closeDlg());
const mu = await pg.evaluate(() => ['https://music.apple.com/fr/album/one-more-time/697194953?i=697195462', 'https://music.apple.com/fr/playlist/pure-workout/pl.ad0ac92f9cb7411aa3dff7cb04c9ec59', 'https://www.deezer.com/fr/track/3135556', 'https://youtu.be/dQw4w9WgXcQ?si=1', 'https://music.youtube.com/playlist?list=PLabcdefghijklmnop', 'https://soundcloud.com/daftpunk/sets/ram', 'spotify:track:4uLU6hMCjMI75M1A2tKUQC', 'javascript:alert(1)', 'https://evil.com/?https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC"onload=1', 'https://spotify.link/abc'].map(u => Music.parse(u)?.src || null)); console.log(mu);
assert(mu[0] === 'https://embed.music.apple.com/fr/album/one-more-time/697194953?i=697195462&theme=dark' && /playlist\/pure-workout\/pl\.ad0/.test(mu[1]) && /track\/3135556$/.test(mu[2]) && /embed\/dQw4w9WgXcQ/.test(mu[3]) && /videoseries\?list=PLabc/.test(mu[4]) && /sets%2Fram/.test(mu[5]) && /embed\/track\/4uLU/.test(mu[6]) && mu.slice(7).every(x => x === null), 'liens reconnus et refusés');
assert(!errs.length, 'aucune erreur JS ' + errs.join()); await b.close();
