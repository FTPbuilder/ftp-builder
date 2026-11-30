"use strict";
// FTP Builder · Coach IA : (1) recomposition de séance proposée par l'IA (nat, course), (2) vitesse critique sur les blocs de travail.
// (1) L'app résume la séance (tours Intervals.icu + arrêts repérés dans le flux) et l'envoie à la fonction coach-ai (clé Gemini côté serveur).
//     L'IA rend la séance écrite « comme sur un carnet » ; le parseur Recomp la recale sur le flux ; l'utilisateur vérifie, corrige, enregistre.
//     Accès : comptes admin seulement, tant que la fonction n'est pas ouverte (secret AI_OPEN côté serveur).
// (2) Vitesse critique (CS) : régression distance = CS × temps + D' sur les meilleurs blocs « travail » recomposés des 8 dernières semaines
//     (blocs de 1 à 20 min, au moins 2 durées, la plus longue ≥ 3 min et ≥ 2 × la plus courte). Course : seuil = 1000/CS s/km ; nat : CSS = 100/CS s/100 m.
const CoachAI = (() => {
  let ok = null, uid = null;
  // l'IA est-elle disponible pour ce compte ? (admin, ou fonction ouverte à tous) — une vérification par compte
  async function check(){
    const u = Cloud.user; if (!Cloud.sb || !u) return false; if (uid === u.id && ok != null) return ok; uid = u.id;
    try { const { data } = await Cloud.sb.functions.invoke('coach-ai', { body: { action: 'status' } }); ok = data?.ok === true; } catch (e) { ok = false; }
    return ok;
  }
  const r1 = v => Math.round(v*10)/10;
  // résumé compact et anonyme de la séance : segments entre deux arrêts (nat) ou tours Intervals (course), avec allure et FC
  function summary(sport, laps, x){
    const per = sport === 'run' ? 1000 : 100, unit = sport === 'run' ? '/km' : '/100m', out = [];
    const pace = (d, t) => d > 0 && t > 0 ? Recomp.fmtSec(t/d*per) + unit : '—';
    out.push(`Sport : ${sport === 'run' ? 'course à pied' : 'natation (bassin)'} · ${x.km ? (sport === 'swim' ? Math.round(x.km*1000) + ' m' : r1(x.km) + ' km') : ''} · ${Math.round(x.min)} min${x.hr ? ` · FC moy ${x.hr}` : ''}`);
    const S = laps?.s ? Recomp.stream(laps) : null;
    if (S && S.plateaus.length && sport === 'swim') {
      out.push('Segments nagés entre deux arrêts (distance · temps · allure · FC moy/max · arrêt qui suit) :');
      let pos = 0, tPrev = S.t[0];
      const segs = [...S.plateaus, { d: S.total, t0: S.t[S.t.length - 1], t1: S.t[S.t.length - 1] }];
      for (const p of segs) { const d = p.d - pos; if (d >= 10) { const h = S.hrBetween(tPrev, p.t0);
        out.push(`- ${Math.round(d)} m · ${Recomp.fmtSec(p.t0 - tPrev)} · ${pace(d, p.t0 - tPrev)}${h ? ` · FC ${h.avg}/${h.max}` : ''}${p.t1 > p.t0 ? ` · arrêt ${Recomp.fmtSec(p.t1 - p.t0)}` : ''}`); }
        pos = p.d; tPrev = p.t1; if (out.length > 90) { out.push('- (suite tronquée)'); break; } }
    }
    const iv = laps?.intervals || [];
    if (iv.length) {
      out.push(`Tours détectés par Intervals.icu (distance · temps · allure · FC · type) :`);
      for (const it of iv.slice(0, 80)) out.push(`- ${Math.round(it.d)} m · ${Recomp.fmtSec(it.t || it.e)} · ${pace(it.d, it.t || it.e)}${it.hr ? ` · FC ${it.hr}` : ''} · ${it.w ? 'effort' : 'récup'}`);
    }
    if (S && sport === 'run' && !iv.length) { // pas de tours : allure par tranche de 500 m
      out.push('Allure par tranche de 500 m (temps · FC moy) :');
      for (let a = 0; a < S.total && out.length < 90; a += 500) { const b = Math.min(S.total, a + 500), ta = S.timeAt(a), tb = S.timeAt(b), h = S.hrBetween(ta, tb);
        out.push(`- ${Math.round(a)}–${Math.round(b)} m · ${pace(b - a, tb - ta)}${h ? ` · FC ${h.avg}` : ''}`); }
    }
    return out.join('\n');
  }
  // exemples de l'utilisateur (ses recompositions enregistrées, même sport) : le style qu'il attend
  const examples = sport => Object.values(S.recomp || {}).filter(r => r.sport === sport && r.text).sort((a, b) => (b.at || 0) - (a.at || 0)).slice(0, 3).map(r => r.text);
  async function propose(x, laps){
    const { data, error } = await Cloud.sb.functions.invoke('coach-ai', { body: { action: 'recomp', sport: x.sport, title: String(x.name || '').slice(0, 120), summary: summary(x.sport, laps, x), examples: examples(x.sport) } });
    let msg = data?.error || error?.message; if (error) { try { const c = await error.context?.json?.(); if (c?.error) msg = c.error; } catch (e) {} }
    if (msg || !Array.isArray(data?.lines)) throw new Error(msg || 'réponse vide');
    return { text: data.lines.map(l => String(l).trim()).filter(Boolean).join('\n'), note: data.note || '' };
  }

  /* ---------- vitesse critique sur les blocs de travail recomposés ---------- */
  const WIN = { run: [60, 1200], swim: [60, 900] }; // durées d'effort retenues (s) ; il en faut au moins une de 3 min ou plus
  function efforts(sp, days = 56){
    const per = sp === 'run' ? 1000 : 100, from = Date.now()/1000 - days*86400, best = {};
    for (const r of Object.values(S.recomp || {})) {
      if (r.sport !== sp || (r.ts || 0) < from) continue;
      for (const p of r.sum || []) {
        if (!['max', 'rapide'].includes(p.int) || !(p.pace > 0)) continue;
        const d = p.d || (p.dur ? p.dur/p.pace*per : 0), t = p.d ? p.pace*p.d/per : p.dur; if (!(d > 0 && t > 0)) continue;
        if (t < WIN[sp][0] || t > WIN[sp][1]) continue;
        const k = Math.round(d/25)*25; if (!best[k] || t < best[k].t) best[k] = { d, t, date: r.date };
      }
    }
    return Object.values(best).sort((a, b) => a.t - b.t);
  }
  function critSpeed(sp){
    const E = efforts(sp); if (E.length < 2 || E[E.length - 1].t < 2*E[0].t || E[E.length - 1].t < 180) return null;
    const n = E.length, mt = E.reduce((s, e) => s + e.t, 0)/n, md = E.reduce((s, e) => s + e.d, 0)/n;
    const cov = E.reduce((s, e) => s + (e.t - mt)*(e.d - md), 0), vt = E.reduce((s, e) => s + (e.t - mt)**2, 0);
    const cs = cov/vt, dp = md - cs*mt;
    const lim = sp === 'run' ? [2.5, 6.5] : [0.7, 2.2]; if (!(cs >= lim[0] && cs <= lim[1]) || dp < 0) return null;
    return { cs, dp, n, efforts: E, pace: sp === 'run' ? 1000/cs : 100/cs };
  }
  return { check, summary, propose, efforts, critSpeed, get ok(){ return ok; } };
})();
