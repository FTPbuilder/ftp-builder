"use strict";
// FTP Builder · onglet « Fil » : toutes ses activités en publications (personnel, rien n'est partagé), avec la trace animée des sorties GPS
const Feed = (() => {
  const STEP = 10, SIZE = 960, U = SIZE/720, LAP = 9, PAUSE = 2.5; // px du carré (net sur les écrans ×3) ; U : épaisseurs ; secondes pour un parcours, puis pause à l'arrivée
  // même DA que « Ton année » (js/23-wrapped.js) : une couleur franche par sport. Classe CSS, puis couleur du tracé sur la carte
  const LOOK = { bike:['a', '#ff6a3a'], run:['b', '#d4ff3f'], swim:['c', '#c6b8ff'], ht:['d', '#d4ff3f'], mobility:['e', '#ff8be0'], strength:['f', '#ffb21f'], other:['g', '#f6f1e7'] };
  const look = x => LOOK[x.sport === 'bike' ? (!x.gps ? 'ht' : x.a && isVelotaf(x.a) ? 'other' : 'bike') : x.sport] || LOOK.other;
  let n = STEP;
  const tracks = {}, bases = new Map(); // tracé par publication, fonds déjà dessinés
  const fr = (v, k = 1) => (+(+v).toFixed(k)).toString().replace('.', ',');

  // toutes les activités, la plus récente d'abord ; même sport et horaires qui se chevauchent = doublon, la plus longue reste
  function items(){
    const out = S.activities.filter(a => a.durationS).map(a => ({ key:'a:' + a.id, a, sport:'bike', date:a.date, ts:a.startTs || 0, sec:a.durationS, gps:!isIndoor(a) }));
    const ws = Health.extraWorkouts().map(e => ({ key:'w:' + e.w.start_at, w:e.w, sport:e.sport, date:e.date, ts:Math.floor(Date.parse(e.w.start_at)/1000), sec:(+e.w.duration_min || 0)*60, gps: e.sport === 'bike' ? !Health.bikeIndoor(e.w) : e.sport !== 'strength' && e.sport !== 'mobility' }))
      .filter(x => x.sec > 60).sort((x, y) => x.ts - y.ts);
    for (const x of ws) { const i = out.findIndex(y => y.sport === x.sport && y.ts && Math.abs(y.ts - x.ts) < Math.max(y.sec, x.sec)); if (i < 0) out.push(x); else if (out[i].w && x.sec > out[i].sec) out[i] = x; }
    return out.sort((x, y) => y.date.localeCompare(x.date) || y.ts - x.ts);
  }
  // ce que la personne ajoute à une activité : nom, amis, musique. Rangé par heure de départ : survit à un changement de source (Strava, Intervals, .fit)
  const metaKey = x => x.ts ? 't' + x.ts : x.key;
  function meta(x){ const P = S.posts || {}; if (P[metaKey(x)]) return P[metaKey(x)]; if (!x.ts) return {}; const k = Object.keys(P).find(k => k[0] === 't' && P[k].s === x.sport && Math.abs(+k.slice(1) - x.ts) <= 180); return k ? P[k] : {}; }
  function setMeta(x, patch){ const old = meta(x), P = S.posts ||= {}; for (const k of Object.keys(P)) if (P[k] === old) delete P[k]; P[metaKey(x)] = { ...old, ...patch, s: x.sport, at: Date.now() }; save(); }

  // ---- filtres : les trois sports les plus pratiqués sur la période chargée pour tous (130 jours), le reste dans « Autres »
  const KIND = { bike:'Vélo', run:'Course', swim:'Natation', walk:'Marche', strength:'Renfo', mobility:'Mobilité' };
  let F = null;
  const kind = x => KIND[x.sport] ? x.sport : 'o:' + (x.w?.type || 'Séance');
  function cats(all){
    const from = addDays(todayISO(), -130), c = {}; for (const x of all) if (x.date >= from) c[kind(x)] = (c[kind(x)] || 0) + 1;
    const L = Object.entries(c).sort((a, b) => b[1] - a[1]); if (L.length < 2) { F = null; return []; }
    const top = L.slice(0, 3).map(([k, v]) => ({ k, v, l: KIND[k] || k.slice(2), c: (LOOK[k] || LOOK.other)[0] })), rest = L.slice(3).reduce((a, [, v]) => a + v, 0);
    if (rest) top.push({ k:'rest', v: rest, l:'Autres', c:'x' }); if (F && !top.some(t => t.k === F)) F = null; return top;
  }
  const shown = (all = items()) => { const C = cats(all); return !F ? all : F === 'rest' ? all.filter(x => !C.some(t => t.k === kind(x))) : all.filter(x => kind(x) === F); };
  const filtersHTML = all => { const C = cats(all); return C.length ? `<div class="ffil${F ? ' some' : ''}" role="group" aria-label="Filtrer par sport">${C.map(t => `<button type="button" class="f${t.c}" data-ffil="${esc(t.k)}" aria-pressed="${F === t.k}"><b>${t.v}</b><span>${esc(t.l)}</span></button>`).join('')}</div>` : ''; };

  const plan = x => x.a?.planId ? S.plan.find(s => s.id === x.a.planId) : null;
  const title = x => { const m = meta(x).name; if (m) return m; return origTitle(x); };
  const origTitle = x => { if (x.w) return x.w.type || 'Séance'; const p = plan(x); return p ? WORKOUTS[p.workoutId].name : x.a.name || 'Vélo'; };
  function when(x){
    const t = todayISO(), d = x.date === t ? "Aujourd'hui" : x.date === addDays(t, -1) ? 'Hier' : fmtDate(x.date) + (x.date.slice(0, 4) !== t.slice(0, 4) ? ' ' + x.date.slice(0, 4) : '');
    const h = x.ts ? new Date(x.ts*1000) : null; return h ? `${d} · ${h.getHours()}h${pad(h.getMinutes())}` : d;
  }
  // un grand chiffre, celui qui raconte la séance, puis trois repères au plus : [valeur, libellé]
  function stats(x){
    const { a, w, sport, sec } = x, km = +(a ? a.distanceKm : w.distance_km) || 0, hr = a ? a.avgHr : w.avg_hr, up = a ? a.elevM : w.elevation_m, k = [], indoor = sport === 'bike' && !x.gps;
    const dur = sec >= 3600 ? [fmtDur(sec), 'de sport'] : [String(Math.round(sec/60)), 'minutes'], dist = km > 0 && !indoor;
    const big = dist ? (sport === 'swim' ? [Math.round(km*1000).toLocaleString('fr-FR'), 'mètres'] : [fr(km), km < 2 ? 'kilomètre' : 'kilomètres']) : indoor && a?.np ? [String(a.np), 'watts normalisés'] : dur;
    if (big !== dur) k.push(dur);
    if (dist && sport === 'run') k.push([fmtSPace('run', sec/60/km), 'au kilomètre']);
    if (dist && sport === 'swim') k.push([fmtSPace('swim', sec/60/(km*10)), 'aux 100 m']);
    if (up && !indoor && sport !== 'swim') k.push([String(Math.round(up)), 'mètres de D+']);
    if (sport === 'bike' && dist && a && speedOf(a)) k.push([fr(speedOf(a)), 'km/h de moyenne']);
    if (indoor && a?.tss) k.push([String(a.tss), 'de TSS']);
    if (hr) k.push([String(Math.round(hr)), 'bpm de moyenne']);
    return { big, k: k.slice(0, 3) };
  }
  const square = x => `<button type="button" class="fmap" data-feedmap="${esc(x.key)}" aria-label="Voir le tracé en 3D : ${esc(title(x))}"><span class="fattr" hidden></span></button>`;
  // home trainer : courbe de puissance (sinon de FC) pleine largeur à la place du tracé, lissée pour rester lisible en petit
  function spark(x){
    const v = x.a && !x.gps && (x.a.pwSample || x.a.hrSample); if (!v || v.length < 20) return '';
    const N = Math.min(90, v.length), m = Array.from({ length: N }, (_, i) => { const c = v.slice(Math.floor(i*v.length/N), Math.max(Math.floor((i + 1)*v.length/N), Math.floor(i*v.length/N) + 1)); return c.reduce((a, y) => a + y, 0)/c.length; });
    const mx = Math.max(...m) || 1, lo = x.a.pwSample ? 0 : Math.min(...m)*.8, p = m.map((y, i) => `${(i/(N-1)*680).toFixed(1)},${(180 - (y - lo)/((mx - lo) || 1)*168).toFixed(1)}`).join('L');
    return `<svg class="fspark" viewBox="0 0 680 180" preserveAspectRatio="none" role="img" aria-label="${x.a.pwSample ? 'Courbe de puissance' : 'Courbe de fréquence cardiaque'}"><defs><linearGradient id="fsg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#d4ff3f"/><stop offset="1" stop-color="#ff5a2b" stop-opacity=".25"/></linearGradient></defs><path d="M0,180L${p}L680,180Z" fill="url(#fsg)"/></svg>`;
  }
  const post = (x, page) => { const fe = x.a?.feel || {}, sub = x.a && isVelotaf(x.a) ? ' · vélotaf' : x.sport === 'bike' && !x.gps ? ' · home trainer' : '', { big, k } = stats(x);
    const facts = k.length ? `<div class="fstats">${k.map(([v, l]) => `<div><b>${v}</b><span>${l}</span></div>`).join('')}</div>` : '', note = fe.note ? `<p class="fnote">« ${esc(fe.note)} »</p>` : '', map = x.gps && (tracks[x.key] || stampOf(x.ts));
    const m = meta(x), mu = m.music && Music.parse(m.music), plus = [m.tags?.length ? 'avec ' + m.tags.map(t => esc(t.n)).join(', ') : '', mu ? '♪ ' + mu.label : ''].filter(Boolean).join(' · ');
    return `<article class="fpost f${look(x)[0]}${page ? ' ppost' : ''}" ${page ? '' : `data-feed="${esc(x.key)}" data-fday="${x.date}" `}data-line="${look(x)[1]}">
      <${page ? 'div' : 'button type="button"'} class="fhead"><b>${esc(title(x))}</b><small>${when(x)}${sub}</small>${plus ? `<small class="fplus">${plus}</small>` : ''}</${page ? 'div' : 'button'}>
      <div class="fbig"><span>${big[0]}</span></div><p class="funit">${big[1]}</p>
      ${map ? square(x) + facts + note : facts + note + spark(x)}</article>`; };

  function html(){
    const all = items(); if (!all.length) return '<div class="card"><h2>Fil</h2><p class="muted" style="margin:0">Aucune activité pour le moment. Tes séances apparaîtront ici dès la prochaine synchro.</p></div>';
    const vis = shown(all); for (const x of vis.slice(0, n)) if (x.gps && !tracks[x.key]) { const l = Tracks.local(x.ts); if (l) tracks[x.key] = l; }
    return `${filtersHTML(all)}<div class="feed">${vis.slice(0, n).map(x => post(x)).join('')}${vis.length > n ? '<button type="button" class="fmore" data-feedmore>Voir plus</button>' : ''}</div>`;
  }

  // ---- tracés : d'abord la liste des départs qui en ont un (légère, gardée sur l'appareil : le carré est là tout de suite), puis chaque tracé à l'approche
  const IDX = 'ftpb-track-idx'; let idx = null, idxAt = 0, idxBusy = false;
  const stamps = () => { const u = Cloud.user?.id; if (!u) return []; if (idx?.u !== u) { try { idx = JSON.parse(localStorage.getItem(IDX)); } catch (e) {} if (idx?.u !== u) { idx = { u, ts: [] }; idxAt = 0; } } return idx.ts; };
  const stampOf = ts => ts && stamps().find(t => Math.abs(t - ts) <= 180);
  async function fetchIndex(k = 0){
    const sb = Cloud.sb, u = Cloud.user?.id; if (!sb || !u || idxBusy || (stamps(), Date.now() - idxAt < 15000)) return; idxBusy = true; let ok = false;
    try {
      const { data, error } = await sb.from('activity_tracks').select('start_ts').eq('user_id', u).order('start_ts', { ascending: false }).limit(1000); if (error) throw error; ok = true;
      idx = { u, ts: data.map(x => +x.start_ts) }; idxAt = Date.now(); try { localStorage.setItem(IDX, JSON.stringify(idx)); } catch (e) {}
      if (TAB === 'feed') for (const x of shown().slice(0, n)) if (x.gps && stampOf(x.ts)) { const el = document.querySelector(`[data-feed="${CSS.escape(x.key)}"]`); if (el && !el.querySelector('.fmap')) { el.querySelector('.funit').insertAdjacentHTML('afterend', square(x)); watch(el.querySelector('.fmap')); } }
    } catch (e) { console.warn('fil : liste des tracés', e); } finally { idxBusy = false; }
    if (!ok && k < 4 && TAB === 'feed') setTimeout(() => fetchIndex(k + 1), 3000*2**k);
  }
  const loading = {};
  function loadTrack(key){ // null si vraiment introuvable ; la demande est relancée à la prochaine approche
    if (tracks[key]) return Promise.resolve(tracks[key]);
    return loading[key] ||= (async () => {
      const t = stampOf(items().find(x => x.key === key)?.ts);
      for (let k = 0; t && k < 4; k++) { if (k) await new Promise(r => setTimeout(r, 2000*2**k));
        try { const { data, error } = await Cloud.sb.from('activity_tracks').select('track').eq('user_id', Cloud.user.id).eq('start_ts', t).limit(1); if (error) throw error; if (data[0]?.track?.lat?.length) tracks[key] = data[0].track; break; }
        catch (e) { console.warn('fil : tracé', e); } }
      return tracks[key] || null;
    })().finally(() => { delete loading[key]; });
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
  const line = (g, P, n) => { g.lineJoin = g.lineCap = 'round'; g.beginPath(); for (let i = 0; i < n; i++) i ? g.lineTo(P.px[i], P.py[i]) : g.moveTo(P.px[i], P.py[i]); };
  // le parcours entier en clair ; la couleur du sport le remplit au passage du point
  function drawTrack(g, P){ line(g, P, P.px.length); g.strokeStyle = 'rgba(9,12,19,.9)'; g.lineWidth = 12*U; g.stroke(); g.strokeStyle = '#8f97a8'; g.lineWidth = 5*U; g.stroke(); }
  const drop = b => { if (!b.cv.isConnected) b.cv.width = b.cv.height = 0; }; // rend la mémoire tout de suite (Safari tarde à le faire)
  function base(src, key){ // la page a sa propre copie : un canvas ne peut être qu'à un endroit
    if (bases.has(key)) { const b = bases.get(key); bases.delete(key); bases.set(key, b); return b; }
    const P = project(tracks[src]), cv = document.createElement('canvas'); cv.width = cv.height = SIZE;
    const g = cv.getContext('2d'), b = { cv, P, credit: '' }; g.fillStyle = MapSnap.BG; g.fillRect(0, 0, SIZE, SIZE); drawTrack(g, P);
    bases.set(key, b); for (const [q, o] of bases) { if (bases.size <= 8) break; if (!o.cv.isConnected && o !== b) { bases.delete(q); drop(o); } } // mémoire des téléphones
    const done = credit => { drawTrack(g, P); b.credit = credit; const el = cv.parentElement?.querySelector('.fattr'); if (el) { el.textContent = credit; el.hidden = false; } };
    const cy = P.oy + SIZE/2/P.k, lat = Math.atan(Math.sinh(Math.PI*(1 - 2*cy)))*180/Math.PI, lon = (P.ox + SIZE/2/P.k)*360 - 180;
    // réseau faible, app passée en arrière-plan… : on garde le tracé sur fond uni et on réessaie, sans mélanger deux styles de carte
    const go = k => MapSnap.shot({ lon, lat, span: P.k, size: SIZE, want: () => cv.isConnected, draw: c => g.drawImage(c, 0, 0, SIZE, SIZE) }).then(r => {
      if (r === 'ok' || r === 'part') done(MapSnap.CREDIT); if (r === 'ok') return;
      if (r === 'nogl') return osm(g, P).then(t => { if (t) done('© les contributeurs OpenStreetMap'); });
      if (r === 'gone' || k >= 5) { bases.delete(key); return; } // redessiné à la prochaine approche
      setTimeout(() => go(k + 1), 2500*2**k); });
    const twin = key !== src && bases.get(src); if (twin?.credit) { g.drawImage(twin.cv, 0, 0); b.credit = twin.credit; } else go(0); return b;
  }
  // appareil sans WebGL : plan OpenStreetMap classique
  function osm(g, P){
    const z = Math.max(2, Math.min(17, Math.round(Math.log2(P.k/400/U)))), N = 2**z, s = P.k/N, tiles = [];
    for (let ty = Math.floor(P.oy*N); ty*s < P.oy*P.k + SIZE; ty++) for (let tx = Math.floor(P.ox*N); tx*s < P.ox*P.k + SIZE; tx++) if (ty >= 0 && ty < N)
      tiles.push(new Promise(res => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => res([im, tx, ty]); im.onerror = () => res(null); im.src = OSM(z, ty, ((tx % N) + N) % N); }));
    return Promise.all(tiles).then(r => { r = r.filter(Boolean); for (const [im, tx, ty] of r) g.drawImage(im, tx*s - P.ox*P.k, ty*s - P.oy*P.k, s + 0.6, s + 0.6); return r.length > 0; });
  }
  const at = (P, dist) => { let lo = 0, hi = P.d.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (P.d[m] < dist) lo = m + 1; else hi = m; } const i = Math.max(1, lo), sg = P.d[i] - P.d[i-1], f = sg ? (dist - P.d[i-1])/sg : 0; return [P.px[i-1] + (P.px[i] - P.px[i-1])*f, P.py[i-1] + (P.py[i] - P.py[i-1])*f, i]; };
  function dot(el, ms){
    const g = el._top.getContext('2d'), P = el._P, t = calm.matches ? LAP : ((ms - el._t0)/1000) % (LAP + PAUSE), u = Math.min(1, t/LAP), [x, y, i] = at(P, (u < .5 ? 2*u*u : 1 - 2*(1 - u)**2)*P.total), ph = (ms/1200) % 1;
    g.clearRect(0, 0, SIZE, SIZE); line(g, P, i); g.lineTo(x, y); g.strokeStyle = el._c; g.lineWidth = 8*U; g.stroke();
    if (!calm.matches) { g.beginPath(); g.arc(x, y, (13 + ph*24)*U, 0, 7); g.globalAlpha = 0.9*(1 - ph); g.lineWidth = 3.5*U; g.stroke(); g.globalAlpha = 1; }
    g.beginPath(); g.arc(x, y, 13*U, 0, 7); g.fillStyle = '#0d0b10'; g.fill(); g.beginPath(); g.arc(x, y, 9.5*U, 0, 7); g.fillStyle = '#fff'; g.fill();
    el._pos = [x, y];
  }
  // seuls les carrés à l'écran sont animés ; les fonds ne se chargent qu'à l'approche
  const live = new Set(); let raf = 0;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  function tick(ms){ for (const el of live) el.isConnected ? el._P && dot(el, ms) : live.delete(el); raf = live.size && !calm.matches ? requestAnimationFrame(tick) : 0; }
  async function fill(el){
    if (el._P || el._w) return; const key = el.dataset.feedmap;
    if (!tracks[key]) { el._w = true; el.classList.add('load'); const t = await loadTrack(key); el._w = false; el.classList.remove('load'); if (!t || !el.isConnected || el._far) return; }
    const b = base(key, (el.closest('.ppost') ? 'p|' : '') + key), c = el.querySelector('.fattr'); el._P = b.P; el._c = el.closest('[data-line]').dataset.line; el._t0 = performance.now();
    el._top = document.createElement('canvas'); el._top.width = el._top.height = SIZE; el.prepend(b.cv, el._top); c.textContent = b.credit; c.hidden = !b.credit; dot(el, el._t0);
  }
  function empty(el){ el._far = true; if (!el._P) return; live.delete(el); el._top.width = el._top.height = 0; el.querySelectorAll('canvas').forEach(c => c.remove()); el._P = null; }
  const near = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) { e.target._far = false; fill(e.target); } else empty(e.target); }, { rootMargin: '600px' });
  const seen = new IntersectionObserver(es => { for (const e of es) { if (e.isIntersecting) { fill(e.target); live.add(e.target); } else live.delete(e.target); } if (live.size && !raf) raf = requestAnimationFrame(tick); }, { threshold: 0.15 });
  const watch = el => { near.observe(el); seen.observe(el); };
  // grand chiffre : toute la largeur de l'écran, sans dépasser sa hauteur
  function fit(){ const L = [...document.querySelectorAll('.fbig')]; L.forEach(f => { f.firstElementChild.style.fontSize = '100px'; }); const w = L.map(f => [f.clientWidth, f.firstElementChild.offsetWidth || 1]);
    L.forEach((f, i) => { f.firstElementChild.style.fontSize = Math.floor(Math.min(100*w[i][0]*.94/w[i][1], w[i][0]*.36)) + 'px'; }); }
  addEventListener('resize', () => { if (TAB === 'feed') fit(); });
  // arrivée à l'écran : le chiffre et les repères montent, une seule fois par publication
  const met = new Set(), enter = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) { enter.unobserve(e.target); met.add(e.target.dataset.feed); e.target.classList.remove('wait'); } }, { rootMargin: '0px 0px -12% 0px' });
  function mount(){
    near.disconnect(); seen.disconnect(); enter.disconnect(); live.clear(); fit(); document.fonts?.load('800 40px "Unbounded Wrapped"').then(fit).catch(() => {});
    for (const p of document.querySelectorAll('.feed .fpost')) { if (met.has(p.dataset.feed) || calm.matches) continue; if (p.getBoundingClientRect().top < innerHeight*.8) met.add(p.dataset.feed); else { p.classList.add('wait'); enter.observe(p); } }
    document.querySelectorAll('.fmap').forEach(watch); fetchIndex();
  }

  document.addEventListener('click', e => {
    if (e.target.closest('[data-feedmore]')) { n += STEP; render(); return; }
    const f = e.target.closest('[data-ffil]'); if (f) { F = F === f.dataset.ffil ? null : f.dataset.ffil; n = STEP; render(); return; }
    const m = e.target.closest('[data-feedmap]'); if (m) { const x = find(m.dataset.feedmap); if (x) Track3D.open({ startTs: x.ts, name: title(x), date: x.date }, tracks[x.key]); return; }
    const p = e.target.closest('[data-feed]'); if (p) ActPage.open(p.dataset.feed);
  });
  const find = key => items().find(y => y.key === key);
  function page(x){ if (x.gps && !tracks[x.key]) { const l = Tracks.local(x.ts); if (l) tracks[x.key] = l; } return post(x, true); }
  return { html, mount, items, find, page, meta, setMeta, title, origTitle, fit, look, watch: root => root.querySelectorAll('.fmap').forEach(watch), reset(){ n = STEP; } };
})();
