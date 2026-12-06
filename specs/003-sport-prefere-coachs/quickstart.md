# Quickstart — valider le sport privilégié et le coach run (V1)

## Prérequis

- Dépôt cloné, Node 20+, Playwright (comme pour `tests/run-all.mjs`).
- Pour l'IA : compte admin connecté (sinon on valide le conseil type).

## Tests automatiques

```bash
node tests/check-syntax.mjs
node tests/run-all.mjs            # inclut les nouveaux tests ci-dessous
```

| Test | Vérifie |
|---|---|
| `tests/onboarding-sport.mjs` | 4 parcours du questionnaire ; aucune question vélo pour run/swim ; plan créé du bon type ; changement de sport dans Profil |
| `tests/run-plan.mjs` (étendu) | 5 km et trail ; allures cohérentes avec VMA 16 km/h ; séances trail présentes ; test VMA programmé si « je ne sais pas » |
| `tests/run-adapt.mjs` | séance clé manquée → reprogrammée ; 2 RPE ≥ 9 → −10 % ; douleur → aucune hausse ; plafond 10 %/15 % ; « Annuler » restaure |
| `tests/run-eval.mjs` | fixture 6 × 1000 m trop rapide → `fast` ; sortie longue avec dérive 7 % → dérive signalée ; sans FC → `missing:['hr']` ; trail avec altitude → correction pente ; conseil type si IA indisponible |
| `tests/intervals.mjs` (étendu) | séances run poussées en `Run` avec cibles `% Pace`, trail en `HR` |

## Scénario manuel (iPhone, ~10 min)

1. Créer un compte de test, choisir « Trail / Running », VMA 15, 25 km/semaine, trail 30 km 1 500 m D+ dans 14 semaines. → Questionnaire < 3 min, aucun écran vélo, calendrier avec côtes et sorties longues D+.
2. Ouvrir une séance de fractionné → allures cibles affichées, « Envoyer sur ma montre » fonctionne (Intervals.icu ou `.fit`).
3. Importer la fixture `tests/fixtures/run-6x1000-fast.json` → analyse : verdict « Trop rapide », tableau des fractions, conseil.
4. Saisir RPE 9 sur deux séances, avancer l'horloge au lundi (`?now=` de test) → bandeau « Semaine recalée », « Annuler » restaure.
5. Profil › Sport privilégié → Vélo → seules les questions vélo manquantes sont posées, plan vélo généré, historique run conservé.

## Critères de sortie

SC-001 à SC-005, SC-007 et SC-008 vérifiés par les tests ci-dessus ; SC-006 mesuré auprès des testeurs après 4 semaines.
