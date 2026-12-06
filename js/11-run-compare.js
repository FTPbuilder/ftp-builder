"use strict";
// FTP Builder · course / natation : superposer deux séances (allure + FC) et agrandir en plein écran
const RunCmp = (() => {
  const COL = ['var(--accent)', '#38bdf8'];
  const st = { ref: null, other: null, x: 'd', data: [null, null] };
  const fs = document.getElementById('fsDlg');
  const cache = {};

  // flux d'une séance : temps (s depuis le départ), distance (m), allure lissée (s/km ou s/100 m), FC
  async function seriesOf(x){
    if (x.ref in cache) return cache[x.ref];
    const laps = await lapsFor(x), S0 = Recomp.stream(laps);
    if (!S0 || S0.t.length < 10) return (cache[x.ref] = null);
    const sp = x.sport, per = rcPer(sp), vmin = sp === 'run' ? 0.8 : 0.25, t = S0.t, d = S0.d, n = t.length;
    const pace = new Array(n); let a = 0, b = 0;
    for (let k = 0; k < n; k++) { while (t[k] - t[a] > 15) a++; if (b < k) b = k; while (b < n-1 && t[b+1] - t[k] <= 15) b++; const v = t[b] > t[a] ? (d[b] - d[a])/(t[b] - t[a]) : 0; pace[k] = v >= vmin ? per/v : null; }
    const step = Math.max(1, Math.ceil(n/600)), idx = []; for (let k = 0; k < n; k += step) idx.push(k); if (idx[idx.length-1] !== n-1) idx.push(n-1);
    return (cache[x.ref] = { x, t: idx.map(k => t[k] - t[0]), d: idx.map(k => d[k]), pace: idx.map(k => pace[k]), hr: S0.hr ? idx.map(k => S0.hr[k] || null) : null });
  }
  const fmtX = v => st.x === 'd' ? `${(Math.round(v*10)/10).toString().replace('.', ',')}` : `${Math.round(v)}'`;
  const xOf = (s, k) => st.x === 'd' ? s.d[k]/1000 : s.t[k]/60;
  const pct = (arr, p) => arr[Math.min(arr.length-1, Math.max(0, Math.floor(arr.length*p)))];

  // un graphique : deux courbes superposées (séance ouverte en orange, comparée en bleu)
  function chart(kind, W = 680, H = 170){
    const ds = st.data.filter(Boolean), sp = ds[0]?.x.sport; if (!ds.length) return '';
    const L = 44, R = 10, T = 10, B = 22, iw = W - L - R, ih = H - T - B;
    const vals = ds.flatMap(s => (kind === 'pace' ? s.pace : s.hr || []).filter(v => v != null)).sort((a, b) => a - b);
    if (vals.length < 10) return '';
    let lo, hi;
    if (kind === 'pace') { lo = pct(vals, 0.03) - 8; hi = Math.min(pct(vals, 0.9) + 8, lo + (sp === 'run' ? 150 : 40)); }
    else { lo = Math.floor((pct(vals, 0.02) - 4)/5)*5; hi = Math.ceil((pct(vals, 0.99) + 4)/5)*5; }
    const xMax = Math.max(...ds.map(s => xOf(s, s.t.length - 1))) || 1;
    const X = v => L + v/xMax*iw;
    const Y = v => { const f = (Math.min(hi, Math.max(lo, v)) - lo)/((hi - lo) || 1); return T + (kind === 'pace' ? f : 1 - f)*ih; }; // allure : plus haut = plus rapide
    const fmtY = v => kind === 'pace' ? fmtRcPace(sp, v) : Math.round(v);
    let g = '';
    for (let i = 0; i <= 3; i++) { const v = lo + (hi - lo)*i/3, y = Y(v); g += `<line x1="${L}" x2="${W-R}" y1="${y}" y2="${y}" stroke="var(--line)"/><text x="${L-6}" y="${y+4}" text-anchor="end">${fmtY(v)}</text>`; }
    const steps = st.x === 'd' ? [0.5, 1, 2, 5, 10] : [5, 10, 15, 30, 60], stepX = steps.find(s => xMax/s <= (W > 900 ? 14 : 8)) || steps[steps.length-1];
    for (let v = 0; v <= xMax + 1e-9; v += stepX) g += `<text x="${X(v)}" y="${H-5}" text-anchor="middle">${fmtX(v)}</text>`;
    g += `<text x="${W-R}" y="${H-5}" text-anchor="end" opacity=".7">${st.x === 'd' ? 'km' : 'min'}</text>`;
    st.data.forEach((s, j) => {
      if (!s) return; const arr = kind === 'pace' ? s.pace : s.hr; if (!arr) return;
      let d = '', pen = false;
      for (let k = 0; k < arr.length; k++) { const v = arr[k]; if (v == null) { pen = false; continue; } d += `${pen ? 'L' : 'M'}${X(xOf(s, k)).toFixed(1)},${Y(v).toFixed(1)}`; pen = true; }
      g += `<path d="${d}" fill="none" stroke="${COL[j]}" stroke-width="${j ? 1.6 : 2}" stroke-linejoin="round" opacity="${j ? .9 : 1}"/>`;
    });
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${kind === 'pace' ? 'Allure' : 'Fréquence cardiaque'} superposée">${g}</svg>`;
  }
  // résumé côte à côte
  function summary(){
    const [A, B] = st.data; if (!A || !B) return '';
    const sp = A.x.sport, unit = paceUnit(sp);
    const row = (l, a, b, f, lowerBetter) => { const dv = a != null && b != null ? a - b : null;
      return `<div class="hist"><div style="flex:1">${l}</div><span class="num" style="color:${COL[0]};min-width:64px;text-align:right">${a == null ? '—' : f(a)}</span><span class="num" style="color:${COL[1]};min-width:64px;text-align:right">${b == null ? '—' : f(b)}</span>
        <span class="tiny num" style="min-width:52px;text-align:right;color:${dv == null || !dv ? 'var(--muted)' : (lowerBetter ? dv < 0 : dv > 0) ? 'var(--ok)' : 'var(--bad)'}">${dv == null ? '' : (dv > 0 ? '+' : dv < 0 ? '−' : '±') + f(Math.abs(dv))}</span></div>`; };
    const km = x => x.km ? (sp === 'swim' ? `${Math.round(x.km*1000)} m` : `${x.km.toFixed(2).replace('.', ',')}`) : '—';
    return `<div style="margin-top:6px">
      ${row('Distance' + (sp === 'swim' ? '' : ' <span class="tiny muted">km</span>'), A.x.km, B.x.km, v => sp === 'swim' ? `${Math.round(v*1000)} m` : v.toFixed(2).replace('.', ','), false)}
      ${row('Temps', A.x.min, B.x.min, v => fmtDur(v*60), true)}
      ${row(`Allure <span class="tiny muted">${unit}</span>`, sPace(A.x), sPace(B.x), v => fmtSPace(sp, v), true)}
      ${row('FC moy. <span class="tiny muted">bpm</span>', A.x.hr || null, B.x.hr || null, v => Math.round(v), true)}
    </div>`;
  }
  const legend = () => st.data.map((s, j) => s ? `<span><i style="background:${COL[j]}"></i>${fmtShort(s.x.date)}${s.x.km ? ` · ${s.x.sport === 'swim' ? Math.round(s.x.km*1000) + ' m' : s.x.km.toFixed(1).replace('.', ',') + ' km'}` : ''}</span>` : '').join('');
  const xChips = () => `<button type="button" class="${st.x === 'd' ? 'on' : ''}" data-rcx="d">Distance</button><button type="button" class="${st.x === 't' ? 'on' : ''}" data-rcx="t">Temps</button>`;

  // encart dans la fiche séance
  function mount(x){
    const box = document.querySelector(`#rcCmp[data-ref="${CSS.escape(x.ref)}"]`); if (!box) return;
    st.ref = x.ref; st.other = null; st.data = [null, null];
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
    st.other = ref || null; if (!ref) { out.innerHTML = ''; return; }
    out.innerHTML = '<p class="tiny muted">Chargement des deux séances…</p>';
    const ss = sportSessions(), A = ss.find(s => s.ref === st.ref), B = ss.find(s => s.ref === ref);
    const [sa, sb] = await Promise.all([A ? seriesOf(A) : null, B ? seriesOf(B) : null]);
    if (st.other !== ref) return; // un autre choix entre-temps
    st.data = [sa, sb];
    if (!sa || !sb) { out.innerHTML = `<div class="note warn" style="margin-top:8px">Pas de détail seconde par seconde pour ${!sa && !sb ? 'ces deux séances' : !sa ? 'la séance ouverte' : 'la séance choisie'} : il arrive avec la synchro Strava ou Intervals.icu.</div>`; return; }
    draw(out);
  }
  function draw(out){
    out.innerHTML = `<div class="achips" style="margin-top:8px">${xChips()}<button type="button" class="afull" data-rcfull="1" aria-label="Agrandir la comparaison">⤢ Agrandir</button></div>
      <div class="mleg" style="margin:0 0 4px">${legend()}</div>
      <div class="tiny muted">Allure (plus haut = plus rapide)</div>${chart('pace')}
      ${st.data.some(s => s?.hr) ? `<div class="tiny muted" style="margin-top:6px">Fréquence cardiaque</div>${chart('hr', 680, 140)}` : ''}
      ${summary()}`;
  }
  // plein écran : deux graphiques à la taille de l'écran (paysage si on tourne le téléphone)
  function openFull(){
    const [A] = st.data; if (!A) return;
    fs.innerHTML = `<div class="actchart full rcfull"><div class="fshead"><h3>⇄ ${esc(A.x.name || 'Comparaison')}</h3><button type="button" data-fsclose aria-label="Fermer">×</button></div>
      <div class="achips">${xChips()}</div><div class="mleg" style="margin:0 0 4px">${legend()}</div>
      <div style="flex:1;min-height:0;display:flex;flex-direction:column;gap:4px">
        <div class="tiny muted">Allure</div><div class="rcf" data-k="pace" style="flex:3;min-height:0;position:relative"></div>
        ${st.data.some(s => s?.hr) ? `<div class="tiny muted">FC</div><div class="rcf" data-k="hr" style="flex:2;min-height:0;position:relative"></div>` : ''}
      </div><div class="fshint">Tourne ton téléphone pour un affichage en paysage</div></div>`;
    fs.showModal(); redrawFull();
  }
  function redrawFull(){
    if (!fs.open || !fs.querySelector('.rcfull')) return;
    fs.querySelectorAll('.rcf').forEach(el => { const r = el.getBoundingClientRect(); el.innerHTML = `<div style="position:absolute;inset:0">${chart(el.dataset.k, Math.max(320, Math.round(r.width)), Math.max(120, Math.round(r.height)))}</div>`; });
    fs.querySelectorAll('.rcfull svg.chart').forEach(s => { s.style.height = '100%'; });
  }
  let rz; const onResize = () => { clearTimeout(rz); rz = setTimeout(redrawFull, 120); };
  window.addEventListener('resize', onResize); screen.orientation?.addEventListener?.('change', onResize);

  document.addEventListener('change', e => { if (e.target.id === 'rcCmpSel') pick(e.target.value); });
  document.addEventListener('click', e => {
    if (e.target.closest('[data-rcfull]')) { openFull(); return; }
    const b = e.target.closest('[data-rcx]'); if (!b) return;
    st.x = b.dataset.rcx;
    const out = document.getElementById('rcCmpOut'); if (out && st.data[0] && st.data[1]) draw(out);
    if (fs.open && fs.querySelector('.rcfull')) { fs.querySelectorAll('[data-rcx]').forEach(x => x.classList.toggle('on', x.dataset.rcx === st.x)); redrawFull(); }
  });
  return { mount, pick, get state(){ return st; } };
})();
