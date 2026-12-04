// Roule avec un pote · vélodrome 3D : ouverture rapide avec les maquettes du Garage, lecture ×30, pause, déplacement, caméra, fermeture propre,
// repli en vue de dessus sans WebGL.
const pw = (await import('module')).createRequire(process.env.PW_REQUIRE || '/opt/npm-tools/node_modules/x.js')('playwright');
const out = process.env.SCRATCH || '.';
const fails = [], assert = (c, m) => { if (!c) { console.error('ÉCHEC', m); fails.push(m); process.exitCode = 1; } else console.log('ok', m); };
const b = await pw.chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }); const ctx = await b.newContext({ ...pw.devices['iPhone 13'] });
const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (/warn|error/.test(m.type()) && !/GL Driver|GPU stall/.test(m.text())) console.log('[console]', m.type(), m.text().slice(0, 300)); });
for (const f of ['build/three.min.js', 'examples/js/controls/OrbitControls.js', 'examples/js/environments/RoomEnvironment.js', 'examples/js/loaders/GLTFLoader.js', 'examples/js/loaders/DRACOLoader.js', 'examples/js/libs/meshopt_decoder.js'])
  await pg.route('**/three@0.147.0/' + f, r => r.fulfill({ path: out + '/node_modules/three/' + f, contentType: 'application/javascript' }));
await pg.goto(new URL('../index.html', import.meta.url).href);
await pg.waitForFunction(() => window.FTPB?.Velodrome);
await pg.evaluate(() => { document.querySelector('#splash')?.remove(); window.SPLASH_ON = false; });

// deux sorties d'1 h et 1 h 10, l'une sans FC, l'autre sur le vélo de CLM de son propriétaire
const open = () => pg.evaluate(async () => {
  const V = FTPB.Velodrome, ser = (n, f) => Array.from({ length: n }, (_, i) => f(i));
  const A = V.source({ pw: ser(300, i => 240 + 40*Math.sin(i/9)), hr: ser(300, i => 140 + i/10), sample_secs: 3600, duration_s: 3600, weight_kg: 83, bike: { model: 'aero', look: { paint: 'volcan', name: 'ARNAUD' } } }, 'Arnaud', 0);
  const B = V.source({ pw: ser(300, () => 225), sample_secs: 4200, duration_s: 4200, weight_kg: 70, bike: { model: 'clm', look: { paint: 'ciel' } } }, 'Thomas', 1);
  const t0 = performance.now(), kind = await V.open({ title: 'jeudi 10 déc. · Sweet spot', riders: [A, B] }); return { kind, ms: performance.now() - t0 };
});
const o = await open();
assert(o.kind === '3d', 'vélodrome en 3D');
const LIM = process.env.CI ? 12000 : 3000; // CI : rendu logiciel (SwiftShader), bien plus lent qu'un téléphone
assert(o.ms < LIM, `ouvert en ${Math.round(o.ms)} ms (< ${LIM/1000} s)`);
assert(await pg.locator('#fsDlg .velo-stage canvas').count() === 1 && await pg.locator('#fsDlg .velo-lab').count() === 2, 'une scène, deux étiquettes de noms');
await pg.waitForTimeout(600);
const s1 = await pg.evaluate(() => FTPB.Velodrome.state);
assert(s1.playing && s1.speed === 10 && s1.t > (process.env.CI ? .3 : 2), `lecture automatique en ×10 (t = ${s1.t.toFixed(1)} s)`);
await pg.screenshot({ path: out + '/velodrome.png' });

await pg.click('[data-velo-x="30"]'); const ta = await pg.evaluate(() => FTPB.Velodrome.state.t); await pg.waitForTimeout(1000); const tb = await pg.evaluate(() => FTPB.Velodrome.state);
assert(tb.speed === 30 && tb.t - ta > 5, `×30 en 3D : la lecture accélère (${(tb.t - ta).toFixed(1)} s en ~1 s)`); // mesure précise de la vitesse en vue de dessus, plus bas (la CI rend la 3D très lentement)
await pg.click('[data-velo="play"]'); const p1 = await pg.evaluate(() => FTPB.Velodrome.state.t); await pg.waitForTimeout(400); const p2 = await pg.evaluate(() => FTPB.Velodrome.state.t);
assert(p1 === p2 && !(await pg.evaluate(() => FTPB.Velodrome.state.playing)), 'pause');
await pg.evaluate(() => { const s = document.querySelector('.velo-seek'); s.value = 3000; s.dispatchEvent(new Event('input', { bubbles: true })); }); await pg.waitForTimeout(150);
const s2 = await pg.evaluate(() => ({ st: FTPB.Velodrome.state, gap: document.querySelector('.velo-gap').textContent, rows: [...document.querySelectorAll('.velo-r')].map(r => r.innerText.replace(/\s+/g, ' ')) }));
assert(Math.abs(s2.st.t - 3000) < 1 && s2.st.riders[0].d > 25000, `déplacement à 50 min (${(s2.st.riders[0].d/1000).toFixed(1)} km)`);
assert(/^(Arnaud|Thomas) \+\d+ m/.test(s2.gap) && s2.rows.length === 2 && /W/.test(s2.rows[0]) && /bpm/.test(s2.rows[0]) && /km\/h/.test(s2.rows[1]), `bandeau : « ${s2.gap} » · ${s2.rows.join(' | ')}`);
await pg.click('[data-velo="cam"]'); await pg.waitForTimeout(300);
assert(await pg.evaluate(() => FTPB.Velodrome.state.mode) === 'over' && await pg.locator('[data-velo="cam"]').innerText() === 'Suivre', "vue d'ensemble, puis retour possible au suivi");
await pg.screenshot({ path: out + '/velodrome-over.png' });
await pg.evaluate(() => { const s = document.querySelector('.velo-seek'); s.value = 4200; s.dispatchEvent(new Event('input', { bubbles: true })); }); await pg.waitForTimeout(150);
assert(/terminé en 1:00:00/.test(await pg.locator('.velo-r[data-k="0"]').innerText()), 'la sortie la plus courte s\'affiche terminée');
await pg.click('#fsDlg [data-fsclose]'); await pg.waitForTimeout(200);
assert(await pg.evaluate(() => FTPB.Velodrome.state === null && !document.getElementById('fsDlg').open && !document.querySelector('.velo-stage')), 'fermeture : animation arrêtée, scène libérée');

// sans WebGL : vue de dessus
const k2 = await pg.evaluate(async () => {
  const gc = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function(t, ...a){ return /webgl/.test(t) ? null : gc.call(this, t, ...a); };
  const V = FTPB.Velodrome, A = V.source({ pw: Array(300).fill(200), sample_secs: 3600, duration_s: 3600, weight_kg: 75 }, 'A', 0), B = V.source({ spd: Array(300).fill(30), sample_secs: 3600, duration_s: 3600, weight_kg: 75 }, 'B', 1);
  const kind = await V.open({ title: 'test', riders: [A, B] }); HTMLCanvasElement.prototype.getContext = gc; await new Promise(r => setTimeout(r, 300));
  return { kind, dots: document.querySelectorAll('.velo-2d .velo-dot').length, cam: document.querySelector('[data-velo="cam"]').hidden, rowB: document.querySelector('.velo-r[data-k="1"]').innerText };
});
assert(k2.kind === '2d' && k2.dots === 2 && k2.cam, 'sans WebGL : vue de dessus avec les deux cyclistes');
assert(/vitesse enregistrée/.test(k2.rowB), 'sans capteur de puissance : « vitesse enregistrée »');
// vitesse de lecture mesurée avec l'horloge de la page (vue de dessus : images rapides même sans GPU)
const rate = await pg.evaluate(async () => { document.querySelector('[data-velo-x="30"]').click(); await new Promise(r => setTimeout(r, 300));
  const a = [FTPB.Velodrome.state.t, performance.now()]; await new Promise(r => setTimeout(r, 2000)); const b = [FTPB.Velodrome.state.t, performance.now()]; return (b[0] - a[0])/((b[1] - a[1])/1000); });
assert(rate > 22 && rate < 38, `×30 : ${rate.toFixed(1)} s de sortie par seconde`);
await pg.evaluate(() => document.getElementById('fsDlg').close());
assert(!errs.length, 'aucune erreur JS ' + errs.join(' | '));
if (fails.length) console.error('ÉCHECS :', fails.join(' | ')); // en dernier : visible dans le résumé de run-all
await b.close();
