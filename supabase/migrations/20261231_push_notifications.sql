-- Notifications push (Web Push), facultatives : demandes d'amis, invitations, dépassement et objectif atteint dans un défi partagé.
-- Des triggers remplissent push_outbox ; la fonction « push » envoie. Rien n'est créé pour un membre sans appareil abonné.
-- Les abonnements et la clé VAPID ne sont lisibles que par le serveur (RLS sans règle).
create table public.push_subs (
  endpoint text primary key check (char_length(endpoint) <= 1000),
  user_id uuid not null references auth.users on delete cascade,
  p256dh text not null, auth text not null,
  created_at timestamptz not null default now()
);
create index push_subs_user on public.push_subs (user_id);
create table public.push_prefs (
  user_id uuid primary key references auth.users on delete cascade,
  social boolean not null default true,    -- demandes d'amis et invitations
  ranking boolean not null default true    -- dépassements et objectifs atteints
);
create table public.push_vapid (id boolean primary key default true check (id), public_key text not null, private_jwk jsonb not null);
create table public.push_outbox (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users on delete cascade,
  pref text not null check (pref in ('social', 'ranking')),
  title text not null, body text not null, target text not null,
  dedup text not null,
  created_at timestamptz not null default now(),
  attempts int not null default 0, claimed_at timestamptz, sent_at timestamptz,
  unique (user_id, dedup)
);
create index push_outbox_pending on public.push_outbox (created_at) where sent_at is null;
alter table public.push_subs enable row level security; alter table public.push_prefs enable row level security;
alter table public.push_vapid enable row level security; alter table public.push_outbox enable row level security;
revoke all on public.push_subs, public.push_prefs, public.push_vapid, public.push_outbox from anon, authenticated;
insert into public.cron_keys (name, value) values ('push', encode(extensions.gen_random_bytes(24), 'hex')) on conflict (name) do nothing;

-- met une notification en attente : seulement si le membre est abonné, l'a acceptée et n'en a pas déjà reçu 20 en 24 h
create function private.push_add(p_user uuid, p_pref text, p_title text, p_body text, p_target text, p_dedup text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.push_subs s where s.user_id = p_user) then return; end if;
  if exists (select 1 from public.push_prefs p where p.user_id = p_user and not case p_pref when 'social' then p.social else p.ranking end) then return; end if;
  if (select count(*) from public.push_outbox o where o.user_id = p_user and o.created_at > now() - interval '24 hours') >= 20 then return; end if;
  insert into public.push_outbox (user_id, pref, title, body, target, dedup) values (p_user, p_pref, p_title, p_body, p_target, p_dedup) on conflict do nothing;
end $$;
create function private.push_name(u uuid) returns text language sql stable security definer set search_path = '' as $$
  select coalesce((select m.display_name from public.members m where m.user_id = u), 'Un membre') $$;

-- % de l'objectif atteint, même calcul que l'app
create function private.push_pct(p_kind text, p_start numeric, p_goal numeric, p_progress numeric) returns numeric language sql immutable set search_path = '' as $$
  select case when p_goal is null then null
    when p_kind = 'ftp' then case when p_goal > p_start then (coalesce(p_progress, p_start) - p_start)/(p_goal - p_start)*100 end
    else coalesce(p_progress, 0)/p_goal*100 end $$;

-- une notification ne doit jamais empêcher d'enregistrer une demande ou une progression : toute erreur est seulement journalisée
create function private.push_on_friend() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.status = 'pending' then perform private.push_add(new.b, 'social', 'Demande d''ami', private.push_name(new.a) || ' veut t''ajouter en ami.', 'friends', 'friend:' || new.a); end if;
  elsif old.status = 'pending' and new.status = 'accepted' then
    perform private.push_add(new.a, 'social', 'Nouvel ami', private.push_name(new.b) || ' a accepté ta demande.', 'friends', 'accept:' || new.b);
  end if;
  return null;
exception when others then raise warning 'push_on_friend: %', sqlerrm; return null; end $$;
create trigger push_friend after insert or update of status on public.friendships for each row execute function private.push_on_friend();

create function private.push_on_challenge() returns trigger language plpgsql security definer set search_path = '' as $$
declare c public.shared_challenges; r record; p0 numeric; p1 numeric; who text;
begin
  select * into c from public.shared_challenges s where s.id = new.challenge_id;
  who := private.push_name(new.user_id);
  if tg_op = 'INSERT' then
    if new.status = 'invited' then perform private.push_add(new.user_id, 'social', 'Nouveau défi', private.push_name(c.owner) || ' t''invite à « ' || c.name || ' ».', 'chals', 'invite:' || c.id); end if;
    return null;
  end if;
  if old.status = 'invited' and new.status = 'joined' then
    if c.owner <> new.user_id then perform private.push_add(c.owner, 'social', 'Défi rejoint', who || ' participe à « ' || c.name || ' ».', 'chals', 'join:' || c.id || new.user_id); end if;
    return null;
  end if;
  if new.status <> 'joined' or new.progress is not distinct from old.progress or new.goal is distinct from old.goal
    or current_date < c.start_date or current_date > c.end_date + 1 then return null; end if;
  p0 := private.push_pct(c.kind, old.start_val, old.goal, old.progress); p1 := private.push_pct(c.kind, new.start_val, new.goal, new.progress);
  if p1 is null or p1 <= coalesce(p0, 0) then return null; end if;
  for r in select m.user_id, private.push_pct(c.kind, m.start_val, m.goal, m.progress) p from public.challenge_members m
    where m.challenge_id = c.id and m.status = 'joined' and m.user_id <> new.user_id loop
    if coalesce(p0, 0) < 100 and p1 >= 100 then
      perform private.push_add(r.user_id, 'ranking', 'Objectif atteint 🎯', who || ' a bouclé son objectif dans « ' || c.name || ' ».', 'chals', 'goal:' || c.id || new.user_id);
    elsif r.p > 0 and r.p < 100 and coalesce(p0, 0) <= r.p and p1 > r.p then -- un dépassement par défi et par jour au plus
      perform private.push_add(r.user_id, 'ranking', 'Tu t''es fait doubler', who || ' passe devant toi dans « ' || c.name || ' » : ' || floor(p1) || ' % contre ' || floor(r.p) || ' %.', 'chals', 'pass:' || c.id || current_date);
    end if;
  end loop;
  return null;
exception when others then raise warning 'push_on_challenge: %', sqlerrm; return null; end $$;
create trigger push_challenge after insert or update of status, progress on public.challenge_members for each row execute function private.push_on_challenge();

-- lot à envoyer : classement entre 8 h et 22 h (Paris), 3 essais au plus, rien de plus vieux que 24 h
create function public.push_claim() returns table (id bigint, user_id uuid, title text, body text, target text, tag text)
language sql volatile security definer set search_path = '' as $$
  update public.push_outbox o set attempts = o.attempts + 1, claimed_at = now()
  where o.id in (select x.id from public.push_outbox x where x.sent_at is null and x.attempts < 3 and x.created_at > now() - interval '24 hours'
      and (x.claimed_at is null or x.claimed_at < now() - interval '10 minutes')
      and (x.pref = 'social' or extract(hour from now() at time zone 'Europe/Paris') between 8 and 21)
    order by x.id limit 50 for update skip locked)
  returning o.id, o.user_id, o.title, o.body, o.target, o.dedup $$;
revoke all on function public.push_claim() from public, anon, authenticated;
grant execute on function public.push_claim() to service_role;

-- réveille la fonction d'envoi (pg_net : après validation de la transaction, sans attendre la réponse)
create function private.push_kick() returns void language plpgsql security definer set search_path = '' as $$
begin
  perform net.http_post(url := 'https://jhemwfhmohqncywjixgh.supabase.co/functions/v1/push',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-key', (select value from public.cron_keys where name = 'push')),
    body := '{"action":"flush"}'::jsonb, timeout_milliseconds := 30000);
exception when others then raise warning 'push_kick: %', sqlerrm; end $$;
create function private.push_on_outbox() returns trigger language plpgsql security definer set search_path = '' as $$
begin if exists (select 1 from added) then perform private.push_kick(); end if; return null; end $$;
create trigger push_send after insert on public.push_outbox referencing new table as added for each statement execute function private.push_on_outbox();
-- toutes les 30 min : ménage, puis reprise des envois en échec et de ceux de la nuit
create function private.push_tick() returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from public.push_outbox where created_at < now() - interval '30 days';
  if exists (select 1 from public.push_outbox where sent_at is null and attempts < 3 and created_at > now() - interval '24 hours') then perform private.push_kick(); end if;
end $$;
revoke all on all functions in schema private from anon;
revoke all on function private.push_add(uuid, text, text, text, text, text), private.push_name(uuid), private.push_pct(text, numeric, numeric, numeric), private.push_on_friend(),
  private.push_on_challenge(), private.push_kick(), private.push_on_outbox(), private.push_tick() from public, authenticated;
select cron.schedule('push-tick', '2,32 * * * *', 'select private.push_tick()');
