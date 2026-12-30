"use strict";
/* ============ Défis de sport : course, vélo, natation, en km ou en minutes ============
   La progression vient toute seule des séances de l'app (sportSessions : hors vélotaf et marche, doublons retirés).
   Une saisie à la main dépanne quand la montre n'a rien enregistré. Pour un même jour on garde le plus grand des deux totaux, jamais la somme :
   une séance saisie puis importée ne compte qu'une fois.
   c.auto = totaux lus par jour, gardés avec le défi : les séances ne sont rechargées que sur 130 jours. */
const SportCh = (() => {
  const SP = {
    run:{ l:'Course à pied', ic:'🏃', tint:'#1baf7a', km:{ target:100, step:[5,8,10] }, min:{ target:600, step:[15,30,60] } },
    bike:{ l:'Vélo', ic:'🚴', tint:'#eb6834', km:{ target:400, step:[20,40,60] }, min:{ target:1200, step:[30,60,90] } },
    swim:{ l:'Natation', ic:'🏊', tint:'#2a78d6', km:{ target:10, step:[0.5,1,2] }, min:{ target:300, step:[15,30,45] } },
  };
  const defs = (sport, unit) => SP[sport]?.[unit] || SP.run.km;
  // séances lues une fois par rendu
  let memo = null; const sessions = () => { if (!memo) { memo = sportSessions(); queueMicrotask(() => memo = null); } return memo; };
  const val = (c, x) => c.unit === 'km' ? x.km : x.min;
  const inC = c => sessions().filter(x => x.sport === c.sport && x.date >= c.start && x.date <= c.end && val(c, x) > 0);
  // sorties vélo : toujours dans l'app ; course et natation : seulement une fois les séances chargées du compte
  const ready = c => c.sport === 'bike' || Health.H.loadedAt > 0;
  function auto(c){
    const now = {}, old = c.auto || {}, from = c.sport === 'bike' ? c.start : addDays(todayISO(), -128);
    for (const x of inC(c)) now[x.date] = (now[x.date] || 0) + val(c, x);
    for (const d in old) if (d >= c.start && d <= c.end && (!ready(c) || d < from)) now[d] = Math.max(now[d] || 0, old[d]);
    c.auto = Object.fromEntries(Object.keys(now).sort().map(d => [d, +now[d].toFixed(3)]));
    return c.auto;
  }
  function days(c){ const a = auto(c), out = { ...a }; for (const d in c.entries) out[d] = Math.max(out[d] || 0, c.entries[d]); return out; }
  // après un chargement de séances : totaux gardés et envoyés aux amis
  function refresh(){ let ch = false;
    memo = null; for (const c of S.challenges || []) if (c.sport && !c.archived) { const b = JSON.stringify(c.auto || {}); if (JSON.stringify(auto(c)) !== b) ch = true; }
    if (ch) save(); }
  // détail d'un jour : les séances comptées, puis la saisie à la main si c'est elle qui compte
  function dayLog(c, d){ const xs = inC(c).filter(x => x.date === d), t = xs.map(x => `${fmtCh(c, val(c, x))} · ${esc(x.name || 'Séance')}`);
    if ((c.entries[d] || 0) > (c.auto?.[d] || 0)) t.push('total saisi à la main'); return t.join('<br>') || 'lu dans tes séances'; }
  const hint = c => `Tes séances de ${SP[c.sport].l.toLowerCase()} comptent toutes seules${c.sport === 'bike' ? ', home trainer compris, hors vélotaf' : ''}.`;
  return { SP, defs, days, ready, refresh, dayLog, hint };
})();
