"use strict";
/* ============ Ton année : récap annuel en plein écran, une page par chiffre ============
   Proposé tout le mois de janvier pour l'année écoulée ; l'admin peut le voir dès décembre.
   Séances et temps : même règle que « Heures de sport » (hors vélotaf et marche, doublons retirés), sur toute l'année.
   Calories : celles de la montre ; à défaut travail au capteur (1 kJ ≈ 1 kcal), puis ta moyenne par minute dans ce sport, puis une valeur type. La part estimée est indiquée. */
const Wrapped = (() => {
  const SP = { bike:['🚴','Vélo'], run:['🏃','Course à pied'], swim:['🏊','Natation'], strength:['🏋️','Renfo'], mobility:['🧘','Mobilité'] };
  const NAMES = { HighIntensityIntervalTraining:'HIIT', VirtualRow:'Rameur', 'Séance':'Autres séances', Workout:'Autres séances', Football:'Foot' }, ICO = { Tennis:'🎾', Football:'⚽', Escaliers:'🪜', Boxe:'🥊', VirtualRow:'🚣', Elliptique:'🌀' };
  const MET = { bike:8, run:9.8, swim:8, strength:5, mobility:3, other:6 };
  const ML = ['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'];
  const nb = (v, d = 0) => (+v || 0).toLocaleString('fr-FR', { maximumFractionDigits: d }), pl = (n, w) => `${nb(n)} ${w}${n > 1 ? 's' : ''}`;
  const isAdm = () => Garage.Adm.is && Garage.Adm.uid === Cloud.user?.id;
  // année à raconter : la précédente en janvier ; celle en cours en décembre, pour l'admin seulement
  const year = () => { const [y, m] = todayISO().split('-').map(Number); return m === 1 ? y - 1 : m === 12 && isAdm() ? y : null; };
  const has = y => { let n = 0; for (const x of sportSessions()) if (x.date.startsWith(y + '-') && ++n >= 3) return true; return false; };
  const due = () => { const y = S.profile && year(); return y && has(y) ? y : null; };

  /* ---------- données ---------- */
  async function rowsOf(y){ // l'app ne garde que 130 jours : on relit toute l'année
    if (!Cloud.user || !Cloud.sb) return { ws: Health.H.workouts, st: [] };
    const ws = []; for (let i = 0; ; i += 500) { const { data, error } = await Cloud.sb.from('health_workouts').select('start_at, end_at, type, duration_min, distance_km, energy_kcal, avg_hr, source, indoor, elevation_m, avg_speed_kmh, max_speed_kmh')
      .gte('start_at', `${y - 1}-12-31`).lte('start_at', `${y + 1}-01-01T23:59:59Z`).order('start_at').range(i, i + 499); if (error) throw new Error(error.message); ws.push(...data); if (data.length < 500) break; }
    let st = []; try { const r = await Cloud.sb.from('strength_sessions').select('strava_id, start_at, name, description').gte('start_at', `${y}-01-01`).lte('start_at', `${y}-12-31T23:59:59Z`); st = r.data || []; } catch (e) {}
    return { ws, st };
  }
  function kcalOf(xs, ws){
    const kg = +S.profile?.weightKg || 70, W = ws.filter(w => +w.energy_kcal > 0).map(w => ({ ts: Date.parse(w.start_at)/1000, k: +w.energy_kcal, m: +w.duration_min || 0, sp: Health.sportOf(w.type) })).filter(w => w.m > 1 && w.k/w.m < 30);
    const act = Object.fromEntries(S.activities.map(a => ['a:' + a.id, a])), known = {};
    for (const x of xs) { const w = x.ts && W.filter(w => w.sp === x.sport && Math.abs(w.ts - x.ts) < 1800).sort((a, b) => Math.abs(a.ts - x.ts) - Math.abs(b.ts - x.ts))[0], a = act[x.ref];
      if (w) { x.kcal = w.k; (known[x.sport] ||= []).push(w.k/w.m); } else if (a?.hasPower && a.avgPower) x.kcal = a.avgPower*a.durationS/1000; }
    let est = 0; for (const x of xs) if (x.kcal == null) { const r = known[x.sport]; x.kcal = x.min*(r?.length >= 3 ? r.reduce((a, b) => a + b, 0)/r.length : (MET[x.sport] || 6)*kg/60); est += x.kcal; }
    const tot = xs.reduce((a, x) => a + x.kcal, 0); return { tot, est: tot ? est/tot : 0 };
  }
  // renfo : totaux des défis + exercices lus dans les séances Hevy qui n'alimentent aucun défi
  function strength(y, st){
    const on = d => d.startsWith(y + '-'), out = [], seen = new Set();
    for (const c of S.challenges || []) { if (c.sport) continue; const k = chKind(c) + c.unit, t = Object.entries(c.entries || {}).reduce((a, [d, v]) => a + (on(d) ? +v || 0 : 0), 0); if (!(t > 0)) continue;
      if (seen.has(k) && !c.archived && !c.noLink) { const o = out.find(o => o.k === k); if (t > o.v) o.v = t; continue; } // deux défis liés : même effort, compté une fois
      if (seen.has(k)) { out.find(o => o.k === k).v += t; continue; } seen.add(k); out.push({ k, n: c.name, v: t, u: c.unit }); }
    const ex = {}; for (const s of st) for (const e of Renfo.parse(s.description)) { if ((S.challenges || []).some(c => !c.sport && Renfo.amount(c, [e]) > 0)) continue;
      const k = chNorm(e.name), o = ex[k] ||= { n: e.name, reps: 0, min: 0 }; o.reps += e.reps; o.min += e.min; }
    for (const o of Object.values(ex)) if (o.reps > 0 || o.min > 0) out.push({ n: o.n, v: o.reps || o.min, u: o.reps ? 'reps' : 'min' });
    return out.map(o => ({ n: o.n, t: o.u === 'min' ? fmtMinSec(Math.round(o.v*60)/60) : `${nb(o.v)} reps`, s: o.u === 'min' ? o.v*20 : o.v })).sort((a, b) => b.s - a.s);
  }
  function power(y){
    const A = S.activities.filter(a => a.date.startsWith(y + '-') && a.hasPower && a.avgPower), H = (S.ftpHistory || []).filter(h => h.date <= `${y}-12-31`); if (!A.length) return null;
    const best = [['s5', '5 secondes'], ['m1', '1 minute'], ['m5', '5 minutes'], ['m20', '20 minutes']].map(([k, l]) => [l, Math.max(0, ...A.map(a => a.best?.[k] || 0))]).filter(x => x[1] > 0);
    const secs = A.reduce((a, x) => a + x.durationS, 0), kwh = A.reduce((a, x) => a + x.avgPower*x.durationS, 0)/3.6e6;
    const f1 = H.at(-1)?.ftp || null, f0 = (H.filter(h => h.date < `${y}-01-01`).at(-1) || H[0])?.ftp || null;
    return { n: A.length, avg: Math.round(kwh*3.6e6/secs), kwh, best, f0, f1 };
  }
  // objectifs que le membre s'est fixés et qui tombent l'année suivante
  function goals(y){
    const Y = String(y + 1), G = [], p = S.profile, T = S.tri;
    if (freeOn()) G.push(['🎯', `${pl(S.freeGoal.perWeek, 'séance')} par semaine`, 'ton rythme']);
    else if (bikeOn() && p.goalFtp > ftp() && p.goalDate?.startsWith(Y)) G.push(['⚡', `${nb(p.goalFtp)} W de FTP`, `le ${fmtShort(p.goalDate)}`]);
    if (T?.enabled && !T.noRace && T.race?.name && T.race.date?.startsWith(Y)) G.push(['🏁', T.race.name, `le ${fmtShort(T.race.date)}`]);
    for (const c of activeChallenges()) if (c.end >= `${Y}-01-01` && G.length < 6) G.push([c.sport ? SportCh.SP[c.sport].ic : '🔥', `${c.name} : ${fmtCh(c, c.target).replace(/ /g, '\u00a0')}${c.unit === 'reps' ? '\u00a0reps' : ''}`, `d'ici le ${fmtShort(c.end)}`]);
    return G;
  }
  function compute(y, { ws, st }){
    const xs = sportSessions(ws).filter(x => x.date.startsWith(y + '-')).sort((a, b) => a.date.localeCompare(b.date)), by = {}, mon = Array(12).fill(0);
    for (const x of xs) { const k = SP[x.sport] ? x.sport : 'o:' + (x.name || 'Séance'), o = by[k] ||= { ic: SP[x.sport]?.[0] || ICO[x.name] || '⏱️', l: SP[x.sport]?.[1] || NAMES[x.name] || x.name || 'Autres séances', n: 0, min: 0, km: 0 }; o.n++; o.min += x.min; o.km += ['bike', 'run', 'swim'].includes(x.sport) ? x.km : 0; mon[+x.date.slice(5, 7) - 1] += x.min; }
    const kc = kcalOf(xs, ws), sports = Object.values(by), min = xs.reduce((a, x) => a + x.min, 0), top = xs.reduce((a, x) => !a || x.kcal > a.kcal ? x : a, null), long = xs.reduce((a, x) => !a || x.min > a.min ? x : a, null);
    return { y, n: xs.length, first: xs[0]?.date, days: new Set(xs.map(x => x.date)).size, sports, min, mon, bm: mon.indexOf(Math.max(...mon)), kc, top, long, st: strength(y, st), pw: power(y), goals: goals(y), name: (S.profile.name || '').trim().split(/\s+/)[0] };
  }

  /* ---------- pages ---------- */
  // une couleur franche par page : fond, encre, accent (le dégradé granuleux est dans index.html)
  const PAL = { a:['#ff5a2b','#0d0b10','#ffd9c9'], b:['#d4ff3f','#0d0b10','#0d0b10'], e:['#0d0b10','#ff8be0','#fff'], c:['#4a35ff','#f6f1e7','#d4ff3f'], d:['#0d0b10','#f6f1e7','#d4ff3f'], f:['#ffb21f','#0d0b10','#ff4a1c'], g:['#f6f1e7','#0d0b10','#ff5a2b'] };
  const fit = (t, c = '', mx = 34) => `<div class="wr-fit ${c}" data-mx="${mx}"><span>${t}</span></div>`; // texte ajusté à la largeur de l'écran
  // grand nombre : sur deux lignes au-delà de 9 999
  const big = (v, u) => { const s = nb(v), i = Math.round(v) > 9999 ? s.lastIndexOf('\u202f') : -1, two = i > 0;
    return `<div class="wr-big" data-n="${v}">${two ? fit(s.slice(0, i), 'a', 21) + fit(s.slice(i + 1), 'b', 21) : fit(s, 'a', 26)}</div><p class="wr-u">${u}</p>`; };
  const kick = t => `<p class="wr-k">${t}</p>`, fact = (v, l) => `<div class="wr-f"><b>${v}</b><span>${l}</span></div>`;
  function curve(best){ // courbe de puissance pleine largeur
    const hi = best[0][1], X = i => best.length > 1 ? 34 + i*(322/(best.length - 1)) : 195, Yv = v => 176 - 118*v/hi, pt = best.map(([, v], i) => [X(i), Yv(v)]);
    const d = pt.map(([x, y], i) => i ? `C${(pt[i - 1][0] + x)/2} ${pt[i - 1][1]} ${(pt[i - 1][0] + x)/2} ${y} ${x} ${y}` : `M-10 ${y - 16}L${x} ${y}`).join('') + `L400 ${pt.at(-1)[1] + 8}`;
    return `<div class="wr-cv"><svg viewBox="0 0 390 240" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="wrg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#d4ff3f"/><stop offset="1" stop-color="#ff5a2b" stop-opacity=".15"/></linearGradient></defs><path d="${d}V240H-10Z" fill="url(#wrg)"/></svg>
      ${best.map(([l, v], i) => `<div style="left:${X(i)/3.9}%;top:${pt[i][1]/2.4}%"><b>${nb(v)}</b><span>${l.replace('secondes', 's').replace('minutes', 'min').replace('minute', 'min')}</span></div>`).join('')}</div>`; }
  function pages(D){
    const P = [], hrs = D.min/60, Y = D.y + 1, late = D.first > `${D.y}-01-20`, yr = y => fit(String(y).slice(0, 2), 'a', 27) + fit(String(y).slice(2), 'b', 27);
    P.push(['a', `${kick('FTP Builder')}<div class="wr-yr" role="img" aria-label="${D.y}">${yr(D.y)}</div><div class="wr-bt"><h1>${D.name ? `${esc(D.name)}, voilà` : 'Voilà'} ton année de sport.</h1><p class="wr-n">${late ? `Séances enregistrées depuis le ${fmtShort(D.first)}` : 'Toutes tes séances enregistrées'}, hors vélotaf et marche.</p></div>`]);
    const S1 = [...D.sports].sort((a, b) => b.n - a.n), more = S1.length > 6 ? S1.length - 6 : 0;
    P.push(['b', `${kick('Séances')}${big(D.n, `${D.n > 1 ? 'séances' : 'séance'}, ${pl(D.days, 'jour')} à bouger`)}<div class="wr-bars">${S1.slice(0, 6).map((s, i) => `<div style="--w:${64 + 36*s.n/S1[0].n}%;--i:${i}"><b>${nb(s.n)}</b><span>${esc(s.l)}</span>${s.km >= 1 ? `<em>${nb(s.km)} km</em>` : ''}</div>`).join('')}</div>${more ? `<p class="wr-n">et ${more} autre${more > 1 ? 's sports' : ' sport'}</p>` : ''}`]);
    if (D.st.length) { const [x, ...r] = D.st, [v, ...u] = (x.t.includes(' h ') ? x.t.replace(/ /g, '') : x.t).split(' '), reps = u[0] === 'reps';
      P.push(['e', `${kick('Renfo')}${fit(esc(v), 'a', 24)}${reps || !u.length ? '' : fit(esc(u.join(' ')), 'b', 15)}<p class="wr-u">${reps ? 'répétitions : ' : ''}${esc(reps ? x.n.toLowerCase() : x.n)}</p><div class="wr-ex">${r.slice(0, 6).map(o => fact(o.t, esc(o.n))).join('')}</div>${r.length > 6 ? `<p class="wr-n">et ${pl(r.length - 6, 'autre exercice').replace('autre exercices', 'autres exercices')}</p>` : ''}`]); }
    const S2 = [...D.sports].sort((a, b) => b.min - a.min), mx = Math.max(...D.mon, 1);
    P.push(['c', `${kick('Temps de sport')}${big(Math.round(hrs), `heures${hrs >= 48 ? `, soit ${nb(hrs/24, 1)} jours sans s'arrêter` : ''}`)}<p class="wr-t">Surtout ${S2[0].l.toLowerCase()} (${fmtHM(S2[0].min/60)}). Ton plus gros mois : ${ML[D.bm]}, ${fmtHM(D.mon[D.bm]/60)}.</p>
      <div class="wr-m" role="img" aria-label="Heures par mois">${D.mon.map((m, i) => `<div class="${i === D.bm ? 'on' : ''}" style="--h:${m ? Math.max(14, m/mx*100) : 9}%;--i:${i}"><span>${ML[i][0].toUpperCase()}</span></div>`).join('')}</div>`]);
    if (D.pw) { const p = D.pw, up = p.f1 && p.f0 && p.f1 > p.f0 ? p.f1 - p.f0 : 0;
      P.push(['d', `${kick('Puissance')}${p.f1 ? big(p.f1, `watts de FTP${up ? `, ${nb(up)} de plus qu'au départ` : ''}`) : big(p.avg, 'watts en moyenne')}<p class="wr-t">${p.kwh >= 1 ? `${nb(p.kwh, 1)} kWh produits à la pédale : une ampoule LED allumée ${nb(p.kwh/0.008)} heures.` : `${pl(p.n, 'sortie')} au capteur, ${nb(p.avg)} W en moyenne.`}</p>${p.best.length ? curve(p.best) : ''}`]); }
    P.push(['f', `${kick('Énergie')}${big(Math.round(D.kc.tot/10)*10, 'kilocalories dépensées à l\'entraînement')}<div class="wr-bt"><div class="wr-ex">${fact(nb(Math.round(D.kc.tot/D.n/10)*10), 'kcal par séance')}${D.top ? fact(nb(Math.round(D.top.kcal/10)*10), `kcal au maximum, le ${fmtShort(D.top.date)}`) : ''}${D.long ? fact(fmtHM(D.long.min/60), `ta plus longue séance, le ${fmtShort(D.long.date)}`) : ''}</div>${D.kc.est >= 0.05 ? `<p class="wr-n">Dont ${Math.round(D.kc.est*100)} % estimées, faute de mesure de la montre.</p>` : ''}</div>`]);
    P.push(['g', `${kick('Et maintenant')}<div class="wr-yr" role="img" aria-label="${Y}">${fit(String(Y), 'a', 24)}</div>${D.goals.length ? `<h1>Le cap est fixé. On y va ensemble.</h1><div class="wr-go">${D.goals.slice(0, 4).map(([, t, s], i) => `<div style="--i:${i}"><b>${esc(t)}</b><span>${esc(s)}</span></div>`).join('')}</div>${D.goals.length > 4 ? `<p class="wr-n">et ${D.goals.length - 4} autre${D.goals.length > 5 ? 's' : ''}</p>` : ''}` : '<h1>Une séance après l\'autre, à ton rythme.</h1><p class="wr-t">Et si tu te fixais un objectif ?</p>'}
      <div class="wr-bt"><p class="wr-t">Bonne année${D.name ? ' ' + esc(D.name) : ''} !</p><div class="wr-btn"><button data-wr="share">Partager mon année</button>${D.goals.length ? '' : '<button class="alt" data-wr="goal">Me fixer un objectif</button>'}</div></div>`]);
    return P;
  }
  // taille de chaque grand texte : toute la largeur, sans dépasser sa part de hauteur
  function fitAll(sec){ sec.querySelectorAll('.wr-fit').forEach(f => { const s = f.firstElementChild; s.style.fontSize = '100px'; const w = s.getBoundingClientRect().width || 1; s.style.fontSize = Math.floor(Math.min(100*f.clientWidth*.95/w, innerHeight*f.dataset.mx/100)) + 'px'; }); }
  addEventListener('resize', () => { const s = V?.P && document.querySelector('#wrapped .wr-p.on'); if (s) fitAll(s); });
  let V = null;
  const ov = () => { let el = document.getElementById('wrapped'); if (!el) { el = document.createElement('div'); el.id = 'wrapped'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); document.body.appendChild(el); } return el; };
  async function open(y = due()){
    if (!y) return; const el = ov(), n = Date.now(); V = { i: 0, n: 0, y, id: n }; closeDlg(); el.className = 'on pa'; document.body.style.overflow = 'hidden';
    el.innerHTML = '<button class="wr-x" data-wr="close" aria-label="Fermer">×</button><div class="wr-load">On rassemble ton année…</div>';
    try {
      const [rows] = await Promise.all([rowsOf(y), document.fonts?.load('800 40px "Unbounded Wrapped"').catch(() => {})]); if (V?.id !== n) return;
      const D = compute(y, rows); if (!D.n) { close(); return toast('Aucune séance enregistrée en ' + y); }
      const P = pages(D); V = { ...V, D, P, n: P.length };
      el.innerHTML = `<div class="wr-prog">${P.map(() => '<i><b></b></i>').join('')}</div><button class="wr-x" data-wr="close" aria-label="Fermer">×</button>
        ${P.map(([c, h], i) => `<section class="wr-p c${c}" data-i="${i}"><div class="wr-in">${h}</div></section>`).join('')}<div class="wr-grain" aria-hidden="true"></div>
        <div class="wr-nav"><button data-wr="prev" aria-label="Page précédente"></button><button data-wr="next" aria-label="Page suivante"></button></div>`;
      show(0); if (year() === y && todayISO().slice(5, 7) === '01' && S.settings.wrappedSeen !== y) { S.settings.wrappedSeen = y; save(); }
    } catch (e) { console.warn('wrapped', e); if (V?.id === n) { close(); toast('Ton année n\'a pas pu être chargée : vérifie ta connexion puis réessaie'); } }
  }
  function show(i){
    const el = ov(); if (!V?.P) return; V.i = clamp(i, 0, V.n - 1); el.className = 'on p' + V.P[V.i][0];
    const [bg, ink, a] = PAL[V.P[V.i][0]]; el.style.setProperty('--bg', bg); el.style.setProperty('--ink', ink); el.style.setProperty('--a', a);
    el.querySelectorAll('.wr-p').forEach((s, k) => { s.classList.toggle('on', k === V.i); s.inert = k !== V.i; }); el.querySelectorAll('.wr-prog i').forEach((s, k) => s.className = k <= V.i ? 'on' : '');
    const sec = el.querySelector('.wr-p.on'); sec.scrollTop = 0; fitAll(sec);
    const g = sec.querySelector('.wr-big'), sp = g?.querySelectorAll('span'); if (sp?.length !== 1 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const to = +g.dataset.n, t0 = performance.now(), id = V.id, at = V.i; // compteur, taille déjà réglée sur le nombre final
    const step = t => { if (V?.id !== id || V.i !== at) { sp[0].textContent = nb(to); return; } const k = Math.min(1, (t - t0)/900); sp[0].textContent = nb(Math.round(to*(1 - (1 - k)**3))); if (k < 1) requestAnimationFrame(step); }; requestAnimationFrame(step);
  }
  function close(){ const el = document.getElementById('wrapped'); if (el) { el.className = ''; el.innerHTML = ''; } document.body.style.overflow = ''; V = null; render(); }

  /* ---------- image à partager (1080 × 1920) ---------- */
  function card(D){
    const W = 1080, H = 1920, c = document.createElement('canvas'), g = c.getContext('2d'); c.width = W; c.height = H; const ink = '#0d0b10';
    const glow = (x, y, r, col) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, col); q.addColorStop(1, col + '00'); g.fillStyle = q; g.fillRect(0, 0, W, H); };
    g.fillStyle = '#ff5a2b'; g.fillRect(0, 0, W, H); glow(980, 180, 900, '#ff8be0'); glow(60, 1000, 800, '#ffb21f'); glow(1000, 1300, 700, '#ff3d12');
    g.fillStyle = ink; g.beginPath(); g.moveTo(0, 1180); g.lineTo(W, 1060); g.lineTo(W, H); g.lineTo(0, H); g.fill();
    const im = g.getImageData(0, 0, W, H), px = im.data; for (let i = 0; i < px.length; i += 4) { const r = (Math.random() - .5)*44; px[i] += r; px[i + 1] += r; px[i + 2] += r; } g.putImageData(im, 0, 0);
    const F = s => `800 ${s}px "Unbounded Wrapped",system-ui,sans-serif`, T = (t, x, y, s, col, mw, sk = -.14) => { g.save(); g.font = F(s); while (g.measureText(t).width > mw && s > 18) g.font = F(s -= 3); g.fillStyle = col; g.translate(x, y); g.transform(1, 0, sk, 1, 0, 0); g.fillText(t, 0, 0); g.restore(); };
    const I = (t, x, y, s, col, mw) => { g.font = `600 ${s}px Inter,system-ui,sans-serif`; while (g.measureText(t).width > mw && s > 18) g.font = `600 ${s -= 2}px Inter,system-ui,sans-serif`; g.fillStyle = col; g.fillText(t, x, y); };
    I(D.name ? `L'année ${/^[aeiouyhàâéèêëîïôûü]/i.test(D.name) ? "d'" : 'de '}${D.name}` : 'Mon année', 72, 130, 46, ink, 700); I('FTP Builder', 72, H - 72, 38, '#d4ff3f', 500);
    T(String(D.y).slice(0, 2), 80, 560, 480, ink, 900); T(String(D.y).slice(2), 80, 970, 480, ink, 900);
    const L = [[nb(D.n), D.n > 1 ? 'séances' : 'séance'], [nb(Math.round(D.min/60)), 'heures de sport'], ...(D.pw?.f1 ? [[nb(D.pw.f1), 'watts de FTP']] : []), [nb(Math.round(D.kc.tot/10)*10), 'kcal dépensées']];
    L.forEach(([v, l], i) => { const x = 72 + (i % 2)*490, y = 1390 + Math.floor(i/2)*230; T(v, x + 6, y, 104, '#f6f1e7', 420); I(l, x, y + 58, 38, '#f6f1e7', 430); }); return c;
  }
  async function share(){
    const D = V?.D; if (!D) return; const blob = await new Promise(r => card(D).toBlob(r, 'image/png')), f = new File([blob], `mon-annee-${D.y}.png`, { type: 'image/png' });
    if (navigator.canShare?.({ files: [f] })) return navigator.share({ files: [f] }).catch(() => {});
    const u = URL.createObjectURL(blob), l = document.createElement('a'); l.href = u; l.download = f.name; l.click(); setTimeout(() => URL.revokeObjectURL(u), 4000); toast('Image enregistrée'); }
  document.addEventListener('click', e => { const b = e.target.closest('[data-wr]');
    if (!b) { if (V?.P && e.target.closest('#wrapped')) show(e.clientX < innerWidth*.3 ? V.i - 1 : Math.min(V.i + 1, V.n - 1)); return; } // toucher la page : à gauche en arrière, ailleurs en avant
    const a = b.dataset.wr;
    if (a === 'open') open(); else if (a === 'close') close(); else if (a === 'prev') show(V.i - 1); else if (a === 'next') { if (V.i < V.n - 1) show(V.i + 1); }
    else if (a === 'share') share(); else if (a === 'goal') { close(); TAB = 'today'; TODAY_PANE = 'defis'; render(); newChDlg(); } });
  document.addEventListener('keydown', e => { if (!V) return; if (e.key === 'Escape') close(); else if (e.key === 'ArrowRight') show(V.i + 1); else if (e.key === 'ArrowLeft') show(V.i - 1); });
  // bannière d'accueil
  function bannerHTML(){ const y = due(); if (!y) return ''; const pre = todayISO().slice(5, 7) === '12', seen = S.settings.wrappedSeen === y;
    return `<button class="recap wr-ban${seen ? ' seen' : ''}" data-wr="open"><span class="rc-ic">🎉</span><span><b>${pre ? `Aperçu admin : ton année ${y}` : seen ? `Revoir mon année ${y}` : `Ton année ${y} est prête`}</b><small>${pre ? 'Visible par tous à partir du 1er janvier' : 'Séances, heures, watts et calories'}</small></span><span>›</span></button>`; }
  return { due, open, close, bannerHTML, compute, goals, card, get view(){ return V; } };
})();

/* ============ Nouveautés : une fenêtre à la prochaine ouverture, une seule fois par lot ============
   Pour annoncer un nouveau lot : changer ID et ITEMS. Les nouveaux inscrits ne la voient pas (l'accueil leur présente déjà l'app). */
const News = (() => {
  const ID = '2026-12-31';
  const go = (tab, pane) => { TAB = tab; if (tab === 'profile') PROFILE_PANE = pane; else TODAY_PANE = pane; render(); window.scrollTo(0, 0); };
  const ITEMS = [
    { ic:'🏅', t:'Défis course, vélo et natation', d:'En kilomètres ou en minutes. Tes séances comptent toutes seules, et tu peux défier tes amis.', b:'Voir les défis', f: () => go('today', 'defis') },
    { ic:'🔔', t:'Notifications', d:'Une invitation, un ami qui te double : tu es prévenu. À activer dans les réglages.', b:'Les activer', f: () => { go('profile', 'settings'); $('#pushCard')?.scrollIntoView({ block:'center' }); } },
    { ic:'👥', t:'Mon club', d:'Indique ton club de triathlon et retrouve ses membres sur l\'app.', b:'Choisir mon club', f: () => go('profile', null) },
    { ic:'💡', t:'Boîte à idées', d:'Une envie, un bug ? Écris-moi depuis ton profil et suis la réponse.', b:'Proposer une idée', f: () => Ideas.open() },
  ];
  const fresh = () => S.settings.newsSeen !== ID, wrap = () => { const y = todayISO().slice(5, 7) === '01' && Wrapped.due(); return y && S.settings.wrappedSeen !== y && S.settings.wrappedAsk !== y ? y : null; };
  const due = () => !!(S.profile && Cloud.user && !Tour.open && !dlg.open && !document.querySelector('#story.on, #wrapped.on') && !S.settings.onbStep && (fresh() || wrap()));
  function show(){
    const y = wrap(), n = fresh();
    const top = y ? `<button class="recap wr-ban" data-news="wrap" style="margin:0 0 14px"><span class="rc-ic">🎉</span><span><b>Ton année ${y} est prête</b><small>Séances, heures, watts et calories</small></span><span>›</span></button>` : '';
    openDlg(n ? `<h2>Les nouveautés</h2>${top}${ITEMS.map((x, i) => `<div style="display:flex;gap:12px;margin:0 0 14px"><span style="font-size:24px;line-height:1.2" aria-hidden="true">${x.ic}</span><div style="flex:1;min-width:0"><b>${x.t}</b><p class="small muted" style="margin:2px 0 6px">${x.d}</p><button class="btn sm" data-news="${i}">${x.b}</button></div></div>`).join('')}
      <button class="btn primary" data-close style="width:100%">C'est noté</button>`
      : `<h2>Bonne année !</h2>${top}<button class="btn ghost" data-close style="width:100%">Plus tard</button>`);
    S.settings.newsSeen = ID; if (y) S.settings.wrappedAsk = y; save();
  }
  function maybe(){ if (!navigator.webdriver) setTimeout(() => { if (due()) show(); }, 1500); } // après l'écran d'ouverture, avant le questionnaire d'avis ; jamais pendant les tests automatiques
  document.addEventListener('click', e => { const b = e.target.closest('[data-news]'); if (!b) return; closeDlg(); if (b.dataset.news === 'wrap') Wrapped.open(); else ITEMS[+b.dataset.news].f(); });
  return { due, show, maybe, seen: () => { S.settings.newsSeen = ID; } };
})();
