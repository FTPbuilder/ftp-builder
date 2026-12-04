"use strict";
// FTP Builder · Vélodrome (spec 002) : rejeu de deux sorties côte à côte sur une piste de 250 m.
/* ============ Velodrome ============
   Vitesse : modèle énergétique pas à pas (0,2 s), piste plate en bois, sans vent :
     d(½·m·v²)/dt = η·P − (½·ρ·CdA·v² + Crr·m·g)·v    m = poids + 8 kg, η = 0,976, ρ = 1,2, CdA = 0,30 m², Crr = 0,0025
   Sans puissance mesurée : la vitesse enregistrée, lissée. Après la fin d'une sortie : roue libre jusqu'à l'arrêt.
   Piste : 2 lignes droites de 40 m, 2 virages de 85 m (rayon ≈ 27 m à la corde), relevés à 42° (12° en ligne droite).
   Sources : { name, k, weightKg, duration, hasPower, bike, pw(t), hr(t), spd(t) } — en phase 2 (direct), la même interface
   sera alimentée en temps réel. Rendu 3D (three.js + maquettes Bike3D) ou, à défaut, vue de dessus en SVG. */
const Velodrome = (() => {
  const PHY = { g: 9.81, rho: 1.2, cda: .30, crr: .0025, eta: .976, bikeKg: 8, dt: .2 };
  const LAP = 250, STR = 40, BEND = (LAP - 2*STR)/2, R = BEND/Math.PI, WIDTH = 7, INNER = -.2;
  const LANE = [.7, 1.75], BANK_B = 42*Math.PI/180, BANK_S = 12*Math.PI/180, TRANS = 14, WHEEL_R = .34;
  const COL = ['#ff8a4c', '#4f8cff'], SPEEDS = [1, 10, 30, 60];
  let st = null, view = null, raf = 0;

  /* ---------- sources et simulation ---------- */
  function source(row, name, k = 0){
    const base = row.pw?.length ? row.pw : row.spd || [], cover = +row.sample_secs || +row.duration_s || base.length || 1;
    const at = (arr, t) => { if (!arr || !arr.length || !(t >= 0) || t >= cover) return null; const step = cover/arr.length, u = clamp(t/step - .5, 0, arr.length - 1), i = Math.floor(u), f = u - i;
      const a = +arr[i] || 0, b = +arr[Math.min(i + 1, arr.length - 1)] || 0; return a + (b - a)*f; };
    return { name, k, weightKg: clamp(+row.weight_kg || 75, 30, 200), duration: cover, hasPower: !!row.pw?.length, hasHr: !!row.hr?.length, bike: row.bike || null,
      pw: t => at(row.pw, t), hr: t => at(row.hr, t), spd: t => at(row.spd, t) };
  }
  // → { dist, vel } échantillonnés chaque seconde de 0 à T
  function simulate(src, T){
    const m = src.weightKg + PHY.bikeKg, N = Math.max(1, Math.ceil(T)), dist = new Float64Array(N + 1), vel = new Float32Array(N + 1), sub = Math.round(1/PHY.dt), dt = 1/sub;
    let v = 0, x = 0, t = 0;
    for (let s = 0; s < N; s++) {
      for (let k = 0; k < sub; k++, t += dt) {
        if (src.hasPower) {
          const P = t < src.duration ? Math.max(0, src.pw(t) || 0) : 0, F = .5*PHY.rho*PHY.cda*v*v + PHY.crr*m*PHY.g;
          const E = .5*m*v*v + (PHY.eta*P - F*v)*dt; v = E > 0 ? Math.sqrt(2*E/m) : 0;
        } else {
          const tgt = t < src.duration ? Math.max(0, src.spd(t) || 0)/3.6 : 0;
          v = tgt >= v ? v + (tgt - v)*Math.min(1, dt/1.5) : Math.max(tgt, v - (PHY.crr*PHY.g + .5*PHY.rho*PHY.cda*v*v/m)*dt*4); // décélère comme en roue libre, un peu freinée
        }
        x += v*dt;
      }
      dist[s + 1] = x; vel[s + 1] = v;
    }
    return { dist, vel, T: N };
  }
  const lerpArr = (a, t) => { const i = Math.min(a.length - 2, Math.max(0, Math.floor(t))), f = clamp(t - i, 0, 1); return a[i] + (a[i + 1] - a[i])*f; };

  /* ---------- géométrie de la piste ---------- */
  // s : abscisse sur la corde, modulo 250 m → point de la corde, direction f, normale extérieure n, virage ou non
  function path(s){
    s = ((s % LAP) + LAP) % LAP;
    if (s < STR) return { x: -STR/2 + s, z: R, fx: 1, fz: 0, nx: 0, nz: 1, bend: false };
    if (s < STR + BEND) { const p = (s - STR)/R; return { x: STR/2 + R*Math.sin(p), z: R*Math.cos(p), fx: Math.cos(p), fz: -Math.sin(p), nx: Math.sin(p), nz: Math.cos(p), bend: true }; }
    if (s < 2*STR + BEND) { const d = s - STR - BEND; return { x: STR/2 - d, z: -R, fx: -1, fz: 0, nx: 0, nz: -1, bend: false }; }
    const p = Math.PI + (s - 2*STR - BEND)/R; return { x: -STR/2 + R*Math.sin(p), z: R*Math.cos(p), fx: Math.cos(p), fz: -Math.sin(p), nx: Math.sin(p), nz: Math.cos(p), bend: true };
  }
  const smooth = x => { x = clamp(x, 0, 1); return x*x*(3 - 2*x); };
  function bank(s){
    s = ((s % LAP) + LAP) % LAP; let w = 0;
    for (const a of [STR, 2*STR + BEND]) { const b = a + BEND, ss = s < a - TRANS ? s + LAP : s; w = Math.max(w, smooth((ss - a + TRANS/2)/TRANS)*smooth((b + TRANS/2 - ss)/TRANS)); }
    return BANK_S + (BANK_B - BANK_S)*w;
  }
  // point de la piste à u mètres du bord intérieur, le long de la pente
  function pt(s, u){ const P = path(s), b = bank(s), r = INNER + u*Math.cos(b); return { x: P.x + P.nx*r, y: u*Math.sin(b), z: P.z + P.nz*r, P, b }; }

  /* ---------- état du rejeu ---------- */
  function riderAt(i, t){
    const r = st.riders[i], S = st.sims[i], d = lerpArr(S.dist, t), v = lerpArr(S.vel, t), on = t < r.duration;
    return { d, v, on, pw: on && r.hasPower ? r.pw(t) : null, hr: on && r.hasHr ? r.hr(t) : null };
  }
  const stateAt = t => st.riders.map((r, i) => riderAt(i, t));
  const hms = s => { s = Math.max(0, Math.round(s)); const h = Math.floor(s/3600), m = Math.floor(s%3600/60), x = s%60; return `${h ? h + ':' + pad(m) : m}:${pad(x)}`; };
  const num1 = v => v.toFixed(1).replace('.', ',');

  /* ---------- rendu 3D ---------- */
  function webgl(){ try { const c = document.createElement('canvas'); return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl'))); } catch (e) { return false; } }
  function grid(T, NI, NJ, f){ // f(i, j) → [x, y, z, u, v]
    const pos = new Float32Array((NI + 1)*(NJ + 1)*3), uv = new Float32Array((NI + 1)*(NJ + 1)*2), idx = [];
    for (let i = 0; i <= NI; i++) for (let j = 0; j <= NJ; j++) { const k = i*(NJ + 1) + j, q = f(i, j); pos.set(q.slice(0, 3), k*3); uv.set(q.slice(3, 5), k*2);
      if (i < NI && j < NJ) { const a = k, b = k + NJ + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('uv', new T.BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }
  function woodTex(T){
    const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d'), py = u => u/WIDTH*256;
    x.fillStyle = '#c69a62'; x.fillRect(0, 0, 512, 256);
    let seed = 7; const rnd = () => (seed = (seed*16807) % 2147483647)/2147483647;
    for (let y = 0; y < 256; y += 3) { x.fillStyle = `rgba(${rnd() < .5 ? '90,55,20' : '255,235,200'},${.05 + rnd()*.09})`; x.fillRect(0, y, 512, 3); x.fillStyle = 'rgba(60,35,10,.16)'; x.fillRect(0, y, 512, .6);
      for (let k = 0; k < 2; k++) { const px = rnd()*512; x.fillRect(px, y, .8, 3); } }
    for (const [u, col] of [[.2, '#111'], [.85, '#d0242b'], [2.45, '#1f5fd1']]) { x.fillStyle = col; x.fillRect(0, py(u) - 1.6, 512, 3.2); }
    const t = new T.CanvasTexture(c); t.wrapS = T.RepeatWrapping; t.wrapT = T.ClampToEdgeWrapping; t.encoding = T.sRGBEncoding; t.anisotropy = 8; return t;
  }
  async function view3d(stage){
    await Bike3D.atelier.kit([...new Set(st.riders.map(r => Bike3D.shapeOf(r.bike?.model)))]);
    const T = THREE, W = () => Math.max(200, stage.clientWidth), H = () => Math.max(160, stage.clientHeight), own = [];
    const ren = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); ren.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); ren.setSize(W(), H());
    ren.outputEncoding = T.sRGBEncoding; ren.toneMapping = T.ACESFilmicToneMapping; ren.toneMappingExposure = 1.05; stage.appendChild(ren.domElement);
    const scene = new T.Scene(); scene.background = new T.Color('#0d0f14');
    if (T.RoomEnvironment) { const pm = new T.PMREMGenerator(ren); const env = pm.fromScene(new T.RoomEnvironment(), .04).texture; scene.environment = env; own.push(env, pm); }
    scene.add(new T.HemisphereLight('#ffffff', '#2a2e38', .55)); const sun = new T.DirectionalLight('#fff6ea', 1.1); sun.position.set(20, 60, 30); scene.add(sun);
    const cam = new T.PerspectiveCamera(50, W()/H(), .1, 800); cam.position.set(0, 60, 85); cam.lookAt(0, 0, 0);
    const C = hex => new T.Color(hex).convertSRGBToLinear(), add = (g, m) => { if (m.envMapIntensity != null) m.envMapIntensity = .18; const o = new T.Mesh(g, m); scene.add(o); own.push(g, m); return o; };
    const NI = 500, ds = LAP/NI;
    // piste en bois (lignes de mesure, de sprint et de stayer), côte d'azur, pelouse centrale, balustrade et gradins
    const wood = woodTex(T); own.push(wood);
    add(grid(T, NI, 7, (i, j) => { const s = i*ds, u = j*WIDTH/7, p = pt(s, u); return [p.x, p.y, p.z, s/4, 1 - u/WIDTH]; }), new T.MeshStandardMaterial({ map: wood, roughness: .55, metalness: 0, side: T.DoubleSide }));
    add(grid(T, NI, 1, (i, j) => { const P = path(i*ds), r = INNER - 1 + j; return [P.x + P.nx*r, .005, P.z + P.nz*r, 0, 0]; }), new T.MeshStandardMaterial({ color: C('#2f7fd8'), roughness: .7, side: T.DoubleSide }));
    { const sh = new T.Shape(); for (let i = 0; i <= NI; i++) { const P = path(i*ds), r = INNER - 1; i ? sh.lineTo(P.x + P.nx*r, -(P.z + P.nz*r)) : sh.moveTo(P.x + P.nx*r, -(P.z + P.nz*r)); }
      const o = add(new T.ShapeGeometry(sh, 1), new T.MeshStandardMaterial({ color: C('#21414e'), roughness: .9 })); o.rotation.x = -Math.PI/2; o.position.y = .002; }
    const edge = (s, dy) => { const p = pt(s, WIDTH); return [p.x, p.y + dy, p.z]; };
    add(grid(T, NI, 1, (i, j) => [...edge(i*ds, j*1.1), 0, j]), new T.MeshStandardMaterial({ color: C('#e9edf2'), roughness: .5, side: T.DoubleSide }));
    add(grid(T, NI, 1, (i, j) => [...edge(i*ds, .78 + j*.18), 0, j]), new T.MeshStandardMaterial({ color: C('#1b3b8a'), roughness: .5, side: T.DoubleSide }));
    add(grid(T, NI, 6, (i, j) => { const s = i*ds, p = pt(s, WIDTH), P = p.P, r = 1 + j*2.6; return [p.x + P.nx*r, p.y + 1.4 + j*1.7, p.z + P.nz*r, 0, 0]; }), new T.MeshStandardMaterial({ color: C('#2b2f38'), roughness: .95, side: T.DoubleSide, flatShading: true }));
    { const o = add(new T.PlaneGeometry(400, 400), new T.MeshStandardMaterial({ color: C('#15171d'), roughness: 1 })); o.rotation.x = -Math.PI/2; o.position.y = -.05; }
    // vélos
    const blobTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 2, 32, 32, 32); g.addColorStop(0, 'rgba(0,0,0,.55)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new T.CanvasTexture(c); })(); own.push(blobTex);
    const bikes = st.riders.map(r => {
      const model = r.bike?.model || null, look = Bike3D.lookOf(r.bike?.look || { paint: r.k ? 'ciel' : 'volcan' }, model);
      const m = Bike3D.atelier.bike({ look, model, variant: {} }), wheel = front => Bike3D.atelier.wheel({ front, depth: look.rim, disc: !front && look.disc, wall: look.wall, mark: 'FTP' });
      const wf = wheel(true), wr = wheel(false); wf.position.copy(m.anchorF.position); wr.position.copy(m.anchorR.position); m.root.add(wf, wr);
      let crank = null; const bb = m.meta.bb || [.4036, .2675, 0];
      if (m.groups.crank) { crank = new T.Object3D(); crank.position.set(bb[0], bb[1], bb[2] || 0); m.root.add(crank); m.root.updateMatrixWorld(true); crank.attach(m.groups.crank); }
      const holder = new T.Group(); holder.add(m.root); holder.matrixAutoUpdate = false; scene.add(holder);
      const blob = new T.Mesh(new T.PlaneGeometry(2, .7), new T.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false })); blob.rotation.x = -Math.PI/2; blob.position.y = .01; m.root.add(blob); blob.position.x = .5; own.push(blob.geometry, blob.material);
      return { holder, wf, wr, crank, m, roll: BANK_S, crankA: 0 };
    });
    let mode = 'follow', ctl = null; const look = new T.Vector3(), tmp = new T.Vector3(), M = new T.Matrix4(), F = new T.Vector3(), U = new T.Vector3(), Z = new T.Vector3();
    if (T.OrbitControls) { ctl = new T.OrbitControls(cam, ren.domElement); ctl.enabled = false; ctl.target.set(0, 0, 0); ctl.maxPolarAngle = 1.45; ctl.minDistance = 15; ctl.maxDistance = 320; ctl.enableDamping = true; }
    const ro = new ResizeObserver(() => { ren.setSize(W(), H()); cam.aspect = W()/H(); cam.updateProjectionMatrix(); if (mode === 'over') overview(); st && (st.dirty = true); }); ro.observe(stage);
    const labs = st.riders.map(r => { const d = document.createElement('div'); d.className = 'velo-lab'; d.style.setProperty('--c', COL[r.k]); d.textContent = r.name; stage.appendChild(d); return d; });
    let first = true;
    function draw(S, dt){
      const pos = [];
      S.forEach((x, i) => { const b = bikes[i], s = x.d, p = pt(s, LANE[i] ?? 1), P = p.P;
        b.roll += (p.b - b.roll)*Math.min(1, dt*5); if (first) b.roll = p.b;
        F.set(P.fx, 0, P.fz); U.set(0, Math.cos(b.roll), 0).addScaledVector(tmp.set(-P.nx, 0, -P.nz), Math.sin(b.roll)); Z.crossVectors(F, U);
        M.makeBasis(F, U, Z).setPosition(p.x, p.y, p.z); b.holder.matrix.copy(M); b.holder.matrixWorldNeedsUpdate = true;
        b.wf.rotation.z = b.wr.rotation.z = -(s/WHEEL_R) % (2*Math.PI);
        if (b.crank) { b.crankA += (x.on && (x.pw == null ? x.v > 2 : x.pw > 15) ? 2*Math.PI*1.5*dt*st.speed : 0); b.crank.rotation.z = -(b.crankA % (2*Math.PI)); }
        pos.push({ p, P }); });
      if (mode === 'follow') {
        // caméra calée sur la piste (pas de retard, même en ×60) : entre les deux vélos quand ils sont proches, sur le sien quand l'écart grandit
        const gap = S.length > 1 ? Math.abs(S[0].d - S[1].d) : 0, w = smooth((gap - 12)/18), lead = S.length > 1 ? (S[0].d + S[1].d)/2*(1 - w) + S[0].d*w : S[0].d;
        const q = pt(lead, 1.2), P = q.P, spread = (1 - w)*gap, back = 4.6 + spread*.8, side = 3.6 + spread*.25;
        cam.position.set(q.x - P.fx*back - P.nx*side, q.y + 1.9 + spread*.12, q.z - P.fz*back - P.nz*side); look.set(q.x + P.fx*1.2, q.y + .5, q.z + P.fz*1.2); cam.lookAt(look);
      } else if (ctl) ctl.update();
      ren.render(scene, cam); first = false;
      const w = W(), h = H(); labs.forEach((d, i) => { const { p } = pos[i]; tmp.set(p.x, p.y + 1.55, p.z).project(cam); const vis = tmp.z < 1 && Math.abs(tmp.x) < 1.1 && Math.abs(tmp.y) < 1.1;
        d.hidden = !vis; if (vis) d.style.transform = `translate(${(tmp.x + 1)/2*w}px, ${(1 - tmp.y)/2*h}px) translate(-50%, -100%)`; });
    }
    function overview(){ const a = W()/H(), t = Math.tan(cam.fov*Math.PI/360), L = STR/2 + R + WIDTH + 4, Sx = R + WIDTH + 4, portrait = a < 1;
      const d = Math.max((portrait ? L : Sx)/t, (portrait ? Sx : L)/(t*a))*1.08; cam.position.set(portrait ? d*.42 : 0, d*.9, portrait ? 0 : d*.42); cam.lookAt(0, 0, 0); if (ctl) { ctl.target.set(0, 0, 0); ctl.update(); } }
    function setMode(m){ mode = m; if (ctl) ctl.enabled = m === 'over'; if (m === 'over') overview(); }
    function dispose(){ ro.disconnect(); ctl?.dispose(); for (const b of bikes) b.m.ft?.dispose?.(); for (const o of own) o.dispose?.(); scene.environment = null; ren.dispose(); ren.forceContextLoss?.(); ren.domElement.remove(); labs.forEach(d => d.remove()); }
    return { kind: '3d', draw, setMode, dispose, get mode(){ return mode; } };
  }

  /* ---------- repli : vue de dessus en SVG ---------- */
  function view2d(stage){
    const pad2 = 6, X0 = -(STR/2 + R + WIDTH + pad2), Z0 = -(R + WIDTH + pad2), VW = -2*X0, VH = -2*Z0;
    const line = u => { let d = ''; for (let i = 0; i <= 250; i++) { const p = pt(i, u); d += `${i ? 'L' : 'M'}${(p.x - X0).toFixed(2)},${(p.z - Z0).toFixed(2)}`; } return d + 'Z'; };
    stage.insertAdjacentHTML('beforeend', `<svg class="velo-2d" viewBox="0 0 ${VW.toFixed(1)} ${VH.toFixed(1)}" role="img" aria-label="Vélodrome vu de dessus">
      <path d="${line(0)}" fill="#21414e" stroke="#2f7fd8" stroke-width="2"/><path d="${line(WIDTH/2)}" fill="none" stroke="#c69a62" stroke-width="${WIDTH}" stroke-linejoin="round"/>
      <path d="${line(.2)}" fill="none" stroke="#111" stroke-width=".25"/><path d="${line(.85)}" fill="none" stroke="#d0242b" stroke-width=".25"/><path d="${line(2.45)}" fill="none" stroke="#1f5fd1" stroke-width=".25"/>
      ${st.riders.map(r => `<g class="velo-dot" data-k="${r.k}"><circle r="1.6" fill="${COL[r.k]}" stroke="#fff" stroke-width=".5"/><text y="-2.6" text-anchor="middle" font-size="3.2" fill="#fff" font-weight="700"></text></g>`).join('')}</svg>`);
    const svg = stage.querySelector('.velo-2d'), dots = [...svg.querySelectorAll('.velo-dot')];
    dots.forEach((g, i) => g.querySelector('text').textContent = st.riders[i].name);
    function draw(S){ S.forEach((x, i) => { const p = pt(x.d, LANE[i] ?? 1); dots[i].setAttribute('transform', `translate(${(p.x - X0).toFixed(2)},${(p.z - Z0).toFixed(2)})`); }); }
    return { kind: '2d', draw, setMode(){}, dispose(){ svg.remove(); }, mode: 'over' };
  }

  /* ---------- lecteur ---------- */
  function hud(force){
    const now = performance.now(); if (!force && now - st.hudAt < 100) return; st.hudAt = now;
    const el = st.el, S = stateAt(st.t);
    el.querySelector('.velo-t').textContent = `${hms(st.t)} / ${hms(st.Tend)}`;
    if (S.length > 1) { const g = S[0].d - S[1].d, a = Math.abs(g), who = st.riders[g >= 0 ? 0 : 1].name, laps = Math.floor(a/LAP);
      el.querySelector('.velo-gap').textContent = a < 1 ? 'Côte à côte' : `${who} +${Math.round(a)} m${laps ? ` (${laps} tour${laps > 1 ? 's' : ''})` : ''}`; }
    S.forEach((x, i) => { const r = st.riders[i], row = el.querySelector(`.velo-r[data-k="${i}"]`);
      row.querySelector('[data-v="pw"]').textContent = !r.hasPower ? 'vitesse enregistrée' : x.pw == null ? '—' : `${Math.round(x.pw)} W`;
      row.querySelector('[data-v="hr"]').textContent = x.hr == null ? '— bpm' : `${Math.round(x.hr)} bpm`;
      row.querySelector('[data-v="spd"]').textContent = `${num1(x.v*3.6)} km/h`;
      row.querySelector('[data-v="km"]').textContent = `${num1(x.d/1000)} km${!x.on && st.t >= r.duration ? ` · terminé en ${hms(r.duration)}` : ''}`; });
    const sk = el.querySelector('.velo-seek'); if (document.activeElement !== sk) sk.value = Math.round(st.t);
    el.querySelector('[data-velo="play"]').textContent = st.playing ? '⏸' : '▶';
    el.querySelector('[data-velo="play"]').setAttribute('aria-label', st.playing ? 'Pause' : 'Lecture');
    el.querySelectorAll('[data-velo-x]').forEach(b => b.classList.toggle('on', +b.dataset.veloX === st.speed));
  }
  function loop(now){
    raf = requestAnimationFrame(loop); if (!st || !view) return;
    const dt = Math.min(.5, Math.max(0, (now - (st.last || now))/1000)); st.last = now; // temps réel même si l'appareil affiche peu d'images
    if (st.playing) { st.t = Math.min(st.Tend, st.t + dt*st.speed); if (st.t >= st.Tend) st.playing = false; st.dirty = true; }
    if (st.dirty || view.mode === 'over') { view.draw(stateAt(st.t), st.playing ? dt : Math.min(dt, .05)); st.dirty = false; hud(); }
  }
  async function open({ title, riders, speed = 10, autoplay = true }){
    close();
    const fs = document.getElementById('fsDlg'), Tend = Math.max(...riders.map(r => r.duration)), T = Tend + 40;
    st = { riders, sims: riders.map(r => simulate(r, T)), t: 0, Tend, speed, playing: autoplay, dirty: true, hudAt: 0, last: 0, el: null };
    fs.innerHTML = `<div class="velo"><div class="fshead"><h3>🚴 ${esc(title || 'Sortie à deux')}</h3><button type="button" data-fsclose aria-label="Fermer">×</button></div>
      <div class="velo-stage"><div class="velo-load">Chargement du vélodrome…</div></div>
      <div class="velo-hud"><div class="velo-top"><span class="velo-t num"></span><b class="velo-gap"></b></div>
        ${riders.map((r, i) => `<div class="velo-r" data-k="${i}" style="--c:${COL[r.k] || COL[i]}"><i aria-hidden="true"></i><b>${esc(r.name)}</b><span class="num" data-v="pw"></span><span class="num" data-v="hr"></span><span class="num" data-v="spd"></span><span class="num tiny muted" data-v="km"></span></div>`).join('')}
        <input type="range" class="velo-seek" min="0" max="${Math.ceil(Tend)}" step="1" value="0" aria-label="Position dans la sortie">
        <div class="velo-ctl"><button type="button" class="btn sm primary" data-velo="play"></button><div class="seg">${SPEEDS.map(x => `<button type="button" data-velo-x="${x}">×${x}</button>`).join('')}</div>
          <button type="button" class="btn sm" data-velo="cam">Vue d'ensemble</button></div></div></div>`;
    st.el = fs.querySelector('.velo'); if (!fs.open) fs.showModal();
    const stage = st.el.querySelector('.velo-stage'), me = st;
    hud(true);
    try { if (!webgl() || typeof Bike3D === 'undefined') throw new Error('pas de WebGL'); view = await view3d(stage); }
    catch (e) { console.warn('vélodrome 3D indisponible', e); if (st !== me) return; view = view2d(stage); const b = st.el.querySelector('[data-velo="cam"]'); if (b) b.hidden = true; }
    if (st !== me) { view?.dispose(); view = null; return; }
    stage.querySelector('.velo-load')?.remove(); st.dirty = true; st.last = 0; cancelAnimationFrame(raf); raf = requestAnimationFrame(loop);
    return view.kind;
  }
  function close(){ cancelAnimationFrame(raf); raf = 0; if (view) { try { view.dispose(); } catch (e) {} view = null; } st = null; }
  document.getElementById('fsDlg')?.addEventListener('close', () => { if (st) close(); });
  document.addEventListener('click', e => {
    if (!st) return; const b = e.target.closest('[data-velo],[data-velo-x]'); if (!b || !st.el.contains(b)) return;
    if (b.dataset.veloX) { st.speed = +b.dataset.veloX; if (!st.playing && st.t < st.Tend) st.playing = true; }
    else if (b.dataset.velo === 'play') { if (st.t >= st.Tend) st.t = 0; st.playing = !st.playing; }
    else if (b.dataset.velo === 'cam' && view) { const m = view.mode === 'follow' ? 'over' : 'follow'; view.setMode(m); b.textContent = m === 'follow' ? "Vue d'ensemble" : 'Suivre'; }
    st.dirty = true; hud(true);
  });
  document.addEventListener('input', e => { if (!st || !e.target.classList.contains('velo-seek')) return; st.t = clamp(+e.target.value, 0, st.Tend); st.dirty = true; hud(true); });

  return { open, close, source, simulate, path, bank, pt, PHY, LAP, get state(){ return st && { t: st.t, Tend: st.Tend, playing: st.playing, speed: st.speed, view: view?.kind || null, mode: view?.mode || null, riders: stateAt(st.t) }; } };
})();
