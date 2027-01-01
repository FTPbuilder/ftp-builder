# FTP Builder

PWA sans build (`index.html` + `js/NN-domaine.js`) pour construire sa FTP : questionnaire → plan périodisé de ≥ 35 séances → saisie/import des séances avec ressenti → progression → export des séances vers le Garmin Edge (fichier workout `.fit`).

Projet piloté avec [GitHub Spec Kit](https://github.com/github/spec-kit) :
- `.specify/memory/constitution.md` : principes du projet
- `specs/001-ftp-builder/` : `spec.md`, `plan.md`, `research.md`, `data-model.md`, `tasks.md`
- `specs/002-roule-avec-un-pote/` : invitations entre amis et rejeu au vélodrome (phase 1)
- `specs/004-bibliotheque-conseil-forme/` : bibliothèque de séances par famille et conseil selon la forme (`js/14-adjust.js`)
- Commandes dans Claude Code : `/speckit-clarify`, `/speckit-plan`, `/speckit-tasks`, `/speckit-implement`

## Lancer
Ouvrir `index.html` dans un navigateur (ou GitHub Pages). Données stockées localement (export/import JSON dans Profil).

## Code
`index.html` : structure, CSS, `APP_VERSION`. `js/01-core.js` … `js/24-boot.js` : un fichier par domaine, chargés dans l'ordre (un fichier n'utilise au chargement que ceux qui le précèdent).
Nouvelle version : `node tools/bump.mjs X.Y.Z`.
`js/23-atelier.js` : atelier 3D du Garage (pièce, home trainer, rack et podium d'exposition, télé des kilomètres, roues et cassettes, meuble à chaussures, penderie, entretien, vue éclatée, aménagement), à partir de la même maquette.
`js/12-feed.js` : onglet « Fil », à la DA de « Ton année » (une couleur par sport) — toutes ses activités en publications (personnel, sans partage) ; carré avec carte (`js/12-map.js` : notre style sombre sur les tuiles OpenFreeMap, secours OpenStreetMap), tracé et un point mobile, touché : vue 3D. Remplace l'historique de Progression. Les tracés de course, marche et eau libre demandent les fonctions `intervals`, `strava` et `strava-webhook` à jour.
`js/12-activity-page.js` : page d'une activité ouverte depuis le Fil (nom, amis, musique dans `S.posts`, rangés par heure de départ) ; elle habille la fiche `#dlg` en plein écran. `js/12-music.js` : lien collé -> lecteur officiel Spotify, Apple Music, Deezer, YouTube ou SoundCloud.
`js/05-hr-zones.js` : zones de fréquence cardiaque (% de FC max) — courbe colorée, temps et plage en bpm par zone dans les fiches vélo, course et natation ; définition partagée avec la comparaison de séances.
`js/23-duel.js` : « Duel contre moi-même » (Progression) — chaque mois face au même mois de l'an dernier ; historique léger chargé par l'action `history` des fonctions `strava` / `intervals` (à redéployer).
`js/23-coach-ai.js` : Coach IA — bouton « Proposer avec l'IA » dans la recomposition (fonction `coach-ai`, clé Gemini en secret `GEMINI_API_KEY`, admins seulement sauf `AI_OPEN=1`) et vitesse critique sur les blocs de travail (seuil course, CSS).

`js/23-coach-plan.js`, `js/23-coach-talk.js` : coach du plan (spec 006) — retour après séance clé, « Dis-le au coach », bilan de la semaine (admin). L'IA choisit, les règles de `CoachPlan` calculent, l'utilisateur accepte ou annule. Secrets : `AI_COACH_OPEN=1` ouvre retour et messages à tous les adultes (clé Gemini en facturation activée obligatoire), `GEMINI_MODEL_WEEK` (défaut `gemini-3.8-flash`). Quotas : `public.ai_take`.
`js/18-ride.js` : « Roule avec un pote » (**masqué pour le moment** ; réactivable sur un appareil avec `localStorage.ftpb_ride = '1'`) — inviter un ami sur sa séance prévue (même séance, à sa FTP) ou en free ride ; invitation dans l'app (pastille + fenêtre) ; sortie du jour associée et trace minimale partagée (tables `ride_invites` / `ride_tracks`, migration `supabase/migrations/20261205_ride_together.sql`, contrôle hors Supabase : `node tools/ride-sql-check.mjs`).
`js/23-add-session.js` : « Ajouter une séance » (bouton + de l'accueil et du calendrier) — vélo (bibliothèque par famille), course et natation (séances du plan cloné), recherche, date ; `added:true` gardé à la régénération, supprimable.
`js/23-wrapped.js` : « Ton année » (récap annuel plein écran, proposé en janvier ; aperçu admin en décembre) et fenêtre « Nouveautés » (`News` : changer `ID` et `ITEMS` à chaque lot). Police Unbounded embarquée dans `fonts/` (licence OFL).
`js/18-club.js` : « Mon club » (Profil) — recherche dans le registre officiel des associations (API Recherche d'entreprises) ou saisie à la main, visibilité réciproque entre membres du même club ; « Boîte à idées » lue par l'admin dans 📮. Migration `supabase/migrations/20270101_clubs_ideas.sql`, contrôle : `node tools/club-check.mjs`.
`js/18-push.js` : notifications push facultatives (amis, invitations, dépassement, objectif atteint) — triggers et file d'attente `supabase/migrations/20261231_push_notifications.sql`, envoi par la fonction `push` (clé VAPID créée au premier appel, `verify_jwt` désactivé : elle contrôle elle-même le compte ou la clé serveur), affichage par `sw.js`. Contrôle : `node tools/push-check.mjs`.
`js/23-emom.js` : « Chrono EMOM » (Défis) — échelle minute par minute (N reps à la minute 1, +k chaque minute), plein écran avec bips 3-2-1, pause, « J'ai craqué », reps de la minute ratée, historique `S.emom` et ajout au défi du même exercice.
`js/23-prepa.js` : « Prépa physique » (Défis) — séance à deux façon Hyrox en plein écran : 16 relais, l'un pédale pendant que l'autre fait une des 7 stations ; exercices, reps, secondes et durée du vélo modifiables (`S.prepaCfg`), cloche et voix, historique `S.prepa`, ajout aux défis du même exercice. Shadow DOM : style isolé.
`js/23-prepa-fig.js` : silhouettes animées « caméra thermique » des démos (squelette 2D sur canvas, sans dépendance).
`js/23-sport-goals.js` : défis de course, vélo ou natation en km ou en minutes — progression lue dans les séances (hors vélotaf), saisie à la main en repli (le plus grand des deux totaux par jour) ; partage entre amis (`Social.shareDlg`, migration `supabase/migrations/20261230_sport_challenges.sql`, contrôle : `node tools/sport-challenges-sql-check.mjs`).
`js/23-renfo.js` : lecteur de séances de renfo — lit la description Strava écrite par Hevy (table `strength_sessions`, migration `supabase/migrations/20261224_strength_sessions.sql`, remplie par `strava-webhook` et `strava`), reconnaît les exercices et ajoute reps / minutes aux défis du même exercice, une seule fois par séance.
`js/23-velodrome.js` : vélodrome de 250 m où les deux sorties sont rejouées côte à côte (vitesse issue d'un modèle physique, maquettes du Garage ; vue de dessus si la 3D n'est pas disponible).
`models/velo-aero.js` : maquette 3D du Garage (vélo aéro FTP Builder, GLB compressé en base64), générée par `tools/bike3d` (voir son README).
`models/velo-clm.js` : gabarit CLM / triathlon (prolongateurs, repose-bras, bidons, roue arrière lenticulaire), même chaîne (`FTPB_MODEL=clm`) ; chargé seulement si un vélo du Garage utilise ce gabarit.
`models/nageurs.js` : nageur et coach 3D de « Comprendre la séance » (natation, `js/22-swim3d.js`), générés par `tools/swim3d` (voir son README).

## Tests
```
node tests/check-syntax.mjs     # compilation de chaque fichier + cohérence des versions (sans navigateur)
node tests/run-all.mjs [filtre] # tous les tests Playwright ; SCRATCH = dossier avec fit-file-parser, @garmin/fitsdk, @supabase/supabase-js@2.45.4, three@0.147.0, leaflet@1.9.4, pdfjs-dist@3.11.174
```
La CI (`.github/workflows/tests.yml`) les lance à chaque push. `tests/quarantine.txt` liste les tests périmés à réparer (ils ne bloquent pas).

## Envoyer une séance sur l'Edge 530
Exporter la séance (.fit) → brancher l'Edge en USB → copier dans `Garmin/NewFiles` → Entraînement › Entraînements. L'Edge pilote le Tacx Flux 2 en ERG.

## Zwift, MyWhoosh, TrainerRoad
Fiche séance › Autres actions › « Fichier .zwo » : séance en % de FTP (régler la même FTP dans l'app de home trainer). Zwift : copier dans `Documents/Zwift/Workouts/<id>`.
