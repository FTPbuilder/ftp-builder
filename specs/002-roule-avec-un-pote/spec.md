# Feature Specification: Roule avec un pote (phase 1)

**Feature Branch**: `002-roule-avec-un-pote`

**Created**: 2026-12-04

**Status**: Draft

**Input**: User description: "« Roule avec un pote » — Phase 1. Depuis une séance (prévue ou free ride), l'utilisateur choisit un ami (amitié acceptée) et lui envoie une invitation : soit « la séance prévue » (l'ami reçoit la même séance structurée, adaptée à sa FTP), soit « free ride ». Notification dans l'app uniquement (badge + fenêtre d'invitation à l'ouverture, pas de push). L'ami peut : accepter la séance proposée, accepter mais rouler en free, ou refuser. Une fois les deux sorties terminées et synchronisées, un « vélodrome » 3D rejoue les deux sorties côte à côte de façon réaliste : vitesse calculée depuis la puissance (modèle physique : poids, CdA, piste plate), les deux vélos 3D de l'app tournent ensemble, avec écart en mètres, watts et FC de chacun, contrôles lecture/pause/accéléré. Seules les données nécessaires au rejeu (série de puissance/FC/temps de la sortie liée) sont partagées avec l'ami, uniquement pour une invitation acceptée. Phase 2 (hors périmètre, à prévoir dans l'architecture) : ride en direct pendant la séance, sur ordinateur via Chrome + Web Bluetooth (Tacx Flux 2), les deux vélos bougeant en temps réel. Langue : français, mobile d'abord."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Inviter un ami à rouler (Priority: P1)

Depuis une séance de son calendrier (séance prévue ou journée libre), le cycliste touche « Roule avec un pote », choisit un de ses amis et le type d'invitation : **la séance prévue** (l'ami reçoit la même séance structurée, avec des watts calculés sur sa propre FTP) ou **free ride** (chacun roule comme il veut). L'ami voit, à sa prochaine ouverture de l'app, un badge et une fenêtre d'invitation : « Arnaud t'invite à rouler avec lui le jeudi 10/12 — Sweet spot 3×12 ». Il peut **accepter la séance** (elle s'ajoute à son calendrier ce jour-là), **rouler ensemble en free** (rien ne change dans son plan, la sortie sera simplement associée) ou **refuser**. L'inviteur voit la réponse.

**Why this priority**: sans invitation acceptée, il n'y a rien à rejouer ; c'est aussi la partie sociale qui donne envie de rouler à deux.

**Independent Test**: avec deux comptes amis, envoyer une invitation « séance prévue », l'accepter sur l'autre compte, et vérifier que la séance apparaît dans le calendrier de l'ami à la bonne date avec ses propres watts, et que l'inviteur voit « acceptée ».

**Acceptance Scenarios**:

1. **Given** deux comptes amis, **When** A invite B sur sa séance « Sweet spot 3×12 » du 10/12, **Then** B voit à l'ouverture de l'app un badge et une fenêtre d'invitation avec le nom de A, la date et le nom de la séance.
2. **Given** une invitation « séance prévue », **When** B choisit « Accepter la séance », **Then** la séance est ajoutée au calendrier de B le 10/12, avec des cibles en watts calculées sur la FTP de B, et A voit l'invitation « acceptée ».
3. **Given** une invitation « séance prévue », **When** B choisit « On roule ensemble, mais en free », **Then** le calendrier de B n'est pas modifié et l'invitation est marquée « acceptée en free ».
4. **Given** une invitation, **When** B la refuse, **Then** A voit « refusée » et aucun rejeu ne sera proposé.
5. **Given** un utilisateur sans ami accepté, **When** il touche « Roule avec un pote », **Then** l'app lui explique qu'il doit d'abord ajouter un ami et l'y emmène.

---

### User Story 2 - Rejouer la sortie commune sur le vélodrome (Priority: P1)

Une fois que les deux cyclistes ont roulé ce jour-là et que leurs sorties sont arrivées dans l'app, chacun peut ouvrir « Voir notre sortie » : un vélodrome en 3D où les deux vélos tournent ensemble. La vitesse de chacun découle de sa puissance seconde par seconde et de son poids, comme sur une vraie piste plate, si bien que celui qui pousse le plus de watts par rapport à son poids prend de l'avance. On voit en permanence l'écart en mètres, les watts et la FC de chacun, et on peut mettre en pause, accélérer (×1, ×10, ×30, ×60) et se déplacer dans la sortie.

**Why this priority**: c'est l'effet « waouh » qui donne son sens à la fonctionnalité.

**Independent Test**: avec deux sorties connues (puissance et FC seconde par seconde) liées à une invitation acceptée, ouvrir le rejeu et vérifier que les deux vélos avancent, que l'écart affiché correspond aux distances calculées et que les commandes de lecture fonctionnent.

**Acceptance Scenarios**:

1. **Given** une invitation acceptée et les deux sorties synchronisées, **When** A ouvre « Voir notre sortie », **Then** le vélodrome montre les deux vélos, chacun avec son nom, et la lecture démarre au début des deux sorties.
2. **Given** le rejeu en cours, **When** A passe en ×30, **Then** les vélos tournent 30 fois plus vite et les compteurs (temps, écart, watts, FC) suivent.
3. **Given** deux cyclistes à puissances différentes, **When** le rejeu avance, **Then** l'écart en mètres augmente en faveur de celui qui va le plus vite et correspond à la différence des distances calculées.
4. **Given** une seule des deux sorties arrivée, **When** A regarde l'invitation, **Then** l'app indique « En attente de la sortie de B » au lieu d'ouvrir le rejeu.
5. **Given** une sortie sans données de puissance mais avec la vitesse, **When** le rejeu s'ouvre, **Then** ce cycliste avance selon sa vitesse enregistrée, et un repère indique que ses watts ne sont pas mesurés.

---

### User Story 3 - Suivre ses invitations (Priority: P2)

Le cycliste retrouve ses invitations envoyées et reçues (en attente, acceptées, refusées, expirées), peut annuler une invitation qu'il a envoyée tant qu'elle n'est pas acceptée, et retrouve les rejeux de ses sorties communes passées.

**Why this priority**: confort et maîtrise, mais la fonctionnalité marche sans.

**Independent Test**: envoyer puis annuler une invitation ; vérifier qu'elle disparaît chez l'ami et passe « annulée » chez l'inviteur.

**Acceptance Scenarios**:

1. **Given** une invitation en attente, **When** A l'annule, **Then** B ne la voit plus et A la voit « annulée ».
2. **Given** une invitation dont la date est passée depuis plus de 7 jours sans réponse, **When** B ouvre l'app, **Then** l'invitation n'est plus proposée et apparaît « expirée ».
3. **Given** plusieurs sorties communes passées, **When** A ouvre la liste, **Then** il peut rouvrir chaque rejeu.

---

### Edge Cases

- L'ami a déjà une séance prévue ce jour-là et accepte la séance proposée : la séance proposée remplace la sienne pour ce jour, après confirmation, et sa séance d'origine est déplacée comme le fait déjà l'app lors d'un report.
- Plusieurs sorties le même jour pour un des deux cyclistes : l'app associe par défaut la sortie vélo la plus proche de l'autre (en heure de départ) et permet d'en choisir une autre.
- Durées très différentes (1 h contre 3 h) : le rejeu continue tant qu'il reste une sortie ; le vélo arrivé au bout s'arrête au bord de la piste avec son temps final.
- Trous dans les données (capteur coupé) : le vélo concerné roue libre puis ralentit de façon réaliste, sans saut.
- Amitié retirée après l'invitation : l'invitation et le rejeu deviennent inaccessibles pour les deux.
- Les deux cyclistes n'ont pas roulé à la même heure : le rejeu aligne quand même les deux départs (sortie « ensemble à distance »).
- Invitation envoyée à soi-même ou en double pour le même jour et le même ami : impossible.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Le cycliste DOIT pouvoir lancer « Roule avec un pote » depuis une séance prévue ou depuis un jour sans séance (free ride), pour aujourd'hui ou une date future.
- **FR-002**: Le cycliste DOIT pouvoir choisir le destinataire uniquement parmi ses amis acceptés.
- **FR-003**: Le cycliste DOIT pouvoir choisir le type d'invitation : « séance prévue » (seulement s'il y a une séance ce jour-là) ou « free ride ».
- **FR-004**: Le destinataire DOIT voir, à l'ouverture de l'app, un badge et une fenêtre listant ses invitations en attente (nom de l'inviteur, date, type, nom et durée de la séance).
- **FR-005**: Le destinataire DOIT pouvoir accepter la séance proposée, accepter en free ride ou refuser. Une invitation « free ride » ne propose que « accepter » ou « refuser ».
- **FR-006**: En cas d'acceptation de la séance proposée, l'app DOIT l'ajouter au calendrier du destinataire à la date de l'invitation, avec des cibles calculées sur sa propre FTP, et lui demander confirmation si une séance est déjà prévue ce jour-là.
- **FR-007**: L'inviteur DOIT voir l'état de chaque invitation envoyée : en attente, acceptée (séance), acceptée (free), refusée, annulée, expirée.
- **FR-008**: L'inviteur DOIT pouvoir annuler une invitation tant qu'elle n'est pas acceptée.
- **FR-009**: Une invitation sans réponse DOIT expirer 7 jours après sa date.
- **FR-010**: Pour une invitation acceptée, l'app DOIT associer automatiquement à l'invitation la sortie vélo de chaque cycliste à la date prévue, et permettre de corriger cette association.
- **FR-011**: Seules les données nécessaires au rejeu d'une sortie associée (temps écoulé, puissance, FC, vitesse si présente, durée, distance, poids du cycliste) DOIVENT être partagées avec l'autre cycliste, et uniquement pour une invitation acceptée et tant que l'amitié existe. Aucune autre donnée (plan, santé, sommeil, autres sorties) n'est partagée.
- **FR-012**: Le rejeu DOIT être proposé dès que les deux sorties sont associées ; avant cela, l'app DOIT afficher qui reste à attendre.
- **FR-013**: Le vélodrome DOIT montrer deux vélos sur une piste de vélodrome, chacun identifié par le prénom ou pseudo du cycliste, avançant selon une vitesse réaliste calculée à partir de la puissance et du poids de chacun sur piste plate ; à défaut de puissance, selon la vitesse enregistrée.
- **FR-014**: Le rejeu DOIT afficher en continu le temps écoulé, l'écart en mètres entre les deux, et pour chacun les watts et la FC du moment.
- **FR-015**: Le rejeu DOIT offrir lecture, pause, les vitesses ×1, ×10, ×30, ×60 et un déplacement dans la sortie.
- **FR-016**: Le rejeu DOIT rester fluide sur un téléphone récent et proposer une vue simplifiée si l'appareil ne peut pas afficher la 3D.
- **FR-017**: Les deux cyclistes DOIVENT retrouver la liste de leurs sorties communes passées et pouvoir rouvrir chaque rejeu.
- **FR-018**: L'organisation des invitations et du rejeu DOIT permettre d'ajouter plus tard un mode « en direct » (phase 2) où les deux vélos sont alimentés en temps réel, sans refaire l'invitation ni le vélodrome.
- **FR-019**: Toute l'interface est en français et pensée pour le téléphone.

### Key Entities

- **Invitation à rouler**: un inviteur, un destinataire (ami accepté), une date, un type (séance prévue ou free ride), la séance proposée le cas échéant, un état (en attente, acceptée séance, acceptée free, refusée, annulée, expirée), la réponse et sa date.
- **Sortie associée**: pour chaque participant d'une invitation acceptée, la sortie vélo retenue pour le rejeu.
- **Trace de rejeu**: les données minimales d'une sortie associée, partagées avec l'autre participant (temps, puissance, FC, vitesse, poids, durée, distance).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Envoyer une invitation prend moins de 20 secondes et 4 touches au plus depuis la séance.
- **SC-002**: Le destinataire voit l'invitation à sa première ouverture de l'app qui suit l'envoi, dans 100 % des cas où il est connecté.
- **SC-003**: Le rejeu s'ouvre en moins de 3 secondes après le toucher, pour une sortie de 2 heures.
- **SC-004**: L'écart final affiché entre les deux cyclistes diffère de moins de 2 % de la différence des distances calculées pour chacun.
- **SC-005**: Le rejeu reste fluide (aucune saccade visible) en ×1 comme en ×60 sur un iPhone récent.
- **SC-006**: Aucune donnée d'une sortie n'est lisible par un autre utilisateur que le participant d'une invitation acceptée (vérifié par un test d'isolement).

## Assumptions

- Le système d'amis existant (ajout, acceptation) est réutilisé ; la fonctionnalité ne crée pas de nouvelle façon de se faire des amis.
- Les sorties arrivent dans l'app par les synchronisations existantes (Intervals.icu, Strava, fichier) ; le rejeu utilise les séries seconde par seconde déjà conservées pour l'affichage des séances.
- Le modèle de vitesse sur piste utilise des valeurs standard (position de route, roulement sur piste) et le poids déclaré dans le profil ; c'est un rendu réaliste, pas une mesure.
- Les deux cyclistes n'ont pas besoin de rouler à la même heure : le rejeu aligne les départs.
- Pas de notification push en phase 1 : seulement badge et fenêtre dans l'app.
- Phase 2 (ride en direct, home trainer piloté par ordinateur dans Chrome) est hors périmètre ; seule la compatibilité de l'organisation est exigée (FR-018).
- Une invitation concerne exactement deux cyclistes ; les sorties de groupe sont hors périmètre.
