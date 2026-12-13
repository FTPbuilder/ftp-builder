# Feature Specification: Bibliothèque de séances et conseil selon la forme

**Feature Branch**: `004-bibliotheque-conseil-forme` *(renuméroter si 004 est déjà pris)*
**Created**: 2026-12-13
**Status**: Implémentée (v0.66.0)
**Input**: « Quand je ne peux pas faire une séance et que je veux la modifier, je veux ouvrir la bibliothèque des séances rangées par utilité (base / seuil / VO2max…). Et je veux une fenêtre de conseil en fonction de la forme : quand je n'ai aucun jus, l'app doit me proposer une endurance ou une endurance avec relances. »

## Clarifications

### Session 2026-12-13

- Q : D'où s'ouvre la bibliothèque ? → R : depuis la carte de la séance du jour (bloc « Ajuster »), via « Choisir dans la bibliothèque » ; « Remplacer par une récup » devient un raccourci qui ouvre la bibliothèque sur la famille Récup.
- Q : Quelles familles ? → R : Récup, Endurance, Sweet spot, Seuil, VO2max, Anaérobie / sprints, Tests.
- Q : Le conseil remplace-t-il la séance automatiquement ? → R : non, il propose ; l'utilisateur choisit ou garde la séance prévue.
- Q : Qui décide du conseil ? → R : des règles déterministes sur le score de forme ; le coach IA ne fait qu'ajouter une phrase d'explication.
- Q : Que devient la séance remplacée ? → R : elle est décalée au prochain jour compatible et le plan se recale (pas de deux séances intenses d'affilée).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Remplacer la séance du jour depuis la bibliothèque (Priority: P1)

L'utilisateur ne peut pas ou ne veut pas faire la séance prévue. Depuis la carte du jour, il ouvre la bibliothèque, filtre par famille (ex. Endurance), voit pour chaque séance un profil miniature, la durée et le TSS calculés sur sa FTP, puis en choisit une qui remplace celle du jour.

**Why this priority**: c'est le besoin de base ; sans bibliothèque, le conseil forme n'a rien à proposer.

**Independent Test**: depuis une séance Seuil prévue, ouvrir la bibliothèque, choisir « Endurance Z2 » ; la carte du jour affiche Endurance Z2 et la séance est renvoyée vers le compteur.

**Acceptance Scenarios**:

1. **Given** une séance prévue aujourd'hui, **When** l'utilisateur touche « Choisir dans la bibliothèque », **Then** un panneau s'ouvre avec les familles en filtres (« Toutes » par défaut) et les séances groupées par famille.
2. **Given** le panneau ouvert, **When** l'utilisateur touche un filtre de famille, **Then** seules les séances de cette famille s'affichent.
3. **Given** une FTP de 260 W, **When** une séance est affichée, **Then** ses blocs, sa durée et son TSS sont exprimés en watts réels pour cette FTP.
4. **Given** l'utilisateur choisit une séance, **When** il confirme, **Then** elle remplace la séance du jour, est envoyée vers le compteur via la synchro existante (Intervals / Garmin) et l'ajustement d'intensité (−5 % à +5 %) reste disponible.
5. **Given** l'utilisateur touche « Remplacer par une récup », **When** le panneau s'ouvre, **Then** le filtre Récup est déjà actif.

---

### User Story 2 - Conseil selon la forme du jour (Priority: P1)

Quand la forme du jour ne colle pas avec la séance prévue, une fenêtre s'affiche avant la séance : état de forme, raison en une phrase, une séance recommandée et une alternative tirées de la bibliothèque, plus « Garder la séance prévue » et « Voir la bibliothèque ».

**Why this priority**: c'est le cas vécu (forme à plat, séance seuil prévue) qui motive la fonctionnalité.

**Independent Test**: simuler un score de forme de 38 avec une séance Seuil prévue ; la fenêtre propose Endurance Z2 (recommandée) et Endurance avec relances.

**Acceptance Scenarios**:

1. **Given** un score ≥ 70 et une séance prévue, **When** l'utilisateur ouvre l'app, **Then** aucune fenêtre n'interrompt ; au plus une mention discrète « tu peux tenter +3 % ».
2. **Given** un score entre 45 et 69 et une séance intense (Seuil, VO2max, Anaérobie, Test), **When** l'utilisateur ouvre l'app, **Then** la fenêtre propose de garder la séance avec −3 % ou −5 % mis en avant.
3. **Given** un score entre 25 et 44 et une séance intense, **When** l'utilisateur ouvre l'app, **Then** la fenêtre recommande Endurance Z2 et propose Endurance avec relances en alternative (Récup active si la semaine est déjà chargée).
4. **Given** un score < 25 ou l'indicateur « malade » coché, **When** l'utilisateur ouvre l'app, **Then** la fenêtre recommande Récup active ou repos.
5. **Given** la séance prévue est déjà une Récup ou une Endurance, **When** le score est bas, **Then** aucune fenêtre ne s'affiche (pas de conflit).
6. **Given** la fenêtre affichée, **When** l'utilisateur touche « Garder la séance prévue », **Then** la fenêtre se ferme et ne réapparaît pas pour cette séance ce jour-là.

---

### User Story 3 - « Je me sens à plat » (Priority: P2)

L'utilisateur se sent vidé alors que le score de forme est bon (ou absent). Un bouton « Je me sens à plat » sur la carte du jour déclenche la même fenêtre avec le niveau de conseil « forme basse ».

**Why this priority**: les capteurs ne voient pas tout (stress, mauvaise journée) ; le ressenti doit primer.

**Independent Test**: score 80, séance VO2max ; toucher « Je me sens à plat » → fenêtre forme basse avec Endurance Z2 recommandée.

**Acceptance Scenarios**:

1. **Given** n'importe quel score, **When** l'utilisateur touche « Je me sens à plat », **Then** la fenêtre s'ouvre au niveau « forme basse ».
2. **Given** aucune donnée de forme disponible, **When** l'utilisateur ouvre la séance, **Then** aucune fenêtre automatique n'apparaît, mais le bouton reste disponible.

---

### User Story 4 - Recalage du plan après remplacement (Priority: P2)

Quand une séance clé (Seuil, VO2max, Test) est remplacée, elle est décalée au prochain jour compatible plutôt que perdue, sans créer deux séances intenses d'affilée.

**Independent Test**: remplacer un Seuil du mardi ; il réapparaît jeudi (si mercredi est intense) et le calendrier l'affiche avec la mention « décalée ».

**Acceptance Scenarios**:

1. **Given** une séance clé remplacée, **When** le choix est confirmé, **Then** elle est replanifiée au prochain jour sans séance intense la veille ni le lendemain, dans la limite de 7 jours.
2. **Given** aucun jour compatible sous 7 jours, **When** le choix est confirmé, **Then** la séance est abandonnée et l'utilisateur en est informé en une ligne.
3. **Given** un recalage effectué, **When** l'utilisateur consulte le calendrier, **Then** il voit la séance décalée et peut annuler le recalage.

---

### Edge Cases

- La séance du jour est déjà terminée ou validée : la bibliothèque propose « Ajouter une séance » au lieu de « Remplacer ».
- FTP inconnue : les séances s'affichent en % FTP avec un lien vers le test.
- Veille de test FTP (séance « Rappels ») : le conseil forme basse propose de reporter le test plutôt que de le supprimer.
- Hors ligne : la bibliothèque reste consultable ; l'envoi vers le compteur est mis en file d'attente.
- Plusieurs ouvertures dans la journée : la fenêtre ne s'affiche qu'une fois par séance et par jour.
- Mode « Absent / vacances » actif : aucune fenêtre.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Le système DOIT fournir une bibliothèque de séances vélo classées en 7 familles : Récup, Endurance, Sweet spot, Seuil, VO2max, Anaérobie / sprints, Tests.
- **FR-002**: Chaque séance DOIT afficher un nom, un profil miniature coloré par famille, une durée et un TSS calculés sur la FTP de l'utilisateur.
- **FR-003**: La bibliothèque DOIT être accessible depuis la carte de la séance du jour (« Choisir dans la bibliothèque ») et depuis « Remplacer par une récup » (filtre Récup pré-sélectionné).
- **FR-004**: Choisir une séance DOIT remplacer la séance du jour et la renvoyer vers le compteur par la synchro existante.
- **FR-005**: Le système DOIT comparer chaque jour le score de forme à la famille de la séance prévue et afficher la fenêtre de conseil uniquement en cas de conflit (règles des scénarios US2).
- **FR-006**: Les seuils de forme (70 / 45 / 25) DOIVENT être paramétrables par l'admin sans modifier le code de calcul.
- **FR-007**: La fenêtre DOIT proposer une séance recommandée et au plus une alternative, toutes deux issues de la bibliothèque, plus « Garder la séance prévue » et « Voir la bibliothèque ».
- **FR-008**: Le texte du conseil DOIT venir des règles ; le coach IA PEUT ajouter une phrase d'explication, sans changer la recommandation.
- **FR-009**: Le système DOIT offrir un bouton « Je me sens à plat » qui force le niveau « forme basse ».
- **FR-010**: Le remplacement d'une séance clé DOIT déclencher le recalage décrit en US4, annulable.
- **FR-011**: Le système DOIT enregistrer chaque conseil affiché et la décision prise (recommandée, alternative, gardée, bibliothèque) pour l'historique de l'utilisateur.
- **FR-012**: La fenêtre NE DOIT PAS s'afficher plus d'une fois par séance et par jour.

### Key Entities

- **Séance de bibliothèque** : identifiant, nom, famille, description courte, blocs (durée, % FTP, cadence optionnelle), TSS de référence.
- **Famille** : code, libellé, couleur, ordre d'affichage, niveau d'intensité (léger / modéré / intense).
- **Conseil forme** : date, score de forme, source (auto ou « Je me sens à plat »), séance prévue, séance recommandée, alternative, décision de l'utilisateur.
- **Recalage** : séance d'origine, date d'origine, nouvelle date, statut (appliqué / annulé / abandonné).

## Success Criteria *(mandatory)*

- **SC-001**: Remplacer la séance du jour par une séance de la bibliothèque prend 3 touches ou moins depuis la carte du jour.
- **SC-002**: Le catalogue de départ contient au moins 3 séances par famille (au moins 1 pour Tests).
- **SC-003**: Par jour de forme basse avec une séance intense prévue, la fenêtre apparaît dans 100 % des cas ; avec une séance légère prévue, elle n'apparaît jamais.
- **SC-004**: Aucune séance clé remplacée n'est perdue sans que l'utilisateur en soit informé.
- **SC-005**: Sur 4 semaines, l'utilisateur admin juge le conseil pertinent sur au moins 8 cas sur 10 (retour pouce haut / bas sur la fenêtre).
