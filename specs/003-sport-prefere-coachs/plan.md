# Implementation Plan: Sport privilégié et coach course à pied (V1)

**Branch**: `003-sport-prefere-coachs` | **Date**: 2026-12-06 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/003-sport-prefere-coachs/spec.md`

## Summary

V1 : le questionnaire d'accueil s'aiguille selon 4 sports (Vélo, Triathlon, Trail/Running, Natation eau libre) ; un coureur ou un nageur n'a plus de plan vélo imposé. Le plan course à pied existant (Daniels/VDOT, 10 km → marathon) gagne le 5 km et le trail (D+, Minetti), un recalage hebdomadaire automatique et annulable (`RunAdapt`, plafond 10 %/15 % selon le niveau), une analyse de chaque sortie (`RunEval` : blocs, régularité, dérive, verdict par règles, conseil du coach IA avec repli) et l'export montre via Intervals.icu avec repli `.fit`. Le coach natation adaptatif (US4, US5) est reporté en V2 ; en V1, « Natation eau libre » reçoit le plan natation CSS existant (`mode:'swim'`).

## Technical Context

**Language/Version**: HTML + CSS + JavaScript ES2022 vanilla, sans build ; Deno/TypeScript pour les Edge Functions Supabase

**Primary Dependencies**: Supabase JS 2.45.4 (déjà chargé) ; aucune nouvelle bibliothèque

**Storage**: état local `S` (`profile.sport`, `tri`, `triPlan[].feel/eval/origin`, `runAdapt`) synchronisé dans `user_state` ; table existante `workout_laps` (nouveau producteur : fonction `strava` pour les courses)

**Testing**: `tests/check-syntax.mjs`, Playwright (`onboarding-sport.mjs`, `run-adapt.mjs`, `run-eval.mjs`, `run-plan.mjs` et `intervals.mjs` étendus), fixtures `.fit` de course

**Target Platform**: iPhone Safari (PWA) d'abord, Android Chrome, desktop ; GitHub Pages

**Project Type**: PWA mobile + backend Supabase (Edge Functions)

**Performance Goals**: analyse affichée < 1 min après l'arrivée de la sortie, calcul local < 200 ms pour 3 h de flux ; recalage < 100 ms ; questionnaire < 3 min (SC-001, SC-003)

**Constraints**: fonctionne hors ligne (analyse et recalage locaux, seul le conseil IA exige le réseau) ; aucune donnée identifiante envoyée à l'IA ; aucune régression pour les profils vélo existants

**Scale/Scope**: ~10–50 utilisateurs ; plans ≤ 20 semaines × 6 séances ; ~4 fichiers JS touchés, 2 créés, 2 Edge Functions modifiées

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principe | Statut |
|---|---|
| I. Entraînement d'abord | ⚠️ → ✅ Tel qu'écrit, l'objectif est la FTP vélo ; le coach run en sort. Amendement MINEUR 2.1.0 (research R10) élargissant l'objectif au sport privilégié, livré dans la première tâche. La fonctionnalité sert strictement planifier / exécuter / mesurer. |
| II. Science honnête | ✅ VDOT Daniels & Gilbert, Minetti pour la pente, règle des 10 % ; verdict déterministe ; prédiction affichée avec l'écart à l'objectif ; l'IA ne rédige qu'un conseil. |
| III. Zéro build, fichiers par domaine | ✅ Nouveau `js/14-run-adapt.js` (après `14-adjust.js`), `js/03-run-eval.js` (après `03-fit-metrics.js`) ; modifications ciblées de `02-plan.js`, `19-onboarding.js`, `06-render.js`, `17-cloud.js`, `04-fit-write-coach.js`. |
| IV. Local d'abord | ✅ Tout dans `S` ; IA et Strava via Edge Functions (secrets serveur). |
| V. Mobile d'abord, français | ✅ Écrans en français ; saisie du ressenti en 2 touches. |
| Repli API tierce | ✅ Export : Intervals.icu → `.fit` ; analyse : flux → résumé ; conseil : IA → conseil type. |
| Validation CI / version | ✅ Tests ajoutés à `run-all`, livraison via `tools/bump.mjs`. |

Re-check après la phase 1 de conception : ✅ (sous réserve de l'amendement du principe I, tâche n° 1).

## Project Structure

### Documentation (this feature)

```text
specs/003-sport-prefere-coachs/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── ui.md
│   └── coach-ai.md
├── checklists/requirements.md
└── tasks.md            # /speckit-tasks
```

### Source Code (repository root)

```text
.specify/memory/constitution.md       # amendement 2.1.0 (principe I)
index.html                            # <script> des 2 nouveaux fichiers, styles .reval-* / .radapt-*, version
js/00-schema.js                       # migration profile.sport / runLevel
js/02-plan.js                         # RUN_D 5 km + trail, séances trail et tests, entrées VMA / niveau, mode 'swim', bikeOn()
js/03-run-eval.js                     # RunEval : rattachement, blocs, indicateurs, verdict, conseils types
js/14-run-adapt.js                    # RunAdapt : déclencheurs, règles, plafond, journal, annulation
js/19-onboarding.js                   # STEPS par sport, étapes « course » et « nage », types de course filtrés
js/06-render.js / 15-dialogs.js       # garde bikeOn(), fiche séance run (cibles, ressenti, export), analyse, bandeau recalage, Profil › sport
js/04-fit-write-coach.js              # fitWorkout : séances de course (.fit running)
js/17-cloud.js                        # push Intervals : cibles % Pace / HR trail
js/23-coach-ai.js                     # CoachAI.runAdvice()
supabase/functions/coach-ai/index.ts  # action run-advice
supabase/functions/strava/index.ts    # flux des courses → workout_laps
tests/onboarding-sport.mjs, tests/run-adapt.mjs, tests/run-eval.mjs (+ fixtures), tests/run-plan.mjs, tests/intervals.mjs
```

**Structure Decision**: on garde les rails du plan tri/course (`S.tri`, `S.triPlan`) pour tous les sports hors vélo ; les deux moteurs nouveaux (analyse, recalage) sont des fichiers de domaine placés juste après ceux dont ils dépendent.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|---|---|---|
| Principe I (objectif FTP vélo) | La demande élargit l'app aux coureurs et nageurs | Garder l'objectif FTP exclurait les profils Trail/Running et Natation que vise le questionnaire ; amendement mineur plutôt que contournement |
| Plan vélo absent pour run/swim (`S.plan = []`) | Un coureur ne doit voir aucun écran vélo (FR-002) | Plan vélo masqué : fausserait la charge, les heures de sport et la synchro |
