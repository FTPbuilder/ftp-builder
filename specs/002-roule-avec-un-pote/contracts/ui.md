# Contrat — interface (mobile, français)

## Points d'entrée

- **Fiche séance** (`sessionDlg`, ouverte depuis le calendrier ou un jour) : bouton « 🚴 Roule avec un pote » (`data-ride="new"`) pour une séance prévue aujourd'hui ou plus tard ; si une sortie à deux existe déjà ce jour-là, mention « Sortie à deux avec X · état ».
- **Accueil › Défis** : carte « Sorties à deux » (`#rideList`) avec « + Inviter un pote » (n'importe quel jour, free ride possible sans séance), « À venir », « Vos sorties à deux » (rejouables) et « Historique » (déclinées, annulées, expirées).
- **Badge** : pastille sur l'onglet Aujourd'hui quand une invitation reçue est en attente.

## Fenêtre « Inviter » (`#dlg`, `.ride-new`)

1. Liste des amis acceptés (boutons `data-ride-to="<uuid>"`). Aucun ami → texte + bouton « Ajouter un ami » qui ouvre la Communauté.
2. Choix `data-ride-kind="workout"` (« La séance prévue · Sweet spot 3×12 · 1 h 05 », absent sans séance ce jour-là) ou `data-ride-kind="free"` (« Free ride »).
3. « Envoyer » → toast « Invitation envoyée à Thomas ».

## Fenêtre d'invitation reçue (`.ride-inv`, ouverte au démarrage)

« Arnaud te propose une sortie à deux · jeu 10 déc. · Sweet spot 3×12 · 1h05 », profil de la séance à la FTP du destinataire, puis :
- `data-ride-answer="workout"` « Accepter la séance » (absent si free) — si une séance est déjà prévue ce jour-là : confirmation « Elle remplacera « Seuil 2×15 », qui sera reportée ».
- `data-ride-answer="free"` « On roule ensemble, en free ».
- `data-ride-answer="decline"` « Pas cette fois ».

## Fiche d'une sortie à deux (`.ride-card`)

États : « En attente de la réponse de X » (bouton « Annuler ») · « À toi de répondre » (« Répondre ») · « Acceptée · même séance / en free » · « C'est aujourd'hui » · « En attente de ta sortie / de la sortie de X » · « Prête à rejouer » (`data-ride="play"` « ▶ Voir notre sortie ») · « Déclinée » · « Annulée » · « Expirée » · « Vous n'êtes plus amis ». « Changer de sortie » (`data-ride="pick"`) quand plusieurs sorties vélo existent ce jour-là.

## Vélodrome (`#fsDlg.velo`)

- Scène 3D (ou vue de dessus 2D en repli, `.velo-2d`), noms au-dessus des vélos ; lecture automatique en ×10.
- Bandeau : temps écoulé, écart « Arnaud +124 m », pour chacun nom, W, bpm (« — » si non mesuré, mention « vitesse enregistrée » sans capteur de puissance).
- Commandes : lecture/pause, ×1 ×10 ×30 ×60, barre de progression déplaçable, caméra « Vue d'ensemble / Suivre ».
- Fermer : croix en haut à droite.
