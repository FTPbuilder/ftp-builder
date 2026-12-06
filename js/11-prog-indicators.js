"use strict";
// FTP Builder · Progression : indicateurs de forme aérobie (VO2max Apple Santé, allure à FC égale en course)
const ProgInd = (() => {
  const W = 680, H = 170, L = 44, R = 12, T = 12, B = 22;
  // petit graphique temporel : points + médiane glissante ; invert = plus haut quand la valeur baisse (allure)
  function plot(pts, { fmt, invert = false, color = 'var(--accent)', roll = 5 }){
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), lo0 = Math.min(...ys), hi0 = Math.max(...ys), pad = (hi0 - lo0)*0.15 || Math.abs(lo0)*0.03 || 1, lo = lo0 - pad, hi = hi0 + pad;
    const X = x => L + (x - x0)/((x1 - x0) || 1)*(W - L - R), Y = v => { const f = (v - lo)/((hi - lo) || 1); return T + (invert ? f : 1 - f)*(H - T - B); };
    let g = '';
    for (let i = 0; i <= 3; i++) { const v = lo + (hi - lo)*i/3, y = Y(v); g += `<line x1="${L}" x2="${W-R}" y1="${y}" y2="${y}" stroke="var(--line)"/><text x="${L-6}" y="${y+4}" text-anchor="end">${fmt(v)}</text>`; }
    // un repère par mois
    for (let d = new Date(x0); d.getTime() <= x1; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) { const m = new Date(d.getFullYear(), d.getMonth(), 1).getTime(); if (m >= x0 - 864e5) g += `<text x="${X(Math.max(m, x0))}" y="${H-5}" text-anchor="middle">${MONTHS[d.getMonth()]}</text>`; }
    for (const [x, v] of pts) g += `<circle cx="${X(x)}" cy="${Y(v)}" r="3" fill="${color}" opacity=".35"/>`;
    const med5 = pts.map((p, i) => [p[0], med(pts.slice(Math.max(0, i - roll + 1), i + 1).map(q => q[1]))]);
    g += `<polyline points="${med5.map(([x, v]) => `${X(x).toFixed(1)},${Y(v).toFixed(1)}`).join(' ')}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linejoin="round"/>`;
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img">${g}</svg>`;
  }
  const chip = (d, better, txt) => `<span class="tiny num" style="color:${!d ? 'var(--muted)' : better ? 'var(--ok)' : 'var(--bad)'}">${txt}</span>`;
  const since = (pts, days) => { const t = pts[pts.length-1][0], ref = pts.filter(p => p[0] <= t - days*864e5 && p[0] >= t - (days + 28)*864e5); return ref.length ? med(ref.map(p => p[1])) : null; };

  function vo2Card(){
    const raw = (Health.H?.daily || []).filter(x => x.metric === 'vo2max' && x.value > 10).map(x => [parseD(x.day).getTime(), +x.value]).sort((a, b) => a[0] - b[0]);
    const from = Date.now() - 183*864e5, pts = raw.filter(p => p[0] >= from);
    if (pts.length < 3) return '';
    const now = med(pts.slice(-5).map(p => p[1])), ref = since(pts, 84), d = ref != null ? now - ref : null;
    return `<div class="card"><div class="row between"><h2>🫁 VO2max</h2><span class="num"><b style="font-size:22px">${now.toFixed(1).replace('.', ',')}</b> <span class="tiny muted">ml/kg/min</span></span></div>
      ${d != null ? `<div style="margin:-4px 0 4px">${chip(Math.abs(d) >= 0.3, d > 0, `${d >= 0 ? '+' : '−'}${Math.abs(d).toFixed(1).replace('.', ',')} en 3 mois`)}</div>` : ''}
      ${plot(pts, { fmt: v => v.toFixed(1).replace('.', ','), color: 'var(--z2)' })}
      <p class="tiny muted" style="margin:4px 0 0">Estimation de la montre (Apple Santé), mise à jour après tes sorties à l'extérieur avec GPS et cardio. Trait : médiane des 5 dernières valeurs.</p></div>`;
  }
  // course : allure ramenée à une FC de référence (vitesse ∝ FC à efficacité constante) -> « à 150 bpm, je cours à … »
  function paceHrCard(){
    const runs = realSessions('run').filter(x => x.hr > 90 && x.km >= 3 && x.min >= 15 && x.ts * 1000 >= Date.now() - 183*864e5).sort((a, b) => a.ts - b.ts);
    if (runs.length < 4) return '';
    const ref = Math.round(med(runs.map(x => x.hr))/5)*5;
    const pts = runs.map(x => { const v = x.km*1000/x.min; return [x.ts*1000, 1000/(v/x.hr*ref)*60]; }).filter(p => p[1] > 150 && p[1] < 900); // s/km à FC de référence
    if (pts.length < 4) return '';
    const now = med(pts.slice(-5).map(p => p[1])), old = since(pts, 56), d = old != null ? now - old : null;
    const f = v => `${Math.floor(v/60)}'${String(Math.round(v % 60) % 60).padStart(2, '0')}`;
    return `<div class="card"><div class="row between"><h2>🏃 Allure à ${ref} bpm</h2><span class="num"><b style="font-size:22px">${f(now)}</b> <span class="tiny muted">/km</span></span></div>
      ${d != null ? `<div style="margin:-4px 0 4px">${chip(Math.abs(d) >= 3, d < 0, `${d <= 0 ? '−' : '+'}${Math.round(Math.abs(d))} s/km en 8 semaines`)}</div>` : ''}
      ${plot(pts, { fmt: f, invert: true, color: 'var(--run)' })}
      <p class="tiny muted" style="margin:4px 0 0">Chaque course est ramenée à ${ref} bpm (ta FC moyenne habituelle) : à efficacité égale, la vitesse suit le cardio. Si la courbe monte, tu cours plus vite pour le même effort cardiaque. Le dénivelé, la chaleur et le fractionné la font varier : regarde la tendance, pas un point isolé.</p></div>`;
  }
  const html = () => vo2Card() + paceHrCard();
  return { html };
})();
