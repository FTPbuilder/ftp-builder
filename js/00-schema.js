"use strict";
// FTP Builder · schéma de l'état S : numéro de version et migrations (fichier sans DOM, testé hors navigateur)
/* ============ schéma ============
   Règle : tout changement de structure de S ajoute une migration ici et incrémente SCHEMA.
   Une migration reçoit l'état (déjà copié) dans la version précédente et le modifie sur place. Elle doit pouvoir
   tourner sur des données incomplètes et ne jamais supprimer une donnée saisie par l'utilisateur.
   Les migrations s'appliquent partout où un état entre dans l'app : stockage local, compte (Supabase), sauvegarde JSON. */
const SCHEMA = 3;
const MIGRATIONS = {
  // 1 → 2 : structure garantie (les tableaux de base existent) ; l'état déjà en service est marqué « déjà relié à son compte »
  1: s => {
    for (const k of ['plan', 'activities', 'ftpHistory']) if (!Array.isArray(s[k])) s[k] = [];
    if (!s.settings || typeof s.settings !== 'object') s.settings = { theme: 'auto' };
    if (s.profile && !s.syncedUser) s.syncLegacy = true; // avant la v2, rien ne disait à quel compte un état local appartenait
  },
  // 2 → 3 (spec 003) : sport privilégié à 4 valeurs, niveau course pour les plans course existants, journal des recalages
  2: s => {
    const P = s.profile;
    if (P && typeof P === 'object') {
      if (!['bike', 'tri', 'run', 'swim'].includes(P.sport)) P.sport = 'bike';
      // avant la v3, « course à pied » n'était qu'une préférence : tout le monde avait un plan vélo. On garde ce plan (sport → vélo).
      if (P.sport === 'run' && Array.isArray(s.plan) && s.plan.length) P.sport = 'bike';
      const T = s.tri;
      if (!P.runLevel && T && T.mode === 'run') { // niveau déduit du VDOT courant (chrono de référence, sinon allure seuil ≈ 10 km + 8 s)
        const vdot = (m, sec) => { const t = sec/60, v = m/t; return (-4.6 + 0.182258*v + 0.000104*v*v)/(0.8 + 0.1894393*Math.exp(-0.012778*t) + 0.2989558*Math.exp(-0.1932605*t)); };
        const vd = T.ref && T.ref.t ? vdot(T.ref.m, T.ref.t) : vdot(10000, ((+T.runThr || 270) - 8)*10);
        P.runLevel = vd < 38 ? 'inter' : 'conf';
      }
    }
    if (!Array.isArray(s.runAdapt)) s.runAdapt = [];
  },
};
// → { state, from, to } (state migré, copie), { newer:true } si l'état vient d'une app plus récente, null si illisible
function migrateState(raw){
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const from = Number.isInteger(raw.version) && raw.version > 0 ? raw.version : 1;
  if (from > SCHEMA) return { newer: true, from, to: SCHEMA, state: raw };
  const state = JSON.parse(JSON.stringify(raw));
  for (let v = from; v < SCHEMA; v++) MIGRATIONS[v](state);
  state.version = SCHEMA;
  return { state, from, to: SCHEMA };
}
