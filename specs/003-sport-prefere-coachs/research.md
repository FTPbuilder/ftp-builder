# Research — Sport privilégié et coach course à pied (V1)

Périmètre : V1 = questionnaire aiguillé + coach run (plan adaptatif, analyse de course, export montre). Le coach natation (US4, US5) est V2 ; seul l'aiguillage « Natation eau libre » vers le plan natation existant est en V1.

## R1. Un coureur ou un nageur sans plan vélo

- **Decision** : `S.profile.sport` prend 4 valeurs : `bike`, `tri`, `run`, `swim`. Pour `run` et `swim`, `generatePlan` n'est pas appelé : `S.plan = []` et `S.profile.ftp` reste une estimation interne (`ftpGuess`) jamais affichée. Les écrans qui supposent un plan vélo (tuile FTP, niveaux de progression, objectif FTP, test FTP, export Edge) sont masqués derrière un garde unique `bikeOn()` = `S.profile.sport` ∈ {bike, tri}. Le plan du sport vit sur les rails existants `S.tri` / `S.triPlan` (`mode:'run'` déjà présent, nouveau `mode:'swim'`).
- **Rationale** : les rails `S.triPlan` alimentent déjà calendrier, accueil, Intervals.icu et `triDone` ; on évite un troisième modèle de plan. Le garde unique limite la casse dans `06-render.js`.
- **Alternatives** : générer quand même un plan vélo masqué (incohérent, pollue « Heures de sport » et la charge) ; nouveau `S.runPlan` séparé (duplique calendrier et synchro).

## R2. Aiguillage du questionnaire

- **Decision** : `STEPS` devient une fonction du sport : `bike` → `intro, toi, velo, semaine, objectif, courses` (inchangé) ; `tri` → `intro, toi, velo, semaine, objectif, allures, courses` ; `run` → `intro, toi, course, semaine, courses` ; `swim` → `intro, toi, nage, semaine, courses`. Le sport est choisi à l'étape `toi` (4 boutons). L'étape `courses` filtre ses types : run → 5 km / 10 km / semi / marathon / trail ; swim → eau libre (distance) ; tri → formats tri. Le brouillon (`ftpb_onb_draft`) mémorise le sport ; changer de sport recalcule les étapes sans perdre les réponses.
- **Rationale** : une seule machine à étapes, déjà testée (`onboarding-flow.mjs`, `onboarding-race.mjs`) ; nombre d'étapes ≤ 6 pour tenir les 2–3 min (SC-001).
- **Alternatives** : questionnaires séparés par sport (triple maintenance).

## R3. 5 km et trail dans le plan course

- **Decision** : `RUN_D` reçoit `5` (8 semaines, sortie longue 45→70 min) et `trail` (distance et D+ libres ; durée conseillée 12 semaines si ≤ 30 km, 16 au-delà). Pour le trail : allures Daniels sur le plat, effort en montée exprimé en FC/RPE (« côte · effort seuil »), facteur de relief Minetti déjà présent (`runHill`) pour la prédiction ; nouvelles séances `runQ` : côtes longues, marche-course en montée, descente technique, sortie longue avec D+ progressif (150 m → D+ course × 0,6 au pic).
- **Rationale** : réutilise VDOT/Daniels et Minetti (Science honnête) ; aucune nouvelle formule.
- **Alternatives** : allure ajustée à la pente type GAP Strava (propriétaire) — on garde Minetti, documenté.

## R4. VMA ou chrono, et « je ne sais pas »

- **Decision** : entrée au choix : chrono récent (5 km, 10 km, semi, marathon) → VDOT direct ; VMA → VDOT ≈ VO2 à la VMA × 0,95 (vitesse en m/min, formule Daniels) ; « je ne sais pas » → VDOT par niveau déclaré (débutant 32, intermédiaire 40, confirmé 48, expert 55) et séance « Test 6 min VMA » ou « Test 5 km » posée en semaine 1 ou 2. Incohérence chrono/VMA (> 8 % d'écart de VDOT) → l'app demande laquelle garder.
- **Rationale** : `runVdot` sait déjà partir d'un chrono (`T.ref`) ; on ajoute deux portes d'entrée.

## R5. Recalage hebdomadaire (FR-009, FR-010)

- **Decision** : nouveau module `RunAdapt` (fichier `js/14-run-adapt.js`, après `14-adjust.js`). Déclenché au démarrage (comme `Levels.monthly`) le lundi, ou dès qu'une séance clé passée est « manquée » ou qu'un ressenti « très dur »/douleur est saisi. Entrées : statut des séances de la semaine écoulée (`triStatus`), ressenti (RPE 1–10 + « douleur » oui/non, stocké sur l'entrée `triPlan`), score de forme du jour (existant), réussite des analyses (R7). Règles, dans l'ordre :
  1. douleur déclarée → semaine suivante : volume −20 %, séances de qualité remplacées par footing, hausse interdite ;
  2. ≥ 2 RPE « très dur » (≥ 9 sur une séance prévue ≤ 7) ou forme basse 3 jours → volume −10 %, qualité allégée d'un cran ;
  3. séance clé manquée → reprogrammée dans la semaine si un jour libre existe, sinon remplacée par la suivante (on ne cumule jamais deux séances clés consécutives) ;
  4. 3 séances de qualité « trop rapide » de suite → `vd` +0,5 (allures relevées), prédiction recalculée ;
  5. plafond : volume de la semaine N+1 ≤ volume réalisé N × (1,10 débutant/intermédiaire ; 1,15 confirmé/expert).
  Chaque recalage écrit `S.runAdapt[]` = { date, motif, changements, snapshot des entrées modifiées } ; « Annuler » restaure le snapshot (un seul niveau d'annulation par recalage). Jamais la séance du jour.
- **Rationale** : même philosophie déterministe et explicable que `Levels` ; le plafond est la règle classique des 10 % modulée par le niveau (clarification).
- **Alternatives** : recalage par IA (imprévisible, hors ligne impossible) ; régénérer tout le plan (perd les ajustements manuels).

## R6. Données pour l'analyse de course

- **Decision** : source principale `workout_laps` (tours + flux distance/temps/FC déjà stockés pour les sorties Intervals.icu). Pour les utilisateurs Strava sans Intervals, la fonction `strava` stocke aussi, pour les activités `Run`/`TrailRun`, les flux `time, distance, heartrate, altitude` réduits (1 point / 5 s) dans `workout_laps` (`laps.s`), même format. Repli : résumé seul (durée, distance, FC moyenne) → analyse dégradée (FR-018). Fichier `.fit` de course importé → même extraction locale.
- **Rationale** : un seul format d'entrée pour l'analyse quelle que soit la source ; pas de nouvelle table.
- **Alternatives** : appeler l'API Strava à chaque ouverture (quota, latence).

## R7. Moteur d'analyse et verdict (FR-013 à FR-018)

- **Decision** : module `RunEval` (dans `js/03-fit-metrics.js`, à côté de `sessionEval`, ou fichier `js/03-run-eval.js` s'il dépasse ~200 lignes). Étapes : (1) rattachement à la séance du jour (même date, sport run, durée ±40 %) ; (2) découpage en blocs : tours Intervals si présents, sinon détection de plateaux d'allure sur le flux (réutilise `Recomp.stream`) alignés sur les marches prévues ; (3) indicateurs par bloc : ratio allure réelle/cible (bandes : ±3 % réussi, ±6 % avertissement), régularité = coefficient de variation des fractions, dérive cardiaque = (FC/vitesse 2e moitié) / (1re moitié) − 1 sur blocs ≥ 20 min à allure stable (seuil 5 %) ; trail : vitesse corrigée Minetti par segment ou, sans altitude, FC seule ; (4) verdict déterministe : `ok` / `trop rapide` / `trop lente` / `incomplète` (< 80 % du volume prévu). Conseil : appel `coach-ai` action `run-advice` avec verdict + indicateurs (texte anonyme, ≤ 1 Ko) ; si indisponible, conseil type par verdict (table de ~12 textes). Le verdict alimente `RunAdapt`.
- **Rationale** : verdict testable et stable (clarification « règles + IA ») ; l'IA n'écrit que la phrase de conseil.
- **Alternatives** : verdict par IA (non reproductible).

## R8. Ouverture du coach IA

- **Decision** : la fonction `coach-ai` gagne l'action `run-advice` (prompt court, réponse ≤ 280 caractères, en français, tutoiement). Accès : comme aujourd'hui (admin, puis tous via le secret `AI_OPEN`). Pour tous les autres, conseil type : la fonctionnalité reste complète sans IA. Limite : 1 appel par activité, réponse mise en cache sur l'entrée `triPlan` (`x.eval.advice`).
- **Rationale** : clé Gemini côté serveur (principe IV), coût maîtrisé.

## R9. Export montre des séances run (FR-012a)

- **Decision** : canal principal Intervals.icu (déjà en place : `Cloud.icuPush` pousse les séances `triPlan` en type `Run` avec le texte de séance au format Intervals, que Garmin/Coros/Polar/Suunto récupèrent via leur synchro de calendrier). On vérifie que les cibles sont en allure (`% Pace` sur l'allure seuil) et on ajoute les séances trail en FC (`Z4 HR`). Repli : fichier `.fit` workout de course (`sport = running`, cibles de vitesse) via `fitWorkout` étendu, téléchargeable depuis la fiche séance.
- **Rationale** : rien de neuf côté serveur ; le repli fichier respecte la règle « API tierce → repli manuel ».

## R10. Amendement de la constitution

- **Decision** : principe I reformulé (version 2.1.0, MINEUR) : « Chaque fonctionnalité doit servir directement l'objectif sportif de l'utilisateur dans son sport privilégié : planifier, exécuter ou mesurer une séance (vélo/FTP, course à pied, natation, triathlon). » ; la contrainte « Données d'entraînement » mentionne aussi montres GPS et données de course.
- **Rationale** : sans cet amendement, le coach run viole le principe I tel qu'écrit (objectif = FTP vélo).
