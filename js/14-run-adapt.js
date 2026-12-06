"use strict";
// FTP Builder · recalage hebdomadaire du plan course à pied (spec 003, US2) : séances manquées, ressenti, forme, plafond selon le niveau, annulation.
// Squelette posé avec le MVP (US1) ; les règles arrivent avec US2.
const RunAdapt = (() => {
  const CAP = { deb: 10, inter: 10, conf: 15, expert: 15 }; // hausse max du volume hebdo (%) selon le niveau
  const capPct = (lvl = S.profile?.runLevel) => CAP[lvl] ?? 10;
  return { CAP, capPct, ready: false };
})();
