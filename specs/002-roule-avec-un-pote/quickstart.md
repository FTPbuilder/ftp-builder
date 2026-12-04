# Quickstart — valider « Roule avec un pote »

## Prérequis

- Migration `supabase/migrations/2026120x_ride_together.sql` appliquée au projet FTPbuilder.
- Deux comptes amis (Communauté › ajouter un ami, accepter), A et B, chacun sur son navigateur.
- Tests locaux : dépendances comme en CI (`playwright`, `three@0.147.0`), variables `SCRATCH`, `PW_REQUIRE`, `THREE_JS`.

## Automatique

```
node tests/check-syntax.mjs
node tests/run-all.mjs ride          # ride-invite.mjs, ride-physics.mjs, velodrome.mjs
```

- `ride-physics.mjs` : 250 W / 75 kg en régime établi ≈ 38–42 km/h ; écart final = différence des distances à 2 % près (SC-004) ; trou de 30 s sans puissance → décélération continue, pas de saut.
- `ride-invite.mjs` (Supabase simulé) : création → badge chez B → « Accepter la séance » ajoute la séance au plan de B à la bonne date avec ses watts → état « acceptée » chez A ; free ; refus ; annulation ; expirée à J+8 ; aucun ami → renvoi vers Communauté.
- `velodrome.mjs` : deux traces fictives → la scène s'ouvre en < 3 s, lecture ×30 fait avancer le temps de ~30 s par seconde, écart cohérent, repli 2D si WebGL indisponible.
- `tests/rls-isolation.sql` (éditeur SQL Supabase) : un tiers C ne lit ni invitation ni trace de A/B ; B ne lit plus la trace de A après suppression de l'amitié ; personne n'écrit la trace d'un autre (SC-006).

## Manuel (deux téléphones)

1. A : Calendrier › jeudi › « Roule avec un pote » › B › « La séance prévue » › Envoyer.
2. B : ouvrir l'app → fenêtre d'invitation → « Accepter la séance » → la séance apparaît jeudi avec ses propres watts.
3. A et B roulent jeudi (heures différentes possibles), synchro habituelle.
4. A puis B : Accueil › Défis › Sorties à deux › « Voir notre sortie » → les deux vélos tournent, ×30, pause, déplacement.
