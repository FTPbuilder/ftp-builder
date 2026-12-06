"use strict";
// FTP Builder · course / natation : superposer deux séances (allure, FC, zones FC), zoom au doigt, plein écran
const RunCmp = (() => {
  const COL = ['var(--text)', 'var(--muted)']; // séance ouverte / comparée (trait plein / pointillé sur la courbe)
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

  // un seul graphique, deux échelles : allure à gauche, FC à droite ; séance ouverte en trait plein, comparée en pointillé
  const MC = { pace: 'var(--run)', hr: 'var(--bad)' };
  function scale(kind){
    const list = ds(), sp = list[0]?.x.sport, [x0, x1] = dom();
    const vals = list.flatMap(s => (kind === 'pace' ? s.pace : s.hr || []).filter((v, k) => v != null && xOf(s, k) >= x0 && xOf(s, k) <= x1)).sort((a, b) => a - b);
    if (vals.length < 5) return null;
    if (kind === 'pace') { const lo = pct(vals, 0.02) - 6; return { lo, hi: Math.min(pct(vals, 0.95) + 6, lo + (sp === 'run' ? 150 : 40)), inv: true, fmt: v => fmtRcPace(sp, v) }; }
    return { lo: Math.floor((pct(vals, 0.01) - 3)/5)*5, hi: Math.ceil((pct(vals, 0.995) + 3)/5)*5, inv: false, fmt: v => Math.round(v) };
  }
  function chart(W = 680, H = 260){
    const list = ds(); if (!list.length) return '';
    const kinds = ['pace', 'hr'].filter(k => st.on.has(k) && (k === 'pace' || hasHr()));
    const sc = Object.fromEntries(kinds.map(k => [k, scale(k)]).filter(([, v]) => v)); if (!Object.keys(sc).length) return '';
    const [x0, x1] = dom(), Lm = 44, Rm = sc.hr && sc.pace ? 40 : 10, ih = H - T - B, iw = W - Lm - Rm;
    const X = v => Lm + (v - x0)/((x1 - x0) || 1)*iw;
    const Y = (k, v) => { const c = sc[k], f = (Math.min(c.hi, Math.max(c.lo, v)) - c.lo)/((c.hi - c.lo) || 1); return T + (c.inv ? f : 1 - f)*ih; }; // allure : plus haut = plus rapide
    let g = '';
    if (sc.hr && st.on.has('zones')) { const m = hrMax(); if (m) for (const [a, b, z, c] of ZONES) { const ya = Y('hr', a*m.v), yb = Y('hr', b*m.v); if (Math.abs(ya - yb) > 0.5) g += `<rect x="${Lm}" y="${Math.min(ya, yb)}" width="${iw}" height="${Math.abs(ya - yb)}" fill="${c}" opacity=".12"/><text x="${Lm+4}" y="${Math.min(ya, yb) + 12}" style="fill:${c}" opacity=".9">${z}</text>`; } }
    const left = sc.pace ? 'pace' : 'hr';
    for (let i = 0; i <= 4; i++) { const f = i/4, y = T + f*ih; g += `<line x1="${Lm}" x2="${W-Rm}" y1="${y}" y2="${y}" stroke="var(--line)"/>`;
      const val = k => { const c = sc[k]; return c.inv ? c.lo + (c.hi - c.lo)*f : c.hi - (c.hi - c.lo)*f; };
      g += `<text x="${Lm-6}" y="${y+4}" text-anchor="end" style="fill:${MC[left]}">${sc[left].fmt(val(left))}</text>`;
      if (sc.hr && sc.pace) g += `<text x="${W-Rm+5}" y="${y+4}" style="fill:${MC.hr}">${sc.hr.fmt(val('hr'))}</text>`; }
    const span = x1 - x0, steps = st.x === 'd' ? [0.1, 0.2, 0.5, 1, 2, 5, 10] : [1, 2, 5, 10, 15, 30, 60], stepX = steps.find(s => span/s <= (W > 900 ? 14 : 7)) || steps[steps.length-1];
    for (let v = Math.ceil(x0/stepX)*stepX; v <= x1 + 1e-9; v += stepX) if (X(v) < W - Rm - 22) g += `<text x="${X(v)}" y="${H-5}" text-anchor="middle">${fmtX(v)}</text>`;
    g += `<text x="${W-Rm}" y="${H-5}" text-anchor="end" opacity=".6">${st.x === 'd' ? 'km' : 'min'}</text>`;
    const cid = `rcc-${W}-${H}`;
    g += `<clipPath id="${cid}"><rect x="${Lm}" y="${T}" width="${iw}" height="${ih}"/></clipPath><g clip-path="url(#${cid})">`;
    for (const k of Object.keys(sc)) [1, 0].forEach(j => { // comparée dessous, séance ouverte par-dessus
      const s = st.data[j]; if (!s) return; const arr = k === 'pace' ? s.pace : s.hr; if (!arr) return;
      let d = '', pen = false;
      for (let q = 0; q < arr.length; q++) { const v = arr[q], xv = xOf(s, q); if (v == null || xv < x0 - span*0.02 || xv > x1 + span*0.02) { pen = false; continue; } d += `${pen ? 'L' : 'M'}${X(xv).toFixed(1)},${Y(k, v).toFixed(1)}`; pen = true; }
      g += `<path d="${d}" fill="none" stroke="${MC[k]}" stroke-width="${j ? 1.8 : 2.4}" ${j ? 'stroke-dasharray="6 4" opacity=".85"' : ''} stroke-linejoin="round"/>`;
    });
    g += `</g><line class="rccur" x1="0" x2="0" y1="${T}" y2="${T+ih}" stroke="var(--text)" opacity="0"/><rect class="rcsel" x="0" y="${T}" width="0" height="${ih}" fill="var(--text)" opacity="0"/>`;
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" data-w="${W}" data-l="${Lm}" data-r="${Rm}" role="img" aria-label="Allure et fréquence cardiaque superposées">${g}</svg>`;
  }
  // temps passé par zone FC, pour les deux séances
  function zonesTable(){
    const m = hrMax(); if (!m || !st.on.has('zones') || !ds().some(s => s.hr)) return '';
    const tz = s => { const out = ZONES.map(() => 0); if (!s?.hr) return null; for (let k = 1; k < s.t.length; k++) { const h = s.hr[k]; if (!h) continue; const f = h/m.v, i = ZONES.findIndex(([a, b]) => f >= a && f < b); if (i >= 0) out[i] += s.t[k] - s.t[k-1]; } return out; };
    const [za, zb] = st.data.map(tz), mx = Math.max(1, ...(za || []), ...(zb || []));
    const bar = (v, j, c) => v == null ? '' : `<div style="height:7px;border-radius:4px;background:${j ? `repeating-linear-gradient(90deg,${c} 0 6px,transparent 6px 9px)` : c};width:${Math.max(2, v/mx*100)}%"></div>`;
    return `<h3 style="margin:12px 0 4px;font-size:14px">Temps par zone FC</h3>
      ${ZONES.map(([a, b, z, c], i) => `<div class="row" style="gap:8px;align-items:center;margin:3px 0"><b class="tiny" style="color:${c};width:22px">${z}</b>
        <div style="flex:1;display:flex;flex-direction:column;gap:2px">${bar(za?.[i], 0, c)}${bar(zb?.[i], 1, c)}</div>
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
    return `<div style="margin-top:10px"><div class="row tiny muted" style="justify-content:flex-end;gap:0"><span style="min-width:58px;text-align:right">━ ${fmtShort(A.x.date)}</span><span style="min-width:58px;text-align:right">┄ ${fmtShort(B.x.date)}</span><span style="min-width:50px"></span></div>
      ${row('Distance' + (sp === 'swim' ? '' : ' <span class="tiny muted">km</span>'), A.x.km, B.x.km, v => sp === 'swim' ? `${Math.round(v*1000)} m` : v.toFixed(2).replace('.', ','), false)}
      ${row('Temps', A.x.min, B.x.min, v => fmtDur(v*60), true)}
      ${row(`Allure <span class="tiny muted">${unit}</span>`, sPace(A.x), sPace(B.x), v => fmtSPace(sp, v), true)}
      ${row('FC moy. <span class="tiny muted">bpm</span>', A.x.hr || null, B.x.hr || null, v => Math.round(v), true)}
    </div>`;
  }
  const legend = () => st.data.map((s, j) => s ? `<span><svg width="22" height="8" style="margin-right:5px;vertical-align:0" aria-hidden="true"><line x1="1" x2="21" y1="4" y2="4" stroke="var(--text)" stroke-width="2.4" ${j ? 'stroke-dasharray="5 3"' : ''}/></svg>${fmtShort(s.x.date)}${s.x.km ? ` · ${s.x.sport === 'swim' ? Math.round(s.x.km*1000) + ' m' : s.x.km.toFixed(1).replace('.', ',') + ' km'}` : ''}</span>` : '').join('');
  const hasHr = () => ds().some(s => s.hr);
  const chips = full => `${[['pace', 'Allure', 'var(--z3)'], ...(hasHr() ? [['hr', 'FC', 'var(--bad)'], ['zones', 'Zones FC', 'linear-gradient(90deg,var(--z2),var(--z4),var(--z5))']] : [])].map(([k, l, c]) => `<button type="button" class="${st.on.has(k) ? 'on' : ''}" data-rcon="${k}"><i style="background:${c}"></i>${l}</button>`).join('')}
    <button type="button" class="${st.x === 'd' ? 'on' : ''}" data-rcx="d">km</button><button type="button" class="${st.x === 't' ? 'on' : ''}" data-rcx="t">min</button>
    ${st.zoom ? '<button type="button" data-rczoom="0">↺ Tout voir</button>' : ''}${full ? '' : '<button type="button" class="afull" data-rcfull="1" aria-label="Agrandir la comparaison">⤢ Agrandir</button>'}`;
  const charts = full => `<div class="awrap rcw" style="touch-action:pan-y${full ? ';flex:1;min-height:0' : ''}"><div class="${full ? 'achart' : ''}">${full ? '' : chart()}</div><div class="atip" hidden></div></div>
    <p class="tiny muted" style="margin:2px 0 0">${st.on.has('pace') ? `<span style="color:${MC.pace}">Allure</span> à gauche (plus haut = plus rapide)` : ''}${st.on.has('pace') && st.on.has('hr') && hasHr() ? ' · ' : ''}${st.on.has('hr') && hasHr() ? `<span style="color:${MC.hr}">FC</span> ${st.on.has('pace') ? 'à droite' : ''}` : ''} · trait plein : séance ouverte, pointillé : comparée</p>`;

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
    box.querySelectorAll('.rcw').forEach(w => { const el = w.querySelector('.achart'), r = el.getBoundingClientRect(); el.innerHTML = chart(Math.max(320, Math.round(r.width)), Math.max(160, Math.round(r.height))); });
  }
  let rz; const onResize = () => { clearTimeout(rz); rz = setTimeout(() => { if (fs.open && fs.querySelector('.rcfull')) drawFull(); }, 120); };
  window.addEventListener('resize', onResize); screen.orientation?.addEventListener?.('change', onResize);

  // lecture au doigt + zoom par glissé horizontal
  let drag = null;
  const posOf = (e, w) => { const svg = w.querySelector('svg'); if (!svg) return null; const r = svg.getBoundingClientRect(), W = +svg.dataset.w || 680, pt = e.touches ? e.touches[0] || e.changedTouches[0] : e;
    const Lm = +svg.dataset.l || L, Rm = +svg.dataset.r || R, fx = Math.min(W - Rm, Math.max(Lm, (pt.clientX - r.left)/r.width*W)), [x0, x1] = dom(); return { svg, W, fx, xv: x0 + (fx - Lm)/(W - Lm - Rm)*(x1 - x0) }; };
  function tip(w, p){
    const sp = st.data[0]?.x.sport, parts = [`<b>${fmtX(p.xv)} ${st.x === 'd' ? 'km' : ''}</b>`];
    st.data.forEach((s, j) => { if (!s) return; const i = near(s, p.xv), bits = [];
      if (st.on.has('pace')) bits.push(`<span style="color:${MC.pace}">${s.pace[i] == null ? '—' : fmtRcPace(sp, s.pace[i])}</span>`);
      if (st.on.has('hr') && s.hr) bits.push(`<span style="color:${MC.hr}">${s.hr[i] ?? '—'}</span>`);
      parts.push(`<span class="muted">${j ? '┄' : '━'}</span> ${bits.join(' ')}`); });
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
