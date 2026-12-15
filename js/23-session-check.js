"use strict";
// FTP Builder · Contrôle de pertinence des séances (spec 005)
// (1) Garde-fous par règles, instantanés et hors ligne : veille de test FTP ou de course, deux séances intenses à moins de 48 h,
//     semaine allégée, séance plus dure un jour de forme basse. Ils s'appliquent à chaque remplacement (plus facile / plus dur,
//     bibliothèque, conseil du jour) : en cas d'alerte, une fenêtre explique et propose de garder la séance prévue.
//     Une séance du jour déjà remplacée qui enfreint une règle est signalée dans le conseil du jour.
// (2) Avis du coach IA (fonction coach-ai, action « check ») sur la séance du jour quand elle a été modifiée.
//     Avant l'appel, l'app relit les données (Intervals.icu, boîte Strava, Apple Santé) ; le contexte envoyé est daté
//     (dernière nuit, dernière VFC, dernière séance). Sans données de forme de la nuit, l'IA ne juge pas la forme.
//     L'avis est gardé (cache local à l'appareil) tant que ce contexte ne change pas ; une nouvelle donnée relance l'avis.
const SessionCheck = (() => {
  const LIGHT = new Set(['rec', 'end']), STALE_MS = 10 * 60000, LS = 'ftpb_aicheck_v1';
  const wname = w => WORKOUTS[w]?.name || w;
  let cache = {}; try { cache = JSON.parse(localStorage.getItem(LS) || '{}') || {}; } catch (e) { cache = {}; }
  const persist = () => { try { localStorage.setItem(LS, JSON.stringify(cache)); } catch (e) {} };
  const busy = new Set(); let off = null; // off : compte pour lequel l'IA n'est pas disponible

  // prochain test FTP ou course dans les n jours qui suivent date (date exclue)
  function eventAfter(date, n = 2, exceptId){
    const tests = S.plan.filter(x => x.id !== exceptId && x.status === 'planned' && WORKOUTS[x.workoutId]?.type === 'test' && x.date > date && diffDays(date, x.date) <= n)
      .map(x => ({ kind: 'test', date: x.date, name: wname(x.workoutId) }));
    const r = typeof triOn === 'function' && triOn() ? tri()?.race : null;
    const race = r?.date && r.date > date && diffDays(date, r.date) <= n ? [{ kind: 'race', date: r.date, name: r.name || 'ta course' }] : [];
    return [...tests, ...race].sort((a, b) => a.date.localeCompare(b.date))[0] || null;
  }
  // règles : { verdict: ok | warn | block, reasons: [phrases], tags: [mots courts pour la bibliothèque] }
  function rules(s, wid, date = s.date){
    const W = WORKOUTS[wid], out = { verdict: 'ok', reasons: [], tags: [] }; if (!W || !s) return out;
    const orig = s.origWorkoutId || s.workoutId, changed = wid !== orig, add = (lvl, r, t) => { out.reasons.push(r); out.tags.push(t); if (lvl === 'block' || out.verdict === 'ok') out.verdict = lvl; };
    const ev = eventAfter(date, 2, s.id), evName = ev ? (ev.kind === 'test' ? 'test FTP' : 'course') : '';
    if (ev && diffDays(date, ev.date) === 1 && (!LIGHT.has(W.type) || wTSS(wid) * sAdj(s) ** 2 > 55))
      add('block', `Veille de ${evName} : seulement des rappels courts ou de la récup, pour arriver frais demain.`, `veille de ${evName}`);
    else if (changed && ev && diffDays(date, ev.date) === 2 && isHard(wid) && W.type !== 'test')
      add('warn', `${ev.kind === 'test' ? 'Test FTP' : 'Course'} dans 2 jours : une séance intense aujourd'hui entame ta fraîcheur.`, `${evName} à J-2`);
    if (changed && isHard(wid) && W.type !== 'test') {
      const near = S.plan.find(x => x.id !== s.id && x.status !== 'skipped' && isHard(x.workoutId) && WORKOUTS[x.workoutId].type !== 'test' && Math.abs(diffDays(x.date, date)) < 2);
      if (near) add('warn', `« ${wname(near.workoutId)} » ${near.date < date ? 'la veille' : near.date > date ? 'le lendemain' : 'le même jour'} : deux séances intenses à moins de 48 h.`, 'intense < 48 h');
    }
    const harder = changed && isHard(wid) && wTSS(wid) > wTSS(orig);
    if (harder && (s.kind === 'recovery' || /allég/i.test(s.block || '')))
      add('warn', 'Semaine allégée : elle sert à assimiler le travail, garde-la légère.', 'semaine allégée');
    if (harder && date === todayISO()) {
      const sc = typeof Health !== 'undefined' ? Health.score() : null, flat = typeof flatToday === 'function' && flatToday();
      if (flat || (sc && sc.v < 40)) add('warn', `${flat ? 'Tu te sens à plat' : `Énergie basse (${sc.v})`} : une séance plus dure que prévu risque d'être ratée.`, 'forme basse');
    }
    return out;
  }
  // avant un remplacement : applique tout de suite si les règles passent, sinon demande (garder la séance prévue / remplacer quand même)
  function guard(s, wid, apply){
    const r = rules(s, wid);
    if (r.verdict === 'ok') return apply();
    const back = !!document.querySelector('#dlg[open]');
    openDlg(`<h2 style="margin:0 0 6px">${r.verdict === 'block' ? 'Pas cette séance aujourd\'hui' : 'À vérifier avant de changer'}</h2>
      <p class="muted small" style="margin:0 0 10px">« ${esc(wname(s.workoutId))} » → « ${esc(wname(wid))} » · ${fmtDate(s.date)}</p>
      <ul class="small" style="margin:0 0 14px;padding-left:18px">${r.reasons.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
      <div class="row" style="gap:8px"><button class="btn primary" id="scKeep">Garder « ${esc(wname(s.workoutId))} »</button><button class="btn ghost" id="scGo">Remplacer quand même</button></div>`);
    $('#scKeep').onclick = () => { closeDlg(); if (back) sessionDlg(s.id); };
    $('#scGo').onclick = () => { closeDlg(); apply(); };
  }

  /* ---------- avis du coach IA ---------- */
  const modified = s => !!s && s.status === 'planned' && ((s.origWorkoutId && s.origWorkoutId !== s.workoutId) || sAdj(s) !== 1);
  function freshInfo(){
    const f = Health.freshness ? Health.freshness() : {}, t = todayISO();
    // la nuit d'aujourd'hui (ou, à défaut, la VFC du jour / de la veille) doit être là pour juger la forme du jour
    const forme = !!((f.lastSleep && f.lastSleep >= t) || (f.lastHrv && f.lastHrv >= addDays(t, -1)));
    return { ...f, forme };
  }
  // relit les données si besoin : Intervals.icu (au plus toutes les 15 min), boîte Strava, Apple Santé (> 10 min)
  async function refresh(){
    try { await Promise.allSettled([Cloud.icu?.connected ? Cloud.autoIcu() : null, Cloud.importInbox?.()]); } catch (e) {}
    if (Date.now() - (freshInfo().loadedAt || 0) > STALE_MS) { try { await Health.load(Cloud.sb); } catch (e) {} }
  }
  const desc = (w, k = 1) => ({ id: w, nom: wname(w), famille: WORKOUTS[w].type, min: Math.round(wDur(w) / 60), tss: Math.round(wTSS(w) * k * k), ...(k !== 1 ? { cibles: `${k > 1 ? '+' : '−'}${Math.round(Math.abs(k - 1) * 100)} %` } : {}) });
  function context(s, fr = freshInfo()){
    const t = todayISO(), orig = s.origWorkoutId || s.workoutId, ev = eventAfter(t, 10, s.id), sc = fr.forme ? Health.score() : null;
    const around = S.plan.filter(x => x.id !== s.id && Math.abs(diffDays(t, x.date)) <= 3 && WORKOUTS[x.workoutId]).sort((a, b) => a.date.localeCompare(b.date))
      .map(x => ({ jour: diffDays(t, x.date), ...desc(x.workoutId, sAdj(x)), statut: x.status }));
    const L = typeof loadSeries === 'function' ? loadSeries() : [], l = L[L.length - 1];
    const acts = [...S.activities].filter(a => a.date <= t).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 4)
      .map(a => ({ jour: diffDays(t, a.date), tss: Math.round(a.tss || 0), min: Math.round((a.durationS || 0) / 60), rpe: a.feel?.rpe ?? null }));
    const alts = [...new Set([orig, 'openers', 'rec_45', 'end_60', 'end_neuro', neighbor(orig, -1)])].filter(w => w && WORKOUTS[w] && w !== s.workoutId).slice(0, 6);
    return { date: t, semaine: s.block || '', role: s.kind || '', prevue: desc(orig), choisie: desc(s.workoutId, sAdj(s)), plan_autour: around,
      prochain_evenement: ev ? { type: ev.kind === 'test' ? 'test FTP' : 'course', dans_jours: diffDays(t, ev.date) } : null,
      regles: rules(s, s.workoutId).reasons, a_plat: typeof flatToday === 'function' && flatToday(),
      forme: sc ? { score: sc.v, details: sc.parts.map(p => `${p.k} : ${p.d}`) } : null,
      charge: l ? { ctl: Math.round(l.ctl), atl: Math.round(l.atl), tsb: Math.round(l.tsb) } : null, dernieres_seances: acts,
      donnees: { forme_du_jour: fr.forme, derniere_nuit: fr.lastSleep || null, derniere_vfc: fr.lastHrv || null, derniere_seance: acts[0] ? acts[0].jour : null },
      alternatives: alts.map(w => desc(w)) };
  }
  // empreinte du contexte : l'avis reste valable tant qu'elle ne bouge pas (nouvelle nuit, nouvelle séance, plan modifié…)
  function keyOf(ctx){ const s = JSON.stringify(ctx); let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }
  // avis connu pour cette séance dans son état actuel : { verdict: ok | warn, raison, alt, forme } | { verdict: 'pending' } | null
  function aiFor(s){
    if (!modified(s) || s.date !== todayISO()) return null;
    const c = cache[s.id];
    if (c && c.key === keyOf(context(s))) return c.verdict === 'error' ? null : c;
    if (busy.has(s.id)) return { verdict: 'pending' };
    return null;
  }
  function maybeReview(s){
    if ((off && off === Cloud.user?.id) || !modified(s) || s.date !== todayISO() || busy.has(s.id) || !Cloud.user) return;
    const c = cache[s.id]; if (c && c.key === keyOf(context(s))) return;
    setTimeout(() => review(s.id), 0);
  }
  async function review(sid){
    if (busy.has(sid)) return;
    if (!(await CoachAI.check())) { off = Cloud.user?.id || null; return; }
    busy.add(sid);
    try {
      render(); // affiche « vérification… »
      await refresh();
      const s = S.plan.find(x => x.id === sid); if (!modified(s) || s.date !== todayISO()) return;
      const fr = freshInfo(), ctx = context(s, fr), key = keyOf(ctx);
      let rec = { key, verdict: 'error', at: Date.now() };
      try {
        const { data, error } = await Cloud.sb.functions.invoke('coach-ai', { body: { action: 'check', ctx } });
        if (!error && !data?.error && data?.verdict) rec = { key, verdict: data.verdict === 'ok' ? 'ok' : 'warn', raison: String(data.raison || '').slice(0, 300),
          alt: ctx.alternatives.some(a => a.id === data.alternative) ? data.alternative : null, forme: fr.forme, at: Date.now() };
      } catch (e) { console.warn('coach check', e); }
      cache[sid] = rec;
      for (const k of Object.keys(cache)) if (!S.plan.some(x => x.id === k && x.date >= addDays(todayISO(), -1))) delete cache[k];
      persist();
    } finally { busy.delete(sid); render(); }
  }
  return { rules, guard, eventAfter, context, aiFor, maybeReview, review, freshInfo, keyOf };
})();
