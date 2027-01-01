# Feature Specification: Coach du plan

**Feature Branch**: `coach-ia-v2`
**Created**: 2027-01-01
**Status**: Implémentée (v0.86.0), fermée aux membres tant que `AI_COACH_OPEN` n'est pas à 1
**Input**: « Comment optimiser l'usage du coach IA pour améliorer l'UX et le plan d'entraînement ? » puis « On peut faire 2 et 3 pour tout le monde et 1 juste pour moi pour le moment » (1 = bilan de la semaine, 2 = retour après séance clé, 3 = contraintes en langage naturel).

## Principe

L'IA ne modifie jamais le programme. Elle lit un message ou choisit dans une liste ; `js/23-coach-plan.js` calcule les changements valides ; l'utilisateur voit, accepte, annule.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Retour après une séance clé (tous, P1)

1. **Given** le coach activé et une séance clé faite, **When** le ressenti est enregistré, **Then** deux phrases s'affichent sur l'accueil et dans la fiche de la séance.
2. **Given** un verdict « trop dure », **When** l'IA retient un ajustement, **Then** un bouton l'applique à la prochaine séance dure vélo ; il s'annule.
3. **Given** un retour déjà reçu, **When** la fiche est rouverte, **Then** aucun nouvel appel, sauf si le ressenti change.

Nat et course : il faut un ressenti ou une séance recomposée, sinon il n'y a rien à commenter.

### User Story 2 - « Dis-le au coach » (tous, P1)

1. **Given** « Pas dispo jeudi », **When** le message est envoyé, **Then** l'app propose un nouveau jour pour les séances clés, retire les optionnelles et note l'absence.
2. **Given** « Seulement 45 min mardi », **Then** version courte, autre jour si la séance y perd son sens, ou retirée.
3. **Given** « Jambes lourdes », **Then** cibles −5 % sur la prochaine séance dure sous 2 jours ; épuisé : reportée ou endurance.
4. **Given** une douleur, **Then** 3 jours sans le sport concerné et renvoi vers un professionnel si elle dure.
5. **Given** un signe grave (poitrine, malaise), **Then** message 15 / 112, sans proposition.
6. **Given** un message flou, **Then** une question, aucun changement.

### User Story 3 - Bilan de la semaine (compte admin, P2)

1. **Given** dimanche 17 h à mercredi, **When** l'admin touche « Faire le bilan », **Then** résumé, priorité, et 0 à 3 ajustements à accepter ou refuser un par un.
2. **Given** des refus passés, **Then** ils sont transmis au bilan suivant ; le taux d'acceptation est affiché.

## Requirements *(mandatory)*

- **FR-001**: Aucun envoi à l'IA sans accord explicite (`S.settings.aiCoach`), vérifié aussi côté serveur, révocable dans Réglages.
- **FR-002**: Le coach DOIT être réservé aux 18 ans et plus (date de naissance du compte, sinon âge déclaré), contrôle côté serveur. L'inscription à l'app passe aussi de 15 à 18 ans (`MIN_AGE`).
- **FR-003**: Ni nom, ni e-mail, ni âge, ni GPS dans le contexte envoyé.
- **FR-004**: Toute réponse hors liste (option, séance, date, type) DOIT être rejetée côté serveur (`coach.ts`).
- **FR-005**: Un changement ne DOIT jamais créer deux séances dures à moins de 48 h, plus de 2 séances par jour, ni une séance pendant une absence ou après la course.
- **FR-006**: Une proposition devenue fausse (plan modifié entre-temps) NE DOIT PAS s'appliquer.
- **FR-007**: Tout changement DOIT pouvoir s'annuler (journal `S.coachLog`, 20 derniers).
- **FR-008**: Quotas par compte et par jour : 8 retours, 12 messages, 6 bilans ; 400 appels par jour pour toute l'app (`public.ai_take`).
- **FR-009**: Le bilan DOIT rester réservé aux comptes admin, même si le coach est ouvert à tous.

## Hors périmètre

Mémoire durable du coach, chat libre.
