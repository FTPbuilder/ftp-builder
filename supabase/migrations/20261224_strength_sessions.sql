-- Détail des séances de renfo (description Strava, écrite par Hevy) : lu par l'app pour mettre à jour les défis
create table if not exists public.strength_sessions (
  user_id uuid not null references auth.users(id) on delete cascade,
  strava_id bigint not null,
  start_at timestamptz not null,
  name text not null default '',
  description text not null default '',
  updated_at timestamptz not null default now(),
  primary key (user_id, strava_id)
);
create index if not exists strength_sessions_user_start on public.strength_sessions (user_id, start_at);
alter table public.strength_sessions enable row level security;
create policy "strength_sessions_select_own" on public.strength_sessions for select to authenticated using ((select auth.uid()) = user_id);
create policy "strength_sessions_delete_own" on public.strength_sessions for delete to authenticated using ((select auth.uid()) = user_id);
