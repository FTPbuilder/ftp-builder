-- Club de triathlon du membre et boîte à idées.
-- Le club est rangé à part de members : amis et participants d'un défi lisent members, ils ne doivent pas y trouver le club.
-- Il ne sert qu'à se retrouver entre membres du même club, si chacun des deux l'a coché.
create table public.member_clubs (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  club_key text not null,                 -- « siren:123456789 » (registre officiel) ou « nom:issytriathlon » (saisi à la main)
  name text not null check (char_length(name) between 2 and 80),
  city text check (char_length(city) <= 60),
  visible boolean not null default false,
  updated_at timestamptz not null default now()
);
create index member_clubs_key on public.member_clubs (club_key) where visible;
alter table public.member_clubs enable row level security;
revoke all on public.member_clubs from anon, authenticated;
grant select, delete on public.member_clubs to authenticated;
grant update (visible) on public.member_clubs to authenticated;
create policy clubs_select on public.member_clubs for select to authenticated using (user_id = (select auth.uid()));
create policy clubs_update on public.member_clubs for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy clubs_delete on public.member_clubs for delete to authenticated using (user_id = (select auth.uid()));

create function private.club_norm(t text) returns text language sql immutable set search_path = '' as $$
  select regexp_replace(translate(lower(t), 'àâäáãéèêëíîïìóôöòõúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn'), '[^a-z0-9]', '', 'g') $$;
-- même club, tous les deux visibles
create function private.is_clubmate(x uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.member_clubs a join public.member_clubs b on b.club_key = a.club_key
    where a.user_id = (select auth.uid()) and b.user_id = x and a.user_id <> b.user_id and a.visible and b.visible) $$;

create function public.club_set(p_siren text, p_name text, p_city text, p_visible boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare k text; n text := btrim(regexp_replace(p_name, '\s+', ' ', 'g'));
begin
  if auth.uid() is null then raise exception 'Non connecté'; end if;
  if p_siren is not null and p_siren !~ '^\d{9}$' then raise exception 'Club non reconnu'; end if;
  k := case when p_siren is not null then 'siren:' || p_siren else 'nom:' || private.club_norm(n) end;
  if n is null or char_length(n) < 2 or k = 'nom:' then raise exception 'Indique le nom du club'; end if;
  insert into public.member_clubs (user_id, club_key, name, city, visible) values (auth.uid(), k, n, nullif(btrim(p_city), ''), coalesce(p_visible, false))
    on conflict (user_id) do update set club_key = excluded.club_key, name = excluded.name, city = excluded.city, visible = excluded.visible, updated_at = now();
end $$;
-- clubs déjà choisis par des membres visibles : évite les doublons d'orthographe
create function public.club_suggest(q text) returns table (club_key text, name text, city text, n int)
language sql stable security definer set search_path = '' as $$
  select c.club_key, min(c.name), min(c.city), count(*)::int from public.member_clubs c
  where (select auth.uid()) is not null and c.visible and char_length(private.club_norm(q)) >= 3 and private.club_norm(c.name) like '%' || private.club_norm(q) || '%'
  group by c.club_key order by count(*) desc limit 5 $$;
-- rejoindre un club proposé par club_suggest
create function public.club_join(p_key text, p_visible boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare c record;
begin
  if auth.uid() is null then raise exception 'Non connecté'; end if;
  select m.name, m.city into c from public.member_clubs m where m.club_key = p_key and m.visible limit 1;
  if not found then raise exception 'Club introuvable'; end if;
  insert into public.member_clubs (user_id, club_key, name, city, visible) values (auth.uid(), p_key, c.name, c.city, coalesce(p_visible, false))
    on conflict (user_id) do update set club_key = excluded.club_key, name = excluded.name, city = excluded.city, visible = excluded.visible, updated_at = now();
end $$;
create function public.club_mates() returns table (user_id uuid, display_name text, rel text)
language sql stable security definer set search_path = '' as $$
  select m.user_id, m.display_name,
    coalesce((select case when f.status = 'accepted' then 'friend' when f.a = (select auth.uid()) then 'sent' else 'received' end
      from public.friendships f where (f.a = (select auth.uid()) and f.b = m.user_id) or (f.b = (select auth.uid()) and f.a = m.user_id) limit 1), 'none')
  from public.members m where private.is_clubmate(m.user_id) order by m.display_name limit 100 $$;

-- recherche par pseudo : s'y ajoutent les membres visibles de mon club, même s'ils ont coupé la recherche générale
create or replace function public.social_search(q text)
returns table (user_id uuid, display_name text, rel text)
language sql stable security definer set search_path = '' as $$
  select m.user_id, m.display_name,
    coalesce((select case when f.status = 'accepted' then 'friend' when f.a = (select auth.uid()) then 'sent' else 'received' end
      from public.friendships f where (f.a = (select auth.uid()) and f.b = m.user_id) or (f.b = (select auth.uid()) and f.a = m.user_id) limit 1), 'none')
  from public.members m
  where (select auth.uid()) is not null and m.user_id <> (select auth.uid())
    and char_length(btrim(q)) >= 2 and m.display_name ilike '%' || replace(replace(btrim(q), '%', ''), '_', '') || '%'
    and (m.searchable or private.is_clubmate(m.user_id))
  order by m.display_name limit 20
$$;

-- ---------- boîte à idées ----------
create table public.ideas (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  at timestamptz not null default now(),
  body text not null check (char_length(btrim(body)) between 5 and 1500),
  who text check (char_length(who) <= 60),
  app_version text check (char_length(app_version) <= 20),
  status text not null default 'nouveau' check (status in ('nouveau', 'prevu', 'fait', 'refuse'))
);
create index ideas_at on public.ideas (at desc);
create index ideas_user on public.ideas (user_id);
create function private.ideas_today() returns bigint language sql stable security definer set search_path = '' as $$
  select count(*) from public.ideas i where i.user_id = (select auth.uid()) and i.at > now() - interval '24 hours' $$;
alter table public.ideas enable row level security;
revoke all on public.ideas from anon, authenticated;
grant select on public.ideas to authenticated;
grant insert (body, who, app_version) on public.ideas to authenticated;
grant update (status) on public.ideas to authenticated;
create policy ideas_insert on public.ideas for insert to authenticated with check (user_id = (select auth.uid()) and private.ideas_today() < 10);
create policy ideas_select on public.ideas for select to authenticated using (user_id = (select auth.uid()) or (select public.is_admin()));
create policy ideas_admin on public.ideas for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

revoke all on function private.club_norm(text), private.is_clubmate(uuid), private.ideas_today(), public.club_set(text, text, text, boolean), public.club_suggest(text),
  public.club_join(text, boolean), public.club_mates() from public, anon, authenticated;
grant execute on function private.ideas_today(), public.club_set(text, text, text, boolean), public.club_suggest(text), public.club_join(text, boolean), public.club_mates() to authenticated;
