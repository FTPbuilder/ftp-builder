"use strict";
/* ============ Lecteur de séances de renfo → défis ============
   Hevy (ou une saisie à la main) écrit le détail de la séance dans la description Strava. Le webhook la range dans strength_sessions ;
   ici on la lit, on reconnaît les exercices et on ajoute reps ou minutes aux défis en cours du même exercice.
   Chaque ajout porte ref = id Strava : relire la même séance n'ajoute rien, une séance corrigée n'ajoute que l'écart.
   Séries aussi saisies à la main : on garde le plus grand des deux totaux, jamais la somme. */
const Renfo = (() => {
  const FROM = '2026-12-24'; // séances antérieures ignorées : leurs exercices ont déjà été saisis à la main
  const BEFORE = 3600000, AFTER = 3*3600000; // saisies à la main d'1 h avant à 3 h après le début : ce sont les séries de la séance (Hevy est parfois lancé après les premières)
  // exercice → même clé que chKind() ; l'ordre compte (« split squat bulgare » avant « split squat » avant « squat »)
  const KINDS = [[/burpee/, 'burpees'], [/bulgar/, 'bulgares'], [/chaise(?! romaine)|wall ?sit/, 'chaise'], [/pompe|push[- ]?up/, 'pompes'],
    [/gainage|planche|plank/, 'gainage'], [/fente|lunge|split squat/, 'fentes'], [/squat/, 'squats']];
  const DUR = String.raw`(?:\d+\s*h(?:\s*\d+\s*min)?(?:\s*\d+\s*s)?|\d+\s*min(?:\s*\d+\s*s?)?|\d+\s*s(?:ec)?)\b`;
  const durMin = t => { const g = re => +(t.match(re)?.[1] || 0); const s = t.match(/(\d+)\s*s/) || t.match(/min\s*(\d+)/); return g(/(\d+)\s*h/)*60 + g(/(\d+)\s*min/) + (s ? +s[1] : 0)/60; };
  // une série : « 20 kg x 20 », « 20 reps », « 2min 0s », « 10 kg - 1min 0s »
  function set(t){
    t = t.toLowerCase().replace(/\[[^\]]*\]/g, '').trim();
    let m = t.match(/[x×]\s*(\d+)(?!\s*(?:min|s\b|h\b|kg))/); if (m) return { reps: +m[1] };
    m = t.match(/(\d+)\s*(?:reps?|r[ée]p[ée]titions?|r[ée]ps?)\b/); if (m) return { reps: +m[1] };
    m = t.match(new RegExp(DUR)); return m ? { min: durMin(m[0]) } : {};
  }
  // texte → [{ name, reps, min }]
  function parse(text){
    const out = [], lines = String(text || '').split(/\r?\n/).map(l => l.trim()), SER = /^(?:s[ée]rie|set)\s*\d+\s*:\s*(.+)$/i;
    if (lines.some(l => SER.test(l))) { let cur = null, prev = '';
      for (const l of lines) { const m = l.match(SER);
        if (m) { if (!cur) out.push(cur = { name: prev, reps: 0, min: 0 }); const s = set(m[1]); cur.reps += s.reps || 0; cur.min += s.min || 0; }
        else if (l) { cur = null; prev = l; } }
      return out.filter(x => x.name); }
    // écrit à la main : « Chaise 2x1min30 », « Pompes : 3 x 20 »
    const re = new RegExp(String.raw`^[-•*]?\s*(\D+?)\s*:?\s*(\d+)\s*[x×]\s*(?:(${DUR})|(\d+)(?!\s*(?:kg|m\b|km)))`, 'i');
    for (const l of lines) { const m = l.match(re); if (m) out.push({ name: m[1].trim(), reps: m[4] ? m[2]*m[4] : 0, min: m[3] ? m[2]*durMin(m[3].toLowerCase()) : 0 }); }
    return out;
  }
  const kindOf = name => { const n = chNorm(name); for (const [re, k] of KINDS) if (re.test(n)) return k; return null; };
  const stem = s => chNorm(s).split(/[^a-z0-9]+/).filter(Boolean).map(w => w.replace(/s$/, '')).join(' ');
  // défi personnalisé (« Tractions ») : son nom doit se retrouver dans celui de l'exercice (« Traction (Lestée) »)
  function matches(c, name){ const k = chKind(c); if (!k.startsWith('n:')) return kindOf(name) === k;
    const s = stem(c.name); return s.length >= 4 && ` ${stem(name)} `.includes(` ${s} `); }
  const amount = (c, exs) => +exs.filter(x => matches(c, x.name)).reduce((a, x) => a + (c.unit === 'min' ? x.min : x.reps), 0).toFixed(4);

  // une séance { strava_id, start_at, name, description } → défis mis à jour ; renvoie [{ c, v }]
  function apply(row){
    const ts = Date.parse(row.start_at), d = iso(new Date(ts)), ref = String(row.strava_id), exs = parse(row.description), done = [];
    if (!exs.length || !(ts > 0) || d < FROM) return done;
    const born = c => +String(c.id).split('~')[1] || 0; // défi créé ou remis à zéro après la séance : elle ne compte pas
    const all = activeChallenges().filter(c => d >= c.start && d <= c.end && ts >= born(c));
    for (const c of all) {
      // défi « saisies pour lui seul » : servi seulement s'il n'a pas de jumeau lié
      if (c.noLink) { const tw = all.filter(x => x.unit === c.unit && chKind(x) === chKind(c)); if (tw.some(x => !x.noLink) || tw[0] !== c) continue; }
      const v = amount(c, exs), mine = (c.log || []).filter(e => e.ref === ref);
      if (!mine.length) { if (!(v > 0)) continue;
        // déjà saisi à la main (en une ou plusieurs fois) : on rattache ces saisies à la séance, seul ce qui manque sera ajouté
        const man = (c.log || []).filter(e => !e.ref && !e.fix && e.v > 0 && iso(new Date(e.ts)) === d), one = man.find(e => (e.ts >= ts || e.late) && Math.abs(e.v - v) < 0.01);
        let rest = v; // cov = part de la saisie qui correspond à la séance
        for (const e of one ? [one] : man.filter(e => e.late || (e.ts >= ts - BEFORE && e.ts <= ts + AFTER)).sort((x, y) => x.ts - y.ts)) {
          if (rest < 0.01) break;
          e.ref = ref; e.name = row.name; e.cov = +Math.min(e.v, rest).toFixed(4); rest -= e.cov; mine.push(e); }
        if (mine.length && rest < 0.01) { done.push({ c, v: 0 }); continue; } }
      const dv = +(v - mine.reduce((a, e) => a + (e.cov ?? e.v), 0)).toFixed(4); if (Math.abs(dv) < 0.01) continue;
      // horodatage tiré de la séance : deux appareils créent la même ligne, la synchro n'en garde qu'une
      chPut(c, d, dv, { ts: ts + mine.length, ref, name: row.name }); done.push({ c, v: dv });
    }
    return done;
  }
  const fmt = ({ c, v }) => `${v < 0 ? '' : '+'}${fmtCh(c, v)}${c.unit === 'min' ? '' : ' reps'} · ${c.name}`;
  function applyAll(rows){
    const done = []; for (const r of rows) done.push(...apply(r)); if (!done.length) return done;
    save(); const seen = done.filter(x => x.v); if (seen.length) { toast(`Séance de renfo lue 💪 ${seen.map(fmt).join(' ; ')}`, { label: 'Voir', fn: () => { TAB = 'today'; TODAY_PANE = 'defis'; render(); } }); Social.pushSoon?.(); }
    return done;
  }
  async function load(sb){
    if (!S.profile || APP_STALE) return;
    const { data, error } = await sb.from('strength_sessions').select('strava_id, start_at, name, description').gte('start_at', addDays(todayISO(), -14)).order('start_at');
    if (!error && data?.length) applyAll(data);
  }
  // séance déjà lue qui a pu compter une saisie faite maintenant (ou après coup, pour le jour d) → { c, name, v }
  function counted(cs, d, late){
    for (const c of cs) { const l = (c.log || []).filter(e => e.ref && iso(new Date(e.ts)) === d && (late || Math.abs(Date.now() - e.ts) <= AFTER));
      if (l.length) { const x = l[l.length - 1], v = l.filter(e => e.ref === x.ref).reduce((a, e) => a + (e.cov ?? e.v), 0); if (v > 0) return { c, name: x.name || 'séance de renfo', v }; } }
    return null;
  }
  return { parse, apply, applyAll, load, amount, counted };
})();
