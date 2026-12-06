# Data Model — Sport privilégié et coach course à pied (V1)

Tout vit dans l'état local `S` (localStorage, synchronisé dans `user_state`), sauf les flux de course (`workout_laps`, table existante).

## Profil (`S.profile`) — champs ajoutés / modifiés

| Champ | Type | Règles |
|---|---|---|
| `sport` | `'bike' \| 'tri' \| 'run' \| 'swim'` | existant (3 valeurs) → 4 valeurs ; défaut `bike` pour les profils existants |
| `runLevel` | `'deb' \| 'inter' \| 'conf' \| 'expert'` | requis si sport ∈ {run, tri} ; fixe le plafond de hausse (10 % / 15 %) et le VDOT par défaut |
| `runVolumeKm` | nombre ≥ 0 | volume hebdo actuel déclaré ; sert de base à la semaine 1 |
| `terrain` | `'route' \| 'trail'` | run seulement |
| `swimAccess` | `{ poolPerWeek, openPerWeek, wetsuit:boolean }` | swim (V1 : stocké, utilisé en V2) |

Migration (`00-schema.js`) : `sport` absent → `bike` ; `runLevel` absent → déduit du VDOT courant (< 38 inter, sinon conf) pour les plans run existants.

## Réglages du plan sport (`S.tri`) — extension de `RUN_DEF`

| Champ | Type | Règles |
|---|---|---|
| `mode` | `'tri' \| 'run' \| 'swim'` | `swim` nouveau |
| `dist` | `5 \| 10 \| 21 \| 42 \| 'trail'` | `5` et `trail` nouveaux |
| `race.run`, `race.runDp` | km, m | trail : distance et D+ libres (D+ ≤ 150 m/km) |
| `ref` | `{ m, t }` | chrono de référence (5 km, 10 km, semi, marathon) |
| `vma` | km/h \| null | nouveau ; converti en VDOT si `ref` absent |
| `levelGuess` | boolean | true si VDOT estimé (« je ne sais pas ») → test programmé |

## Séance du plan (`S.triPlan[]`, sport `run`) — champs ajoutés

| Champ | Type | Règles |
|---|---|---|
| `wid` | existant + `'test_vma' \| 'test_5k' \| 'hills' \| 'walkrun' \| 'downhill'` | séances trail et tests |
| `feel` | `{ rpe:1–10, pain:boolean, note? }` | saisi après la séance ; `pain` bloque toute hausse |
| `actRef` | string \| null | référence de la sortie rattachée (`'w:' + start_at`) ; `null` = rattachement auto non trouvé |
| `eval` | `RunEvaluation` | calculée une fois les données disponibles, recalculée si la séance change |
| `origin` | `{ date, wid, min, vd }` \| null | valeur avant recalage, pour l'affichage « recalée » |

## RunEvaluation (`x.eval`)

| Champ | Type | Description |
|---|---|---|
| `verdict` | `'ok' \| 'fast' \| 'slow' \| 'incomplete' \| 'free'` | déterministe (research R7) |
| `blocks` | `[{ label, target, got, ratio, lvl:0\|1\|2 }]` | par fraction / bloc |
| `cv` | nombre | régularité des fractions (coefficient de variation) |
| `drift` | nombre \| null | dérive cardiaque des blocs longs ; null si non calculable |
| `zones` | `{ e, m, t, i, r }` secondes | temps par zone d'allure |
| `missing` | `['hr' \| 'gps' \| 'alt']` | données absentes → mode dégradé affiché |
| `advice` | string | conseil IA ou conseil type |
| `adviceSrc` | `'ai' \| 'rule'` | origine du conseil |
| `at` | timestamp | date du calcul |

## Recalage (`S.runAdapt[]`, 26 derniers conservés)

| Champ | Type | Description |
|---|---|---|
| `id` | string | |
| `date` | ISO | jour du recalage |
| `reasons` | `['pain' \| 'hard' \| 'missed' \| 'fast' \| 'form' \| 'absence']` | motifs |
| `text` | string | explication affichée (1–2 phrases) |
| `changes` | `[{ id, field, from, to }]` | modifications sur `triPlan` |
| `snapshot` | `[entrée triPlan avant]` | pour « Annuler » |
| `undone` | boolean | true après annulation |
| `capPct` | 10 \| 15 | plafond appliqué |

### Transitions

`planned` → (sortie rattachée) `done` + `eval` → (lundi ou déclencheur) recalage → `S.runAdapt` + séances futures modifiées → (Annuler) snapshot restauré, `undone = true`.
Une séance passée sans sortie ni saisie devient `missed` (calculé, existant).

## Flux de course (`workout_laps`, table existante)

Format inchangé (`laps.s` = flux compressé, `laps.intervals` = tours). Nouveau producteur : fonction `strava` pour les activités `Run`/`TrailRun` (flux `time, distance, heartrate, altitude`, 1 point / 5 s). RLS existante (propriétaire seul).
