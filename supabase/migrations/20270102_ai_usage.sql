-- Quotas du coach IA (spec 006) : nombre d'appels par compte, par jour et par type. Aucun contenu n'est gardé.
create table public.ai_usage (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  day date not null default current_date,
  kind text not null check (kind in ('debrief', 'say', 'week')),
  n int not null default 0,
  primary key (user_id, day, kind)
);
create index ai_usage_day on public.ai_usage (day);
alter table public.ai_usage enable row level security; -- aucune policy : la table ne se lit et ne s'écrit que par ai_take
revoke all on public.ai_usage from anon, authenticated;

-- prend un appel ; false si la limite du compte (ou le plafond de toute l'app : 400 par jour) est atteinte
create function public.ai_take(p_kind text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); lim int := case p_kind when 'debrief' then 8 when 'say' then 12 when 'week' then 6 end; ok boolean;
begin
  if uid is null or lim is null then return false; end if;
  delete from public.ai_usage where user_id = uid and day < current_date - 30;
  if (select coalesce(sum(n), 0) from public.ai_usage where day = current_date) >= 400 then return false; end if;
  insert into public.ai_usage as u (user_id, day, kind, n) values (uid, current_date, p_kind, 1)
    on conflict (user_id, day, kind) do update set n = u.n + 1 where u.n < lim
    returning true into ok;
  return coalesce(ok, false);
end $$;
revoke all on function public.ai_take(text) from public, anon;
grant execute on function public.ai_take(text) to authenticated;
