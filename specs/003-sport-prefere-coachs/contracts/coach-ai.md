# Contrat — fonction `coach-ai`, action `run-advice`

Requête (`Cloud.sb.functions.invoke('coach-ai', { body })`) :

```json
{
  "action": "run-advice",
  "session": { "name": "6 × 1000 m", "type": "VO2max", "planned_min": 55 },
  "verdict": "fast",
  "blocks": [{ "label": "1000 m", "target": "4'00/km", "got": "3'47/km", "ratio": 0.946 }],
  "cv": 0.021,
  "drift": null,
  "missing": [],
  "level": "conf",
  "race": { "dist": "10 km", "weeks_left": 6 }
}
```

- Aucune donnée identifiante (pas de nom, date exacte, position GPS).
- Taille ≤ 1 Ko ; au plus 12 blocs.

Réponse :

```json
{ "ok": true, "advice": "Fractions trop rapides de 13 s/km : …" }
```

- `advice` : français, tutoiement, ≤ 280 caractères, un conseil actionnable, sans promesse de résultat.
- Erreur, accès fermé ou délai > 8 s → `{ "ok": false }` ; l'app affiche le conseil type du verdict.
- Accès : mêmes règles que `recomp` (admin, ou tous si `AI_OPEN`).
