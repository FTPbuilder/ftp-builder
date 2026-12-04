---
description: "Tâches — Roule avec un pote (phase 1)"
---

# Tasks: Roule avec un pote (phase 1)

**Input**: Design documents from `/specs/002-roule-avec-un-pote/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/rpc.md, contracts/ui.md, quickstart.md

**Tests**: demandés par la constitution (CI à chaque push) et par quickstart.md : un test navigateur par user story P1 + le test physique + les cas RLS.

**Organization**: par user story (US1 invitation, US2 vélodrome, US3 suivi).

## Format: `[ID] [P?] [Story] Description`

## Phase 1: Setup

- [X] T001 Ajouter `js/18-ride.js` (après `js/18-social.js`) et `js/23-velodrome.js` (après `js/23-duel.js`) dans `index.html`, chacun avec en-tête `"use strict";` et un module IIFE vide (`Ride`, `Velodrome`) ; vérifier `node tests/check-syntax.mjs`
- [X] T002 [P] Ajouter les styles `.ride-*` (carte, fenêtres, pastille d'onglet `nav.tabs button.dot`) et `.velo` (plein écran, bandeau, commandes, repli `.velo-2d`) dans `index.html`

## Phase 2: Foundational (bloquant)

- [X] T003 Écrire `supabase/migrations/20261205_ride_together.sql` : table `ride_invites` (`kind` ∈ `workout`|`free`, `workout_id` obligatoire ssi `kind = 'workout'`, `workout_name` ≤ 80 car., `duration_s` 0 < x < 36 000, `mode` ∈ `replay`|`live` défaut `replay`, `status` ∈ `pending`|`accepted_workout`|`accepted_free`|`declined`|`cancelled`, `from_user <> to_user`, index unique d'invitation active par paire et par date) ; table `ride_tracks` (PK `invite_id, user_id`, cascade, `weight_kg` 30–200, `pw`/`hr`/`spd` tableaux ≤ 400 valeurs, au moins `pw` ou `spd`, `bike` jsonb < 2 Ko) ; fonctions d'aide dans `private` ; RLS et droits par colonne selon contracts/rpc.md
- [X] T004 Écrire les RPC `ride_invite_create`, `ride_invite_respond`, `ride_invite_cancel` dans la même migration (refus en français, expiration = `pending` et `ride_date < current_date - 7`)
- [X] T005 [P] Test de la migration hors Supabase (PGlite, schéma `auth` simulé) dans `tools/ride-sql-check.mjs` : créations, refus, RLS (tiers, ex-ami, écriture de la trace d'un autre)
- [X] T006 [P] Étendre `tests/rls-isolation.sql` avec `ride_invites` / `ride_tracks` et les 3 RPC
- [X] T007 Brancher `Ride.load()` après `Social.load()` dans `afterLogin` de `js/17-cloud.js` ; exposer `Ride` et `Velodrome` dans `window.FTPB` (`js/24-boot.js`)

**Checkpoint** : schéma et branchements prêts.

## Phase 3: User Story 1 — Inviter un ami à rouler (P1) 🎯 MVP

**Goal**: envoyer, recevoir, accepter (séance / free) ou refuser une invitation ; la séance acceptée arrive dans le plan de l'ami à sa FTP.

**Independent Test**: `tests/ride-invite.mjs` (Supabase simulé).

- [X] T008 [US1] `Ride.load()` dans `js/18-ride.js` : invitations du compte (`ride_invites`), noms et amis via `Social.data`, état calculé (en attente, acceptée, refusée, annulée, expirée), pastille sur l'onglet Aujourd'hui
- [X] T009 [US1] Fenêtre « Inviter » (`Ride.inviteDlg(date, sid)`) : amis acceptés, choix séance prévue / free ride, appel `ride_invite_create`, toast ; sans ami → renvoi vers le carré « Ajouter des amis » de `js/18-social.js`
- [X] T010 [US1] Bouton « 🚴 Roule avec un pote » dans `sessionDlg` (`js/15-dialogs.js`) pour une séance prévue d'aujourd'hui ou plus tard ; mention « Sortie à deux avec <ami> » si une sortie à deux existe ce jour-là
- [X] T011 [US1] Fenêtre d'invitation reçue ouverte au démarrage (une fois par invitation et par session) : « Accepter la séance » / « On roule ensemble, en free » / « Pas cette fois » → `ride_invite_respond`
- [X] T012 [US1] Acceptation de la séance : ajout dans `S.plan` (`rideInvite`, semaine calculée) ; séance déjà prévue ce jour-là → confirmation puis `postpone()` (sinon passée) ; séance inconnue de la bibliothèque → seulement free
- [X] T013 [US1] Carte « Sorties à deux » (`Ride.html()`) dans le volet Défis (`js/06-render.js`) : invitations reçues / envoyées avec leur état, « + Inviter un pote » (date au choix, free ride possible sans séance)
- [X] T014 [US1] `tests/ride-invite.mjs` : envoi (arguments de la RPC), fenêtre reçue, acceptation séance → plan, free, refus, aucun ami

## Phase 4: User Story 2 — Rejouer la sortie sur le vélodrome (P1)

**Goal**: les deux vélos tournent sur une piste de 250 m selon un modèle physique ; écart, watts, FC ; lecture, pause, ×1 ×10 ×30 ×60, déplacement.

**Independent Test**: `tests/ride-physics.mjs` + `tests/velodrome.mjs`.

- [X] T015 [P] [US2] Modèle physique `Velodrome.simulate(src)` dans `js/23-velodrome.js` (R6 : m = poids + 8 kg, η = 0,976, ρ = 1,2, CdA = 0,30, Crr = 0,0025, pas 0,2 s, vitesse enregistrée sans puissance) et sources `Velodrome.source(track, name)` construites depuis une trace
- [X] T016 [US2] Géométrie de piste 250 m (2 lignes droites, 2 virages relevés, couloirs) et scène 3D : maquettes `Bike3D.atelier` (cadre + roues qui tournent, inclinaison en virage), noms au-dessus des vélos, caméra « Suivre » / « Vue d'ensemble »
- [X] T017 [US2] Plein écran `#fsDlg.velo` : bandeau (temps, écart, W, bpm, « vitesse enregistrée »), commandes, barre de progression ; arrêt de l'animation et libération de la 3D à la fermeture
- [X] T018 [US2] Repli 2D (`.velo-2d`, vue de dessus SVG) si WebGL ou three.js indisponibles
- [X] T019 [US2] Association automatique de la sortie du jour (hors vélotaf ; la plus proche du départ de l'autre, sinon la plus longue) et publication de la trace minimale dans `ride_tracks` (`js/18-ride.js`), republiée si l'association change
- [X] T020 [US2] « Voir notre sortie » : chargement des deux traces, « En attente de la sortie de X » tant qu'il en manque une, ouverture du vélodrome
- [X] T021 [P] [US2] `tests/ride-physics.mjs` : 250 W / 75 kg ≈ 38–42 km/h, écart final = différence des distances (± 2 %), trou de puissance sans saut
- [X] T022 [P] [US2] `tests/velodrome.mjs` : ouverture < 3 s, ×30, pause, déplacement, fermeture propre, repli 2D

## Phase 5: User Story 3 — Suivre ses invitations (P2)

- [X] T023 [US3] Annulation par l'inviteur (`ride_invite_cancel`) tant que l'invitation est en attente (`js/18-ride.js`) ; une invitation acceptée ne s'annule plus (contrat RPC), la séance ajoutée reste dans le plan de l'ami
- [X] T024 [US3] Sorties passées dans la carte (rejouables), choix manuel de la sortie associée (« Changer »)
- [X] T025 [US3] Compléter `tests/ride-invite.mjs` : annulation, expirée à J+8, liste des sorties passées

## Phase 6: Polish

- [X] T026 Mettre à jour `contracts/ui.md` (points d'entrée réels) et le README (fonctionnalité, migration à appliquer)
- [X] T027 `node tools/bump.mjs 0.62.0`, `node tests/check-syntax.mjs`, tests concernés + non-régression (`splash`, `calendar-day`, `defis-stack`, `sport-sessions`)

## Dependencies & Execution Order

- Setup → Foundational → US1 → US2 → US3 → Polish. US2 dépend de US1 pour les invitations acceptées, mais son modèle physique et sa scène (T015–T018, T021–T022) se développent en parallèle avec une trace fictive.
- T003 → T004 → T005/T006. T008 → T009–T013 → T014.

## Parallel Example

```text
T005 (PGlite) ‖ T006 (rls-isolation.sql)
T015 (physique) ‖ T013 (carte) ; T021 ‖ T022
```

## Implementation Strategy

MVP = US1 (inviter et rouler la même séance). Livraison unique en 0.62.0 avec US2 (le rejeu) une fois les deux P1 testées ; US3 dans la même version si prête, sinon 0.62.x. La migration Supabase est appliquée juste avant la fusion.
