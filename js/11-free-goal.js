"use strict";
// FTP Builder · mode « sans programme » : un objectif de N séances par semaine, sur les sports cochés, et son bilan
const freeOn = () => S.profile?.sport === 'free' && !!S.freeGoal;
const FreeGoal = (() => {
  const CATS = [['rn', '🏃', 'Course · trail'], ['st', '🏋️', 'Renfo · HIIT'], ['wk', '🚶', 'Marche · rando'], ['es', '🪜', 'Escaliers'], ['sw', '🏊', 'Natation'], ['bike', '🚴', 'Vélo'], ['mob', '🧘', 'Yoga · pilates'], ['oth', '⏱️', 'Autres sports']];
  const CAT = Object.fromEntries(CATS.map(c => [c[0], c]));
  const DEF = () => ({ perWeek: 3, sports: ['rn', 'st'], minMin: 15 });
  const G = () => ({ ...DEF(), ...(S.freeGoal || {}) });
  const n2 = (n, w) => `${n} ${w}${n > 1 ? 's' : ''}`;

  // toutes les séances de la semaine (une seule fois si Santé et Strava ont la même), avec leur sport
  function sessions(w0){
    const w1 = addDays(w0, 6), inW = d => d >= w0 && d <= w1, out = [];
    for (const a of S.activities) if (inW(a.date) && !isVelotaf(a) && a.durationS) out.push({ cat: 'bike', ts: a.startTs || Date.parse(a.date + 'T12:00:00')/1000, min: a.durationS/60, date: a.date, l: a.name || 'Vélo' });
    for (const e of Health.extraWorkouts()) { if (!inW(e.date)) continue; let c = calCatW(e); if (c === 'taf') continue; if (c === 'in' || c === 'ext') c = 'bike';
      out.push({ cat: c, ts: Date.parse(e.w.start_at)/1000, min: +e.w.duration_min || 0, date: e.date, l: e.w.type || CAT[c]?.[2] || 'Séance' }); }
    out.sort((a, b) => a.ts - b.ts);
    const uniq = [];
    for (const x of out) { const o = uniq.find(y => y.cat === x.cat && Math.abs(y.ts - x.ts) < 600); if (o) { if (x.min > o.min) Object.assign(o, x); } else uniq.push(x); }
    return uniq;
  }
  function week(w0){
    const g = G(), all = sessions(w0);
    const ok = x => g.sports.includes(x.cat) && x.min >= g.minMin;
    const counted = all.filter(ok), n = counted.length;
    const byCat = {}; for (const x of counted) byCat[x.cat] = (byCat[x.cat] || 0) + 1;
    return { w0, g, all, counted, n, hit: n >= g.perWeek, min: counted.reduce((a, x) => a + x.min, 0), byCat, why: x => !g.sports.includes(x.cat) ? 'sport non compté' : x.min < g.minMin ? `moins de ${g.minMin} min` : '' };
  }
  const history = (w0, k = 8) => Array.from({ length: k }, (_, i) => week(addDays(w0, -7*(k - 1 - i))));
  // semaines d'affilée où l'objectif est atteint (la semaine en cours compte si elle est déjà atteinte)
  function streak(w0 = monday(todayISO())){
    let n = 0, w = w0; if (!week(w).hit) w = addDays(w, -7);
    for (let i = 0; i < 52 && week(w).hit; i++) { n++; w = addDays(w, -7); }
    return n;
  }
  const count = () => { const W = week(monday(todayISO())); return { done: W.n, total: W.g.perWeek, left: Math.max(0, W.g.perWeek - W.n) }; };
  const sportsTxt = g => g.sports.map(c => CAT[c]?.[2].split(' · ')[0].toLowerCase()).filter(Boolean).join(', ');

  // historique : barres par semaine, trait = objectif
  function histSVG(H, W = 680, Hh = 130, click = true){
    const g = G(), mx = Math.max(g.perWeek + 1, ...H.map(w => w.n)), L = 24, R = 6, T = 8, B = 20, bw = (W - L - R)/H.length;
    const Y = v => T + (1 - v/mx)*(Hh - T - B);
    let s = `<line x1="${L}" x2="${W-R}" y1="${Y(g.perWeek)}" y2="${Y(g.perWeek)}" stroke="var(--text)" stroke-dasharray="5 4" opacity=".6"/><text x="${L-5}" y="${Y(g.perWeek)+4}" text-anchor="end">${g.perWeek}</text>`;
    H.forEach((w, i) => { const x = L + i*bw + bw*0.18, h = Math.max(2, (Hh - T - B) - (Y(w.n) - T));
      s += `<rect x="${x}" y="${Y(w.n)}" width="${bw*0.64}" height="${w.n ? h : 2}" rx="4" fill="${w.hit ? 'var(--ok)' : w.n ? 'var(--warn)' : 'var(--line)'}"/>${w.n ? `<text x="${x + bw*0.32}" y="${Y(w.n) - 4}" text-anchor="middle">${w.n}</text>` : ''}
        <text x="${x + bw*0.32}" y="${Hh-5}" text-anchor="middle">${fmtShort(w.w0).replace(/\.$/, '')}</text>${click ? `<rect x="${L + i*bw}" y="0" width="${bw}" height="${Hh}" fill="transparent" data-fgw="${w.w0}" style="cursor:pointer"><title>Voir la semaine du ${fmtShort(w.w0)}</title></rect>` : ''}`; });
    return `<svg class="chart" viewBox="0 0 ${W} ${Hh}" role="img" aria-label="Séances par semaine">${s}</svg>`;
  }
  const row = (x, why) => `<div class="hist" style="${why ? 'opacity:.55' : ''}"><div style="flex:1;min-width:0"><b>${CAT[x.cat]?.[1] || '⏱️'} ${esc(x.l)}</b><div class="tiny muted">${DOW[dowMon(x.date)]} ${fmtShort(x.date)} · ${fmtDur(x.min*60)}${why ? ` · ${why}` : ''}</div></div><span>${why ? '' : '✅'}</span></div>`;

  // volet « Objectif » de l'accueil et carte du calendrier
  function paneHTML(){
    const W = week(monday(todayISO())), g = W.g, st = streak(), H = history(W.w0);
    return `<div class="card"><div class="row between"><h2>Objectif de la semaine</h2><button class="btn sm" data-freegoal="1">Modifier</button></div>
      <p class="small" style="margin:0 0 8px"><b class="num" style="font-size:22px">${W.n}/${g.perWeek}</b> séances · ${esc(sportsTxt(g))} · ${g.minMin} min minimum${W.hit ? ' · <b style="color:var(--ok)">objectif atteint 🎯</b>' : ` · encore ${n2(g.perWeek - W.n, 'séance')}`}</p>
      ${st ? `<div class="note ok" style="margin:0 0 8px">🔥 ${n2(st, 'semaine')} d'affilée à l'objectif</div>` : ''}
      ${W.all.length ? W.all.map(x => row(x, W.why(x))).join('') : '<p class="muted small">Aucune séance cette semaine pour l\'instant.</p>'}
      <h3 style="margin:14px 0 2px;font-size:14px">8 dernières semaines</h3>${histSVG(H)}
      <p class="tiny muted" style="margin:4px 0 0">Vert : objectif atteint · orange : en dessous · touche une barre pour le détail. Une séance compte si son sport est coché et qu'elle dure au moins ${g.minMin} min.</p></div>`;
  }
  function calCardHTML(){
    const W = week(monday(todayISO())), g = W.g, H = history(W.w0, 12);
    return `<div class="card"><div class="row between"><h2>Mon objectif</h2><button class="btn sm" data-freegoal="1">Modifier</button></div>
      <p class="small muted" style="margin:0 0 4px">${g.perWeek} séances par semaine · ${esc(sportsTxt(g))} · ${g.minMin} min minimum · sans programme</p>
      ${histSVG(H)}<p class="tiny muted" style="margin:4px 0 0">${H.filter(w => w.hit).length} semaine${H.filter(w => w.hit).length > 1 ? 's' : ''} sur 12 à l'objectif · touche une barre pour voir le détail.</p></div>`;
  }
  // bilan de la semaine (story) : résultat, détail, régularité, semaine prochaine
  function slides(w0){
    const W = week(w0), g = W.g, H = history(w0), st = streak(w0), done = H.filter(w => w.hit).length;
    const V = W.hit ? { t: W.n > g.perWeek ? 'Objectif dépassé' : 'Objectif atteint', e: '🎯', c: 'var(--ok)' } : W.n >= g.perWeek - 1 && W.n ? { t: 'À une séance près', e: '💪', c: 'var(--warn)' } : { t: 'Semaine légère', e: '🪫', c: 'var(--bad)' };
    const cats = Object.entries(W.byCat).sort((a, b) => b[1] - a[1]), mx = Math.max(1, ...cats.map(c => c[1]));
    const s1 = `<div class="sty-k">Semaine du ${fmtShort(w0)} → ${fmtShort(addDays(w0, 6))}</div>
      <div class="sty-big">${W.n}<small>/${g.perWeek}</small></div><div class="sty-sub">séances · ${fmtHM(W.min/60)} de sport</div>
      <div class="sty-verdict" style="color:${V.c}">${V.e} ${V.t}</div>
      <div class="sty-bars">${cats.map(([c, n]) => `<div class="sty-row"><span>${CAT[c][1]} ${CAT[c][2].split(' · ')[0]}</span><i style="width:${Math.round(n/mx*100)}%"></i><b class="num">${n}</b></div>`).join('') || '<p>Aucune séance comptée.</p>'}</div>`;
    const s2 = `<div class="sty-k">Le détail</div><div class="sty-h">${n2(W.all.length, 'séance')} enregistrée${W.all.length > 1 ? 's' : ''}</div>
      <div class="sty-list">${W.all.map(x => { const why = W.why(x); return `<div class="sty-li ${why ? 'skipped' : 'done'}"><span class="num">${DOW[dowMon(x.date)]}</span><span>${CAT[x.cat]?.[1] || '⏱️'} ${esc(x.l)}<small> · ${fmtDur(x.min*60)}${why ? ` · ${why}` : ''}</small></span><b>${why ? '' : '✅'}</b></div>`; }).join('') || '<p>Rien cette semaine.</p>'}</div>`;
    const s3 = `<div class="sty-k">Régularité</div><div class="sty-h">${st ? `🔥 ${n2(st, 'semaine')} d'affilée` : `${done}/8 semaines à l'objectif`}</div>
      <div style="background:rgba(255,255,255,.08);border-radius:14px;padding:8px">${histSVG(H, 680, 130, false)}</div>
      <p class="sty-p">${st >= 4 ? 'La régularité est installée : c\'est elle qui fait progresser.' : st ? 'Continue sur cette lancée la semaine prochaine.' : done >= 4 ? 'Plutôt régulière sur 2 mois : vise une série de semaines d\'affilée.' : 'Commence par enchaîner deux semaines à l\'objectif.'}</p>`;
    const s4 = `<div class="sty-k">Semaine prochaine</div><div class="sty-h">${n2(g.perWeek, 'séance')}</div>
      <p class="sty-p">${esc(sportsTxt(g))} · ${g.minMin} min minimum chacune.</p>
      <p class="sty-p sty-m">${W.hit ? 'Même objectif : garde le rythme.' : 'Astuce : cale tes séances dans ton agenda dès lundi.'}</p>`;
    return [s1, s2, s3, s4];
  }
  const storyText = w0 => { const W = week(w0); return `FTP Builder · semaine du ${fmtShort(w0)}\n${W.n}/${W.g.perWeek} séances${W.hit ? ' 🎯' : ''} · ${fmtHM(W.min/60)} de sport${streak(w0) ? `\n🔥 ${n2(streak(w0), 'semaine')} d'affilée` : ''}`; };

  // réglages : nombre par semaine, sports comptés, durée minimale
  function open(){
    const g = G(), was = freeOn();
    openDlg(`<h2 style="margin:0 0 6px">🎯 Objectif hebdo, sans programme</h2>
      <p class="small muted" style="margin:0 0 12px">Pas de plan ni de séances imposées : tu fixes un nombre de séances par semaine, l'app compte ce que tu fais et te fait un bilan chaque dimanche.</p>
      <label class="f">Séances par semaine</label><div class="seg" id="fgN">${[1, 2, 3, 4, 5, 6, 7].map(n => `<button type="button" class="${g.perWeek === n ? 'on' : ''}" data-v="${n}">${n}</button>`).join('')}</div>
      <label class="f" style="margin-top:12px">Sports qui comptent</label><div style="display:grid;grid-template-columns:1fr 1fr;gap:6px" id="fgS">${CATS.map(([k, ic, l]) => `<label style="display:flex;align-items:center;flex-wrap:nowrap;gap:8px;padding:8px 10px;border:1px solid var(--line);border-radius:10px;cursor:pointer"><input type="checkbox" value="${k}" style="width:auto;margin:0;flex:none" ${g.sports.includes(k) ? 'checked' : ''}> ${ic} ${l}</label>`).join('')}</div>
      <label class="f" style="margin-top:12px">Durée minimale d'une séance</label><div class="seg" id="fgM">${[10, 15, 20, 30].map(n => `<button type="button" class="${g.minMin === n ? 'on' : ''}" data-v="${n}">${n} min</button>`).join('')}</div>
      <p class="tiny muted" id="fgNow" style="margin:10px 0 0"></p>
      ${was ? '' : '<div class="note warn" style="margin-top:10px">Ton programme en cours (séances à venir) sera retiré. Ton historique reste.</div>'}
      <div class="row" style="margin-top:12px"><button class="btn primary" id="fgSave">${was ? 'Enregistrer' : 'Passer en mode objectif'}</button><button class="btn ghost" data-close>Annuler</button></div>`);
    const st = { ...g, sports: [...g.sports] };
    const now = () => { const old = S.freeGoal; S.freeGoal = st; const W = week(monday(todayISO())); S.freeGoal = old; $('#fgNow').textContent = `Avec ces réglages, cette semaine : ${W.n}/${st.perWeek} séances comptées.`; };
    const seg = (id, k) => document.querySelectorAll(`#${id} button`).forEach(b => b.onclick = () => { st[k] = +b.dataset.v; document.querySelectorAll(`#${id} button`).forEach(x => x.classList.toggle('on', x === b)); now(); });
    seg('fgN', 'perWeek'); seg('fgM', 'minMin');
    document.querySelectorAll('#fgS input').forEach(c => c.onchange = () => { st.sports = [...document.querySelectorAll('#fgS input:checked')].map(x => x.value); now(); });
    now();
    $('#fgSave').onclick = () => { if (!st.sports.length) return toast('Coche au moins un sport'); apply(st); closeDlg(); toast(was ? 'Objectif mis à jour' : `Mode objectif : ${st.perWeek} séances par semaine`); };
  }
  function apply(cfg){
    const t = todayISO();
    S.freeGoal = { perWeek: cfg.perWeek, sports: cfg.sports, minMin: cfg.minMin };
    if (S.profile.sport !== 'free') {
      S.profile.sport = 'free';
      if (S.tri) S.tri.enabled = false; // plus de plan course / nat / tri
      S.plan = S.plan.filter(s => s.date < t || s.status !== 'planned'); // séances vélo à venir retirées, historique gardé
    }
    save(); render();
  }
  // détail d'une semaine (barre touchée) : sports comptés, et ce qui n'a pas compté
  function weekDlg(w0){
    const W = week(w0), g = W.g, cats = Object.entries(W.byCat).sort((a, b) => b[1] - a[1]);
    openDlg(`<span class="muted small">Semaine du ${fmtShort(w0)} au ${fmtShort(addDays(w0, 6))}</span>
      <h2 style="margin:6px 0">${W.hit ? '🎯' : W.n ? '💪' : '🪫'} ${W.n}/${g.perWeek} séances</h2>
      ${cats.length ? `<div class="row" style="flex-wrap:wrap;gap:6px;margin:4px 0 10px">${cats.map(([c, n]) => `<span class="chip" style="padding:4px 10px;border:1px solid var(--line);border-radius:999px;font-size:13px">${CAT[c][1]} ${CAT[c][2].split(' · ')[0]} <b>×${n}</b></span>`).join('')}</div>` : ''}
      ${W.all.length ? W.all.map(x => row(x, W.why(x))).join('') : '<p class="muted">Aucune séance cette semaine.</p>'}
      <p class="tiny muted" style="margin:8px 0 0">${fmtHM(W.min/60)} de sport compté · une séance compte si son sport est coché et qu'elle dure au moins ${g.minMin} min.</p>`);
  }
  document.addEventListener('click', e => { if (e.target.closest('[data-freegoal]')) { e.preventDefault(); open(); return; } const b = e.target.closest('[data-fgw]'); if (b && !e.target.closest('#story')) { e.preventDefault(); weekDlg(b.dataset.fgw); } });
  return { CATS, week, sessions, count, streak, paneHTML, calCardHTML, slides, storyText, open, apply };
})();
