# Contrat — interface (mobile, français)

## Points d'entrée

- **Fiche d'un jour du calendrier** (`dayDlg`) et **fiche séance** (`sessionDlg`) : bouton « 🚴‍♂️ Roule avec un pote » (`data-ride="new"`), pour aujourd'hui et les dates futures.
- **Accueil › Défis** (volet Communauté) : carte « Sorties à deux » listant les invitations (reçues, envoyées, passées) — `#rideList`.
- **Badge** : pastille sur l'onglet Aujourd'hui quand une invitation reçue est en attente.

## Fenêtre « Inviter » (`#dlg`, `.ride-new`)

1. Liste des amis acceptés (boutons `data-ride-to="<uuid>"`). Aucun ami → texte + bouton « Ajouter un ami » qui ouvre la Communauté.
2. Choix `data-ride-kind="workout"` (« La séance prévue · Sweet spot 3×12 · 1 h 05 », absent sans séance ce jour-là) ou `data-ride-kind="free"` (« Free ride »).
3. « Envoyer » → toast « Invitation envoyée à Thomas ».

## Fenêtre d'invitation reçue (`.ride-inv`, ouverte au démarrage)

« Arnaud t'invite à rouler avec lui · jeudi 10/12 · Sweet spot 3×12 (1 h 05) » puis :
- `data-ride-answer="workout"` « Accepter la séance » (absent si free) — si une séance est déjà prévue ce jour-là : confirmation « Elle remplacera « Seuil 2×15 », qui sera reportée ».
- `data-ride-answer="free"` « On roule ensemble, en free ».
- `data-ride-answer="decline"` « Pas cette fois ».

## Fiche d'une sortie à deux (`.ride-card`)

États : « En attente de réponse » · « Acceptée — à vous de rouler » · « En attente de la sortie de Thomas » · « Prête » (bouton `data-ride="play"` « Voir notre sortie ») · « Refusée » · « Annulée » · « Expirée ». Sortie associée affichée avec « Changer » (`data-ride="pick"`). Inviteur, en attente : « Annuler l'invitation ».

## Vélodrome (`#fsDlg.velo`)

- Scène 3D (ou vue de dessus 2D en repli, `.velo-2d`).
- Bandeau : temps écoulé, écart « Arnaud +124 m », pour chacun nom, W, bpm (« — » si non mesuré, mention « vitesse enregistrée » sans capteur de puissance).
- Commandes : lecture/pause, ×1 ×10 ×30 ×60, barre de progression déplaçable, caméra « Vue d'ensemble / Suivre ».
- Fermer : croix en haut à droite.
