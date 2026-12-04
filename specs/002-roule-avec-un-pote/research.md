# Research — Roule avec un pote (phase 1)

## R1. Où vivent les invitations et comment les notifier sans push

- **Decision** : table Supabase `ride_invites` + fonctions RPC `security definer` (création, réponse, annulation), sur le modèle des défis partagés (`20261110_community.sql`). La « notification » est un badge et une fenêtre ouverte au démarrage, après `Social.load()`, quand une invitation reçue est `pending`.
- **Rationale** : même mécanique que les défis (amis vérifiés par `private.is_friend`, RLS par participant), zéro nouvelle infrastructure ; conforme au choix d'Arnaud (pas de push).
- **Alternatives** : Web Push (VAPID + Edge Function + PWA installée sur iOS) — écarté en phase 1 ; stocker les invitations dans `user_state` — impossible, chaque état est privé à son propriétaire.

## R2. Expiration à 7 jours

- **Decision** : pas de tâche planifiée. L'état « expirée » est calculé : `status = 'pending' and ride_date < current_date - 7`. Les RPC refusent de répondre à une invitation expirée ; l'app l'affiche « expirée ».
- **Rationale** : simple, sans cron, toujours juste.
- **Alternatives** : `pg_cron` qui passe les lignes en `expired` — inutilement mobile.

## R3. Séance proposée « adaptée à la FTP de l'ami »

- **Decision** : l'invitation transporte l'identifiant de séance de la bibliothèque `WORKOUTS` (cibles en % de FTP), son nom et sa durée. À l'acceptation, l'app ajoute au plan de l'ami une entrée `{ workoutId, date, kind:'key', status:'planned', rideInvite:id }` comme l'ajout manuel existant (`15-dialogs.js`). Les watts découlent de sa propre FTP à l'affichage et à l'export `.fit`.
- **Rationale** : rien à convertir ; une séance inconnue de l'ami (bibliothèque plus ancienne) est remplacée par son équivalent de même type (`LADDER`), sinon l'invitation est proposée en free.
- **Alternatives** : copier les marches en watts de l'inviteur — faux pour l'ami.

## R4. Données partagées pour le rejeu

- **Decision** : table `ride_tracks` (une ligne par participant et par invitation) avec les échantillons déjà calculés pour l'affichage d'une séance : `pwSample`, `hrSample`, `spdSample` (≤ 300 points), `sampleSecs`, durée, distance, poids du profil. Écriture par le propriétaire seulement ; lecture par l'autre participant seulement si l'invitation est acceptée et que l'amitié existe encore. Suppression en cascade avec l'invitation.
- **Rationale** : minimal (FR-011), petit (< 10 Ko par sortie), déjà disponible localement pour toutes les sources (FIT, Intervals.icu, Strava) ; aucune lecture des tables privées de l'autre.
- **Alternatives** : ouvrir `user_state` ou `ext_inbox` à l'ami — fuite de toutes les données ; Edge Function de copie — inutile, le propriétaire a déjà ses échantillons.

## R5. Association automatique de la sortie

- **Decision** : à chaque rendu (et après chaque synchro), pour chaque invitation acceptée dont la date est passée ou aujourd'hui, l'app cherche dans `S.activities` la sortie vélo du jour (hors vélotaf, `isVelotafKm`) : la plus proche de l'heure de départ de l'autre si elle est connue, sinon la plus longue. Elle publie sa trace dans `ride_tracks`. L'utilisateur peut choisir une autre sortie du jour dans la fiche de l'invitation.
- **Rationale** : zéro action dans le cas courant, correctible (FR-010).

## R6. Vitesse réaliste sur piste

- **Decision** : modèle énergétique pas à pas (Δt = 0,2 s) : `m·v·dv/dt = η·P − (½·ρ·CdA·v² + Crr·m·g)·v`, avec m = poids du cycliste + 8 kg, η = 0,976, ρ = 1,2 kg/m³, CdA = 0,30 m² (position cocottes), Crr = 0,0025 (piste bois). Puissance interpolée linéairement entre échantillons. Sans puissance : vitesse enregistrée ; sans les deux : sortie non rejouable (message).
- **Rationale** : accélérations et roue libre réalistes, pas de saut aux trous de données ; ~250 W / 75 kg ≈ 40 km/h, ordre de grandeur crédible sur piste.
- **Alternatives** : vitesse d'équilibre instantanée (résolution d'un cubique) — saccadé aux changements de puissance ; vitesse du home trainer — virtuelle, différente d'une app à l'autre.

## R7. Vélodrome 3D

- **Decision** : nouveau module `js/23-velodrome.js` qui réutilise three.js 0.147 chargé par `Bike3D` et les maquettes FTP (`Bike3D.atelier.kit` / `Bike3D.atelier.bike`, avec le look du vélo principal de chaque cycliste, celui de l'ami à défaut : maquette par défaut). Piste de 250 m : deux lignes droites et deux virages relevés (≈ 42°), position du vélo = abscisse curviligne modulo 250 m, chaque cycliste dans son couloir. Roues et pédalier tournent selon la vitesse. Caméra : vue d'ensemble ou suivi. Repli 2D (SVG vu de dessus) si WebGL ou la bibliothèque 3D ne sont pas disponibles (FR-016).
- **Rationale** : les maquettes et la bibliothèque existent et sont déjà testées (Atelier).

## R8. Préparer le direct (phase 2)

- **Decision** : le vélodrome lit chaque cycliste via une « source » `{ name, look, weightKg, at(t) → { pw, hr, spd } , duration }`. Phase 1 : source « rejeu » construite depuis `ride_tracks`. Phase 2 : source « direct » alimentée par Web Bluetooth (FTMS du Tacx) et un canal temps réel Supabase, sans toucher aux invitations (`mode` = `replay` | `live` déjà présent dans `ride_invites`).
- **Rationale** : FR-018.
