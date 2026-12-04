# Implementation Plan: Roule avec un pote (phase 1)

**Branch**: `002-roule-avec-un-pote` | **Date**: 2026-12-04 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/002-roule-avec-un-pote/spec.md`

## Summary

Inviter un ami accepté à rouler un jour donné, sur la séance prévue (même séance de la bibliothèque, watts calculés sur sa FTP) ou en free ride ; invitation visible dans l'app (badge + fenêtre au démarrage). Après coup, chaque participant publie une trace minimale de sa sortie (échantillons puissance/FC/vitesse déjà calculés localement) et un vélodrome 3D rejoue les deux sorties côte à côte avec un modèle physique de piste. Le vélodrome lit des « sources » interchangeables pour accueillir le direct en phase 2.

## Technical Context

**Language/Version**: HTML + CSS + JavaScript ES2022 vanilla, sans build ; SQL PostgreSQL 17 (Supabase)

**Primary Dependencies**: Supabase JS 2.45.4 (déjà chargé), three.js 0.147.0 via CDN (déjà chargé à la demande par `Bike3D`), maquettes `models/velo-aero.js` / `velo-clm.js`

**Storage**: Supabase — nouvelles tables `ride_invites`, `ride_tracks` (RLS) + RPC ; état local `S` (`plan[].rideInvite`, `rideLinks`)

**Testing**: `tests/check-syntax.mjs` ; Playwright (`tests/ride-invite.mjs`, `tests/ride-physics.mjs`, `tests/velodrome.mjs`) avec Supabase simulé ; `tests/rls-isolation.sql` étendu

**Target Platform**: iPhone Safari (PWA) d'abord, Android Chrome, desktop ; GitHub Pages

**Project Type**: PWA mobile + backend Supabase

**Performance Goals**: rejeu ouvert en < 3 s pour 2 h de sortie ; 60 i/s visés, sans saccade en ×1 comme en ×60 (SC-003, SC-005)

**Constraints**: aucune donnée privée partagée au-delà de la trace minimale (FR-011) ; pas de push ; fonctionne sans 3D (repli 2D)

**Scale/Scope**: ~10–50 utilisateurs ; ≤ quelques invitations par semaine ; trace ≤ 400 points × 3 séries

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principe | Statut |
|---|---|
| I. Entraînement d'abord | ✅ Le cœur (plan, saisie, progression, export) est livré. La fonctionnalité sert l'exécution : rouler la même séance structurée à deux, chacun à sa FTP. Le vélodrome reste un rejeu de vraies séances. |
| II. Science honnête | ✅ Vitesse issue d'un modèle physique documenté (R6), présentée comme un rendu et non une mesure ; « non mesuré » affiché quand il manque la puissance. |
| III. Zéro build, fichiers par domaine | ✅ Deux fichiers : `js/18-ride.js` (invitations, après `18-social.js`) et `js/23-velodrome.js` (après `22-bike3d.js`). Aucune nouvelle bibliothèque. |
| IV. Local d'abord | ✅ La séance acceptée vit dans `S.plan` (hors ligne). Seules les invitations et les traces partagées exigent le réseau, comme les défis. RLS par participant, aucun secret côté front. |
| V. Mobile d'abord, français | ✅ Interface en français, 4 touches pour inviter (SC-001). |
| Validation CI / version | ✅ Tests ajoutés à `run-all`, livraison via `tools/bump.mjs`. |

Re-check après la phase 1 de conception : ✅ inchangé.

## Project Structure

### Documentation (this feature)

```text
specs/002-roule-avec-un-pote/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── rpc.md
│   └── ui.md
├── checklists/requirements.md
└── tasks.md            # /speckit-tasks
```

### Source Code (repository root)

```text
index.html                                   # <script> des 2 nouveaux fichiers, styles .ride-* / .velo, version
js/18-ride.js                                # Ride : chargement, création/réponse/annulation, fenêtres, carte « Sorties à deux », badge,
                                             #        association auto de la sortie, publication de la trace
js/23-velodrome.js                           # Velodrome : modèle physique, sources de rejeu, scène 3D (piste 250 m + maquettes Bike3D), repli 2D, commandes
js/06-render.js, js/15-dialogs.js            # bouton « Roule avec un pote » dans dayDlg / sessionDlg ; carte dans le volet Défis
js/16-clicks.js                              # délégation data-ride*
js/24-boot.js                                # exposition FTPB.Ride / FTPB.Velodrome pour les tests
supabase/migrations/20261205_ride_together.sql   # tables, RLS, RPC
tests/ride-invite.mjs, tests/ride-physics.mjs, tests/velodrome.mjs
tests/rls-isolation.sql                      # cas ride_invites / ride_tracks
```

**Structure Decision**: on garde l'architecture existante (fichiers `js/NN-domaine.js` chargés dans l'ordre, Supabase pour le partage) ; les invitations rejoignent le domaine « communauté » (18), le vélodrome le domaine 3D (22-23).

## Complexity Tracking

Aucune violation de la constitution à justifier.
