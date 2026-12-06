"use strict";
// FTP Builder · analyse des sorties course à pied (spec 003, US3) : rattachement à la séance, blocs, régularité, dérive, verdict, conseil.
// Squelette posé avec le MVP (US1) ; le moteur arrive avec US3.
const RunEval = (() => {
  const VERDICTS = ['ok', 'fast', 'slow', 'incomplete', 'free'];
  return { VERDICTS, ready: false };
})();
