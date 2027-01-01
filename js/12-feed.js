"use strict";
// FTP Builder · onglet « Fil » : toutes ses activités en publications (personnel, rien n'est partagé), avec la trace animée des sorties GPS
const Feed = (() => {
  const STEP = 10, SIZE = 960, U = SIZE/720, LAP = 14, PAUSE = 1.5; // px du carré (net sur les écrans ×3) ; U : épaisseurs ; secondes pour un parcours, puis pause à l'arrivée
  const IC = { bike:'🚴', swim:'🏊', run:'🏃', strength:'🏋️', walk:'🚶', mobility:'🧘' };
  let n = STEP;
  const tracks = {}, asked = {}, bases = new Map(); // tracé par publication, dernière demande au cloud, fonds déjà dessinés
  const fr = (v, k = 1) => (+(+v).toFixed(k)).toString().replace('.', ',');

  // toutes les activités, la plus récente d'abord ; même sport et horaires qui se chevauchent = doublon, la plus longue reste
  function items(){
    const out = S.activities.filter(a => a.durationS).map(a => ({ key:'a:' + a.id, a, sport:'bike', date:a.date, ts:a.startTs || 0, sec:a.durationS, gps:!isIndoor(a) }));
    const ws = Health.extraWorkouts().map(e => ({ key:'w:' + e.w.start_at, w:e.w, sport:e.sport, date:e.date, ts:Math.floor(Date.parse(e.w.start_at)/1000), sec:(+e.w.duration_min || 0)*60, gps: e.sport === 'bike' ? !Health.bikeIndoor(e.w) : e.sport !== 'strength' && e.sport !== 'mobility' }))
      .filter(x => x.sec > 60).sort((x, y) => x.ts - y.ts);
    for (const x of ws) { const i = out.findIndex(y => y.sport === x.sport && y.ts && Math.abs(y.ts - x.ts) < Math.max(y.sec, x.sec)); if (i < 0) out.push(x); else if (out[i].w && x.sec > out[i].sec) out[i] = x; }
    return out.sort((x, y) => y.date.localeCompare(x.date) || y.ts - x.ts);
  }
  const plan = x => x.a?.planId ? S.plan.find(s => s.id === x.a.planId) : null;
  const title = x => { if (x.w) return x.w.type || 'Séance'; const p = plan(x); return p ? WORKOUTS[p.workoutId].name : x.a.name || 'Vélo'; };
  function when(x){
    const t = todayISO(), d = x.date === t ? "Aujourd'hui" : x.date === addDays(t, -1) ? 'Hier' : fmtDate(x.date) + (x.date.slice(0, 4) !== t.slice(0, 4) ? ' ' + x.date.slice(0, 4) : '');
    const h = x.ts ? new Date(x.ts*1000) : null; return h ? `${d} · ${h.getHours()}h${pad(h.getMinutes())}` : d;
  }
  // quatre chiffres au plus, ceux qui parlent pour le sport
  function stats(x){
    const { a, w, sport, sec } = x, km = +(a ? a.distanceKm : w.distance_km) || 0, hr = a ? a.avgHr : w.avg_hr, up = a ? a.elevM : w.elevation_m, k = [];
    const indoor = sport === 'bike' && !x.gps;
    if (km && !indoor) k.push(['Distance', sport === 'swim' ? `${Math.round(km*1000)} m` : `${fr(km)} km`]);
    k.push(['Durée', fmtDur(sec)]);
    if (km && sport === 'run') k.push(['Allure', `${fmtSPace('run', sec/60/km)} /km`]);
    if (km && sport === 'swim') k.push(['Allure', `${fmtSPace('swim', sec/60/(km*10))} /100 m`]);
    if (a && a.np && indoor) k.push(['NP', `${a.np} W`]);
    if (a && indoor && a.tss) k.push(['TSS', a.tss]);
    if (up && !indoor && sport !== 'swim') k.push(['D+', `${Math.round(up)} m`]);
    if (sport === 'bike' && !indoor && a && speedOf(a)) k.push(['Vitesse', `${fr(speedOf(a))} km/h`]);
    if (hr) k.push(['FC moy.', `${Math.round(hr)} bpm`]);
    return k.slice(0, 4);
  }
  const square = x => `<button type="button" class="fmap" data-feedmap="${esc(x.key)}" aria-label="Voir le tracé en 3D : ${esc(title(x))}"><span class="fattr" hidden></span></button>`;
  // home trainer : courbe de puissance (sinon de FC) à la place du tracé
  function spark(x){
    const v = x.a && !x.gps && (x.a.pwSample || x.a.hrSample); if (!v || v.length < 20) return '';
    const mx = Math.max(...v)*1.05 || 1, c = x.a.pwSample ? 'var(--accent)' : 'var(--bad)', p = v.map((y, i) => `${(i/(v.length-1)*680).toFixed(1)},${(120 - y/mx*120).toFixed(1)}`).join('L');
    return `<svg class="fspark" viewBox="0 0 680 120" preserveAspectRatio="none" role="img" aria-label="${x.a.pwSample ? 'Courbe de puissance' : 'Courbe de fréquence cardiaque'}"><path d="M0,120L${p}L680,120Z" fill="${c}" opacity=".18"/><path d="M${p}" fill="none" stroke="${c}" stroke-width="1.5" vector-effect="non-scaling-stroke"/></svg>`;
  }
  const post = x => { const fe = x.a?.feel || {}, km = x.a && isVelotaf(x.a) ? ' · vélotaf' : x.sport === 'bike' && !x.gps ? ' · home trainer' : '';
    return `<article class="card fpost" data-feed="${esc(x.key)}" data-fday="${x.date}">
      <button type="button" class="fhead"><span class="fic" aria-hidden="true">${IC[x.sport] || otherIcon(x.w?.type)}</span><span><b>${esc(title(x))}</b><small>${when(x)}${km}</small></span></button>
      ${tracks[x.key] ? square(x) : spark(x)}
      <div class="fstats">${stats(x).map(([l, v]) => `<div><small>${l}</small><b>${v}</b></div>`).join('')}</div>
      ${fe.note ? `<p class="small muted" style="margin:10px 0 0">« ${esc(fe.note)} »</p>` : ''}</article>`; };

  function html(){
    const all = items(); if (!all.length) return '<div class="card"><h2>Fil</h2><p class="muted" style="margin:0">Aucune activité pour le moment. Tes séances apparaîtront ici dès la prochaine synchro.</p></div>';
    for (const x of all.slice(0, n)) if (x.gps && !tracks[x.key]) { const l = Tracks.local(x.ts); if (l) tracks[x.key] = l; }
    return `<div class="feed">${all.slice(0, n).map(post).join('')}${all.length > n ? '<button type="button" class="btn" data-feedmore style="width:100%">Voir plus</button>' : ''}</div>`;
  }

  // ---- tracés : une seule requête pour les publications affichées (sans passer par le cache local, limité à 40 tracés)
  async function fetchTracks(){
    const sb = Cloud.sb, u = Cloud.user, now = Date.now(); if (!sb || !u) return;
    const need = items().slice(0, n).filter(x => x.gps && x.ts && !tracks[x.key] && now - (asked[x.key] || 0) > 60000); if (!need.length) return;
    need.forEach(x => { asked[x.key] = now; });
    const ts = need.map(x => x.ts);
    try {
      const { data, error } = await sb.from('activity_tracks').select('start_ts, track').gte('start_ts', Math.min(...ts) - 180).lte('start_ts', Math.max(...ts) + 180).order('start_ts', { ascending: false }).limit(60);
      if (error) throw error;
      for (const x of need) { const r = (data || []).find(r => Math.abs(r.start_ts - x.ts) <= 180); if (!r?.track?.lat?.length) continue; tracks[x.key] = r.track;
        const el = document.querySelector(`[data-feed="${CSS.escape(x.key)}"]`); if (el && !el.querySelector('.fmap')) { el.querySelector('.fhead').insertAdjacentHTML('afterend', square(x)); watch(el.querySelector('.fmap')); } }
    } catch (e) { console.warn('fil : tracés', e); }
  }

  // ---- carré : fond de carte + tracé (dessinés une fois), point mobile par-dessus
  const OSM = (z, y, x) => `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;
  const mx = lon => (lon + 180)/360, my = lat => { const r = lat*Math.PI/180; return (1 - Math.log(Math.tan(r) + 1/Math.cos(r))/Math.PI)/2; };
  function project(tr){
    const X = tr.lon.map(mx), Y = tr.lat.map(my), x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y);
    const k = SIZE*0.76/Math.max(x1 - x0, y1 - y0, 4e-6), ox = (x0 + x1)/2 - SIZE/2/k, oy = (y0 + y1)/2 - SIZE/2/k; // marge de 12 % de chaque côté
    const px = X.map(v => (v - ox)*k), py = Y.map(v => (v - oy)*k), d = [0]; for (let i = 1; i < px.length; i++) d.push(d[i-1] + Math.hypot(px[i] - px[i-1], py[i] - py[i-1]));
    return { px, py, d, total: d[d.length-1] || 1, k, ox, oy };
  }
  function drawTrack(g, P, k){
    const c = MapSnap.PAL[k]; g.lineJoin = g.lineCap = 'round'; g.beginPath(); P.px.forEach((x, i) => i ? g.lineTo(x, P.py[i]) : g.moveTo(x, P.py[i]));
    g.strokeStyle = c.rim; g.lineWidth = 11*U; g.stroke(); g.strokeStyle = c.line; g.lineWidth = 6.5*U; g.stroke();
  }
  const drop = b => { if (!b.cv.isConnected) b.cv.width = b.cv.height = 0; }; // rend la mémoire tout de suite (Safari tarde à le faire)
  function base(key){
    const k = MapSnap.theme(), id = `${k} ${key}`;
    if (bases.has(id)) { const b = bases.get(id); bases.delete(id); bases.set(id, b); return b; }
    const P = project(tracks[key]), cv = document.createElement('canvas'); cv.width = cv.height = SIZE;
    const g = cv.getContext('2d'), b = { cv, P, k, credit: '' }; g.fillStyle = MapSnap.PAL[k].bg; g.fillRect(0, 0, SIZE, SIZE); drawTrack(g, P, k);
    bases.set(id, b); for (const [q, o] of bases) { if (bases.size <= 8) break; if (!o.cv.isConnected && o !== b) { bases.delete(q); drop(o); } } // mémoire des téléphones
    const done = credit => { drawTrack(g, P, k); b.credit = credit; const el = cv.parentElement?.querySelector('.fattr'); if (el) { el.textContent = credit; el.hidden = false; } };
    const cy = P.oy + SIZE/2/P.k, lat = Math.atan(Math.sinh(Math.PI*(1 - 2*cy)))*180/Math.PI, lon = (P.ox + SIZE/2/P.k)*360 - 180;
    MapSnap.shot({ lon, lat, span: P.k, size: SIZE, k, want: () => cv.isConnected, draw: c => g.drawImage(c, 0, 0, SIZE, SIZE) }).then(ok => {
      if (ok) done(MapSnap.CREDIT); else if (ok === null) bases.delete(id); else osm(g, P).then(r => { if (r) done('© les contributeurs OpenStreetMap'); }); });
    return b;
  }
  // secours si le fond vectoriel ne répond pas : plan OpenStreetMap classique ; hors ligne, le tracé reste sur fond uni
  function osm(g, P){
    const z = Math.max(2, Math.min(17, Math.round(Math.log2(P.k/400/U)))), N = 2**z, s = P.k/N, tiles = [];
    for (let ty = Math.floor(P.oy*N); ty*s < P.oy*P.k + SIZE; ty++) for (let tx = Math.floor(P.ox*N); tx*s < P.ox*P.k + SIZE; tx++) if (ty >= 0 && ty < N)
      tiles.push(new Promise(res => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => res([im, tx, ty]); im.onerror = () => res(null); im.src = OSM(z, ty, ((tx % N) + N) % N); }));
    return Promise.all(tiles).then(r => { r = r.filter(Boolean); for (const [im, tx, ty] of r) g.drawImage(im, tx*s - P.ox*P.k, ty*s - P.oy*P.k, s + 0.6, s + 0.6); return r.length > 0; });
  }
  const at = (P, dist) => { let lo = 0, hi = P.d.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (P.d[m] < dist) lo = m + 1; else hi = m; } const i = Math.max(1, lo), sg = P.d[i] - P.d[i-1], f = sg ? (dist - P.d[i-1])/sg : 0; return [P.px[i-1] + (P.px[i] - P.px[i-1])*f, P.py[i-1] + (P.py[i] - P.py[i-1])*f, i]; };
  function dot(el, ms){
    const g = el._top.getContext('2d'), P = el._P, t = ((ms - el._t0)/1000) % (LAP + PAUSE), dist = Math.min(1, t/LAP)*P.total, [x, y, i] = at(P, dist), ph = (ms/1200) % 1;
    g.clearRect(0, 0, SIZE, SIZE); g.lineCap = g.lineJoin = 'round';
    const from = Math.max(0, dist - P.total*0.06); let [fx, fy, j] = at(P, from); // traînée
    g.beginPath(); g.moveTo(fx, fy); for (; j < i; j++) g.lineTo(P.px[j], P.py[j]); g.lineTo(x, y); g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 4*U; g.stroke();
    g.beginPath(); g.arc(x, y, (13 + ph*20)*U, 0, 7); g.globalAlpha = 0.9*(1 - ph); g.strokeStyle = MapSnap.PAL[el._k].line; g.lineWidth = 3.5*U; g.stroke(); g.globalAlpha = 1;
    g.beginPath(); g.arc(x, y, 11*U, 0, 7); g.fillStyle = '#fff'; g.fill(); g.strokeStyle = 'rgba(5,10,22,.8)'; g.lineWidth = 2.5*U; g.stroke(); g.beginPath(); g.arc(x, y, 6.5*U, 0, 7); g.fillStyle = MapSnap.PAL[el._k].line; g.fill();
    el._pos = [x, y];
  }
  // seuls les carrés à l'écran sont animés ; les fonds ne se chargent qu'à l'approche
  const live = new Set(); let raf = 0;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  function tick(ms){ for (const el of live) el.isConnected ? dot(el, ms) : live.delete(el); raf = live.size && !calm.matches ? requestAnimationFrame(tick) : 0; }
  function fill(el){
    if (el._P) return; const b = base(el.dataset.feedmap), c = el.querySelector('.fattr'); el._P = b.P; el._k = b.k; el._t0 = performance.now();
    el._top = document.createElement('canvas'); el._top.width = el._top.height = SIZE; el.prepend(b.cv, el._top); c.textContent = b.credit; c.hidden = !b.credit; dot(el, el._t0);
  }
  function empty(el){ if (!el._P) return; live.delete(el); el._top.width = el._top.height = 0; el.querySelectorAll('canvas').forEach(c => c.remove()); el._P = null; }
  const near = new IntersectionObserver(es => { for (const e of es) e.isIntersecting ? fill(e.target) : empty(e.target); }, { rootMargin: '600px' });
  const seen = new IntersectionObserver(es => { for (const e of es) { if (e.isIntersecting) { fill(e.target); live.add(e.target); } else live.delete(e.target); } if (live.size && !raf) raf = requestAnimationFrame(tick); }, { threshold: 0.15 });
  const watch = el => { near.observe(el); seen.observe(el); };
  function mount(){ near.disconnect(); seen.disconnect(); live.clear(); document.querySelectorAll('.fmap').forEach(watch); fetchTracks(); }

  document.addEventListener('click', e => {
    if (e.target.closest('[data-feedmore]')) { n += STEP; render(); return; }
    const m = e.target.closest('[data-feedmap]'), p = e.target.closest('[data-feed]'); if (!p) return;
    if (m) { const x = items().find(y => y.key === m.dataset.feedmap); if (x) Track3D.open({ startTs: x.ts, name: title(x), date: x.date }, tracks[x.key]); return; }
    dayDlg(p.dataset.fday, p.dataset.feed);
  });
  return { html, mount, items, reset(){ n = STEP; } };
})();
