-- =====================================================================
-- TOURNOI DÉFI TCM — base de données Supabase (v1.0)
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

create table if not exists public.config (
  id int primary key default 1 check (id = 1),
  settings jsonb not null,
  categories jsonb not null,
  updated_at timestamptz not null default now()
);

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
  select id from public.players where auth_user_id = auth.uid()
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select is_admin from public.players where auth_user_id = auth.uid()), false)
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

revoke all on all tables in schema public from anon;
grant select, insert, update, delete on all tables in schema public to authenticated;

do $$
declare t text;
begin
  -- on repart de zéro pour les règles, pour pouvoir relancer le script
  for t in select format('%I on %I.%I', policyname, schemaname, tablename) from pg_policies where schemaname = 'public'
    and tablename in ('players','challenges','matches','notifications','announcements','archives','flash_sessions','config')
  loop
    execute 'drop policy ' || t;
  end loop;
end $$;

-- Joueurs : tout le monde (connecté) voit la liste ; on ne modifie que soi (ses classements suivis, Google) ; l'admin modifie tout.
create policy players_read   on public.players for select to authenticated using (true);
create policy players_update on public.players for update to authenticated
  using ((select public.is_admin()) or auth_user_id = (select auth.uid()))
  with check ((select public.is_admin()) or auth_user_id = (select auth.uid()));

-- Défis : lus par tous ; créés par soi ; modifiés par les deux joueurs concernés ou l'admin.
create policy challenges_read   on public.challenges for select to authenticated using (true);
create policy challenges_insert on public.challenges for insert to authenticated
  with check ((select public.is_admin()) or (data->>'fromId' = (select public.my_player_id()) and data->>'status' = 'pending'));
create policy challenges_update on public.challenges for update to authenticated
  using ((select public.is_admin()) or (select public.my_player_id()) in (data->>'fromId', data->>'toId'))
  with check ((select public.is_admin()) or (select public.my_player_id()) in (data->>'fromId', data->>'toId'));
create policy challenges_delete on public.challenges for delete to authenticated using ((select public.is_admin()));

-- Matchs : lus par tous ; créés et modifiés par les deux joueurs ou l'admin (voir aussi le garde-fou plus bas).
create policy matches_read   on public.matches for select to authenticated using (true);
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
create policy announcements_read  on public.announcements  for select to authenticated using (true);
create policy announcements_write on public.announcements  for all    to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy archives_read       on public.archives       for select to authenticated using (true);
create policy archives_write      on public.archives       for all    to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy sessions_read       on public.flash_sessions for select to authenticated using (true);
create policy sessions_write      on public.flash_sessions for all    to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy config_read         on public.config         for select to authenticated using (true);
create policy config_write        on public.config         for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

-- ---------------------------------------------------------------------
-- Garde-fous
-- ---------------------------------------------------------------------
-- Un joueur (non admin) ne peut changer de sa fiche que ses classements suivis et son compte Google.
create or replace function tcm_private.players_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.updated_at := now();
  if public.is_admin() then return new; end if;
  new.id := old.id;
  new.is_admin := old.is_admin;
  new.auth_user_id := old.auth_user_id;
  new.data := (old.data - 'favRankings' - 'google')
    || coalesce((select jsonb_object_agg(k, v) from jsonb_each(new.data) as e(k, v) where k in ('favRankings', 'google')), '{}'::jsonb);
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
  if public.is_admin() then return new; end if;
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
  select p.id, p.data->>'firstName', left(p.data->>'lastName', 1) || '.', p.data->>'category'
  from public.players p
  where length(trim(q)) >= 2
    and coalesce((p.data->>'active')::boolean, true)
    and (extensions.unaccent('extensions.unaccent'::regdictionary, lower(p.data->>'firstName'))
           like extensions.unaccent('extensions.unaccent'::regdictionary, lower(trim(q))) || '%'
      or extensions.unaccent('extensions.unaccent'::regdictionary, lower(p.data->>'lastName'))
           like extensions.unaccent('extensions.unaccent'::regdictionary, lower(trim(q))) || '%')
  order by p.data->>'firstName', p.data->>'lastName'
  limit 8
$$;

-- Première installation : vrai tant qu'aucun joueur n'existe.
create or replace function public.setup_needed() returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.players)
$$;

-- Première installation : crée le compte administrateur et renvoie son code (une seule fois possible).
create or replace function public.setup_admin(first_name text, last_name text, sex text, category text)
returns table (player_id text, code text)
language plpgsql volatile security definer set search_path = '' as $$
declare pid text := tcm_private.new_player_id(); c text := tcm_private.gen_code(); uid uuid;
begin
  lock table public.players in exclusive mode;
  if exists (select 1 from public.players) then
    raise exception 'L’administrateur existe déjà';
  end if;
  if coalesce(trim(first_name), '') = '' or coalesce(trim(last_name), '') = '' then
    raise exception 'Prénom et nom obligatoires';
  end if;
  uid := tcm_private.create_login(pid, c);
  insert into public.players (id, auth_user_id, is_admin, data) values (pid, uid, true, jsonb_build_object(
    'firstName', trim(first_name), 'lastName', trim(last_name), 'category', category, 'sex', sex,
    'avatarColor', '#1f7a39', 'active', true, 'seed', 1));
  return query select pid, c;
end $$;

-- Admin : ajoute un joueur et renvoie son code (affiché une seule fois).
create or replace function public.admin_create_player(player jsonb)
returns table (player_id text, code text)
language plpgsql volatile security definer set search_path = '' as $$
declare pid text := tcm_private.new_player_id(); c text := tcm_private.gen_code(); uid uuid;
begin
  if not public.is_admin() then raise exception 'Réservé à l’administrateur'; end if;
  uid := tcm_private.create_login(pid, c);
  insert into public.players (id, auth_user_id, is_admin, data)
  values (pid, uid, coalesce((player->>'isAdmin')::boolean, false), player - 'id' - 'isAdmin' - 'code');
  return query select pid, c;
end $$;

-- Admin : donne un nouveau code à un joueur (l'ancien ne marche plus).
create or replace function public.admin_new_code(pid text) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare c text := tcm_private.gen_code(); uid uuid;
begin
  if not public.is_admin() then raise exception 'Réservé à l’administrateur'; end if;
  select auth_user_id into uid from public.players where id = pid;
  if uid is null then
    uid := tcm_private.create_login(pid, c);
    update public.players set auth_user_id = uid where id = pid;
  else
    update auth.users set encrypted_password = extensions.crypt(c, extensions.gen_salt('bf')), updated_at = now() where id = uid;
  end if;
  return c;
end $$;

-- Qui peut appeler quoi
revoke all on all functions in schema tcm_private from public, anon, authenticated;
revoke all on function public.login_search(text), public.setup_needed(),
  public.setup_admin(text, text, text, text), public.admin_create_player(jsonb), public.admin_new_code(text),
  public.my_player_id(), public.is_admin() from public;
grant execute on function public.login_search(text), public.setup_needed(),
  public.setup_admin(text, text, text, text) to anon, authenticated;
grant execute on function public.admin_create_player(jsonb), public.admin_new_code(text),
  public.my_player_id(), public.is_admin() to authenticated;

-- ---------------------------------------------------------------------
-- Temps réel : chaque téléphone est prévenu dès qu'un autre joueur change quelque chose
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['players','challenges','matches','notifications','announcements','archives','flash_sessions','config'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

select 'Base Tournoi Défi TCM prête ✅' as resultat;
