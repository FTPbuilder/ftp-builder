# Data model — Roule avec un pote (phase 1)

## `public.ride_invites` (Supabase)

| Champ | Type | Règles |
|---|---|---|
| `id` | uuid PK | `gen_random_uuid()` |
| `from_user` | uuid → auth.users | inviteur, `= auth.uid()` à la création |
| `to_user` | uuid → auth.users | ami accepté de `from_user`, ≠ `from_user` |
| `ride_date` | date | ≥ aujourd'hui − 1 à la création |
| `kind` | text | `workout` \| `free` |
| `workout_id` | text null | obligatoire si `kind = 'workout'`, sinon null |
| `workout_name` | text null | ≤ 80 car. |
| `duration_s` | int null | 0 < x < 36 000 |
| `mode` | text | `replay` (phase 1) \| `live` (phase 2), défaut `replay` |
| `status` | text | `pending` \| `accepted_workout` \| `accepted_free` \| `declined` \| `cancelled` |
| `created_at`, `responded_at` | timestamptz | |

- Unicité : une seule invitation active (`pending`, `accepted_*`) par paire et par date.
- « Expirée » = `pending` et `ride_date < current_date − 7` (calculé, R2).

**Transitions**

```
pending ──(B: séance)──▶ accepted_workout
pending ──(B: free)────▶ accepted_free     (seule acceptation possible si kind = free)
pending ──(B)──────────▶ declined
pending ──(A)──────────▶ cancelled
pending ──(date + 7 j)─▶ expirée (calculé, plus de transition possible)
```

**Accès (RLS)** : lecture par `from_user` ou `to_user` ; aucune écriture directe — uniquement par les RPC (contracts/rpc.md).

## `public.ride_tracks` (Supabase)

| Champ | Type | Règles |
|---|---|---|
| `invite_id` | uuid → ride_invites (cascade) | invitation acceptée |
| `user_id` | uuid → auth.users | participant, `= auth.uid()` en écriture |
| `start_ts` | bigint | départ (epoch s) de la sortie associée |
| `sample_secs` | int | durée couverte par les échantillons |
| `duration_s`, `distance_km` | numeric | |
| `weight_kg` | numeric | 30–200, poids du profil au moment du partage |
| `pw`, `hr`, `spd` | jsonb null | tableaux de nombres, ≤ 400 valeurs chacun ; au moins `pw` ou `spd` |
| `bike` | jsonb null | `{ model, look }` du vélo principal du Garage (maquette 3D), < 2 Ko |
| `updated_at` | timestamptz | |

- PK (`invite_id`, `user_id`).
- Lecture : soi-même, ou l'autre participant si l'invitation est `accepted_*` et que l'amitié est toujours acceptée. Écriture / suppression : soi-même seulement, invitation acceptée et soi participant.

## État local `S` (user_state)

- `S.plan[]` : une séance ajoutée par acceptation porte `rideInvite: <id>` (permet de la retirer si l'inviteur annule avant le jour J et de l'afficher « avec Thomas » dans le calendrier).
- `S.rideLinks` : `{ [inviteId]: { activityId, manual: bool, pub } }` — sortie associée (auto ou manuelle) et signature de la dernière trace publiée.
- Aucun cache des traces de l'ami dans `S` (elles restent lisibles seulement tant que l'amitié existe).

## Source de rejeu (en mémoire, module vélodrome)

`{ name, look, weightKg, duration, hasPower, at(t) → { pw, hr, spd } }` — construite depuis une ligne `ride_tracks` (phase 1) ; en phase 2, alimentée en direct.
