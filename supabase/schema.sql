-- =====================================================================
--  Foyer : base de données Supabase
--  À coller en une fois dans Supabase > SQL Editor > New query > Run.
--  Le script peut être relancé sans risque (il ne supprime aucune donnée).
-- =====================================================================

create extension if not exists pgcrypto;

-- Foyers ---------------------------------------------------------------
create table if not exists public.households (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  invite_code text not null unique default upper(substr(encode(gen_random_bytes(6), 'hex'), 1, 8)),
  created_at  timestamptz not null default now()
);

-- Qui fait partie de quel foyer -----------------------------------------
create table if not exists public.household_users (
  household_id uuid not null references public.households(id) on delete cascade,
  user_id      uuid not null references auth.users(id) on delete cascade,
  joined_at    timestamptz not null default now(),
  primary key (household_id, user_id)
);

-- Toutes les données de l'application (listes, tâches, recettes…) -------
create table if not exists public.records (
  id                uuid not null,
  household_id      uuid not null references public.households(id) on delete cascade,
  kind              text not null,
  data              jsonb not null default '{}'::jsonb,
  updated_at        timestamptz not null,
  deleted           boolean not null default false,
  server_updated_at timestamptz not null default clock_timestamp(),
  primary key (household_id, id) -- chaque foyer a ses propres identifiants
);
create index if not exists records_household_sync on public.records (household_id, server_updated_at);

-- Membre d'un foyer ? (security definer pour éviter la récursion des règles)
create or replace function public.is_member(h uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from household_users where household_id = h and user_id = auth.uid());
$$;

-- « La dernière modification gagne » + horodatage serveur pour la synchro
create or replace function public.records_before_write()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'UPDATE' then
    if new.updated_at < old.updated_at then
      return null; -- modification plus ancienne que celle déjà enregistrée : ignorée
    end if;
    if new.household_id <> old.household_id then
      raise exception 'Changement de foyer interdit';
    end if;
  end if;
  new.server_updated_at := clock_timestamp();
  return new;
end;
$$;

drop trigger if exists records_before_write on public.records;
create trigger records_before_write
  before insert or update on public.records
  for each row execute function public.records_before_write();

-- Sécurité : chaque famille ne voit que ses propres données ---------------
alter table public.households      enable row level security;
alter table public.household_users enable row level security;
alter table public.records         enable row level security;

drop policy if exists households_select on public.households;
create policy households_select on public.households
  for select using (public.is_member(id));

drop policy if exists households_update on public.households;
create policy households_update on public.households
  for update using (public.is_member(id)) with check (public.is_member(id));

drop policy if exists household_users_select on public.household_users;
create policy household_users_select on public.household_users
  for select using (public.is_member(household_id));

drop policy if exists household_users_leave on public.household_users;
create policy household_users_leave on public.household_users
  for delete using (user_id = auth.uid());

drop policy if exists records_all on public.records;
create policy records_all on public.records
  for all using (public.is_member(household_id)) with check (public.is_member(household_id));

-- Créer un foyer (le créateur en devient membre)
create or replace function public.create_household(p_name text)
returns public.households
language plpgsql security definer set search_path = public
as $$
declare h households;
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  insert into households(name) values (coalesce(nullif(trim(p_name), ''), 'Notre foyer')) returning * into h;
  insert into household_users(household_id, user_id) values (h.id, auth.uid());
  return h;
end;
$$;

-- Rejoindre un foyer avec son code d'invitation
create or replace function public.join_household(p_code text)
returns public.households
language plpgsql security definer set search_path = public
as $$
declare h households;
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  select * into h from households where invite_code = upper(trim(p_code));
  if h.id is null then raise exception 'Code d''invitation inconnu'; end if;
  insert into household_users(household_id, user_id) values (h.id, auth.uid())
    on conflict do nothing;
  return h;
end;
$$;

-- Changer le code d'invitation (l'ancien ne marche plus)
create or replace function public.new_invite_code(p_household uuid)
returns text
language plpgsql security definer set search_path = public
as $$
declare c text;
begin
  if not public.is_member(p_household) then raise exception 'Accès refusé'; end if;
  c := upper(substr(encode(gen_random_bytes(6), 'hex'), 1, 8));
  update households set invite_code = c where id = p_household;
  return c;
end;
$$;

revoke execute on function public.create_household(text) from public, anon;
revoke execute on function public.join_household(text) from public, anon;
revoke execute on function public.new_invite_code(uuid) from public, anon;
grant execute on function public.create_household(text) to authenticated;
grant execute on function public.join_household(text) to authenticated;
grant execute on function public.new_invite_code(uuid) to authenticated;

-- Temps réel sur les données
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'records'
  ) then
    alter publication supabase_realtime add table public.records;
  end if;
end $$;
