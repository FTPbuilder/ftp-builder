"use strict";
// FTP Builder · course / natation : superposer deux séances (allure, FC, zones FC), zoom au doigt, plein écran
const RunCmp = (() => {
  const COL = ['var(--accent)', '#38bdf8'];
  const ZONES = [[0.5, 0.6, 'Z1', 'var(--z1)'], [0.6, 0.7, 'Z2', 'var(--z2)'], [0.7, 0.8, 'Z3', 'var(--z3)'], [0.8, 0.9, 'Z4', 'var(--z4)'], [0.9, 1.01, 'Z5', 'var(--z5)']];
  const st = { ref: null, other: null, x: 'd', data: [null, null], on: new Set(['pace', 'hr']), zoom: null };
  const fs = document.getElementById('fsDlg');
  const cache = {};
  const L = 44, R = 10, T = 10, B = 22;

  // flux d'une séance : temps (s depuis le départ), distance (m), allure lissée (s/km ou s/100 m), FC
  async function seriesOf(x){
    if (x.ref in cache) return cache[x.ref];
    const laps = await lapsFor(x), S0 = Recomp.stream(laps);
    if (!S0 || S0.t.length < 10) return (cache[x.ref] = null);
    const sp = x.sport, per = rcPer(sp), vmin = sp === 'run' ? 0.8 : 0.25, t = S0.t, d = S0.d, n = t.length;
    const pace = new Array(n); let a = 0, b = 0;
    for (let k = 0; k < n; k++) { while (t[k] - t[a] > 15) a++; if (b < k) b = k; while (b < n-1 && t[b+1] - t[k] <= 15) b++; const v = t[b] > t[a] ? (d[b] - d[a])/(t[b] - t[a]) : 0; pace[k] = v >= vmin ? per/v : null; }
    const step = Math.max(1, Math.ceil(n/800)), idx = []; for (let k = 0; k < n; k += step) idx.push(k); if (idx[idx.length-1] !== n-1) idx.push(n-1);
    return (cache[x.ref] = { x, t: idx.map(k => t[k] - t[0]), d: idx.map(k => d[k]), pace: idx.map(k => pace[k]), hr: S0.hr ? idx.map(k => S0.hr[k] || null) : null });
  }
  const xOf = (s, k) => st.x === 'd' ? s.d[k]/1000 : s.t[k]/60;
  const fmtX = v => st.x === 'd' ? `${(Math.round(v*100)/100).toString().replace('.', ',')}` : `${Math.floor(v)}'${String(Math.round((v % 1)*60) % 60).padStart(2, '0')}`;
  const pct = (arr, p) => arr[Math.min(arr.length-1, Math.max(0, Math.floor(arr.length*p)))];
  const ds = () => st.data.filter(Boolean);
  const xMaxAll = () => Math.max(...ds().map(s => xOf(s, s.t.length - 1))) || 1;
  const dom = () => st.zoom || [0, xMaxAll()];
  // FC max : profil, sinon la plus haute vue sur les deux séances (zones approximatives)
  const hrMax = () => { const p = +S.profile?.hrMax; if (p) return { v: p, est: false }; const m = Math.max(0, ...ds().flatMap(s => s.hr || []).filter(Boolean)); return m ? { v: m, est: true } : null; };
  const near = (s, xv) => { let lo = 0, hi = s.t.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (xOf(s, m) < xv) lo = m + 1; else hi = m; } return lo; };

  // un graphique : courbes superposées (séance ouverte en orange, comparée en bleu), sur la fenêtre zoomée
  function chart(kind, W = 680, H = 200){
    const list = ds(), sp = list[0]?.x.sport; if (!list.length) return '';
    const [x0, x1] = dom(), ih = H - T - B, iw = W - L - R;
    const inWin = (s, k) => { const xv = xOf(s, k); return xv >= x0 && xv <= x1; };
    const vals = list.flatMap(s => (kind === 'pace' ? s.pace : s.hr || []).filter((v, k) => v != null && inWin(s, k))).sort((a, b) => a - b);
    if (vals.length < 5) return '';
    let lo, hi;
    if (kind === 'pace') { lo = pct(vals, 0.02) - 6; hi = Math.min(pct(vals, 0.95) + 6, lo + (sp === 'run' ? 150 : 40)); }
    else { lo = Math.floor((pct(vals, 0.01) - 3)/5)*5; hi = Math.ceil((pct(vals, 0.995) + 3)/5)*5; }
    const X = v => L + (v - x0)/((x1 - x0) || 1)*iw;
    const Y = v => { const f = (Math.min(hi, Math.max(lo, v)) - lo)/((hi - lo) || 1); return T + (kind === 'pace' ? f : 1 - f)*ih; }; // allure : plus haut = plus rapide
    const fmtY = v => kind === 'pace' ? fmtRcPace(sp, v) : Math.round(v);
    let g = '';
    if (kind === 'hr' && st.on.has('zones')) { const m = hrMax(); if (m) for (const [a, b, z, c] of ZONES) { const ya = Y(Math.min(hi, Math.max(lo, a*m.v))), yb = Y(Math.min(hi, Math.max(lo, b*m.v))); if (Math.abs(ya - yb) > 0.5) g += `<rect x="${L}" y="${Math.min(ya, yb)}" width="${iw}" height="${Math.abs(ya - yb)}" fill="${c}" opacity=".14"/><text x="${L+4}" y="${Math.min(ya, yb) + 12}" style="fill:${c}" opacity=".9">${z}</text>`; } }
    for (let i = 0; i <= 4; i++) { const v = lo + (hi - lo)*i/4, y = Y(v); g += `<line x1="${L}" x2="${W-R}" y1="${y}" y2="${y}" stroke="var(--line)"/><text x="${L-6}" y="${y+4}" text-anchor="end">${fmtY(v)}</text>`; }
    const span = x1 - x0, steps = st.x === 'd' ? [0.1, 0.2, 0.5, 1, 2, 5, 10] : [1, 2, 5, 10, 15, 30, 60], stepX = steps.find(s => span/s <= (W > 900 ? 14 : 7)) || steps[steps.length-1];
    for (let v = Math.ceil(x0/stepX)*stepX; v <= x1 + 1e-9; v += stepX) g += `<text x="${X(v)}" y="${H-5}" text-anchor="middle">${fmtX(v)}</text>`;
    g += `<text x="${W-R}" y="${T+10}" text-anchor="end" opacity=".6">${st.x === 'd' ? 'km' : 'min'}</text>`;
    g += `<clipPath id="rcc-${kind}-${W}"><rect x="${L}" y="${T}" width="${iw}" height="${ih}"/></clipPath><g clip-path="url(#rcc-${kind}-${W})">`;
    st.data.forEach((s, j) => {
      if (!s) return; const arr = kind === 'pace' ? s.pace : s.hr; if (!arr) return;
      let d = '', pen = false;
      for (let k = 0; k < arr.length; k++) { const v = arr[k], xv = xOf(s, k); if (v == null || xv < x0 - span*0.02 || xv > x1 + span*0.02) { pen = false; continue; } d += `${pen ? 'L' : 'M'}${X(xv).toFixed(1)},${Y(v).toFixed(1)}`; pen = true; }
      g += `<path d="${d}" fill="none" stroke="${COL[j]}" stroke-width="${j ? 2 : 2.4}" stroke-linejoin="round" opacity="${j ? .9 : 1}"/>`;
    });
    g += `</g><line class="rccur" x1="0" x2="0" y1="${T}" y2="${T+ih}" stroke="var(--text)" opacity="0"/><rect class="rcsel" x="0" y="${T}" width="0" height="${ih}" fill="var(--text)" opacity="0"/>`;
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" data-w="${W}" data-k="${kind}" role="img" aria-label="${kind === 'pace' ? 'Allure' : 'Fréquence cardiaque'} superposée">${g}</svg>`;
  }
  // temps passé par zone FC, pour les deux séances
  function zonesTable(){
    const m = hrMax(); if (!m || !st.on.has('zones') || !ds().some(s => s.hr)) return '';
    const tz = s => { const out = ZONES.map(() => 0); if (!s?.hr) return null; for (let k = 1; k < s.t.length; k++) { const h = s.hr[k]; if (!h) continue; const f = h/m.v, i = ZONES.findIndex(([a, b]) => f >= a && f < b); if (i >= 0) out[i] += s.t[k] - s.t[k-1]; } return out; };
    const [za, zb] = st.data.map(tz), mx = Math.max(1, ...(za || []), ...(zb || []));
    const bar = (v, c) => v == null ? '' : `<div style="height:7px;border-radius:4px;background:${c};width:${Math.max(2, v/mx*100)}%"></div>`;
    return `<h3 style="margin:12px 0 4px;font-size:14px">Temps par zone FC</h3>
      ${ZONES.map(([a, b, z, c], i) => `<div class="row" style="gap:8px;align-items:center;margin:3px 0"><b class="tiny" style="color:${c};width:22px">${z}</b>
        <div style="flex:1;display:flex;flex-direction:column;gap:2px">${bar(za?.[i], COL[0])}${bar(zb?.[i], COL[1])}</div>
        <span class="tiny num" style="width:96px;text-align:right"><span style="color:${COL[0]}">${za ? fmtDur(za[i]) : '—'}</span> · <span style="color:${COL[1]}">${zb ? fmtDur(zb[i]) : '—'}</span></span></div>`).join('')}
      <p class="tiny muted" style="margin:4px 0 0">Zones en % de ta FC max (${m.v} bpm${m.est ? ', estimée sur ces séances : renseigne-la dans Profil pour plus de justesse' : ''}).</p>`;
  }
  // résumé côte à côte
  function summary(){
    const [A, B] = st.data; if (!A || !B) return '';
    const sp = A.x.sport, unit = paceUnit(sp);
    const row = (l, a, b, f, lowerBetter) => { const dv = a != null && b != null ? a - b : null;
      return `<div class="hist"><div style="flex:1">${l}</div><span class="num" style="color:${COL[0]};min-width:58px;text-align:right">${a == null ? '—' : f(a)}</span><span class="num" style="color:${COL[1]};min-width:58px;text-align:right">${b == null ? '—' : f(b)}</span>
        <span class="tiny num" style="min-width:50px;text-align:right;color:${dv == null || !dv ? 'var(--muted)' : (lowerBetter ? dv < 0 : dv > 0) ? 'var(--ok)' : 'var(--bad)'}">${dv == null ? '' : (dv > 0 ? '+' : dv < 0 ? '−' : '±') + f(Math.abs(dv))}</span></div>`; };
    return `<div style="margin-top:6px">
      ${row('Distance' + (sp === 'swim' ? '' : ' <span class="tiny muted">km</span>'), A.x.km, B.x.km, v => sp === 'swim' ? `${Math.round(v*1000)} m` : v.toFixed(2).replace('.', ','), false)}
      ${row('Temps', A.x.min, B.x.min, v => fmtDur(v*60), true)}
      ${row(`Allure <span class="tiny muted">${unit}</span>`, sPace(A.x), sPace(B.x), v => fmtSPace(sp, v), true)}
      ${row('FC moy. <span class="tiny muted">bpm</span>', A.x.hr || null, B.x.hr || null, v => Math.round(v), true)}
    </div>`;
  }
  const legend = () => st.data.map((s, j) => s ? `<span><i style="background:${COL[j]}"></i>${fmtShort(s.x.date)}${s.x.km ? ` · ${s.x.sport === 'swim' ? Math.round(s.x.km*1000) + ' m' : s.x.km.toFixed(1).replace('.', ',') + ' km'}` : ''}</span>` : '').join('');
  const hasHr = () => ds().some(s => s.hr);
  const chips = full => `${[['pace', 'Allure', 'var(--z3)'], ...(hasHr() ? [['hr', 'FC', 'var(--bad)'], ['zones', 'Zones FC', 'linear-gradient(90deg,var(--z2),var(--z4),var(--z5))']] : [])].map(([k, l, c]) => `<button type="button" class="${st.on.has(k) ? 'on' : ''}" data-rcon="${k}"><i style="background:${c}"></i>${l}</button>`).join('')}
    <button type="button" class="${st.x === 'd' ? 'on' : ''}" data-rcx="d">km</button><button type="button" class="${st.x === 't' ? 'on' : ''}" data-rcx="t">min</button>
    ${st.zoom ? '<button type="button" data-rczoom="0">↺ Tout voir</button>' : ''}${full ? '' : '<button type="button" class="afull" data-rcfull="1" aria-label="Agrandir la comparaison">⤢ Agrandir</button>'}`;
  const charts = (full) => `${st.on.has('pace') ? `<div class="tiny muted">Allure (plus haut = plus rapide)</div><div class="awrap rcw" data-k="pace" style="touch-action:pan-y${full ? ';flex:3;min-height:0' : ''}"><div class="${full ? 'achart' : ''}">${full ? '' : chart('pace')}</div><div class="atip" hidden></div></div>` : ''}
    ${st.on.has('hr') && hasHr() ? `<div class="tiny muted" style="margin-top:6px">Fréquence cardiaque</div><div class="awrap rcw" data-k="hr" style="touch-action:pan-y${full ? ';flex:2;min-height:0' : ''}"><div class="${full ? 'achart' : ''}">${full ? '' : chart('hr', 680, 170)}</div><div class="atip" hidden></div></div>` : ''}`;

  // encart dans la fiche séance
  function mount(x){
    const box = document.querySelector(`#rcCmp[data-ref="${CSS.escape(x.ref)}"]`); if (!box) return;
    st.ref = x.ref; st.other = null; st.data = [null, null]; st.zoom = null;
    const sim = s => x.km && s.km ? Math.abs(s.km - x.km)/x.km <= 0.3 : false;
    const others = realSessions(x.sport).filter(s => s.ref !== x.ref && s.km).sort((a, b) => (sim(b) - sim(a)) || (b.ts - a.ts)).slice(0, 40);
    if (!others.length) { box.innerHTML = ''; return; }
    box.innerHTML = `<h3 style="margin:14px 0 4px;font-size:14px">⇄ Comparer avec une autre séance</h3>
      <select id="rcCmpSel" style="width:100%;min-height:38px;padding:4px 8px"><option value="">Choisir une séance…</option>
      ${others.map(s => `<option value="${esc(s.ref)}">${fmtShort(s.date)} · ${x.sport === 'swim' ? Math.round(s.km*1000) + ' m' : s.km.toFixed(1).replace('.', ',') + ' km'} · ${fmtSPace(x.sport, sPace(s))}${paceUnit(x.sport)}${sim(s) ? ' · distance proche' : ''}</option>`).join('')}</select>
      <div id="rcCmpOut"></div>`;
  }
  async function pick(ref){
    const out = document.getElementById('rcCmpOut'); if (!out) return;
    st.other = ref || null; st.zoom = null; if (!ref) { out.innerHTML = ''; return; }
    out.innerHTML = '<p class="tiny muted">Chargement des deux séances…</p>';
    const ss = sportSessions(), A = ss.find(s => s.ref === st.ref), B = ss.find(s => s.ref === ref);
    const [sa, sb] = await Promise.all([A ? seriesOf(A) : null, B ? seriesOf(B) : null]);
    if (st.other !== ref) return; // un autre choix entre-temps
    st.data = [sa, sb];
    if (!sa || !sb) { out.innerHTML = `<div class="note warn" style="margin-top:8px">Pas de détail seconde par seconde pour ${!sa && !sb ? 'ces deux séances' : !sa ? 'la séance ouverte' : 'la séance choisie'} : il arrive avec la synchro Strava ou Intervals.icu.</div>`; return; }
    draw();
  }
  function draw(){
    const out = document.getElementById('rcCmpOut');
    if (out && st.data[0] && st.data[1]) out.innerHTML = `<div class="achips" style="margin-top:8px">${chips(false)}</div>
      <div class="mleg" style="margin:0 0 4px">${legend()}</div>${charts(false)}
      <p class="tiny muted" style="margin:4px 0 0">Glisse le doigt sur une courbe pour lire les valeurs ; fais glisser en largeur pour zoomer sur un passage.</p>
      ${zonesTable()}${summary()}`;
    if (fs.open && fs.querySelector('.rcfull')) drawFull();
  }
  // plein écran : graphiques à la taille de l'écran (paysage si on tourne le téléphone)
  function openFull(){ if (!st.data[0]) return; fs.innerHTML = '<div class="actchart full rcfull"></div>'; fs.showModal(); drawFull(); }
  function drawFull(){
    const box = fs.querySelector('.rcfull'); if (!box) return; const [A] = st.data;
    box.innerHTML = `<div class="fshead"><h3>⇄ ${esc(A.x.name || 'Comparaison')}</h3><button type="button" data-fsclose aria-label="Fermer">×</button></div>
      <div class="achips">${chips(true)}</div><div class="mleg" style="margin:0 0 4px">${legend()}</div>
      <div style="flex:1;min-height:0;display:flex;flex-direction:column;gap:2px">${charts(true)}</div><div class="fshint">Tourne ton téléphone pour un affichage en paysage</div>`;
    box.querySelectorAll('.rcw').forEach(w => { const el = w.querySelector('.achart'), r = el.getBoundingClientRect(); el.innerHTML = chart(w.dataset.k, Math.max(320, Math.round(r.width)), Math.max(110, Math.round(r.height))); });
  }
  let rz; const onResize = () => { clearTimeout(rz); rz = setTimeout(() => { if (fs.open && fs.querySelector('.rcfull')) drawFull(); }, 120); };
  window.addEventListener('resize', onResize); screen.orientation?.addEventListener?.('change', onResize);

  // lecture au doigt + zoom par glissé horizontal
  let drag = null;
  const posOf = (e, w) => { const svg = w.querySelector('svg'); if (!svg) return null; const r = svg.getBoundingClientRect(), W = +svg.dataset.w || 680, pt = e.touches ? e.touches[0] || e.changedTouches[0] : e;
    const fx = (pt.clientX - r.left)/r.width*W, [x0, x1] = dom(); return { svg, W, fx: Math.min(W - R, Math.max(L, fx)), xv: x0 + (Math.min(W - R, Math.max(L, fx)) - L)/(W - L - R)*(x1 - x0) }; };
  function tip(w, p){
    const k = w.dataset.k, sp = st.data[0]?.x.sport, parts = [`<b>${fmtX(p.xv)} ${st.x === 'd' ? 'km' : ''}</b>`];
    st.data.forEach((s, j) => { if (!s) return; const i = near(s, p.xv), v = k === 'pace' ? s.pace[i] : s.hr?.[i]; parts.push(`<span style="color:${COL[j]}">${v == null ? '—' : k === 'pace' ? fmtRcPace(sp, v) : Math.round(v) + ' bpm'}</span>`); });
    const t = w.querySelector('.atip'); t.hidden = false; t.innerHTML = parts.join(' · ');
    const cur = p.svg.querySelector('.rccur'); cur.setAttribute('x1', p.fx); cur.setAttribute('x2', p.fx); cur.setAttribute('opacity', .5);
  }
  const down = e => { const w = e.target.closest?.('.rcw'); if (!w) return; const p = posOf(e, w); if (!p) return; drag = { w, start: p, last: p }; tip(w, p); };
  const move = e => {
    const w = drag?.w || e.target.closest?.('.rcw'); if (!w) return; const p = posOf(e, w); if (!p) return; tip(w, p);
    if (!drag) return; drag.last = p; const sel = p.svg.querySelector('.rcsel'), a = Math.min(drag.start.fx, p.fx), b = Math.max(drag.start.fx, p.fx);
    sel.setAttribute('x', a); sel.setAttribute('width', b - a); sel.setAttribute('opacity', b - a > 20 ? .1 : 0);
  };
  const up = () => { if (!drag) return; const { start, last } = drag; drag = null;
    if (Math.abs(last.fx - start.fx) > 20) { const a = Math.min(start.xv, last.xv), b = Math.max(start.xv, last.xv); if (b - a > (st.x === 'd' ? 0.05 : 0.5)) { st.zoom = [a, b]; draw(); } } };
  document.addEventListener('pointerdown', down); document.addEventListener('pointermove', move); document.addEventListener('pointerup', up); document.addEventListener('pointercancel', () => { drag = null; });

  document.addEventListener('change', e => { if (e.target.id === 'rcCmpSel') pick(e.target.value); });
  document.addEventListener('click', e => {
    if (e.target.closest('[data-rcfull]')) { openFull(); return; }
    const z = e.target.closest('[data-rczoom]'); if (z) { st.zoom = null; draw(); return; }
    const o = e.target.closest('[data-rcon]'); if (o) { const k = o.dataset.rcon; st.on.has(k) ? st.on.delete(k) : st.on.add(k); if (k === 'zones' && st.on.has('zones')) st.on.add('hr'); if (!st.on.has('pace') && !st.on.has('hr')) st.on.add(k === 'pace' ? 'hr' : 'pace'); draw(); return; }
    const b = e.target.closest('[data-rcx]'); if (!b) return;
    st.x = b.dataset.rcx; st.zoom = null; draw();
  });
  return { mount, pick, get state(){ return st; } };
})();
