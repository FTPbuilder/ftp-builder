"use strict";
// FTP Builder · zones de fréquence cardiaque : courbe colorée par zone, temps passé et plage en bpm de chaque zone
const HrZones = (() => {
  // % de FC max ; seule définition de l'app (fiches vélo, course, natation et comparaison de séances)
  const ZONES = [[0, 0.6, 'Z1', 'var(--z1)'], [0.6, 0.7, 'Z2', 'var(--z2)'], [0.7, 0.8, 'Z3', 'var(--z3)'], [0.8, 0.9, 'Z4', 'var(--z4)'], [0.9, 2, 'Z5', 'var(--z5)']];
  const ok = v => v > 30; // 0 ou valeur absurde = capteur muet
  // FC max : profil, sinon la plus haute vue dans ces séances et dans les sorties enregistrées (zones approximatives)
  function max(vals){
    const p = +S.profile?.hrMax; if (p) return { v: p, est: false };
    let m = 0; for (const v of vals) if (v > m) m = v;
    for (const a of S.activities || []) for (const v of a.hrSample || []) if (v > m) m = v;
    return ok(m) ? { v: m, est: true } : null;
  }
  const floorOf = (i, m) => Math.ceil(ZONES[i][0]*m - 1e-6); // premier bpm entier de la zone
  const zoneOf = (h, m) => { let i = 4; while (i > 0 && h < floorOf(i, m)) i--; return i; };
  const range = (i, m) => i === 0 ? `< ${floorOf(1, m)}` : i === 4 ? `≥ ${floorOf(4, m)}` : `${floorOf(i, m)}–${floorOf(i+1, m) - 1}`;
  // secondes par zone ; une coupure (pause, montre arrêtée) ne compte pas
  function times(t, hr, m){
    const out = ZONES.map(() => 0), gaps = []; for (let k = 1; k < t.length; k++) gaps.push(t[k] - t[k-1]);
    const cap = Math.max(30, 5*([...gaps].sort((a, b) => a - b)[gaps.length >> 1] || 0));
    for (let k = 1; k < t.length; k++) if (ok(hr[k]) && gaps[k-1] <= cap) out[zoneOf(hr[k], m)] += gaps[k-1];
    return out;
  }
  // un bâtonnet min–max par tranche de temps, de la couleur de la zone moyenne ; marks : passages à ombrer (blocs rapides)
  function chart(t, hr, m, marks){
    const W = 680, H = 170, L = 10, R = 44, T = 12, B = 22, iw = W - L - R, ih = H - T - B, t0 = t[0], span = t[t.length-1] - t0 || 1, N = Math.min(100, t.length);
    const b = Array.from({ length: N }, () => null); let lo = Infinity, hi = 0;
    t.forEach((x, k) => { const h = hr[k]; if (!ok(h)) return; const i = Math.min(N-1, Math.floor((x - t0)/span*N)), c = b[i] ||= { lo: h, hi: h, s: 0, n: 0 };
      c.lo = Math.min(c.lo, h); c.hi = Math.max(c.hi, h); c.s += h; c.n++; lo = Math.min(lo, h); hi = Math.max(hi, h); });
    const y0 = lo - 5, y1 = hi + 3, X = x => L + (x - t0)/span*iw, Y = v => T + (1 - (v - y0)/(y1 - y0))*ih, bw = iw/N;
    let g = '';
    for (const k of marks) g += `<rect x="${X(k.t0).toFixed(1)}" y="${T}" width="${(X(k.t1) - X(k.t0)).toFixed(1)}" height="${ih}" fill="var(--text)" opacity=".07"/>`;
    for (let i = 1; i < 5; i++) { const v = floorOf(i, m); if (v > y0 && v < y1) g += `<line x1="${L}" x2="${W-R}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="${W-R+6}" y="${Y(v)+4}">${v}</text>`; }
    b.forEach((c, i) => { if (!c) return; const h = Math.max(7, Y(c.lo) - Y(c.hi)), y = (Y(c.lo) + Y(c.hi))/2 - h/2; g += `<rect class="hzb" x="${(L + i*bw + bw*0.15).toFixed(1)}" y="${y.toFixed(1)}" width="${(bw*0.7).toFixed(1)}" height="${h.toFixed(1)}" rx="${Math.min(2.5, bw*0.35).toFixed(1)}" fill="${ZONES[zoneOf(c.s/c.n, m)][3]}"/>`; });
    const step = [300, 600, 900, 1800, 3600, 7200].find(s => span/s <= 6) || 14400;
    for (let x = 0; x <= span; x += step) g += `<text x="${X(t0 + x)}" y="${H-5}" text-anchor="${x ? 'middle' : 'start'}">${Math.round(x/60)}'</text>`;
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Fréquence cardiaque colorée par zone">${g}</svg>`;
  }
  // bloc complet d'une fiche séance ; '' sans FC exploitable. avg / top : valeurs de la montre si on les a
  function html(t, hr, { avg, top, marks = [] } = {}){
    const v = (hr || []).filter(ok); if (v.length < 10) return '';
    const M = max(v); if (!M) return ''; const m = M.v, z = times(t, hr, m), tot = z.reduce((a, b) => a + b, 0), mx = Math.max(...z); if (!tot) return '';
    const mean = avg || Math.round(v.reduce((a, b) => a + b, 0)/v.length), peak = top || Math.max(...v);
    return `<div class="hzones"><h3 style="margin:14px 0 2px;font-size:14px">Fréquence cardiaque <span class="tiny muted">moy. ${Math.round(mean)} · max ${Math.round(peak)} bpm</span></h3>${chart(t, hr, m, marks)}
      ${ZONES.map(([, , n, c], i) => `<div class="hzrow"><b>${n}</b><div class="hzbar"><i style="background:${c};width:${z[i] ? Math.max(3, z[i]/mx*100).toFixed(1) : 0}%"></i></div><span class="num">${clock(z[i])}</span><span class="tiny muted num">${Math.round(z[i]/tot*100)} %</span><span class="tiny muted num">${range(i, m)}</span></div>`).join('')}
      <p class="tiny muted" style="margin:6px 0 0">Temps estimé par zone, en bpm. Zones en % de ta FC max (${m} bpm${M.est ? ', estimée sur tes séances : renseigne-la dans Profil pour des zones justes' : ''}).</p></div>`;
  }
  const clock = s => { s = Math.round(s); const h = Math.floor(s/3600), p = x => String(x).padStart(2, '0'); return `${h ? h + ':' : ''}${p(Math.floor(s/60) % 60)}:${p(s % 60)}`; };
  // sortie vélo : échantillons réguliers sur la durée enregistrée
  function ofActivity(a){ const hr = a?.hrSample; if (!hr?.length) return ''; const dt = (a.sampleSecs || a.durationS || hr.length)/hr.length; return html(hr.map((_, i) => i*dt), hr, { avg: a.avgHr, top: a.maxHr }); }
  return { ZONES, max, times, range, html, ofActivity };
})();
