-- Roule avec un pote (spec 002, phase 1) : invitations entre amis et traces minimales pour rejouer une sortie à deux.
-- Principe : on ne partage que la trace de la sortie liée à une invitation acceptée (puissance, FC, vitesse, poids, vélo),
-- et seulement avec l'autre participant, tant que l'amitié existe. Les invitations ne s'écrivent que par les fonctions RPC.

create table public.ride_invites (
  id uuid primary key default gen_random_uuid(),
  from_user uuid not null references auth.users on delete cascade,
  to_user uuid not null references auth.users on delete cascade,
  ride_date date not null,
  kind text not null check (kind in ('workout', 'free')),
  workout_id text check (workout_id is null or char_length(workout_id) between 1 and 40),
  workout_name text check (workout_name is null or char_length(workout_name) <= 80),
  duration_s int check (duration_s is null or (duration_s > 0 and duration_s < 36000)),
  mode text not null default 'replay' check (mode in ('replay', 'live')), -- 'live' : phase 2 (ride en direct)
  status text not null default 'pending' check (status in ('pending', 'accepted_workout', 'accepted_free', 'declined', 'cancelled')),
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  check (from_user <> to_user),
  check ((kind = 'workout') = (workout_id is not null))
);
-- une seule invitation active par paire d'amis et par jour
create unique index ride_invites_active on public.ride_invites (least(from_user, to_user), greatest(from_user, to_user), ride_date)
  where status in ('pending', 'accepted_workout', 'accepted_free');
create index ride_invites_from on public.ride_invites (from_user);
create index ride_invites_to on public.ride_invites (to_user);

create table public.ride_tracks (
  invite_id uuid not null references public.ride_invites on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  start_ts bigint not null,
  sample_secs int not null check (sample_secs > 0 and sample_secs < 86400),
  duration_s numeric not null check (duration_s > 0 and duration_s < 86400),
  distance_km numeric check (distance_km is null or (distance_km >= 0 and distance_km < 1000)),
  weight_kg numeric not null check (weight_kg between 30 and 200),
  pw jsonb check (pw is null or (jsonb_typeof(pw) = 'array' and jsonb_array_length(pw) <= 400)),
  hr jsonb check (hr is null or (jsonb_typeof(hr) = 'array' and jsonb_array_length(hr) <= 400)),
  spd jsonb check (spd is null or (jsonb_typeof(spd) = 'array' and jsonb_array_length(spd) <= 400)),
  bike jsonb check (bike is null or (jsonb_typeof(bike) = 'object' and pg_column_size(bike) < 2000)), -- maquette 3D : { model, look }
  updated_at timestamptz not null default now(),
  primary key (invite_id, user_id),
  check (pw is not null or spd is not null)
);
create index ride_tracks_user on public.ride_tracks (user_id);

-- ---------- fonctions d'aide (schéma private, appelées par les règles) ----------
-- écrire sa trace : invitation acceptée dont on est participant
create or replace function private.ride_can_write(p_inv uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.ride_invites i where i.id = p_inv and i.status in ('accepted_workout', 'accepted_free')
    and (select auth.uid()) in (i.from_user, i.to_user))
$$;
-- lire la trace de l'autre : invitation acceptée entre nous deux, et toujours amis
create or replace function private.ride_can_read(p_inv uuid, p_owner uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.ride_invites i where i.id = p_inv and i.status in ('accepted_workout', 'accepted_free')
    and ((i.from_user = (select auth.uid()) and i.to_user = p_owner) or (i.to_user = (select auth.uid()) and i.from_user = p_owner)))
    and private.is_friend(p_owner)
$$;
revoke all on function private.ride_can_write(uuid), private.ride_can_read(uuid, uuid) from public, anon;
grant execute on function private.ride_can_write(uuid), private.ride_can_read(uuid, uuid) to authenticated;

-- ---------- règles d'accès ----------
alter table public.ride_invites enable row level security;
alter table public.ride_tracks enable row level security;

create policy ride_invites_select on public.ride_invites for select to authenticated
  using (from_user = (select auth.uid()) or to_user = (select auth.uid()));

create policy ride_tracks_select on public.ride_tracks for select to authenticated
  using (user_id = (select auth.uid()) or private.ride_can_read(invite_id, user_id));
create policy ride_tracks_insert on public.ride_tracks for insert to authenticated
  with check (user_id = (select auth.uid()) and private.ride_can_write(invite_id));
create policy ride_tracks_update on public.ride_tracks for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and private.ride_can_write(invite_id));
create policy ride_tracks_delete on public.ride_tracks for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.ride_invites, public.ride_tracks from anon, authenticated;
grant select on public.ride_invites to authenticated;
grant select, insert, delete on public.ride_tracks to authenticated;
grant update (start_ts, sample_secs, duration_s, distance_km, weight_kg, pw, hr, spd, bike, updated_at) on public.ride_tracks to authenticated;

-- ---------- RPC ----------
-- invite un ami un jour donné, sur sa séance prévue (même séance de la bibliothèque, à la FTP de l'ami) ou en free ride
create or replace function public.ride_invite_create(p_to uuid, p_date date, p_kind text, p_workout_id text, p_workout_name text, p_duration_s int)
returns uuid language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); rid uuid; w text := nullif(btrim(coalesce(p_workout_id, '')), '');
begin
  if me is null then raise exception 'Non connecté'; end if;
  if p_to is null or p_to = me then raise exception 'Choisis un ami'; end if;
  if not private.is_friend(p_to) then raise exception 'Vous n''êtes pas amis'; end if;
  if p_date is null or p_date < current_date - 1 or p_date > current_date + 120 then raise exception 'Date impossible pour une sortie'; end if;
  if p_kind is null or p_kind not in ('workout', 'free') then raise exception 'Type d''invitation inconnu'; end if;
  if p_kind = 'workout' and (w is null or char_length(w) > 40) then raise exception 'Séance manquante'; end if;
  if exists (select 1 from public.ride_invites i where least(i.from_user, i.to_user) = least(me, p_to) and greatest(i.from_user, i.to_user) = greatest(me, p_to)
      and i.ride_date = p_date and i.status in ('pending', 'accepted_workout', 'accepted_free')) then
    raise exception 'Invitation déjà envoyée pour ce jour'; end if;
  insert into public.ride_invites (from_user, to_user, ride_date, kind, workout_id, workout_name, duration_s)
    values (me, p_to, p_date, p_kind,
      case when p_kind = 'workout' then w end,
      case when p_kind = 'workout' then left(nullif(btrim(coalesce(p_workout_name, '')), ''), 80) end,
      case when p_kind = 'workout' and p_duration_s > 0 and p_duration_s < 36000 then p_duration_s end)
    returning id into rid;
  return rid;
end $$;

-- réponse du destinataire : 'workout' (accepte la séance), 'free' (roule avec lui, en free) ou 'decline'
create or replace function public.ride_invite_respond(p_id uuid, p_answer text)
returns text language plpgsql security definer set search_path = '' as $$
declare i public.ride_invites; st text;
begin
  select * into i from public.ride_invites r where r.id = p_id for update;
  if not found or i.to_user is distinct from auth.uid() then raise exception 'Invitation introuvable'; end if;
  if i.status <> 'pending' then raise exception 'Cette invitation a déjà une réponse'; end if;
  if i.ride_date < current_date - 7 then raise exception 'Cette invitation a expiré'; end if;
  if p_answer = 'decline' then st := 'declined';
  else
    if not private.is_friend(i.from_user) then raise exception 'Vous n''êtes plus amis'; end if;
    if p_answer = 'workout' and i.kind = 'workout' then st := 'accepted_workout';
    elsif p_answer = 'free' then st := 'accepted_free';
    else raise exception 'Réponse impossible'; end if;
  end if;
  update public.ride_invites set status = st, responded_at = now() where id = p_id;
  return st;
end $$;

-- l'inviteur annule tant que l'ami n'a pas répondu
create or replace function public.ride_invite_cancel(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.ride_invites set status = 'cancelled', responded_at = now()
    where id = p_id and from_user = auth.uid() and status = 'pending';
  if not found then raise exception 'Invitation introuvable ou déjà traitée'; end if;
end $$;

revoke all on function public.ride_invite_create(uuid, date, text, text, text, int), public.ride_invite_respond(uuid, text), public.ride_invite_cancel(uuid) from public, anon;
grant execute on function public.ride_invite_create(uuid, date, text, text, text, int), public.ride_invite_respond(uuid, text), public.ride_invite_cancel(uuid) to authenticated;
