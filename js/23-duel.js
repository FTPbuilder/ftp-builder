"use strict";
// FTP Builder · Duel contre moi-même : chaque mois face au même mois de l'année précédente (volume, vitesse, allures, FTP).
// Source : historique léger S.duelHist (résumé de ~13 mois d'activités, chargé depuis Strava ou Intervals.icu via Cloud.history)
// pour tout ce qui précède sa date de chargement, puis les séances de l'app (sportSessions) ensuite. Hors vélotaf et marche ; muscu comprise dans les heures et le nombre de séances.
// Pour une comparaison juste, le mois en cours est comparé jour pour jour (du 1er au même jour de l'an dernier).
const Duel = (() => {
  let month = null, loading = false, autoTried = false;
  const SPORT = t => /Ride|Velomobile|Handcycle/.test(t) ? 'bike' : /Run|Trail/.test(t) ? 'run' : /Swim/.test(t) ? 'swim' : /WeightTraining|HighIntensity|Crossfit/.test(t) ? 'strength' : null;
  const ym = d => d.slice(0, 7);
  const shiftM = (m, k) => { const [y, mo] = m.split('-').map(Number), x = y*12 + mo - 1 + k; return `${Math.floor(x/12)}-${pad(x%12 + 1)}`; };
  const lastDay = m => { const [y, mo] = m.split('-').map(Number); return new Date(Date.UTC(y, mo, 0)).getUTCDate(); };
  const mLabel = (m, long) => { const [y, mo] = m.split('-').map(Number); return `${MONTHS[mo - 1]}${long ? ' ' + y : ' ' + String(y).slice(2)}`; };
  const hist = () => S.duelHist && Array.isArray(S.duelHist.acts) ? S.duelHist : null;

  // toutes les séances connues, au même format : { date, sport, min, km, dp, ext }
  function sessions(){
    const H = hist(), cut = H ? H.at : '0000';
    const fromH = !H ? [] : H.acts.map(a => ({ date:a.d, sport:SPORT(String(a.t || '')), min:(+a.s || 0)/60, km:+a.km || 0, dp:+a.dp || 0, ext:!a.tr && !/Virtual/.test(a.t), cm:a.cm }))
      .filter(x => x.sport && x.date < cut && x.min > 1 && !x.cm && !(x.sport === 'bike' && x.ext && isVelotafKm(x.km)));
    const fromApp = sportSessions().filter(x => x.date >= cut && (SPORTS3[x.sport] || x.sport === 'strength')).map(x => ({ date:x.date, sport:x.sport, min:x.min, km:x.km, dp:0, ext:x.ext }));
    return fromH.concat(fromApp);
  }
  // FTP en vigueur à une date (dernier test ou réglage connu)
  const ftpAt = d => { const xs = (S.ftpHistory || []).filter(h => h.date <= d).sort((a, b) => a.date.localeCompare(b.date)); return xs.length ? +xs[xs.length - 1].ftp : null; };
  function stats(ss, from, to){
    const xs = ss.filter(x => x.date >= from && x.date <= to), sum = (a, k) => a.reduce((s, x) => s + x[k], 0), by = sp => xs.filter(x => x.sport === sp);
    const b = by('bike'), r = by('run').filter(x => x.km), w = by('swim').filter(x => x.km), long = b.filter(x => x.ext && x.km >= 20);
    const rKm = sum(r, 'km'), wKm = sum(w, 'km');
    return { n: xs.length, h: sum(xs, 'min')/60,
      bikeKm: sum(b, 'km'), bikeDp: sum(b, 'dp'), spd: long.length ? sum(long, 'km')/(sum(long, 'min')/60) : null,
      runKm: sum(by('run'), 'km'), pace: rKm ? sum(r, 'min')*60/rKm : null,
      swimKm: sum(by('swim'), 'km'), swimPace: wKm ? sum(w, 'min')*60/(wKm*10) : null, ftp: ftpAt(to) };
  }
  const mmss = s => `${Math.floor(s/60)}'${pad(Math.round(s%60))}`;
  const n1 = v => v.toFixed(1).replace('.', ','), n0 = v => Math.round(v).toLocaleString('fr-FR');
  // manches : [libellé, clé, format, plus haut = mieux]
  const ROUNDS = [
    ['⏱️ Heures de sport', 'h', v => fmtHM(v), true],
    ['🚴 Kilomètres vélo', 'bikeKm', v => n0(v) + ' km', true],
    ['⛰️ Dénivelé vélo', 'bikeDp', v => n0(v) + ' m', true],
    ['💨 Vitesse dehors', 'spd', v => n1(v) + ' km/h', true],
    ['⚡ FTP', 'ftp', v => v + ' W', true],
    ['🏃 Kilomètres course', 'runKm', v => n1(v) + ' km', true],
    ['🏃 Allure course', 'pace', v => mmss(v) + ' /km', false],
    ['🏊 Kilomètres nat', 'swimKm', v => n1(v) + ' km', true],
    ['🏊 Allure nat', 'swimPace', v => mmss(v) + ' /100', false],
  ];
  // compare le mois m à m-12 ; mois en cours : du 1er au même jour, des deux côtés
  function duel(m, ss = sessions()){
    const t = todayISO(), cur = m === ym(t), dEnd = cur ? +t.slice(8, 10) : lastDay(m), p = shiftM(m, -12);
    const A = stats(ss, m + '-01', `${m}-${pad(Math.min(dEnd, lastDay(m)))}`), B = stats(ss, p + '-01', `${p}-${pad(Math.min(dEnd, lastDay(p)))}`);
    const rows = ROUNDS.filter(([, k]) => k !== 'ftp' || bikeOn()).map(([l, k, f, up]) => { const a = A[k], b = B[k], ok = a > 0 && b > 0;
      const win = !ok ? 0 : Math.abs(a - b)/Math.max(a, b) < 0.02 ? 0 : (a > b) === up ? 1 : -1;
      return { l, a: a > 0 ? f(a) : '—', b: b > 0 ? f(b) : '—', win, ok }; }).filter(r => r.ok || r.a !== '—' || r.b !== '—');
    const me = rows.filter(r => r.win > 0).length, him = rows.filter(r => r.win < 0).length;
    return { m, p, cur, dEnd, A, B, rows, me, him, played: rows.filter(r => r.ok).length };
  }
  function verdict(d){
    const who = `${esc(S.profile?.name || 'Toi')} de ${mLabel(d.p, true)}`;
    if (!d.B.n) return `Pas de séance connue en ${mLabel(d.p, true)} : charge ton historique pour trouver ton adversaire.`;
    if (!d.played) return 'Pas encore assez de séances ce mois-ci pour croiser le fer.';
    if (d.me > d.him) return d.me - d.him >= 3 ? `Tu dévores ${who} 🔥` : `Tu prends le dessus sur ${who} 💪`;
    if (d.me < d.him) return `${who} mène ${d.him} à ${d.me} : à toi de jouer ⚔️`;
    return `Au coude-à-coude avec ${who}`;
  }
  // volume des 12 derniers mois face aux 12 mois d'avant
  function chartHTML(ss){
    const m0 = ym(todayISO()), ms = Array.from({ length: 12 }, (_, i) => shiftM(m0, i - 11));
    const h = (m, k) => stats(ss, m + '-01', `${m}-${pad(lastDay(m))}`).h;
    const H = hist(), first = ss.reduce((a, x) => x.date < a ? x.date : a, '9999'), m1 = H ? ym(addDays(H.at, -(H.days || 400))) : ym(first);
    const known = m => m >= m1; // mois couverts par les données : pas de faux zéro avant
    const now = ms.filter(known).map(m => [ms.indexOf(m), h(m)]), before = ms.filter(m => known(shiftM(m, -12))).map(m => [ms.indexOf(m), h(shiftM(m, -12))]);
    const yMax = Math.max(10, 0, ...now.map(x => x[1]), ...before.map(x => x[1]));
    return `<div style="margin-top:14px"><b class="small">Heures par mois</b>${lineChart({ series: [
        { pts: before, color: 'var(--muted)', dash: '5 5', width: 1.5 }, { type: 'dots', pts: before, color: 'var(--muted)', r: 2.5 },
        { pts: now, color: 'var(--accent)', width: 2.5 }, { type: 'dots', pts: now, color: 'var(--accent)' } ],
      xMin: 0, xMax: 11, yMin: 0, yMax: Math.ceil(yMax/10)*10, h: 180, xLabels: ms.map((m, i) => [i, i % 2 ? '' : MONTHS[+m.slice(5) - 1]]) })}
      <div class="legend"><span><i style="background:var(--accent)"></i>12 derniers mois</span><span><i style="background:var(--muted)"></i>Un an plus tôt</span></div></div>`;
  }
  function html(){
    const H = hist(), t = todayISO(), m = month || ym(t), ss = sessions(), d = duel(m, ss);
    if (!autoTried && Cloud.user && (!H || diffDays(H.at, t) >= 3)) { autoTried = true; setTimeout(() => load(true), 0); } // mise à jour discrète
    const side = (x, w) => `<span class="num" style="${w ? 'color:var(--ok);font-weight:700' : ''}">${x}${w ? ' ✓' : ''}</span>`;
    const canNext = m < ym(t);
    return `<div class="card duel"><h2 style="margin:0">⚔️ Duel contre moi-même</h2>
      <div class="row between" style="align-items:center;margin:10px 0 4px">
        <button class="btn sm ghost" data-duel="prev" aria-label="Mois précédent">‹</button>
        <b>${mLabel(m, true)} <span class="muted">vs</span> ${mLabel(d.p, true)}</b>
        <button class="btn sm ghost" data-duel="next" aria-label="Mois suivant" ${canNext ? '' : 'disabled style="visibility:hidden"'}>›</button></div>
      ${d.cur ? `<div class="tiny muted" style="text-align:center">du 1er au ${d.dEnd}, des deux côtés</div>` : ''}
      <div class="row" style="align-items:center;gap:12px;margin:10px 0">${d.played ? `<span class="num" style="font-size:26px;font-weight:800;white-space:nowrap">${d.me}<span class="muted"> – </span>${d.him}</span>` : ''}<b>${verdict(d)}</b></div>
      <div style="display:grid;grid-template-columns:1fr auto auto;gap:6px 12px;align-items:baseline">
        <span class="tiny muted"></span><span class="tiny muted" style="text-align:right">${mLabel(m)}</span><span class="tiny muted" style="text-align:right">${mLabel(d.p)}</span>
        ${d.rows.map(r => `<span class="small">${r.l}</span><span style="text-align:right">${side(r.a, r.win > 0)}</span><span style="text-align:right">${side(r.b, r.win < 0)}</span>`).join('')}
      </div>
      ${chartHTML(ss)}
      <div class="row between" style="align-items:center;margin-top:10px;gap:8px">
        <span class="tiny muted">${H ? `Historique ${H.source === 'strava' ? 'Strava' : 'Intervals.icu'} · ${H.acts.length} activités · mis à jour le ${fmtShort(H.at)}` : 'Charge ton historique pour affronter ton toi de l’an dernier.'}</span>
        <button class="btn sm${H ? ' ghost' : ' primary'}" data-duel="load" ${loading ? 'disabled' : ''}>${loading ? 'Chargement…' : H ? 'Mettre à jour' : 'Charger 13 mois'}</button></div>
      <p class="tiny muted" style="margin:6px 0 0">Hors vélotaf et marche. Vitesse dehors : sorties de 20 km et plus.${bikeOn() ? ' FTP : dernier test connu à la fin de chaque période.' : ''}</p></div>`;
  }
  async function load(quiet){
    if (loading) return; loading = true; if (!quiet) render();
    try { const r = await Cloud.history(400); S.duelHist = { at: todayISO(), source: r.source, days: r.days || 400, acts: r.acts || [] }; save(); if (!quiet) toast(`Historique chargé : ${S.duelHist.acts.length} activités`); }
    catch (e) { if (!quiet) toast('Historique indisponible : ' + e.message); }
    finally { loading = false; if (TAB === 'prog') render(); }
  }
  document.addEventListener('click', e => { const b = e.target.closest('[data-duel]'); if (!b) return; const a = b.dataset.duel, t = ym(todayISO());
    if (a === 'load') return load(false);
    month = shiftM(month || t, a === 'prev' ? -1 : 1); if (month > t) month = t; render(); });
  return { html, duel, sessions, load };
})();
