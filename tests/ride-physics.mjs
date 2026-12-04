// Roule avec un pote · modèle physique du vélodrome : vitesse d'équilibre crédible, écart affiché = écart calculé, trous de puissance sans saut,
// sortie sans capteur de puissance (vitesse enregistrée), roue libre après la fin.
const pw = (await import('module')).createRequire(process.env.PW_REQUIRE || '/opt/npm-tools/node_modules/x.js')('playwright');
const assert = (c, m) => { if (!c) { console.error('ÉCHEC', m); process.exitCode = 1; } else console.log('ok', m); };
const b = await pw.chromium.launch(); const ctx = await b.newContext({ ...pw.devices['iPhone 13'] });
const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
await pg.route('**/three@0.147.0/**', r => r.abort()); // pas de 3D ici : le lecteur passe en vue de dessus
await pg.goto(new URL('../index.html', import.meta.url).href);
await pg.waitForFunction(() => window.FTPB?.Velodrome);

const r = await pg.evaluate(() => {
  const V = FTPB.Velodrome, flat = (w, n = 300) => Array(n).fill(w);
  const A = V.source({ pw: flat(250), hr: flat(150), sample_secs: 3600, duration_s: 3600, weight_kg: 75 }, 'A', 0);
  const sA = V.simulate(A, 3640), vSteady = sA.vel[1800]*3.6;
  // trou de puissance (36 s à 0 W) au milieu : décélération continue, pas de saut
  const gapPw = flat(250); for (let i = 150; i < 153; i++) gapPw[i] = 0;
  const G = V.source({ pw: gapPw, sample_secs: 3600, duration_s: 3600, weight_kg: 75 }, 'G', 1), sG = V.simulate(G, 3600);
  let maxJump = 0; for (let i = 60; i < 3600; i++) maxJump = Math.max(maxJump, Math.abs(sG.vel[i] - sG.vel[i - 1]));
  const vGapMin = Math.min(...Array.from(sG.vel.slice(1800, 1850)))*3.6;
  // sans capteur de puissance : suit la vitesse enregistrée
  const Sp = V.source({ spd: flat(30), sample_secs: 3600, duration_s: 3600, weight_kg: 80 }, 'S', 1), sS = V.simulate(Sp, 3640);
  // après la fin : roue libre jusqu'à l'arrêt
  const after = sA.vel[3639]*3.6;
  return { vSteady, maxJump, vGapMin, spd: sS.vel[1800]*3.6, after, d1h: sA.dist[3600], hasP: A.hasPower, hasP2: Sp.hasPower };
});
assert(r.vSteady > 38 && r.vSteady < 42, `250 W / 75 kg en régime établi ≈ 40 km/h (${r.vSteady.toFixed(1)} km/h)`);
assert(r.d1h > 37000 && r.d1h < 42000, `≈ 39 km en 1 h (${Math.round(r.d1h)} m)`);
assert(r.maxJump < .6, `après le départ arrêté, pas de saut de vitesse (variation max ${r.maxJump.toFixed(2)} m/s par seconde)`);
assert(r.vGapMin < 36 && r.vGapMin > 20, `trou de 36 s sans puissance : ralentit en roue libre sans s'arrêter (${r.vGapMin.toFixed(1)} km/h)`);
assert(Math.abs(r.spd - 30) < .5 && !r.hasP2 && r.hasP, `sans capteur : suit la vitesse enregistrée (${r.spd.toFixed(1)} km/h)`);
assert(r.after < r.vSteady - 5, `après la fin : roue libre (${r.after.toFixed(1)} km/h)`);

// écart affiché en fin de rejeu = différence des distances calculées (SC-004)
const g = await pg.evaluate(async () => {
  const V = FTPB.Velodrome, flat = (w, n = 300) => Array(n).fill(w);
  const A = V.source({ pw: flat(260), sample_secs: 3600, duration_s: 3600, weight_kg: 75 }, 'Arnaud', 0), B = V.source({ pw: flat(230), sample_secs: 3600, duration_s: 3600, weight_kg: 70 }, 'Thomas', 1);
  const kind = await V.open({ title: 'test', riders: [A, B], autoplay: false });
  const seek = document.querySelector('.velo-seek'); seek.value = seek.max; seek.dispatchEvent(new Event('input', { bubbles: true }));
  await new Promise(r => setTimeout(r, 200));
  const st = V.state, calc = st.riders[0].d - st.riders[1].d, txt = document.querySelector('.velo-gap').textContent;
  V.close(); document.getElementById('fsDlg').close();
  return { kind, calc, txt };
});
const shown = +(g.txt.match(/\+(\d+) m/) || [])[1];
assert(g.kind === '2d', 'sans three.js : vue de dessus');
assert(/^Arnaud \+/.test(g.txt) && Math.abs(shown - g.calc) <= Math.max(1, g.calc*.02), `écart affiché « ${g.txt} » = écart calculé ${Math.round(g.calc)} m (± 2 %)`);
assert(!errs.length, 'aucune erreur JS ' + errs.join(' | '));
await b.close();
