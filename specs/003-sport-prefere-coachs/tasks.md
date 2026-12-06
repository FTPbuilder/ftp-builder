---

description: "Tâches — Sport privilégié et coach course à pied (V1)"
---

# Tasks: Sport privilégié et coach course à pied (V1)

**Input**: Design documents from `/specs/003-sport-prefere-coachs/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/ui.md, contracts/coach-ai.md, quickstart.md

**Tests**: inclus — la constitution impose des tests Playwright dans `tests/run-all.mjs` à chaque push, et quickstart.md les liste.

**Organisation** : V1 = US1, US2, US3 (+ aiguillage « Natation eau libre » vers le plan CSS existant). US4 et US5 (coach natation) = V2, listées en fin pour mémoire.

## Format: `[ID] [P?] [Story] Description`

- **[P]** : parallélisable (fichier différent, pas de dépendance sur une tâche non terminée)
- **[Story]** : US1, US2, US3, US4, US5 (spec.md)

---

## Phase 1: Setup

- [X] T001 Amender `.specify/memory/constitution.md` en version 2.1.0 (MINEUR) : principe I reformulé « Chaque fonctionnalité doit servir directement l'objectif sportif de l'utilisateur dans son sport privilégié : planifier, exécuter ou mesurer une séance (vélo/FTP, course à pied, natation, triathlon). » ; contrainte « Données d'entraînement » complétée (montres GPS, flux de course allure/FC/altitude) ; `Last Amended: 2026-12-06` (research R10)
- [X] T002 [P] Créer les fixtures de course dans `tests/fixtures/` : `run-6x1000-fast.json` (6 × 1000 m faits entre 3'45 et 3'50 /km pour une cible 4'00 ; générées par `tools/gen-run-fixtures.mjs`), `run-long-drift.json` (sortie longue 90 min allure stable, FC +7 % en 2e moitié), `run-nohr.json` (sans FC), `trail-30k.json` (flux avec altitude, 1 500 m D+) au format `workout_laps.laps` (`s` + `intervals`)
- [X] T003 [P] Déclarer les nouveaux fichiers `js/03-run-eval.js` (après `js/03-fit-metrics.js`) et `js/14-run-adapt.js` (après `js/14-adjust.js`) dans `index.html` (balises `<script>` avec `?v=`) et dans l'ordre de chargement vérifié par `tests/check-syntax.mjs`, avec un squelette `"use strict"` vide exposant `RunEval` et `RunAdapt`

---

## Phase 2: Foundational (bloquant)

**⚠️ À terminer avant toute user story**

- [X] T004 Migration dans `js/00-schema.js` : `profile.sport` ∈ `'bike' | 'tri' | 'run' | 'swim'` (absent → `bike`) ; `profile.runLevel` ∈ `'deb' | 'inter' | 'conf' | 'expert'` (absent sur un plan run existant → `inter` si VDOT < 38, sinon `conf`) ; `profile.runVolumeKm` (nombre ≥ 0), `profile.terrain` ∈ `'route' | 'trail'`, `profile.swimAccess` = `{ poolPerWeek, openPerWeek, wetsuit:boolean }` ; `S.runAdapt = []` ; test dans `tests/schema.mjs`
- [X] T005 Ajouter le garde `bikeOn()` (= `S.profile.sport` ∈ {bike, tri}) dans `js/02-plan.js`, et l'appliquer dans `js/06-render.js`, `js/15-dialogs.js`, `js/10-test-absences.js` et `js/24-boot.js` à : tuile FTP, niveaux de progression (`Levels.html`, `Levels.monthly`), objectif FTP, test FTP, export Edge, calibrage ; pour sport ∈ {run, swim}, `S.plan = []` ne doit provoquer aucune erreur (accueil, calendrier, « Heures de sport », synchro Intervals)
- [X] T006 Étendre `S.tri.mode` à `'swim'` dans `js/02-plan.js` : `SWIM_DEF()` (mode swim, `swimPerWeek` depuis `profile.swimAccess.poolPerWeek`, `swimDays`, `css`, `pool`, pas de run ni de vélo) et `generateSwim(T)` qui réutilise les séances `SWIM` existantes (phases base/build/build2) jusqu'à la date de course ou sur 12 semaines d'entretien ; `swimOn()` ; affichage dans le calendrier et l'accueil via les rails `triPlan`
- [X] T007 [P] Étendre le schéma de séance `triPlan[]` (sport run) dans `js/02-plan.js` : champs `feel = { rpe:1–10, pain:boolean, note? }`, `actRef` (string | null, `'w:' + start_at`), `eval` (RunEvaluation), `origin = { date, wid, min, vd } | null` ; sauvegarde et synchro inchangées (`user_state`)

**Checkpoint** : un profil run ou swim existe sans plan vélo et l'app démarre sans erreur ; les profils vélo existants sont inchangés (`tests/run-all.mjs` vert).

---

## Phase 3: User Story 1 — Questionnaire aiguillé par sport (P1) 🎯 MVP

**Goal** : choisir Vélo, Triathlon, Trail/Running ou Natation eau libre et ne voir que les questions de ce sport, puis obtenir le bon plan.

**Independent Test** : `tests/onboarding-sport.mjs` — 4 parcours, aucune question vélo pour run/swim, plan du bon type créé, changement de sport dans Profil.

### Tests

- [X] T008 [P] [US1] Écrire `tests/onboarding-sport.mjs` (Playwright, iPhone 13, horloge fixe) : parcours run (VMA 15, 25 km/sem, trail 30 km 1 500 m D+) → aucun champ `ftp`/`trainer`/`pm`/`goalFtp` affiché, `S.plan.length === 0`, `S.tri.mode === 'run'`, `S.tri.dist === 'trail'` ; parcours swim → `S.tri.mode === 'swim'` ; parcours tri → étape « Tes allures » présente ; parcours vélo identique à aujourd'hui ; « je ne sais pas » → séance `test_vma` en semaines 1–2 ; Profil › sport run → vélo pose uniquement les étapes vélo manquantes. Ajouter à `tests/run-all.mjs`

### Implementation

- [X] T009 [US1] Dans `js/19-onboarding.js`, remplacer la constante `STEPS` par `steps(sport)` : bike → `intro, toi, velo, semaine, objectif, courses` ; tri → `intro, toi, velo, semaine, objectif, allures, courses` ; run → `intro, toi, course, semaine, courses` ; swim → `intro, toi, nage, semaine, courses` ; recalcul du compteur « Étape n sur N » et de la barre de progression ; le brouillon `ftpb_onb_draft` garde les réponses quand le sport change
- [X] T010 [US1] Étape « Toi » dans `js/19-onboarding.js` : `seg('sport', …)` à 4 choix (`bike` 🚴 Vélo, `tri` 🏊🚴🏃 Triathlon, `run` 🏃 Trail / Running, `swim` 🏊 Natation eau libre) ; idem dans le sélecteur de Profil (`js/06-render.js` ligne « Sport de prédilection »)
- [X] T011 [US1] Nouvelle étape `course` dans `js/19-onboarding.js` (contract ui.md) : niveau (`deb | inter | conf | expert`), choix VMA (km/h) / chrono récent (distance 5 km, 10 km, semi, marathon + temps) / « je ne sais pas », volume hebdo (km), terrain route/trail
- [X] T012 [US1] Nouvelle étape `nage` dans `js/19-onboarding.js` : temps 400 m ou CSS (`paceIn`) ou « je ne sais pas », séances bassin et eau libre par semaine, taille du bassin (25/50 m), combinaison oui/non → `profile.swimAccess`
- [X] T013 [US1] Nouvelle étape `allures` (tri) dans `js/19-onboarding.js` : chrono run ou VMA + 400 m ou CSS ; remplace les champs « allure nat » et « dernier 10 km » de l'étape `courses` pour le tri
- [X] T014 [US1] Étape `courses` filtrée par sport dans `js/19-onboarding.js` : run → 5 km, 10 km, semi, marathon, trail (distance + D+, D+ ≤ 150 m/km) ; swim → eau libre (distance m, date) ; tri → formats `TRI_FMT` ; bike → inchangé ; « Pas de course prévue » : run → plan d'entretien 10 km, swim → plan CSS d'entretien
- [X] T015 [US1] Conversions dans `js/02-plan.js` (research R4) : `vdotFromVma(kmh)` (VO2 à la VMA × 0,95, formule Daniels), VDOT par défaut selon niveau (deb 32, inter 40, conf 48, expert 55), détection d'incohérence chrono/VMA (> 8 % d'écart de VDOT) ; `cssFrom400(sec)` (400 m → CSS ≈ temps/4 + 3 s) ; `T.levelGuess = true` si estimé
- [X] T016 [US1] Réécrire `finish()` dans `js/19-onboarding.js` : bike/tri → comportement actuel ; run → pas de `generatePlan`, `applyTri({ ...RUN_DEF(), dist, vma, ref, … })` ; swim → `applyTri(SWIM_DEF(…))` ; incohérence chrono/VMA → fenêtre « Lequel garder ? » avant de créer le plan ; toast adapté au sport
- [X] T017 [US1] Changement de sport dans Profil (`js/06-render.js`, `js/15-dialogs.js`) : fenêtre « Il manque N infos pour ce sport » rejouant uniquement les étapes manquantes, puis « Régénérer mon plan à partir de demain » (historique `triPlan`/`plan` passé conservé) ou « Annuler »
- [X] T018 [US1] Présentation de fin de questionnaire (`js/08-explain-challenges.js` / visite guidée `Tour` dans `js/19-onboarding.js`) : ordre des cartes selon le sport (run : plan qui s'adapte, analyse après chaque sortie, prédicteur ; swim : « Comprendre la séance » ; vélo/tri : inchangé)

**Checkpoint** : US1 testable seule — un coureur passe le questionnaire et reçoit le plan run existant sans aucun écran vélo.

> Notes de réalisation (MVP, 2026-12-06) : pour que les choix « 5 km » et « Trail » du questionnaire donnent un plan dès le MVP, une partie de T022 est livrée avec US1 (entrée `RUN_D[5]` ; trail = périodisation de la distance route la plus proche via `trailBucket`, distance et D+ réels pour la prédiction et les libellés). De même, la séance `test_vma` posée quand le niveau est estimé (FR-003) est livrée ; la mise à jour des allures à partir de son résultat reste dans T023. Les séances spécifiques trail (côtes longues, marche-course, descente) restent dans T023.

---

## Phase 4: User Story 2 — Plan course qui s'adapte (P1)

**Goal** : plan 5 km → marathon + trail, allures depuis VMA/chrono, recalage hebdomadaire automatique, expliqué et annulable, plafonné selon le niveau ; export montre.

**Independent Test** : `tests/run-adapt.mjs` + `tests/run-plan.mjs` étendu.

### Tests

- [X] T019 [P] [US2] Étendre `tests/run-plan.mjs` : plan 5 km (8 semaines conseillées) ; plan trail 30 km 1 500 m D+ contient `hills`, `walkrun`, `downhill` et des sorties longues avec D+ progressif (150 m → 0,6 × D+ course au pic) ; VMA 16 km/h → allure seuil entre 4'05 et 4'20 /km ; hausse de volume hebdo du plan initial ≤ plafond
- [X] T020 [P] [US2] Écrire `tests/run-adapt.mjs` : (a) séance clé manquée → reprogrammée dans la semaine si jour libre, sinon remplacée, jamais 2 séances clés consécutives ; (b) 2 RPE ≥ 9 sur séances prévues ≤ 7 → volume semaine N+1 = −10 % ; (c) `pain:true` → −20 %, qualité → footing, aucune hausse ; (d) 3 qualités « fast » de suite → `vd` +0,5 ; (e) plafond : volume N+1 ≤ réalisé N × 1,10 (`deb`/`inter`) ou × 1,15 (`conf`/`expert`) ; (f) « Annuler » restaure le snapshot et met `undone:true` ; (g) la séance du jour n'est jamais modifiée. Ajouter à `tests/run-all.mjs`
- [X] T021 [P] [US2] Étendre `tests/intervals.mjs` : séances run poussées en type `Run` avec cibles `% Pace` ; séances de montée trail en `Z4 HR` ; séance `.fit` de course générée (`sport = running`) lisible par le parseur FIT existant

### Implementation

- [X] T022 [US2] Ajouter dans `RUN_D` (`js/02-plan.js`) : `5:{ l:'5 km', km:5, weeks:8, min:5, taper:1, long:[45, 70], easy:[30, 40], … }` et `trail` (distance et D+ lus dans `T.race`, `weeks` 12 si ≤ 30 km sinon 16, `long` en minutes proportionnelles à la distance) ; adapter `runPredict`, `runPaces`, `runDefaultDate`, `RUN_ZL` pour `dist === 'trail'`
- [X] T023 [US2] Séances trail et tests dans `runQ` / `runWorkout` (`js/02-plan.js`) : `hills` (côtes longues effort seuil en FC), `walkrun` (marche rapide en montée / course), `downhill` (descente technique), sortie longue avec `dp` progressif ; `test_vma` (6 min à fond) et `test_5k` posés en semaine 1 ou 2 si `T.levelGuess` ; le résultat du test met à jour `T.ref`/`T.vma` et recalcule les allures
- [X] T024 [US2] Volume initial et plafond dans `generateRun` (`js/02-plan.js`) : semaine 1 calée sur `profile.runVolumeKm` ; hausse hebdo plafonnée à 10 % (`deb`/`inter`) ou 15 % (`conf`/`expert`), semaine allégée toutes les 3–4 semaines (existant)
- [X] T025 [US2] Saisie du ressenti sur la fiche séance run (`js/15-dialogs.js`, `js/16-clicks.js`) : « Comment ça s'est passé ? » RPE 1–10 + case « douleur » + note libre → `x.feel` ; déclenche `RunAdapt.check()` si `rpe ≥ 9` ou `pain`
- [X] T026 [US2] Implémenter `RunAdapt` dans `js/14-run-adapt.js` (research R5) : `check(reason)` au démarrage le lundi (une fois par semaine) et sur déclencheur ; règles dans l'ordre pain → hard/forme basse 3 jours → missed → fast → plafond ; ne touche jamais la séance du jour ; écrit `S.runAdapt[]` = `{ id, date, reasons:['pain'|'hard'|'missed'|'fast'|'form'|'absence'], text, changes:[{ id, field, from, to }], snapshot, undone, capPct:10|15 }` (26 derniers conservés) ; renseigne `x.origin` sur chaque séance modifiée ; `undo(id)` restaure le snapshot
- [X] T027 [US2] Brancher les absences existantes (`js/10-test-absences.js`) sur `RunAdapt.check('absence')` pour les séances run (FR-011)
- [X] T028 [US2] UI du recalage (`js/06-render.js`, contract ui.md) : bandeau d'accueil « Semaine recalée : … » [Voir] [Annuler] ; pastille « Recalée » + motif sur la fiche séance ; liste avant → après ; historique dans Profil › Mon plan › « Recalages »
- [X] T029 [P] [US2] Export montre (`js/17-cloud.js`, research R9) : vérifier `triIcuText` → cibles `% Pace` sur l'allure seuil pour toutes les séances run ; séances `hills`/`walkrun`/`downhill` en `HR` ; re-pousser après chaque recalage (signature `sig` incluant `x.origin`)
- [X] T030 [P] [US2] Repli `.fit` (`js/04-fit-write-coach.js`) : `fitWorkout` pour la course (`sport = running`, cibles de vitesse en m/s depuis les allures, durées ou distances) ; bouton « Envoyer sur ma montre » sur la fiche séance run : Intervals.icu si connecté, sinon téléchargement du `.fit`

**Checkpoint** : US1 + US2 — un coureur a un plan complet qui se recale et part sur sa montre.

> Notes de réalisation (US2, 2026-12-06) : T021 est couvert par `tests/run-adapt.mjs` (scénario « montre » : FIT course validé par le SDK Garmin, montées en `Z4 HR`, fractions en `% Pace`) plutôt que par `tests/intervals.mjs`. Trail : ≤ 30 km → préparation semi (12 semaines), au-delà marathon (16). Une seule séance clé manquée est recasée par semaine (la plus récente) ; pendant une absence, sortie longue et qualité sont recasées en priorité, les footings ne sont pas rattrapés. Le recalage hebdomadaire tourne après le chargement des séances (jamais avant la synchro) et repousse le plan vers Intervals.icu s'il change. La règle « trop rapide » est prête et s'activera avec l'analyse de course (US3).

---

## Phase 5: User Story 3 — Analyse de chaque course (P1)

**Goal** : après chaque sortie, comparaison prévu/réalisé, régularité, dérive, verdict par règles, conseil IA (repli conseil type), prédicteur mis à jour.

**Independent Test** : `tests/run-eval.mjs` avec les fixtures T002.

### Tests

- [ ] T031 [P] [US3] Écrire `tests/run-eval.mjs` : fixture 6 × 1000 m → `verdict === 'fast'`, 6 blocs avec `ratio < 0.97` ; `run-long-drift` → `drift ≥ 0.05` signalé ; `run-nohr` → `missing` contient `'hr'` et analyse sur l'allure ; `trail-30k` → allure corrigée Minetti (pas de « trop lente » à cause des montées) ; sortie < 80 % du volume → `incomplete` ; sortie sans séance du jour → bandeau de rattachement ; IA indisponible → `adviceSrc === 'rule'`. Ajouter à `tests/run-all.mjs`
- [ ] T032 [P] [US3] Test de la fonction `coach-ai` action `run-advice` dans `tests/coach-ai.mjs` : requête conforme à `contracts/coach-ai.md` (≤ 1 Ko, ≤ 12 blocs, sans nom/date exacte/GPS), réponse ≤ 280 caractères, `{ ok:false }` → repli

### Implementation

- [ ] T033 [US3] Producteur de flux Strava (`supabase/functions/strava/index.ts`, research R6) : pour `Run`/`TrailRun`, récupérer les flux `time, distance, heartrate, altitude`, réduire à 1 point / 5 s et upserter dans `workout_laps` (même format `laps.s`, `start_at`, `user_id`) ; RLS existante inchangée
- [ ] T034 [US3] Rattachement dans `js/03-run-eval.js` : `RunEval.link(x)` cherche la sortie course du jour (même date, sport run, durée ±40 %) dans `Health.extraWorkouts()` → `x.actRef` ; sinon bandeau « Cette sortie correspond à ta séance du jour ? » [Oui] [Sortie libre] (`verdict:'free'`, analyse simplifiée)
- [ ] T035 [US3] Découpage et indicateurs dans `js/03-run-eval.js` : chargement des flux via `lapsFor()` ; blocs = tours Intervals si présents, sinon plateaux d'allure (`Recomp.stream`) alignés sur les marches prévues ; par bloc `ratio` allure réelle/cible (bandes ±3 % → lvl 0, ±6 % → lvl 1, au-delà lvl 2) ; `cv` des fractions ; `drift` = (FC/vitesse 2e moitié) / (1re moitié) − 1 sur blocs ≥ 20 min à allure stable (seuil 5 %) ; `zones` (secondes par zone e/m/t/i/r) ; trail : vitesse corrigée Minetti par segment si altitude, sinon FC seule ; `missing` ∈ `['hr' | 'gps' | 'alt']`
- [ ] T036 [US3] Verdict déterministe dans `js/03-run-eval.js` : `'ok' | 'fast' | 'slow' | 'incomplete' | 'free'` (incomplete si < 80 % du volume prévu ; fast/slow si majorité des blocs de qualité hors bande dans le même sens) ; table de ~12 conseils types (par verdict × type de séance) ; résultat stocké dans `x.eval = { verdict, blocks, cv, drift, zones, missing, advice, adviceSrc:'ai'|'rule', at }` ; transmis à `RunAdapt` (règle « fast »)
- [ ] T037 [US3] Action `run-advice` dans `supabase/functions/coach-ai/index.ts` (contracts/coach-ai.md) : prompt court, français, tutoiement, ≤ 280 caractères, un conseil actionnable, sans promesse de résultat ; mêmes règles d'accès que `recomp` (admin ou `AI_OPEN`) ; délai max 8 s
- [ ] T038 [US3] `CoachAI.runAdvice(x)` dans `js/23-coach-ai.js` : construit le résumé anonyme (≤ 1 Ko, ≤ 12 blocs), 1 appel par activité, cache dans `x.eval.advice` ; échec → conseil type
- [ ] T039 [US3] UI de l'analyse (`js/15-dialogs.js`, `js/06-render.js`, contract ui.md) : verdict (icône + titre), conseil (mention « conseil du coach IA » si `adviceSrc === 'ai'`), tableau des blocs vert/orange/rouge, régularité, dérive, temps par zone, données manquantes, prédicteur mis à jour (« 10 km : 41'20 (−15 s) · objectif 40'00 ») ; styles `.reval-*` dans `index.html`
- [ ] T040 [US3] Mise à jour du prédicteur après chaque analyse « ok »/« fast » sur séance seuil ou VO2 (`js/02-plan.js` `runPredict`) et affichage de l'écart à l'objectif sans l'enjoliver (FR-012)

**Checkpoint** : V1 complète — questionnaire, plan adaptatif, analyse, export.

---

## Phase 6: Polish (V1)

- [ ] T041 [P] Mettre à jour le guide de démarrage et la visite guidée (`js/19-onboarding.js`, `Tour`) avec les écrans run (recalage, analyse)
- [ ] T042 [P] Journaliser les erreurs de `RunEval`/`RunAdapt` via le mécanisme existant (`client_errors`) dans `js/03-run-eval.js` et `js/14-run-adapt.js`
- [ ] T043 Vérifier qu'aucun profil vélo existant ne change : `node tests/run-all.mjs` complet, aucun nouveau test en quarantaine
- [ ] T044 Dérouler le scénario manuel de `specs/003-sport-prefere-coachs/quickstart.md` sur iPhone
- [ ] T045 Livrer : `node tools/bump.mjs 0.64.0` (APP_VERSION + `?v=`), déployer les fonctions `strava` et `coach-ai`, PR vers `main`

---

## Phase 7 (V2, hors V1): User Story 4 — Programme natation bassin et eau libre (P2)

- [ ] T046 [US4] Générateur de séances natation en 4 parties (échauffement / éducatifs / corps / retour au calme) selon CSS, temps dispo (± 10 %), taille du bassin (distances multiples de 25 m) dans `js/02-plan.js`
- [ ] T047 [US4] Séances eau libre (sighting, drafting, départ groupé, virages de bouée, sorties lac avec/sans combinaison + consignes de sécurité) dans `js/02-plan.js`
- [ ] T048 [US4] Lien « Comprendre la séance » (`js/22-swim3d.js`) et export montre / affichage bord de bassin des séances natation (`js/04-fit-write-coach.js`, `js/17-cloud.js`)

## Phase 8 (V2, hors V1): User Story 5 — Analyse des séances de natation (P3)

- [ ] T049 [US5] `SwimEval` : allure au 100 m vs cible, régularité des répétitions, distance vs prévu, mise à jour de la CSS (vitesse critique existante) dans `js/03-run-eval.js` ou `js/03-swim-eval.js`
- [ ] T050 [US5] Eau libre : distance GPS vs parcours, trace sinueuse (> 15 %) → conseil sighting

---

## Dependencies & Execution Order

- **Setup (T001–T003)** → **Foundational (T004–T007)** → US1 → US2 → US3 → Polish.
- **US1** ne dépend que de la phase 2.
- **US2** dépend de la phase 2 ; ses écrans de saisie (T025) supposent la fiche séance run existante ; T024 utilise `runLevel` (T004).
- **US3** dépend de T007 (champ `eval`) ; la règle « fast » de `RunAdapt` (T026) consomme `x.eval` (T036) — si US3 n'est pas livrée, la règle est simplement inactive.
- **V2 (T046–T050)** après la mise en production de la V1.

## Parallel Example

```text
# Phase 1
T002 (fixtures) ∥ T003 (squelettes)
# US2
T019 ∥ T020 ∥ T021 (tests), puis T029 ∥ T030 (export) pendant T026 (RunAdapt)
# US3
T031 ∥ T032 (tests) ∥ T033 (Strava, Edge Function) ∥ T037 (coach-ai)
```

## Implementation Strategy

1. **MVP** : Phase 1 + 2 + US1 → livrable seul (un coureur ou un nageur reçoit un plan sans écrans vélo). Version 0.64.0-a.
2. **+ US2** : plan qui s'adapte et export montre → à faire tester au groupe triathlon.
3. **+ US3** : analyse après chaque course → V1 complète, mesure de SC-006 sur 4 semaines.
4. **V2** : coach natation (US4, US5).
