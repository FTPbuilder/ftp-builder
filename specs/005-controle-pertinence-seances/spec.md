# Feature Specification: Contrôle de pertinence des séances

**Feature Branch**: `005-controle-pertinence-seances`
**Created**: 2026-12-15
**Status**: Implémentée (v0.67.0)
**Input**: « La veille de mon test FTP, ma séance "Rappels (veille de test)" a été remplacée par des over-unders 3 × 9 min. Il faudrait utiliser l'IA déjà présente dans le code pour contrôler la pertinence des séances, avec des données actualisées pour que l'IA ne se base pas sur des données pas à jour. »

## Clarifications

### Session 2026-12-15

- Q : L'IA décide-t-elle seule ? → R : non. Des garde-fous par règles passent d'abord (instantanés, hors ligne) ; l'IA donne ensuite un avis sur la séance du jour modifiée.
- Q : Bloquer ou prévenir ? → R : prévenir et laisser le choix. La fenêtre met « Garder la séance prévue » en avant ; « Remplacer quand même » reste possible.
- Q : Fraîcheur des données ? → R : avant chaque avis IA, l'app relit Intervals.icu, la boîte Strava et Apple Santé (si la dernière lecture date de plus de 10 min). Le contexte envoyé est daté ; sans données de forme de la nuit, l'IA ne juge pas la forme et l'affichage le dit.
- Q : Combien d'appels IA ? → R : un par état de séance. L'avis est gardé tant que le contexte ne change pas ; une nouvelle nuit, une nouvelle séance ou un plan modifié relancent l'avis.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Garde-fous au moment de remplacer (Priority: P1)

Quand l'utilisateur remplace la séance (Plus facile / Plus dur, bibliothèque, conseil du jour), l'app vérifie la séance choisie. En cas de problème, une fenêtre donne la raison et propose de garder la séance prévue.

**Acceptance Scenarios**:

1. **Given** un test FTP (ou une course) demain, **When** l'utilisateur choisit une séance qui n'est ni récup ni endurance, ou une endurance de plus de 55 TSS, **Then** la fenêtre « Pas cette séance aujourd'hui » s'ouvre.
2. **Given** la bibliothèque ouverte, **When** une séance enfreint une règle, **Then** sa ligne porte un repère (⛔ veille de test FTP, ⚠️ intense < 48 h…).
3. **Given** une séance intense ajoutée à moins de 48 h d'une autre (hors test), en semaine allégée, à J-2 d'un test, ou plus dure que prévu un jour de forme basse, **When** l'utilisateur la choisit, **Then** la fenêtre « À vérifier » s'ouvre.
4. **Given** la fenêtre, **When** l'utilisateur touche « Remplacer quand même », **Then** le remplacement s'applique.

### User Story 2 - Séance du jour déjà modifiée (Priority: P1)

**Acceptance Scenarios**:

1. **Given** la séance du jour remplacée et une règle enfreinte, **When** l'utilisateur ouvre l'app, **Then** le conseil du jour affiche « Séance du jour à revoir » avec la raison et « Revenir à la séance prévue » en bouton principal.

### User Story 3 - Avis du coach IA sur des données à jour (Priority: P2)

**Acceptance Scenarios**:

1. **Given** la séance du jour modifiée et l'IA disponible pour le compte, **When** le conseil du jour s'affiche, **Then** l'app relit les données, envoie un contexte anonyme et daté à `coach-ai` (action `check`) et affiche « Vérification par le coach… ».
2. **Given** un avis « ok », **Then** « ✓ Vérifiée par le coach » et sa raison s'ajoutent au conseil du jour.
3. **Given** un avis « déconseillé », **Then** le conseil devient « Le coach a un doute », avec la raison, « Revenir à la séance prévue » et l'alternative proposée (forcément une séance de l'app).
4. **Given** aucune nuit ni VFC récente, **Then** la forme n'est pas envoyée et l'avis porte « (sans données de forme de la nuit) ».
5. **Given** un avis déjà rendu, **When** rien ne change, **Then** aucun nouvel appel ; **When** une nouvelle nuit ou séance arrive, **Then** l'avis est relancé.

### Edge Cases

- IA indisponible (compte non admin tant que `AI_OPEN` n'est pas activé, quota, hors ligne) : seules les règles s'appliquent, sans message d'erreur.
- Ajustement des cibles (−5 % à +5 %) : l'avis IA porte aussi dessus ; les règles ne bloquent pas un ajustement.
- Le test FTP du lendemain n'est pas compté une seconde fois par la règle des 48 h.

## Requirements *(mandatory)*

- **FR-001**: Les règles DOIVENT s'appliquer à tout remplacement de séance (Plus facile, Plus dur, Récup, bibliothèque, boutons du conseil du jour).
- **FR-002**: Les règles NE DOIVENT PAS empêcher l'utilisateur de remplacer quand même.
- **FR-003**: Avant un avis IA, l'app DOIT relire les données (Intervals.icu au plus toutes les 15 min, boîte Strava, Apple Santé si la lecture a plus de 10 min).
- **FR-004**: Le contexte envoyé DOIT dater les données de forme et ne DOIT contenir ni prénom, ni âge, ni GPS.
- **FR-005**: L'alternative proposée par l'IA DOIT appartenir à la liste envoyée par l'app (contrôle serveur et client).
- **FR-006**: L'avis DOIT être mis en cache par empreinte du contexte, sur l'appareil.

## Success Criteria *(mandatory)*

- **SC-001**: La veille d'un test FTP, aucune séance intense ne remplace les rappels sans fenêtre d'avertissement.
- **SC-002**: Un avis IA n'est jamais rendu sur un contexte plus ancien que la dernière lecture des données.
- Tests : `tests/session-check.mjs`.
