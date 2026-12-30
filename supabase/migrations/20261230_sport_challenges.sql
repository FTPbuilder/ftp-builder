-- Défis partagés de sport : course, vélo ou natation, en kilomètres ou en minutes.
-- Compatible avec les versions de l'app déjà en ligne : p_sport est facultatif.
alter table public.shared_challenges add column sport text;
alter table public.shared_challenges
  drop constraint shared_challenges_kind_check, drop constraint shared_challenges_unit_check, drop constraint shared_challenges_check1,
  add constraint shared_challenges_kind_check check (kind in ('ftp', 'renfo', 'sport')),
  add constraint shared_challenges_unit_check check (unit in ('min', 'reps', 'km')),
  add constraint shared_challenges_kind_fields_check check (case kind
    when 'ftp' then unit is null and sport is null
    when 'renfo' then unit is not null and unit in ('min', 'reps') and sport is null
    when 'sport' then unit is not null and unit in ('min', 'km') and sport is not null and sport in ('run', 'bike', 'swim')
    else false end);

-- nouvelle signature : l'ancienne est retirée, sinon l'API hésiterait entre les deux
drop function public.social_create_challenge(text, text, text, date, date, numeric, numeric, uuid[]);
create function public.social_create_challenge(p_kind text, p_name text, p_unit text, p_start date, p_end date,
  p_start_val numeric, p_goal numeric, p_invitees uuid[], p_sport text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); cid uuid;
begin
  if me is null then raise exception 'Non connecté'; end if;
  insert into public.shared_challenges (owner, kind, name, unit, sport, start_date, end_date)
    values (me, p_kind, btrim(p_name), case when p_kind <> 'ftp' then p_unit end, case when p_kind = 'sport' then p_sport end, p_start, p_end) returning id into cid;
  insert into public.challenge_members (challenge_id, user_id, status, start_val, goal, progress, last_update)
    values (cid, me, 'joined', p_start_val, p_goal, case when p_kind = 'ftp' then p_start_val else 0 end, current_date);
  insert into public.challenge_members (challenge_id, user_id)
    select cid, x from unnest(coalesce(p_invitees, '{}')) x
    where x <> me and private.is_friend(x) on conflict do nothing;
  return cid;
end $$;
revoke all on function public.social_create_challenge(text, text, text, date, date, numeric, numeric, uuid[], text) from public, anon;
grant execute on function public.social_create_challenge(text, text, text, date, date, numeric, numeric, uuid[], text) to authenticated;
