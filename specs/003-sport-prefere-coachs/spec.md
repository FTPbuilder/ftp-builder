# Feature Specification: Sport privilégié et coachs course à pied / natation eau libre

**Feature Branch**: `003-sport-prefere-coachs`

**Created**: 2026-12-06

**Status**: Draft

**Input**: User description: "Sport privilégié et coachs course à pied / natation eau libre. Dans le questionnaire d'accueil, la question « sport privilégié » propose Triathlon, Trail/Running, Natation eau libre (en plus du vélo existant) et oriente la suite du questionnaire. Pour la course : programme d'entraînement et d'analyse de course intelligent façon Runna / Kiprun Pacer / RunMotion Coach (plan personnalisé 5 km → marathon et trail avec D+, allures calculées depuis VMA/chronos, recalage hebdomadaire selon séances réalisées, sensations, score de forme, analyse post-course Strava : allure/FC vs prévu, dérive cardiaque, régularité des splits, verdict + conseil, prédicteur de chrono). Pour la natation : programmes façon Swimly/MySwimPro (séances générées selon CSS, temps dispo, taille de bassin, format club échauffement/éducatifs/corps de séance, export montre ; spécifique eau libre : sighting, drafting, départ groupé, sorties lac avec/sans combinaison ; lien avec le module 3D « Comprendre la séance »). Triathlon : questionnaire vélo + allures run/nat → plan tri autour de la course A."

## Contexte

L'app sait déjà générer un plan vélo (FTP), un plan triathlon (nat CSS + vélo + course autour de la course A) et un mode course à pied 10 km / semi / marathon. Le questionnaire d'accueil propose aujourd'hui « Sport de prédilection » : Vélo, Triathlon, Course à pied, mais la suite du questionnaire reste centrée sur le vélo. Cette fonctionnalité fait du sport privilégié l'aiguillage du questionnaire et transforme les plans course et natation en véritables coachs : un plan qui se recale chaque semaine et une analyse de chaque séance réalisée, comme le font les applis de coaching running et natation du marché.

## Clarifications

### Session 2026-12-06

- Q: Dans quel ordre livrer les nouveautés ? → A: V1 = questionnaire aiguillé + coach run (plan adaptatif et analyse de course) ; coach natation (User Stories 4 et 5) en V2.
- Q: Comment s'applique un recalage du plan run ? → A: Automatiquement, avec un message qui dit quoi et pourquoi, et un bouton « annuler » qui rétablit la semaine précédente.
- Q: Quelle hausse maximale du volume de course d'une semaine à l'autre ? → A: Selon le niveau : +10 % pour débutant/intermédiaire, +15 % pour confirmé/expert.
- Q: Qui écrit le verdict et le conseil après chaque course ? → A: Verdict calculé par des règles ; conseil rédigé par le coach IA de l'app, avec repli sur un conseil type si l'IA est indisponible.
- Q: Les séances run partent-elles sur la montre dès la V1 ? → A: Oui, export des séances run structurées (allures cibles) vers la montre comme pour le vélo, avec repli fichier.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Choisir son sport privilégié et avoir un questionnaire adapté (Priority: P1)

À l'inscription, après le profil, l'utilisateur choisit son sport privilégié parmi **Vélo**, **Triathlon**, **Trail / Running** et **Natation eau libre**. La suite du questionnaire ne pose que les questions utiles à ce sport :

- **Vélo** : parcours actuel (FTP connue ?, équipement, objectif FTP, courses).
- **Triathlon** : parcours vélo, puis allure course (chrono récent ou VMA) et allure natation (temps sur 400 m ou CSS), jours disponibles par sport, course A (distance, date).
- **Trail / Running** : VMA ou chrono récent (5 km, 10 km, semi ou marathon), volume hebdomadaire actuel, jours disponibles et durée de sortie longue possible, terrain (route ou trail), course visée (distance, date, D+ pour le trail).
- **Natation eau libre** : temps sur 400 m ou test CSS, nombre de séances en bassin et en eau libre possibles par semaine, taille du bassin, combinaison (oui/non), distance visée et date éventuelle.

Les étapes non pertinentes (ex. FTP, home trainer, capteur de puissance pour un coureur) ne sont pas affichées. L'estimation « 2 min » reste vraie quel que soit le sport.

**Why this priority**: c'est la porte d'entrée ; sans elle, un coureur ou un nageur tombe sur un questionnaire vélo et ne reçoit pas de plan adapté. Les collègues triathlètes et les membres du groupe WhatsApp ne sont pas tous cyclistes d'abord.

**Independent Test**: créer trois comptes, choisir respectivement Trail/Running, Natation eau libre et Triathlon, et vérifier que chacun ne voit que les questions de son sport et arrive sur un calendrier contenant le bon type de séances.

**Acceptance Scenarios**:

1. **Given** un nouvel utilisateur, **When** il choisit « Trail / Running », **Then** aucune question sur la FTP, le home trainer ou le capteur de puissance n'est posée, et le questionnaire demande VMA/chrono, volume, jours dispo, terrain et course visée.
2. **Given** un nouvel utilisateur, **When** il choisit « Natation eau libre », **Then** le questionnaire demande temps 400 m ou CSS, séances bassin/eau libre par semaine, taille du bassin, combinaison et distance visée.
3. **Given** un utilisateur qui choisit « Triathlon », **When** il termine le questionnaire, **Then** il obtient un plan tri (nat + vélo + course) construit autour de sa course A, avec des allures run et nat issues de ses réponses.
4. **Given** un utilisateur qui ne connaît ni sa VMA ni sa CSS, **When** il répond « je ne sais pas », **Then** l'app lui propose une estimation à partir de son niveau déclaré et programme un test (VMA ou CSS) dans les deux premières semaines.
5. **Given** un utilisateur existant, **When** il change son sport privilégié dans Profil, **Then** l'app lui pose uniquement les questions manquantes pour ce sport et propose de régénérer le plan (sans effacer l'historique).

---

### User Story 2 - Plan course à pied qui s'adapte (Priority: P1)

Le coureur reçoit un plan personnalisé pour sa course (5 km, 10 km, semi, marathon, ou trail court/long avec D+). Chaque séance indique ses allures cibles (ou fourchettes de FC), calculées depuis la VMA ou les chronos récents : footing, seuil, VO2max, allure spécifique, sortie longue, côtes, et pour le trail : marche-course en montée, descente technique, sortie longue avec D+. Chaque semaine (ou dès qu'un écart important apparaît), le plan se recale selon les séances réellement faites, les séances manquées, les sensations saisies et le score de forme : la semaine suivante peut être allégée, décalée ou durcie, avec une explication courte.

**Why this priority**: c'est le cœur de la demande (l'expérience « Runna / RunMotion ») et ce qui fait revenir le coureur chaque semaine.

**Independent Test**: créer un plan semi, simuler deux semaines avec une séance manquée et des sensations « très dur », vérifier que la semaine suivante est recalée (charge réduite ou séance clé déplacée) et qu'un message explique pourquoi.

**Acceptance Scenarios**:

1. **Given** une VMA de 16 km/h et un objectif 10 km dans 10 semaines, **When** le plan est généré, **Then** chaque séance affiche des allures cibles cohérentes avec cette VMA et le volume progresse sans hausse hebdomadaire brutale.
2. **Given** un trail de 30 km et 1 500 m D+, **When** le plan est généré, **Then** il contient des séances de côtes, de marche-course et des sorties longues avec dénivelé progressif.
3. **Given** une séance clé manquée, **When** la semaine se termine, **Then** le plan de la semaine suivante est recalé (séance reprogrammée ou remplacée) et l'utilisateur voit pourquoi.
4. **Given** des sensations « très dur » sur 2 séances consécutives ou un score de forme bas, **When** le recalage s'exécute, **Then** la charge de la semaine suivante est réduite et un message l'explique.
5. **Given** des séances systématiquement réussies plus vite que prévu, **When** le recalage s'exécute, **Then** les allures cibles sont relevées et le prédicteur de chrono mis à jour.
6. **Given** un utilisateur qui indique une indisponibilité (voyage, blessure légère), **When** il la saisit, **Then** les séances concernées sont déplacées ou retirées et le reste de la semaine ajusté.

---

### User Story 3 - Analyse de chaque course réalisée (Priority: P1)

Après chaque sortie course synchronisée (Strava, Intervals.icu, fichier ou saisie manuelle), l'app affiche une analyse : allure et FC réalisées comparées aux cibles de la séance, régularité des fractions ou des splits, dérive cardiaque sur les blocs longs, temps passé dans chaque zone, puis un **verdict** (réussie / trop rapide / trop lente / incomplète) et **un conseil** concret pour la suite. Le prédicteur de chrono de la course objectif est mis à jour.

**Why this priority**: l'analyse post-course est ce qui distingue un coach d'un simple calendrier ; elle réutilise l'évaluation de séance calibrée déjà voulue pour le vélo.

**Independent Test**: importer une sortie fractionnée connue (ex. 6 × 1 000 m) liée à une séance prévue et vérifier que l'analyse identifie chaque fraction, compare allure réelle et cible, et rend un verdict cohérent.

**Acceptance Scenarios**:

1. **Given** une séance 6 × 1 000 m à 4:00/km et une sortie où les fractions sont faites entre 3:45 et 3:50, **When** l'analyse s'affiche, **Then** le verdict est « trop rapide » avec un conseil de régularité.
2. **Given** une sortie longue où la FC dérive de plus de 5 % à allure constante, **When** l'analyse s'affiche, **Then** la dérive est signalée avec une piste (hydratation, chaleur, allure trop haute).
3. **Given** une sortie sans FC, **When** l'analyse s'affiche, **Then** elle se base sur l'allure seule et le dit.
4. **Given** une sortie non liée à une séance prévue, **When** elle arrive, **Then** l'app propose de la rattacher à la séance du jour ou de la classer comme sortie libre (analyse simplifiée).
5. **Given** une sortie trail, **When** l'analyse s'affiche, **Then** elle tient compte du dénivelé (allure ajustée à la pente ou effort FC) plutôt que de l'allure brute.

---

### User Story 4 - Programme natation, bassin et eau libre (Priority: P2, livraison V2)

Le nageur reçoit des séances générées selon sa CSS, le temps dont il dispose, la taille du bassin et la difficulté voulue. Chaque séance est écrite comme en club : échauffement, éducatifs, corps de séance, retour au calme, avec distances, allures au 100 m et récupérations. Pour l'eau libre, le plan intègre des séances spécifiques : sighting (lever la tête pour s'orienter), nage dans les pieds (drafting), départ groupé, virages de bouée, et des sorties en lac ou en mer avec ou sans combinaison. Chaque séance peut s'ouvrir dans le module 3D « Comprendre la séance » et être envoyée vers la montre.

**Why this priority**: indispensable pour les profils « Natation eau libre » et triathlon, mais livré en V2 après le coach run. En V1, un utilisateur « Natation eau libre » passe le questionnaire et reçoit les séances natation déjà existantes (plan CSS), sans adaptation spécifique eau libre.

**Independent Test**: avec une CSS de 1:45/100 m, 45 min disponibles et un bassin de 25 m, générer une séance et vérifier sa structure (4 parties), sa durée totale (± 10 %) et des allures cohérentes avec la CSS.

**Acceptance Scenarios**:

1. **Given** CSS 1:45/100 m, 45 min, bassin 25 m, **When** une séance est générée, **Then** elle comporte échauffement, éducatifs, corps de séance et retour au calme, avec distances multiples de 25 m et durée estimée entre 40 et 50 min.
2. **Given** un objectif eau libre de 3 km, **When** le plan est généré, **Then** il contient au moins une séance par semaine avec du sighting ou du départ groupé et, quand l'utilisateur a déclaré l'accès à un plan d'eau, des sorties en eau libre.
3. **Given** un nageur sans combinaison, **When** une sortie eau libre est proposée, **Then** l'app adapte la durée et rappelle les règles de sécurité de base (ne pas nager seul, eau froide).
4. **Given** une séance natation du plan, **When** l'utilisateur touche « Comprendre la séance », **Then** le module 3D s'ouvre sur cette séance.
5. **Given** une séance natation, **When** l'utilisateur l'exporte, **Then** elle est lisible par sa montre ou, à défaut, imprimable / affichable en format bord de bassin.

---

### User Story 5 - Analyse des séances de natation (Priority: P3, livraison V2)

Après une séance de natation synchronisée, l'app compare les allures au 100 m réalisées aux cibles, indique la régularité des répétitions et la distance totale par rapport au prévu, rend un verdict et un conseil, et met à jour la CSS estimée quand les données le permettent. En eau libre, elle affiche la distance réelle et l'allure moyenne, et signale une trace très sinueuse (piste : travailler le sighting).

**Why this priority**: utile mais les données natation des montres sont souvent moins complètes ; on livre d'abord le plan.

**Independent Test**: importer une séance bassin 10 × 100 m liée à une séance prévue et vérifier que les répétitions sont reconnues et comparées à la cible.

**Acceptance Scenarios**:

1. **Given** une séance 10 × 100 m à allure CSS, **When** l'analyse s'affiche, **Then** chaque répétition est comparée à la cible et un verdict de régularité est donné.
2. **Given** une sortie eau libre avec une distance GPS 15 % supérieure à la distance prévue du parcours, **When** l'analyse s'affiche, **Then** l'app suggère de travailler le sighting.

---

### Edge Cases

- Utilisateur qui change de sport privilégié en cours de plan : l'historique reste, le plan futur est régénéré après confirmation.
- Course objectif trop proche (moins que la durée minimale de préparation) : l'app propose un plan raccourci et le dit clairement, sans promettre de chrono.
- Chrono déclaré incohérent avec la VMA (ex. 10 km en 30 min avec VMA 12) : l'app signale l'incohérence et demande laquelle croire.
- Sortie course sans GPS (tapis) : analyse sur durée, allure déclarée et FC.
- Séance natation dans un bassin de taille différente de celle du profil : les distances sont lues depuis la séance réalisée, sans fausse alerte.
- Aucune donnée de synchro disponible (pas de Strava ni Intervals.icu) : saisie manuelle de la séance (durée, distance, sensations) toujours possible, analyse simplifiée.
- Blessure ou douleur déclarée dans les sensations : le recalage n'augmente jamais la charge et conseille de consulter si la douleur persiste.
- Triathlète déjà doté d'un plan FTP : le plan FTP reste fondu dans le plan tri, sans doublon de séances vélo.

## Requirements *(mandatory)*

### Functional Requirements

**Questionnaire et sport privilégié**

- **FR-001**: Le questionnaire d'accueil MUST proposer le choix du sport privilégié parmi Vélo, Triathlon, Trail / Running et Natation eau libre, juste après le profil.
- **FR-002**: Le questionnaire MUST n'afficher que les étapes pertinentes pour le sport choisi (cf. User Story 1) et conserver une durée annoncée d'environ 2 minutes.
- **FR-003**: Le questionnaire MUST accepter « je ne sais pas » pour la VMA, la CSS ou la FTP, estimer une valeur de départ depuis le niveau déclaré et programmer un test dans les 2 premières semaines.
- **FR-004**: Les utilisateurs MUST pouvoir changer leur sport privilégié dans Profil ; l'app pose alors uniquement les questions manquantes et propose de régénérer le plan sans perte d'historique.
- **FR-005**: La présentation des fonctionnalités en fin de questionnaire MUST mettre en avant les fonctionnalités du sport choisi (ex. analyse de course pour un coureur, « Comprendre la séance » pour un nageur).

**Coach course à pied**

- **FR-006**: Le système MUST générer un plan course pour 5 km, 10 km, semi-marathon, marathon et trail (distance + D+), en fonction du niveau, du volume actuel, des jours disponibles et de la date de course.
- **FR-007**: Chaque séance course MUST afficher ses cibles d'intensité (allure et/ou FC) calculées depuis la VMA ou le meilleur chrono récent, selon des méthodes reconnues.
- **FR-008**: Les plans trail MUST inclure des séances spécifiques (côtes, marche-course, descente, sorties longues avec dénivelé progressif).
- **FR-009**: Le système MUST recaler le plan automatiquement au moins une fois par semaine en tenant compte des séances réalisées, manquées, des sensations saisies et du score de forme, MUST expliquer chaque recalage en une ou deux phrases et MUST proposer un bouton « annuler » qui rétablit la version précédente de la semaine.
- **FR-010**: Le recalage MUST limiter la hausse du volume de course d'une semaine à l'autre à +10 % (niveau débutant ou intermédiaire) ou +15 % (niveau confirmé ou expert), et ne jamais augmenter la charge quand une douleur est déclarée.
- **FR-011**: Les utilisateurs MUST pouvoir déclarer une indisponibilité (dates) ; le plan déplace ou retire les séances concernées.
- **FR-012a**: Chaque séance run structurée MUST pouvoir être exportée vers la montre avec ses allures cibles, par le même canal que les séances vélo, avec repli par fichier téléchargeable.
- **FR-012**: Le système MUST maintenir un prédicteur de chrono pour la course objectif, mis à jour après chaque test et chaque recalage, et afficher l'écart avec l'objectif sans l'enjoliver.

**Analyse de course**

- **FR-013**: Pour chaque sortie course reçue (Strava, Intervals.icu, fichier ou saisie manuelle), le système MUST la rattacher automatiquement à la séance prévue du même jour quand elle correspond, ou proposer de la rattacher / classer en sortie libre.
- **FR-014**: L'analyse MUST comparer allure et FC réalisées aux cibles, par fraction pour les séances fractionnées, et signaler la régularité des splits.
- **FR-015**: L'analyse MUST détecter une dérive cardiaque significative sur les blocs longs à allure stable et la signaler.
- **FR-016**: L'analyse MUST produire un verdict (réussie / trop rapide / trop lente / incomplète) calculé par des règles déterministes, en réutilisant le principe d'évaluation de séance calibrée de l'app, et au moins un conseil concret rédigé par le coach IA de l'app à partir de ce verdict et des indicateurs ; si l'IA est indisponible, un conseil type correspondant au verdict s'affiche.
- **FR-017**: Pour le trail, l'analyse MUST tenir compte du dénivelé (allure ajustée à la pente ou effort FC) plutôt que de l'allure brute.
- **FR-018**: Sans FC ou sans GPS, l'analyse MUST fonctionner en mode dégradé et indiquer les données manquantes.

**Coach natation (V2)**

- **FR-019**: Le système MUST générer des séances natation selon la CSS, le temps disponible, la taille du bassin et la difficulté, structurées en échauffement / éducatifs / corps de séance / retour au calme.
- **FR-020**: Les distances MUST être compatibles avec la taille du bassin et la durée estimée MUST être à ± 10 % du temps disponible.
- **FR-021**: Pour un objectif eau libre, le plan MUST inclure des séances de sighting, drafting, départ groupé et, si l'utilisateur a accès à un plan d'eau, des sorties en eau libre avec ou sans combinaison.
- **FR-022**: Les sorties eau libre MUST afficher des consignes de sécurité de base.
- **FR-023**: Chaque séance natation MUST pouvoir s'ouvrir dans le module « Comprendre la séance » et être exportée vers la montre, avec un repli en affichage bord de bassin.
- **FR-024**: Le système SHOULD analyser les séances natation reçues (allure au 100 m vs cible, régularité, distance) et mettre à jour la CSS estimée quand c'est possible.

**Triathlon**

- **FR-025**: Pour le sport « Triathlon », le système MUST construire un plan unique nat + vélo + course autour de la course A, intégrant le plan FTP sans doublon, et appliquer les mêmes recalages et analyses par sport.

### Key Entities

- **Profil sportif** : sport privilégié, niveau déclaré, VMA, chronos récents, CSS, FTP, volume hebdomadaire par sport, jours disponibles, accès bassin / eau libre, taille de bassin, combinaison, terrain préféré.
- **Course objectif** : sport, distance, D+ (trail), date, objectif de chrono éventuel, chrono prédit.
- **Plan** : suite de séances datées par sport, phase (base, développement, spécifique, affûtage), historique des recalages avec leur motif.
- **Séance prévue** : sport, type, structure (blocs, répétitions, distances), cibles d'intensité, durée estimée.
- **Séance réalisée** : source (synchro, fichier, saisie), données (allure, FC, distance, D+, splits), sensations, séance prévue rattachée.
- **Analyse** : comparaison réalisé vs prévu, indicateurs (régularité, dérive), verdict, conseil, mise à jour éventuelle de VMA/CSS/prédiction.
- **Indisponibilité** : période et motif, utilisée par le recalage.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Un nouvel utilisateur termine le questionnaire de son sport en moins de 3 minutes, et aucun coureur ou nageur ne voit de question spécifique au vélo.
- **SC-002**: 100 % des plans générés pour une course objectif proposent au moins une séance clé par semaine avec des cibles d'intensité chiffrées.
- **SC-003**: L'analyse d'une sortie course s'affiche dans la minute qui suit son arrivée dans l'app, avec un verdict et au moins un conseil.
- **SC-004**: Après une semaine avec séance clé manquée ou sensations « très dur », la semaine suivante est recalée et expliquée dans 100 % des cas.
- **SC-005**: Les séances natation générées respectent la durée disponible à ± 10 % et la taille du bassin dans 100 % des cas.
- **SC-006**: Au moins 70 % des testeurs coureurs/triathlètes du groupe jugent le plan et l'analyse « au niveau ou mieux » que l'appli de coaching qu'ils utilisaient, après 4 semaines.
- **SC-007**: La hausse de volume hebdomadaire proposée par le recalage ne dépasse jamais +10 % (débutant/intermédiaire) ou +15 % (confirmé/expert), et n'est jamais positive quand une douleur est déclarée.
- **SC-008**: 100 % des recalages affichent leur motif et peuvent être annulés en une action.

## Assumptions

- Les plans existants (tri CSS, run 10 km/semi/marathon, prédicteur de chrono) sont la base à étendre, pas à remplacer.
- Les références d'applis (Runna, Kiprun Pacer, RunMotion Coach, Swimly, MySwimPro) servent d'inspiration pour l'expérience ; aucune donnée ni contenu n'en est repris.
- Les allures sont calculées par des méthodes reconnues (zones issues de la VMA ou de tables de type Daniels pour la course, CSS pour la natation), conformément au principe « Science honnête ».
- Les données de séances réalisées arrivent par les canaux déjà prévus (Strava, Intervals.icu, fichier, saisie manuelle) ; aucune nouvelle source n'est requise pour la première version.
- L'export montre réutilise les canaux existants ; si une montre ne lit pas un type de séance (ex. natation), l'affichage bord de bassin sert de repli.
- La constitution (principe I « Entraînement d'abord ») est appliquée à chaque sport : une fonctionnalité doit aider à planifier, exécuter ou mesurer une séance. Un amendement mineur de la constitution sera proposé au plan pour élargir l'objectif au-delà de la seule FTP vélo.
- Interface en français, mobile d'abord.
- Hors périmètre V1 : coach natation adaptatif et analyse natation (User Stories 4 et 5, V2).
