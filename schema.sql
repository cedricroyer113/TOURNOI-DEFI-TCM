-- =====================================================================
-- TOURNOI DÉFI TCM — base de données Supabase (v1.5)
-- À coller en entier dans Supabase → SQL Editor → New query → Run.
-- On peut le relancer sans risque : il ne supprime aucune donnée.
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;
create extension if not exists unaccent with schema extensions;
create schema if not exists tcm_private;

-- ---------------------------------------------------------------------
-- Tables (chaque élément de l'appli est stocké en JSON dans « data »)
-- ---------------------------------------------------------------------
create table if not exists public.players (
  id text primary key,
  auth_user_id uuid unique references auth.users(id) on delete set null,
  is_admin boolean not null default false,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.challenges     (id text primary key, data jsonb not null, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table if not exists public.matches        (id text primary key, data jsonb not null, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table if not exists public.notifications  (id text primary key, data jsonb not null, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table if not exists public.announcements  (id text primary key, data jsonb not null, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table if not exists public.archives       (id text primary key, data jsonb not null, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table if not exists public.flash_sessions (id text primary key, data jsonb not null, created_at timestamptz not null default now(), updated_at timestamptz not null default now());

-- v1.2 : messagerie entre joueurs (visible par l'admin pour la modération).
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  from_id text not null references public.players(id) on delete cascade,
  to_id text not null references public.players(id) on delete cascade,
  body text not null check (length(trim(body)) between 1 and 1000),
  created_at timestamptz not null default now(),
  read_at timestamptz
);
-- v1.4 : salons de discussion. channel = 'club' (tout le club), 'staff' (entre admins),
-- 'admins:<joueur>' (un joueur avec les admins) ; vide = message direct (to_id).
alter table public.messages add column if not exists channel text;
alter table public.messages alter column to_id drop not null;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'messages_target_chk') then
    alter table public.messages add constraint messages_target_chk check ((channel is null) <> (to_id is null));
  end if;
end $$;
create index if not exists messages_channel_idx on public.messages (channel, created_at);
create index if not exists messages_to_idx on public.messages (to_id, created_at);

-- Lecture des salons (dernier message lu) et salons mis en sourdine, par joueur.
create table if not exists public.channel_reads (
  player_id text not null references public.players(id) on delete cascade,
  channel text not null,
  read_at timestamptz,
  muted boolean not null default false,
  primary key (player_id, channel)
);
create index if not exists messages_from_idx on public.messages (from_id, created_at);

create table if not exists public.config (
  id int primary key default 1 check (id = 1),
  settings jsonb not null,
  categories jsonb not null,
  updated_at timestamptz not null default now()
);

-- v1.1 : inscription par le joueur lui-même, validée par l'admin.
alter table public.players add column if not exists approved boolean not null default true;

create index if not exists notifications_user_idx on public.notifications ((data->>'userId'));

-- Réglages par défaut (le tournoi démarre aujourd'hui pour 3 semaines ; modifiable dans l'appli).
insert into public.config (id, settings, categories)
values (
  1,
  jsonb_set(jsonb_set($json${"seasonName": "Tournoi Défi TCM", "tournamentStart": "2026-11-10", "tournamentEnd": "2026-11-30", "rankingMode": "points", "pointsWin": 3, "pointsLoss": 1, "fpYounger": 1, "ageGapMin": 2, "fpLevel": 1, "levelGapMin": 3, "fpMixed": 1, "fpHandicap": 1, "fpMaxPerMatch": 2, "confirmHours": 24, "maxHandicaps": 2, "handicaps": [{"id": "h1", "kind": "jeu", "label": "Une seule balle de service", "short": "1 balle de service"}, {"id": "h2", "kind": "jeu", "label": "Je joue avec les couloirs", "short": "avec les couloirs"}, {"id": "h3", "kind": "jeu", "label": "Je joue avec une raquette 23 pouces", "short": "raquette 23\""}, {"id": "h4", "kind": "jeu", "label": "Mon adversaire ne défend que la moitié de terrain côté coup droit", "short": "½ terrain coup droit"}, {"id": "s1", "kind": "score", "label": "Je commence tous les jeux à -15/15 (moi à -15, mon adversaire à 15)", "short": "jeux à -15/15"}, {"id": "s2", "kind": "score", "label": "Je commence tous les jeux à 0/30", "short": "jeux à 0/30"}, {"id": "f1", "kind": "flash", "label": "Je ne joue que des revers", "short": "que des revers"}, {"id": "f2", "kind": "flash", "label": "Je sers uniquement en deuxième balle", "short": "2e balle seulement"}, {"id": "f3", "kind": "flash", "label": "Je n’ai pas le droit de monter au filet", "short": "pas de filet"}], "maxActive": 8, "maxRankGap": null, "rematchDelayDays": 0}$json$::jsonb,
    '{tournamentStart}', to_jsonb(to_char(current_date, 'YYYY-MM-DD'))),
    '{tournamentEnd}', to_jsonb(to_char(current_date + 20, 'YYYY-MM-DD'))),
  $json$["10 ans", "12 ans", "14 ans", "16 ans", "18 ans", "Adultes"]$json$::jsonb
)
on conflict (id) do nothing;

-- ---------------------------------------------------------------------
-- Qui est connecté ?
-- ---------------------------------------------------------------------
create or replace function public.my_player_id() returns text
language sql stable security definer set search_path = '' as $$
  select id from public.players where auth_user_id = auth.uid() and approved
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select is_admin from public.players where auth_user_id = auth.uid() and approved), false)
$$;

-- ---------------------------------------------------------------------
-- Sécurité (RLS)
-- ---------------------------------------------------------------------
alter table public.players        enable row level security;
alter table public.challenges     enable row level security;
alter table public.matches        enable row level security;
alter table public.notifications  enable row level security;
alter table public.announcements  enable row level security;
alter table public.archives       enable row level security;
alter table public.flash_sessions enable row level security;
alter table public.config         enable row level security;
alter table public.messages       enable row level security;
alter table public.channel_reads  enable row level security;

revoke all on all tables in schema public from anon;
grant select, insert, update, delete on all tables in schema public to authenticated;

do $$
declare t text;
begin
  -- on repart de zéro pour les règles, pour pouvoir relancer le script
  for t in select format('%I on %I.%I', policyname, schemaname, tablename) from pg_policies where schemaname = 'public'
    and tablename in ('players','challenges','matches','notifications','announcements','archives','flash_sessions','config','messages','channel_reads')
  loop
    execute 'drop policy ' || t;
  end loop;
end $$;

-- Joueurs : tout le monde (connecté) voit la liste ; on ne modifie que soi (ses classements suivis, Google) ; l'admin modifie tout.
create policy players_read   on public.players for select to authenticated
  using ((approved and (select public.my_player_id()) is not null) or auth_user_id = (select auth.uid()) or (select public.is_admin()));
create policy players_update on public.players for update to authenticated
  using ((select public.is_admin()) or auth_user_id = (select auth.uid()))
  with check ((select public.is_admin()) or auth_user_id = (select auth.uid()));

-- Défis : lus par tous ; créés par soi ; modifiés par les deux joueurs concernés ou l'admin.
create policy challenges_read   on public.challenges for select to authenticated using ((select public.my_player_id()) is not null);
create policy challenges_insert on public.challenges for insert to authenticated
  with check ((select public.is_admin()) or (data->>'fromId' = (select public.my_player_id()) and data->>'status' = 'pending'));
create policy challenges_update on public.challenges for update to authenticated
  using ((select public.is_admin()) or (select public.my_player_id()) in (data->>'fromId', data->>'toId'))
  with check ((select public.is_admin()) or (select public.my_player_id()) in (data->>'fromId', data->>'toId'));
create policy challenges_delete on public.challenges for delete to authenticated using ((select public.is_admin()));

-- Matchs : lus par tous ; créés et modifiés par les deux joueurs ou l'admin (voir aussi le garde-fou plus bas).
create policy matches_read   on public.matches for select to authenticated using ((select public.my_player_id()) is not null);
create policy matches_insert on public.matches for insert to authenticated
  with check ((select public.is_admin()) or (select public.my_player_id()) in (data->>'playerA', data->>'playerB'));
create policy matches_update on public.matches for update to authenticated
  using ((select public.is_admin()) or (select public.my_player_id()) in (data->>'playerA', data->>'playerB'))
  with check ((select public.is_admin()) or (select public.my_player_id()) in (data->>'playerA', data->>'playerB'));
create policy matches_delete on public.matches for delete to authenticated using ((select public.is_admin()));

-- Notifications : chacun ne voit que les siennes ; tout joueur peut en envoyer.
create policy notifications_read   on public.notifications for select to authenticated using (data->>'userId' = (select public.my_player_id()));
create policy notifications_insert on public.notifications for insert to authenticated with check ((select public.my_player_id()) is not null);
create policy notifications_update on public.notifications for update to authenticated
  using (data->>'userId' = (select public.my_player_id())) with check (data->>'userId' = (select public.my_player_id()));
create policy notifications_delete on public.notifications for delete to authenticated using (data->>'userId' = (select public.my_player_id()) or (select public.is_admin()));

-- Annonces, archives des tournois, animations flash, réglages : lus par tous, modifiés par l'admin.
create policy announcements_read  on public.announcements  for select to authenticated using ((select public.my_player_id()) is not null);
create policy announcements_write on public.announcements  for all    to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy archives_read       on public.archives       for select to authenticated using ((select public.my_player_id()) is not null);
create policy archives_write      on public.archives       for all    to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy sessions_read       on public.flash_sessions for select to authenticated using ((select public.my_player_id()) is not null);
create policy sessions_write      on public.flash_sessions for all    to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy config_read         on public.config         for select to authenticated using ((select public.my_player_id()) is not null);
create policy config_write        on public.config         for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

-- Messagerie (v1.4) : messages directs entre tous les joueurs validés, salon « tout le club »,
-- fil « avec les admins » pour chaque joueur, salon « entre admins ». L'admin peut tout lire (modération).
create or replace function public.can_message(a text, b text) returns boolean
language sql stable security definer set search_path = '' as $$
  select a is not null and b is not null and a <> b
    and exists (select 1 from public.players where id = a and approved)
    and exists (select 1 from public.players where id = b and approved and coalesce((data->>'active')::boolean, true))
$$;
create or replace function public.can_use_channel(ch text) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when public.my_player_id() is null then false
    when ch = 'club' then true
    when ch = 'staff' then public.is_admin()
    when ch like 'admins:%' then public.is_admin() or substr(ch, 8) = public.my_player_id()
    else false end
$$;
create policy messages_read   on public.messages for select to authenticated
  using ((channel is null and (from_id = (select public.my_player_id()) or to_id = (select public.my_player_id()) or (select public.is_admin())))
      or (channel is not null and public.can_use_channel(channel)));
create policy messages_insert on public.messages for insert to authenticated
  with check (from_id = (select public.my_player_id()) and read_at is null
    and ((channel is null and public.can_message(from_id, to_id)) or (channel is not null and to_id is null and public.can_use_channel(channel))));
create policy messages_update on public.messages for update to authenticated
  using (channel is null and to_id = (select public.my_player_id())) with check (channel is null and to_id = (select public.my_player_id()));
create policy messages_delete on public.messages for delete to authenticated using ((select public.is_admin()));

create policy channel_reads_own on public.channel_reads for all to authenticated
  using (player_id = (select public.my_player_id())) with check (player_id = (select public.my_player_id()) and public.can_use_channel(channel));

-- ---------------------------------------------------------------------
-- Garde-fous
-- ---------------------------------------------------------------------
-- Un joueur (non admin) ne peut changer de sa fiche que ses classements suivis, son compte Google, ses disponibilités et ses recherches de match.
create or replace function tcm_private.players_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.updated_at := now();
  -- v1.5 : depuis le SQL Editor de Supabase (pas d'utilisateur connecté), on laisse faire.
  if auth.uid() is null then return new; end if;
  if public.is_admin() then
    -- v1.5 : un admin ne peut ni se désactiver lui-même, ni se retirer ses droits (sinon il ne peut plus se connecter).
    if old.auth_user_id = auth.uid() then
      new.is_admin := true;
      new.data := jsonb_set(new.data, '{active}', 'true'::jsonb);
    end if;
    return new;
  end if;
  new.id := old.id;
  new.is_admin := old.is_admin;
  new.auth_user_id := old.auth_user_id;
  new.approved := old.approved;
  new.data := (old.data - 'favRankings' - 'google' - 'availability' - 'lookingFor' - 'rsvp')
    || coalesce((select jsonb_object_agg(k, v) from jsonb_each(new.data) as e(k, v) where k in ('favRankings', 'google', 'availability', 'lookingFor', 'rsvp')), '{}'::jsonb);
  return new;
end $$;
drop trigger if exists players_guard on public.players;
create trigger players_guard before update on public.players for each row execute function tcm_private.players_guard();

-- Matchs : un joueur ne peut ni modifier un match déjà validé, ni valider son propre score.
create or replace function tcm_private.matches_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare me text := public.my_player_id();
begin
  new.updated_at := now();
  if auth.uid() is null or public.is_admin() then return new; end if;
  if tg_op = 'INSERT' then
    if new.data->>'status' <> 'to_schedule' then
      raise exception 'Un nouveau match commence toujours « à programmer »';
    end if;
    return new;
  end if;
  if old.data->>'status' = 'validated' then
    raise exception 'Ce match est déjà validé : seul l’admin peut le modifier';
  end if;
  if new.data->>'status' = 'validated' then
    if old.data->>'status' <> 'result_pending'
       or old.data->>'enteredBy' = me
       or new.data->>'validatedBy' is distinct from 'opponent'
       or new.data->'score' is distinct from old.data->'score' then
      raise exception 'Seul l’adversaire peut confirmer le score saisi';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists matches_guard on public.matches;
create trigger matches_guard before insert or update on public.matches for each row execute function tcm_private.matches_guard();

-- Message : le destinataire peut seulement le marquer « lu ».
create or replace function tcm_private.messages_guard() returns trigger
language plpgsql as $$
begin
  new.id := old.id; new.from_id := old.from_id; new.to_id := old.to_id; new.body := old.body; new.created_at := old.created_at;
  return new;
end $$;
drop trigger if exists messages_guard on public.messages;
create trigger messages_guard before update on public.messages for each row execute function tcm_private.messages_guard();

create or replace function tcm_private.touch() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
do $$
declare t text;
begin
  foreach t in array array['challenges','notifications','announcements','archives','flash_sessions','config'] loop
    execute format('drop trigger if exists touch on public.%I', t);
    execute format('create trigger touch before update on public.%I for each row execute function tcm_private.touch()', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- Comptes : code à 6 chiffres = mot de passe Supabase
-- ---------------------------------------------------------------------
create or replace function tcm_private.too_easy(c text) returns boolean
language plpgsql immutable as $$
declare i int; up boolean := true; down boolean := true;
begin
  if c ~ '^(\d)\1+$' then return true; end if;
  for i in 2..length(c) loop
    if substr(c, i, 1)::int <> (substr(c, i - 1, 1)::int + 1) % 10 then up := false; end if;
    if substr(c, i, 1)::int <> (substr(c, i - 1, 1)::int + 9) % 10 then down := false; end if;
  end loop;
  return up or down;
end $$;

create or replace function tcm_private.check_code(c text) returns void
language plpgsql immutable as $$
begin
  if c is null or c !~ '^\d{6}$' then raise exception 'Le code doit faire exactement 6 chiffres'; end if;
  if tcm_private.too_easy(c) then raise exception 'Code trop facile à deviner (ex. 111111 ou 123456)'; end if;
end $$;

drop function if exists tcm_private.notify(text, text, text, text);
create or replace function tcm_private.notify(uid_player text, title text, body text, target text, ntype text default 'account') returns void
language plpgsql volatile set search_path = '' as $$
declare nid text := 'n' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 14);
begin
  insert into public.notifications (id, data) values (nid,
    jsonb_build_object('id', nid, 'userId', uid_player, 'type', ntype,
      'title', title, 'body', body, 'date', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), 'read', false, 'target', target));
end $$;

-- Date en français, heure de Paris : « sam. 29 nov. à 18h00 ».
create or replace function tcm_private.fr_datetime(ts timestamptz) returns text
language sql stable set search_path = '' as $$
  select (array['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'])[extract(dow from l)::int + 1] || ' '
      || extract(day from l)::int || ' '
      || (array['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'])[extract(month from l)::int]
      || ' à ' || to_char(l, 'HH24"h"MI')
  from (select ts at time zone 'Europe/Paris' as l) x
$$;

-- v1.4 : les admins sont alertés (appli + téléphone) dès qu'un match est créé ou validé.
-- (Les matchs saisis pendant une animation flash ne déclenchent pas d'alerte.)
create or replace function tcm_private.match_alert() returns trigger
language plpgsql security definer set search_path = '' as $$
declare a record; me text := public.my_player_id(); t text; b text; na text; nb text;
begin
  if new.data ? 'sessionId' and coalesce(new.data->>'sessionId', '') <> '' then return new; end if;
  select (data->>'firstName') || ' ' || left(data->>'lastName', 1) || '.' into na from public.players where id = new.data->>'playerA';
  select (data->>'firstName') || ' ' || left(data->>'lastName', 1) || '.' into nb from public.players where id = new.data->>'playerB';
  -- v1.5 : match programmé (date acceptée) ou reprogrammé → les admins reçoivent joueurs + jour + heure.
  if new.data->>'status' = 'scheduled' and coalesce(new.data->>'date', '') <> ''
     and (tg_op = 'INSERT' or old.data->>'status' is distinct from 'scheduled' or old.data->>'date' is distinct from new.data->>'date') then
    t := case when tg_op = 'UPDATE' and old.data->>'status' = 'scheduled' then '📅 Match reprogrammé' else '📅 Match programmé' end;
    b := coalesce(na, '?') || ' – ' || coalesce(nb, '?') || ' · ' || tcm_private.fr_datetime((new.data->>'date')::timestamptz)
      || coalesce(' · ' || nullif(new.data->>'place', ''), '');
  elsif new.data->>'status' = 'validated' and (tg_op = 'INSERT' or old.data->>'status' is distinct from 'validated') then
    t := '✅ Match validé';
    b := coalesce(na, '?') || ' – ' || coalesce(nb, '?') || coalesce(' · ' || (new.data->'score'->>'a') || '-' || (new.data->'score'->>'b'), '');
  elsif tg_op = 'INSERT' then
    t := '🎾 Nouveau match';
    b := coalesce(na, '?') || ' – ' || coalesce(nb, '?') || ' : défi accepté, match à programmer';
  else
    return new;
  end if;
  for a in select id from public.players where is_admin and approved and id is distinct from me loop
    perform tcm_private.notify(a.id, t, b, 'admin', 'admin_match');
  end loop;
  return new;
end $$;
drop trigger if exists match_alert on public.matches;
create trigger match_alert after insert or update on public.matches for each row execute function tcm_private.match_alert();

create or replace function tcm_private.gen_code() returns text
language plpgsql volatile set search_path = '' as $$
declare b bytea; c text;
begin
  loop
    b := extensions.gen_random_bytes(3);
    c := lpad((((get_byte(b, 0) << 16) | (get_byte(b, 1) << 8) | get_byte(b, 2)) % 1000000)::text, 6, '0');
    exit when not tcm_private.too_easy(c);
  end loop;
  return c;
end $$;

create or replace function tcm_private.email_of(pid text) returns text
language sql immutable as $$ select lower(pid) || '@joueurs.tcm-defi.fr' $$;

-- Crée le compte de connexion d'un joueur (identifiant technique + code).
create or replace function tcm_private.create_login(pid text, code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid := gen_random_uuid(); mail text := tcm_private.email_of(pid);
begin
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change, email_change_token_current, reauthentication_token)
  values ('00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', mail,
    extensions.crypt(code, extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}'::jsonb, jsonb_build_object('player_id', pid), now(), now(),
    '', '', '', '', '', '');
  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), uid, uid::text, jsonb_build_object('sub', uid::text, 'email', mail, 'email_verified', true), 'email', now(), now(), now());
  return uid;
end $$;

create or replace function tcm_private.new_player_id() returns text
language sql volatile as $$ select 'p' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10) $$;

-- Écran de connexion : recherche par prénom ou nom (2 lettres minimum, 8 résultats maximum).
create or replace function public.login_search(q text)
returns table (id text, first_name text, last_initial text, category text)
language sql stable security definer set search_path = '' as $$
  -- v1.5 : on peut taper le prénom, le nom, ou les deux (« jean dupont », « dupont jean », « jean d »),
  -- sans se soucier des accents, des majuscules ni des tirets. Les admins sont toujours trouvables.
  with words as (
    select w from unnest(string_to_array(
      regexp_replace(extensions.unaccent('extensions.unaccent'::regdictionary, lower(trim(q))), '[^a-z0-9]+', ' ', 'g'), ' ')) as w
    where w <> ''
  )
  select p.id, p.data->>'firstName', left(p.data->>'lastName', 1) || '.', case when p.is_admin then 'Administrateur' else p.data->>'category' end
  from public.players p
  where length(trim(q)) >= 2
    and (p.is_admin or coalesce((p.data->>'active')::boolean, true))
    and exists (select 1 from words)
    and not exists (
      select 1 from words
      where ' ' || regexp_replace(extensions.unaccent('extensions.unaccent'::regdictionary,
              lower(coalesce(p.data->>'firstName', '') || ' ' || coalesce(p.data->>'lastName', ''))), '[^a-z0-9]+', ' ', 'g')
            not like '% ' || w || '%'
    )
  order by p.is_admin desc, p.data->>'firstName', p.data->>'lastName'
  limit 8
$$;

-- Première installation : vrai tant qu'aucun joueur n'existe.
create or replace function public.setup_needed() returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.players)
$$;

-- Première installation : crée le compte administrateur avec le code qu'il a choisi (une seule fois possible).
drop function if exists public.setup_admin(text, text, text, text);
create or replace function public.setup_admin(first_name text, last_name text, sex text, category text, code text)
returns text
language plpgsql volatile security definer set search_path = '' as $$
declare pid text := tcm_private.new_player_id(); uid uuid;
begin
  lock table public.players in exclusive mode;
  if exists (select 1 from public.players) then
    raise exception 'L’administrateur existe déjà';
  end if;
  if coalesce(trim(first_name), '') = '' or coalesce(trim(last_name), '') = '' then
    raise exception 'Prénom et nom obligatoires';
  end if;
  perform tcm_private.check_code(code);
  uid := tcm_private.create_login(pid, code);
  insert into public.players (id, auth_user_id, is_admin, approved, data) values (pid, uid, true, true, jsonb_build_object(
    'firstName', trim(first_name), 'lastName', trim(last_name), 'category', category, 'sex', sex,
    'avatarColor', '#1f7a39', 'active', true, 'seed', 0));
  return pid;
end $$;

-- Catégories proposées à l'inscription.
create or replace function public.public_categories() returns jsonb
language sql stable security definer set search_path = '' as $$
  select categories from public.config where id = 1
$$;

-- Inscription d'un joueur par lui-même : il choisit son code ; il pourra jouer quand l'admin aura validé.
create or replace function public.register_player(first_name text, last_name text, sex text, category text, code text)
returns text
language plpgsql volatile security definer set search_path = '' as $$
declare pid text := tcm_private.new_player_id(); uid uuid; a record; fn text := trim(first_name); ln text := trim(last_name);
begin
  if not exists (select 1 from public.players) then raise exception 'Le tournoi n’est pas encore ouvert'; end if;
  if coalesce(fn, '') = '' or coalesce(ln, '') = '' then raise exception 'Prénom et nom obligatoires'; end if;
  if length(fn) > 30 or length(ln) > 30 then raise exception 'Prénom ou nom trop long'; end if;
  if sex not in ('M', 'F') then raise exception 'Genre invalide'; end if;
  if not exists (select 1 from public.config c where c.categories ? category) then raise exception 'Catégorie invalide'; end if;
  if (select count(*) from public.players where not approved) >= 30 then
    raise exception 'Trop d’inscriptions en attente : réessaie plus tard';
  end if;
  perform tcm_private.check_code(code);
  uid := tcm_private.create_login(pid, code);
  insert into public.players (id, auth_user_id, is_admin, approved, data) values (pid, uid, false, false, jsonb_build_object(
    'firstName', fn, 'lastName', ln, 'category', category, 'sex', sex,
    'avatarColor', (array['#2a9447','#1f6fb2','#c0392b','#8e44ad','#d35400','#16a085','#b7950b','#2c3e50'])[1 + floor(random() * 8)::int],
    'active', true, 'seed', 999));
  for a in select id from public.players where is_admin and approved loop
    perform tcm_private.notify(a.id, 'Nouvelle inscription', fn || ' ' || ln || ' (' || category || ') attend ta validation.', 'profile');
  end loop;
  return pid;
end $$;

-- Admin : valide ou refuse une inscription.
create or replace function public.admin_approve(pid text) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Réservé à l’administrateur'; end if;
  update public.players set approved = true, updated_at = now() where id = pid;
  perform tcm_private.notify(pid, 'Inscription validée 🎾', 'Bienvenue dans le tournoi ! Tu peux lancer tes premiers défis.', 'home');
end $$;

create or replace function public.admin_reject(pid text) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid;
begin
  if not public.is_admin() then raise exception 'Réservé à l’administrateur'; end if;
  select auth_user_id into uid from public.players where id = pid and not approved;
  if not found then raise exception 'Cette inscription n’est plus en attente'; end if;
  delete from public.notifications where data->>'userId' = pid;
  delete from public.players where id = pid;
  if uid is not null then delete from auth.users where id = uid; end if;
end $$;

-- Admin : ajoute lui-même un joueur, avec le code choisi par le joueur.
drop function if exists public.admin_create_player(jsonb);
create or replace function public.admin_create_player(player jsonb, code text)
returns text
language plpgsql volatile security definer set search_path = '' as $$
declare pid text := tcm_private.new_player_id(); uid uuid;
begin
  if not public.is_admin() then raise exception 'Réservé à l’administrateur'; end if;
  perform tcm_private.check_code(code);
  uid := tcm_private.create_login(pid, code);
  insert into public.players (id, auth_user_id, is_admin, approved, data)
  values (pid, uid, coalesce((player->>'isAdmin')::boolean, false), true, player - 'id' - 'isAdmin' - 'code' - 'pending');
  return pid;
end $$;

-- Admin : remplace le code d'un joueur qui l'a oublié (le joueur choisit le nouveau).
drop function if exists public.admin_new_code(text);
create or replace function public.admin_set_code(pid text, code text) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid;
begin
  if not public.is_admin() then raise exception 'Réservé à l’administrateur'; end if;
  perform tcm_private.check_code(code);
  select auth_user_id into uid from public.players where id = pid;
  if uid is null then
    uid := tcm_private.create_login(pid, code);
    update public.players set auth_user_id = uid where id = pid;
  else
    update auth.users set encrypted_password = extensions.crypt(code, extensions.gen_salt('bf')), updated_at = now() where id = uid;
  end if;
end $$;

-- Qui peut appeler quoi
revoke all on all functions in schema tcm_private from public, anon, authenticated;
revoke all on function public.login_search(text), public.setup_needed(), public.setup_admin(text, text, text, text, text),
  public.public_categories(), public.register_player(text, text, text, text, text),
  public.admin_create_player(jsonb, text), public.admin_set_code(text, text), public.admin_approve(text), public.admin_reject(text),
  public.my_player_id(), public.is_admin(), public.can_message(text, text), public.can_use_channel(text) from public;
grant execute on function public.login_search(text), public.setup_needed(), public.setup_admin(text, text, text, text, text),
  public.public_categories(), public.register_player(text, text, text, text, text) to anon, authenticated;
grant execute on function public.admin_create_player(jsonb, text), public.admin_set_code(text, text), public.admin_approve(text),
  public.admin_reject(text), public.my_player_id(), public.is_admin(), public.can_message(text, text), public.can_use_channel(text) to authenticated;

-- ---------------------------------------------------------------------
-- Temps réel : chaque téléphone est prévenu dès qu'un autre joueur change quelque chose
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['players','challenges','matches','notifications','announcements','archives','flash_sessions','config','messages','channel_reads'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;


-- ---------------------------------------------------------------------
-- v1.3 : notifications push sur le téléphone
-- Chaque nouvelle notification (ou nouveau message) appelle la fonction « push »,
-- qui l'envoie sur les téléphones du destinataire.
-- ---------------------------------------------------------------------
create extension if not exists pg_net;

create table if not exists public.push_subscriptions (
  endpoint text primary key,
  player_id text not null references public.players(id) on delete cascade,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon, authenticated;

create table if not exists tcm_private.push_config (
  id int primary key default 1 check (id = 1),
  vapid_public text not null, vapid_private text not null, vapid_subject text not null,
  function_url text not null, anon_key text not null
);
insert into tcm_private.push_config (id, vapid_public, vapid_private, vapid_subject, function_url, anon_key)
values (1, 'BLGS39v37aSgNfKOgZkO1mo5M-WLEh5O46AQII68lECtw3FN0GBhKpD6e4GQcH0uofcoHxT0sh02QJW6cnmRWCY', 'Y7D1ETjtvFafJEd55Wa7V36rEZL4oMYCJf_QjluwyCM', 'mailto:tournoi-defi-tcm@example.org',
  'https://tywkhnlltdbhwtqokuzg.supabase.co/functions/v1/push', 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InR5d2tobmxsdGRiaHd0cW9rdXpnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU3NDc0MTAsImV4cCI6MjExMTMyMzQxMH0.-exJB3DzwNFFpIAG0V1k_qGjZgHIBPTntn5A3LQdgJ8')
on conflict (id) do nothing;

create table if not exists tcm_private.push_sent (kind text, item_id text, sent_at timestamptz not null default now(), primary key (kind, item_id));
alter table tcm_private.push_config enable row level security;
alter table tcm_private.push_sent enable row level security;

-- Le téléphone du joueur connecté s'abonne (ou se désabonne) aux notifications.
create or replace function public.save_push_subscription(endpoint text, p256dh text, auth text) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare me text := public.my_player_id();
begin
  if me is null then raise exception 'Connecte-toi d’abord'; end if;
  delete from public.push_subscriptions s where s.endpoint = save_push_subscription.endpoint;
  insert into public.push_subscriptions (endpoint, player_id, p256dh, auth) values (endpoint, me, p256dh, auth);
end $$;

create or replace function public.delete_push_subscription(endpoint text) returns void
language sql volatile security definer set search_path = '' as $$
  delete from public.push_subscriptions s where s.endpoint = delete_push_subscription.endpoint and s.player_id = public.my_player_id()
$$;

create or replace function public.has_push_subscription(endpoint text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.push_subscriptions s where s.endpoint = has_push_subscription.endpoint and s.player_id = public.my_player_id())
$$;

-- Utilisé seulement par la fonction « push » (clé service) : contenu à envoyer + abonnements du destinataire.
create or replace function public.push_payload(kind text, item_id text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare uid text; uids text[]; t text; b text; u text; tg text; inserted int; cfg record; m record; sender text;
begin
  insert into tcm_private.push_sent (kind, item_id) values (kind, item_id) on conflict do nothing;
  get diagnostics inserted = row_count;
  if inserted = 0 then return null; end if;  -- déjà envoyé
  if kind = 'notif' then
    select n.data->>'userId', n.data->>'title', n.data->>'body', coalesce(n.data->>'target', 'home')
      into uid, t, b, u from public.notifications n where n.id = item_id and n.created_at > now() - interval '10 minutes';
    tg := 'notif-' || item_id;
    u := './?go=' || u;
  elsif kind = 'msg' then
    select x.* into m from public.messages x where x.id::text = item_id and x.created_at > now() - interval '10 minutes';
    if m is null then return null; end if;
    select data->>'firstName' into sender from public.players where id = m.from_id;
    b := left(m.body, 140);
    if m.channel is null then
      uids := array[m.to_id];
      t := '💬 ' || coalesce(sender, 'Message');
      u := './?go=messages&chat=' || m.from_id;
      tg := 'dm-' || m.from_id;
    else
      if m.channel = 'club' then
        select array_agg(id) into uids from public.players where approved and coalesce((data->>'active')::boolean, true) and id <> m.from_id;
        t := '👥 Club · ' || coalesce(sender, '');
      elsif m.channel = 'staff' then
        select array_agg(id) into uids from public.players where approved and is_admin and id <> m.from_id;
        t := '🛡️ Entre admins · ' || coalesce(sender, '');
      else
        select array_agg(id) into uids from public.players
          where approved and id <> m.from_id and (is_admin or id = substr(m.channel, 8));
        t := '🛡️ Admins · ' || coalesce(sender, '');
      end if;
      -- Salons mis en sourdine
      select array_agg(x) into uids from unnest(uids) x
        where not exists (select 1 from public.channel_reads r where r.player_id = x and r.channel = m.channel and r.muted);
      u := './?go=messages&channel=' || m.channel;
      tg := 'ch-' || m.channel;
    end if;
  end if;
  if uid is not null then uids := array[uid]; end if;
  if uids is null or cardinality(uids) = 0 then return null; end if;
  select * into cfg from tcm_private.push_config where id = 1;
  return jsonb_build_object('title', t, 'body', b, 'url', u, 'tag', tg,
    'vapid', jsonb_build_object('public', cfg.vapid_public, 'private', cfg.vapid_private, 'subject', cfg.vapid_subject),
    'subs', coalesce((select jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth))
                      from public.push_subscriptions s where s.player_id = any(uids)), '[]'::jsonb));
end $$;

create or replace function public.push_gone(endpoint text) returns void
language sql volatile security definer set search_path = '' as $$
  delete from public.push_subscriptions s where s.endpoint = push_gone.endpoint
$$;

-- Déclencheur : prévient la fonction « push » (sans jamais bloquer l'enregistrement).
create or replace function tcm_private.ping_push() returns trigger
language plpgsql security definer set search_path = '' as $$
declare cfg record;
begin
  select * into cfg from tcm_private.push_config where id = 1;
  if cfg is null then return new; end if;
  begin
    perform net.http_post(
      url := cfg.function_url,
      body := jsonb_build_object('kind', tg_argv[0], 'id', new.id::text),
      headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || cfg.anon_key, 'apikey', cfg.anon_key)
    );
  exception when others then null;
  end;
  return new;
end $$;
drop trigger if exists push_notif on public.notifications;
create trigger push_notif after insert on public.notifications for each row execute function tcm_private.ping_push('notif');
drop trigger if exists push_msg on public.messages;
create trigger push_msg after insert on public.messages for each row execute function tcm_private.ping_push('msg');

revoke all on function public.save_push_subscription(text, text, text), public.delete_push_subscription(text), public.has_push_subscription(text),
  public.push_payload(text, text), public.push_gone(text) from public, anon, authenticated;
grant execute on function public.save_push_subscription(text, text, text), public.delete_push_subscription(text), public.has_push_subscription(text) to authenticated;
grant execute on function public.push_payload(text, text), public.push_gone(text) to service_role;
revoke all on all functions in schema tcm_private from public, anon, authenticated;

select 'Base Tournoi Défi TCM v1.5 prête ✅' as resultat;
