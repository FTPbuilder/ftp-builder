# Contrat — fonctions Supabase (RPC)

Toutes en `security definer`, `search_path = ''`, exécutables par `authenticated` seulement. Les erreurs sont levées en français (affichées telles quelles).

## `ride_invite_create(p_to uuid, p_date date, p_kind text, p_workout_id text, p_workout_name text, p_duration_s int) → uuid`

- Refus : non connecté ; `p_to` = soi ; `p_to` pas ami accepté (« Vous n'êtes pas amis ») ; `p_date` < aujourd'hui − 1 ; `p_kind = 'workout'` sans `p_workout_id` ; invitation active déjà existante pour la paire et la date (« Invitation déjà envoyée pour ce jour »).
- Effet : insère `status = 'pending'`, `mode = 'replay'`. Retourne l'id.

## `ride_invite_respond(p_id uuid, p_answer text) → text`

- `p_answer` ∈ `workout` | `free` | `decline`.
- Refus : pas destinataire ; statut ≠ `pending` ; expirée ; `workout` sur une invitation `free` ; plus amis.
- Effet : `accepted_workout` | `accepted_free` | `declined`, `responded_at = now()`. Retourne le nouveau statut.

## `ride_invite_cancel(p_id uuid) → void`

- Refus : pas inviteur ; statut ≠ `pending`.
- Effet : `cancelled`.

## Accès direct aux tables (PostgREST)

| Table | select | insert | update | delete |
|---|---|---|---|---|
| `ride_invites` | participant | — (RPC) | — (RPC) | — |
| `ride_tracks` | soi ; l'autre participant si acceptée et amis | soi, invitation acceptée | soi (colonnes de données) | soi |
