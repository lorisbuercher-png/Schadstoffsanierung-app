-- B&B Baustellenordner: komplette Einrichtung einer NEUEN, leeren Supabase-Datenbank.
-- Im Supabase SQL Editor einmal komplett einfügen und «Run» drücken. Nicht auf einer bestehenden Datenbank wiederholen.

-- ===== supabase/migrations/001_bb_basis.sql =====
create extension if not exists "pgcrypto";

create table if not exists public.organisationen (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  erstellt_am timestamptz not null default now()
);

create table if not exists public.profile (
  id uuid primary key references auth.users(id) on delete cascade,
  organisation_id uuid not null references public.organisationen(id) on delete cascade,
  email text not null,
  name text,
  rolle text not null default 'vorarbeiter' check (rolle in ('admin', 'vorarbeiter', 'mitarbeiter')),
  aktiv boolean not null default true,
  erstellt_am timestamptz not null default now()
);

create table if not exists public.baustellen (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisationen(id) on delete cascade,
  nummer text not null,
  projektname text not null,
  adresse text,
  plz text,
  ort text,
  startdatum date,
  enddatum date,
  sanierungsart text,
  verantwortlich_id uuid references public.profile(id),
  status text not null default 'in_vorbereitung',
  erstellt_von uuid not null default auth.uid() references auth.users(id),
  erstellt_am timestamptz not null default now(),
  aktualisiert_am timestamptz not null default now(),
  unique (organisation_id, nummer)
);

create table if not exists public.baustellen_team (
  baustelle_id uuid not null references public.baustellen(id) on delete cascade,
  profil_id uuid not null references public.profile(id) on delete cascade,
  funktion text,
  primary key (baustelle_id, profil_id)
);

create table if not exists public.tageschecks (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisationen(id) on delete cascade,
  baustelle_id uuid not null references public.baustellen(id) on delete cascade,
  datum date not null,
  kontrolliert_von uuid not null default auth.uid() references auth.users(id),
  pruefungen jsonb not null default '{}'::jsonb,
  bemerkung text,
  status text not null check (status in ('arbeitsbereit', 'nicht_arbeitsbereit')),
  gespeichert_am timestamptz not null default now(),
  unique (baustelle_id, datum)
);

create table if not exists public.zonenzutritte (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisationen(id) on delete cascade,
  baustelle_id uuid not null references public.baustellen(id) on delete cascade,
  profil_id uuid not null references public.profile(id),
  typ text not null check (typ in ('eintritt', 'austritt')),
  zeitpunkt timestamptz not null default now(),
  manuell boolean not null default false,
  erfasst_von uuid not null default auth.uid() references auth.users(id)
);

create table if not exists public.journale (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisationen(id) on delete cascade,
  baustelle_id uuid not null references public.baustellen(id) on delete cascade,
  datum date not null,
  zone text,
  vorarbeiter_id uuid not null references public.profile(id),
  arbeiten text not null,
  besonderheiten text,
  arbeitszeiten jsonb not null default '[]'::jsonb,
  sicherheitskontrolle jsonb not null default '{}'::jsonb,
  abgeschlossen boolean not null default false,
  abgeschlossen_am timestamptz,
  erstellt_am timestamptz not null default now(),
  aktualisiert_am timestamptz not null default now(),
  unique (baustelle_id, datum)
);

create table if not exists public.dokumente (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisationen(id) on delete cascade,
  baustelle_id uuid not null references public.baustellen(id) on delete cascade,
  ordner text not null,
  dateiname text not null,
  speicherpfad text not null unique,
  mime_typ text,
  dateigroesse bigint,
  hochgeladen_von uuid not null default auth.uid() references auth.users(id),
  hochgeladen_am timestamptz not null default now()
);

create table if not exists public.maengel (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisationen(id) on delete cascade,
  baustelle_id uuid not null references public.baustellen(id) on delete cascade,
  titel text not null,
  beschreibung text,
  prioritaet text not null default 'normal' check (prioritaet in ('normal', 'hoch', 'kritisch')),
  status text not null default 'offen' check (status in ('offen', 'in_bearbeitung', 'behoben')),
  suva_punkt integer,
  erfasst_von uuid not null default auth.uid() references auth.users(id),
  erfasst_am timestamptz not null default now(),
  behoben_am timestamptz
);

insert into public.organisationen (name, slug)
values ('B&B Schadstoffsanierung', 'bb-schadstoffsanierung')
on conflict (slug) do nothing;

create or replace function public.meine_organisation_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select organisation_id from public.profile where id = auth.uid() and aktiv = true
$$;

create or replace function public.ist_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profile
    where id = auth.uid() and aktiv = true and rolle = 'admin'
  )
$$;

create or replace function public.neues_benutzerprofil()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  org_id uuid;
  benutzer_email text := lower(coalesce(new.email, ''));
  benutzer_rolle text := 'vorarbeiter';
begin
  if benutzer_email not like '%@bb-schadstoffsanierung.ch' then
    return new;
  end if;

  select id into org_id from public.organisationen where slug = 'bb-schadstoffsanierung';

  if benutzer_email in ('l.b@bb-schadstoffsanierung.ch', 'r.b@bb-schadstoffsanierung.ch') then
    benutzer_rolle := 'admin';
  end if;

  insert into public.profile (id, organisation_id, email, name, rolle)
  values (
    new.id,
    org_id,
    benutzer_email,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', split_part(benutzer_email, '@', 1)),
    benutzer_rolle
  )
  on conflict (id) do update set
    email = excluded.email,
    name = excluded.name;

  return new;
end;
$$;

drop trigger if exists auth_benutzer_angelegt on auth.users;
create trigger auth_benutzer_angelegt
  after insert or update of email, raw_user_meta_data on auth.users
  for each row execute procedure public.neues_benutzerprofil();

alter table public.organisationen enable row level security;
alter table public.profile enable row level security;
alter table public.baustellen enable row level security;
alter table public.baustellen_team enable row level security;
alter table public.tageschecks enable row level security;
alter table public.zonenzutritte enable row level security;
alter table public.journale enable row level security;
alter table public.dokumente enable row level security;
alter table public.maengel enable row level security;

create policy "Eigene Organisation lesen" on public.organisationen
  for select to authenticated using (id = public.meine_organisation_id());
create policy "Profile der Organisation lesen" on public.profile
  for select to authenticated using (organisation_id = public.meine_organisation_id());
create policy "Eigenes Profil aktualisieren" on public.profile
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid() and organisation_id = public.meine_organisation_id());

-- Mitarbeitende dürfen nur ihren Anzeigenamen ändern, niemals Rolle oder Organisation.
revoke update on public.profile from authenticated;
grant update (name) on public.profile to authenticated;

create policy "Baustellen der Organisation lesen" on public.baustellen
  for select to authenticated using (organisation_id = public.meine_organisation_id());
create policy "Admins verwalten Baustellen" on public.baustellen
  for all to authenticated using (organisation_id = public.meine_organisation_id() and public.ist_admin())
  with check (organisation_id = public.meine_organisation_id() and public.ist_admin());

create policy "Team der Organisation lesen" on public.baustellen_team
  for select to authenticated using (
    exists (select 1 from public.baustellen b where b.id = baustelle_id and b.organisation_id = public.meine_organisation_id())
  );
create policy "Admins verwalten Teams" on public.baustellen_team
  for all to authenticated using (public.ist_admin()) with check (public.ist_admin());

create policy "Tageschecks der Organisation" on public.tageschecks
  for all to authenticated using (organisation_id = public.meine_organisation_id())
  with check (organisation_id = public.meine_organisation_id());
create policy "Zonenzutritte der Organisation" on public.zonenzutritte
  for all to authenticated using (organisation_id = public.meine_organisation_id())
  with check (organisation_id = public.meine_organisation_id());
create policy "Journale der Organisation" on public.journale
  for all to authenticated using (organisation_id = public.meine_organisation_id())
  with check (organisation_id = public.meine_organisation_id());
create policy "Dokumente der Organisation" on public.dokumente
  for all to authenticated using (organisation_id = public.meine_organisation_id())
  with check (organisation_id = public.meine_organisation_id());
create policy "Maengel der Organisation" on public.maengel
  for all to authenticated using (organisation_id = public.meine_organisation_id())
  with check (organisation_id = public.meine_organisation_id());

insert into storage.buckets (id, name, public)
values ('baustellendokumente', 'baustellendokumente', false)
on conflict (id) do nothing;

create policy "Dokumente der eigenen Organisation lesen" on storage.objects
  for select to authenticated using (
    bucket_id = 'baustellendokumente'
    and (storage.foldername(name))[1] = public.meine_organisation_id()::text
  );
create policy "Dokumente der eigenen Organisation hochladen" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'baustellendokumente'
    and (storage.foldername(name))[1] = public.meine_organisation_id()::text
  );
create policy "Eigene Dokumente aktualisieren" on storage.objects
  for update to authenticated using (
    bucket_id = 'baustellendokumente'
    and (storage.foldername(name))[1] = public.meine_organisation_id()::text
  );
create policy "Admins loeschen Dokumente" on storage.objects
  for delete to authenticated using (
    bucket_id = 'baustellendokumente'
    and (storage.foldername(name))[1] = public.meine_organisation_id()::text
    and public.ist_admin()
  );

-- ===== supabase/migrations/002_shared_app_records.sql =====
-- Shared, versioned application documents. Existing browser data is NOT imported automatically.
create table public.app_records (
  organisation_id uuid not null references public.organisationen(id),
  key text not null,
  value text,
  version bigint not null default 1,
  updated_by uuid not null references auth.users(id),
  updated_at timestamptz not null default now(),
  primary key (organisation_id,key)
);
create table public.app_write_receipts (
  organisation_id uuid not null references public.organisationen(id),
  request_id uuid not null,
  user_id uuid not null references auth.users(id),
  result jsonb not null,
  created_at timestamptz not null default now(),
  primary key (organisation_id,request_id)
);
alter table public.app_records enable row level security;
alter table public.app_write_receipts enable row level security;
revoke all on public.app_records, public.app_write_receipts from anon, authenticated;
grant select on public.app_records to authenticated;
create policy "Active project staff read shared records" on public.app_records
for select to authenticated using (
  organisation_id = public.meine_organisation_id()
  and exists(select 1 from public.profile where id=auth.uid() and aktiv and rolle in ('admin','vorarbeiter'))
);

create or replace function public.save_app_records(p_request uuid, p_changes jsonb)
returns jsonb language plpgsql security definer set search_path=public
as $$
declare
  org uuid;
  role_name text;
  item jsonb;
  record_key text;
  record_value text;
  old_value text;
  old_version bigint;
  result jsonb := '[]'::jsonb;
  receipt jsonb;
  receipt_user uuid;
  seen text[] := array[]::text[];
begin
  select organisation_id,rolle into org,role_name from public.profile
    where id=auth.uid() and aktiv and rolle in ('admin','vorarbeiter');
  if org is null then raise exception 'FORBIDDEN'; end if;
  if p_request is null or jsonb_typeof(p_changes) is distinct from 'array'
    or jsonb_array_length(p_changes) not between 1 and 100 then raise exception 'INVALID_BATCH'; end if;
  -- Serialize writes per organisation, including first creation of a record.
  perform 1 from public.organisationen where id=org for update;
  select r.result,r.user_id into receipt,receipt_user from public.app_write_receipts r
    where organisation_id=org and request_id=p_request;
  if found then
    if receipt_user <> auth.uid() then raise exception 'FORBIDDEN'; end if;
    return receipt;
  end if;
  for item in select * from jsonb_array_elements(p_changes) loop
    record_key := item->>'key';
    record_value := item->>'value';
    if record_key is null or length(record_key)>200 or record_key=any(seen)
      or record_key !~ '^(baustellen|mitarbeiter|instruktionshistorie|kalender-events|((baustellen-mitarbeiter|journal|suva-audit|maengel|as10|zonenplan|dokumente|tagescheck|sanierungsplan|zonenzutritt|geraete)-[A-Za-z0-9_-]+))$'
      then raise exception 'INVALID_KEY'; end if;
    seen := array_append(seen,record_key);
    if record_value is not null then
      if octet_length(record_value)>20000000 then raise exception 'RECORD_TOO_LARGE'; end if;
      perform record_value::jsonb;
    end if;
    old_version := 0; old_value := null;
    select version,value into old_version,old_value from public.app_records where organisation_id=org and key=record_key;
    old_version := coalesce(old_version,0);
    if (item->>'version') is null or (item->>'version')::bigint <> old_version then raise exception 'CONFLICT'; end if;
    if role_name <> 'admin' then
      if record_key='mitarbeiter' or record_key like 'baustellen-mitarbeiter-%' then raise exception 'FORBIDDEN'; end if;
      -- Foremen may update checklist contents, never project identity or core fields.
      if record_key='baustellen' then
        if old_value is null or record_value is null
          or jsonb_typeof(record_value::jsonb)<>'array' then raise exception 'FORBIDDEN'; end if;
        if (select coalesce(jsonb_agg(x-'checklisten'-'fortschritt' order by x->>'id'),'[]'::jsonb) from jsonb_array_elements(old_value::jsonb) x)
          is distinct from
          (select coalesce(jsonb_agg(x-'checklisten'-'fortschritt' order by x->>'id'),'[]'::jsonb) from jsonb_array_elements(record_value::jsonb) x)
          then raise exception 'FORBIDDEN'; end if;
      end if;
    end if;
    insert into public.app_records(organisation_id,key,value,version,updated_by)
      values(org,record_key,record_value,old_version+1,auth.uid())
      on conflict(organisation_id,key) do update set value=excluded.value,version=excluded.version,
        updated_by=excluded.updated_by,updated_at=now();
    result := result || jsonb_build_array(jsonb_build_object('key',record_key,'value',record_value,'version',old_version+1));
  end loop;
  insert into public.app_write_receipts(organisation_id,request_id,user_id,result)
    values(org,p_request,auth.uid(),result);
  return result;
end;
$$;
revoke all on function public.save_app_records(uuid,jsonb) from public,anon;
grant execute on function public.save_app_records(uuid,jsonb) to authenticated;

-- ===== supabase/migrations/003_lock_legacy_writes.sql =====
-- This release writes exclusively through save_app_records. The normalized tables
-- from 001 are reserved for a later migration and must not form a second write path.
revoke insert,update,delete on public.baustellen,public.baustellen_team,
 public.tageschecks,public.zonenzutritte,public.journale,public.dokumente,public.maengel
 from anon,authenticated;

-- ===== supabase/migrations/004_v2_baustellenordner.sql =====
-- Version 2: digitaler Baustellenordner.
-- 1. Neue Datensaetze v2-stamm (Stammdaten, nur Projektleitung) und v2-bs-<id> (je Baustelle).
-- 2. Suva-Nachweis: Jede gespeicherte Version wird unveraenderbar in app_record_history abgelegt.
--    Niemand (auch keine Admins ueber die API) kann diese Historie aendern oder loeschen.

create table if not exists public.app_record_history (
  id bigint generated always as identity primary key,
  organisation_id uuid not null references public.organisationen(id),
  key text not null,
  version bigint not null,
  value text,
  changed_by uuid not null references auth.users(id),
  changed_at timestamptz not null default now(),
  request_id uuid not null,
  unique (organisation_id,key,version)
);
alter table public.app_record_history enable row level security;
revoke all on public.app_record_history from anon, authenticated;
grant select on public.app_record_history to authenticated;
create policy "Admins read history of their organisation" on public.app_record_history
for select to authenticated using (
  organisation_id = public.meine_organisation_id()
  and exists(select 1 from public.profile where id=auth.uid() and aktiv and rolle='admin')
);

create or replace function public.save_app_records(p_request uuid, p_changes jsonb)
returns jsonb language plpgsql security definer set search_path=public
as $$
declare
  org uuid;
  role_name text;
  item jsonb;
  record_key text;
  record_value text;
  old_value text;
  old_version bigint;
  result jsonb := '[]'::jsonb;
  receipt jsonb;
  receipt_user uuid;
  seen text[] := array[]::text[];
begin
  select organisation_id,rolle into org,role_name from public.profile
    where id=auth.uid() and aktiv and rolle in ('admin','vorarbeiter');
  if org is null then raise exception 'FORBIDDEN'; end if;
  if p_request is null or jsonb_typeof(p_changes) is distinct from 'array'
    or jsonb_array_length(p_changes) not between 1 and 100 then raise exception 'INVALID_BATCH'; end if;
  -- Serialize writes per organisation, including first creation of a record.
  perform 1 from public.organisationen where id=org for update;
  select r.result,r.user_id into receipt,receipt_user from public.app_write_receipts r
    where organisation_id=org and request_id=p_request;
  if found then
    if receipt_user <> auth.uid() then raise exception 'FORBIDDEN'; end if;
    return receipt;
  end if;
  for item in select * from jsonb_array_elements(p_changes) loop
    record_key := item->>'key';
    record_value := item->>'value';
    if record_key is null or length(record_key)>200 or record_key=any(seen)
      or record_key !~ '^(baustellen|mitarbeiter|instruktionshistorie|kalender-events|v2-stamm|v2-bs-[A-Za-z0-9_-]+|((baustellen-mitarbeiter|journal|suva-audit|maengel|as10|zonenplan|dokumente|tagescheck|sanierungsplan|zonenzutritt|geraete)-[A-Za-z0-9_-]+))$'
      then raise exception 'INVALID_KEY'; end if;
    seen := array_append(seen,record_key);
    if record_value is not null then
      if octet_length(record_value)>20000000 then raise exception 'RECORD_TOO_LARGE'; end if;
      perform record_value::jsonb;
    end if;
    old_version := 0; old_value := null;
    select version,value into old_version,old_value from public.app_records where organisation_id=org and key=record_key;
    old_version := coalesce(old_version,0);
    if (item->>'version') is null or (item->>'version')::bigint <> old_version then raise exception 'CONFLICT'; end if;
    if role_name <> 'admin' then
      if record_key in ('mitarbeiter','v2-stamm') or record_key like 'baustellen-mitarbeiter-%' then raise exception 'FORBIDDEN'; end if;
      -- Vorarbeiter fuehren alle Protokolle vor Ort, legen aber keine Baustellen an, loeschen keine
      -- und aendern weder Kopfdaten noch Team.
      if record_key like 'v2-bs-%' then
        if old_value is null or record_value is null then raise exception 'FORBIDDEN'; end if;
        if jsonb_typeof(record_value::jsonb)<>'object' then raise exception 'INVALID_RECORD'; end if;
        if (select jsonb_object_agg(k, old_value::jsonb->k) from unnest(array['id','nr','name','adresse','ort','start','ende','art','bauherr','fachbauleitung','team','angelegt']) k)
          is distinct from
           (select jsonb_object_agg(k, record_value::jsonb->k) from unnest(array['id','nr','name','adresse','ort','start','ende','art','bauherr','fachbauleitung','team','angelegt']) k)
          then raise exception 'FORBIDDEN'; end if;
      end if;
      -- Foremen may update checklist contents, never project identity or core fields.
      if record_key='baustellen' then
        if old_value is null or record_value is null
          or jsonb_typeof(record_value::jsonb)<>'array' then raise exception 'FORBIDDEN'; end if;
        if (select coalesce(jsonb_agg(x-'checklisten'-'fortschritt' order by x->>'id'),'[]'::jsonb) from jsonb_array_elements(old_value::jsonb) x)
          is distinct from
          (select coalesce(jsonb_agg(x-'checklisten'-'fortschritt' order by x->>'id'),'[]'::jsonb) from jsonb_array_elements(record_value::jsonb) x)
          then raise exception 'FORBIDDEN'; end if;
      end if;
    end if;
    insert into public.app_records(organisation_id,key,value,version,updated_by)
      values(org,record_key,record_value,old_version+1,auth.uid())
      on conflict(organisation_id,key) do update set value=excluded.value,version=excluded.version,
        updated_by=excluded.updated_by,updated_at=now();
    insert into public.app_record_history(organisation_id,key,version,value,changed_by,request_id)
      values(org,record_key,old_version+1,record_value,auth.uid(),p_request);
    result := result || jsonb_build_array(jsonb_build_object('key',record_key,'value',record_value,'version',old_version+1));
  end loop;
  insert into public.app_write_receipts(organisation_id,request_id,user_id,result)
    values(org,p_request,auth.uid(),result);
  return result;
end;
$$;
revoke all on function public.save_app_records(uuid,jsonb) from public,anon;
grant execute on function public.save_app_records(uuid,jsonb) to authenticated;

-- ===== supabase/migrations/005_v2_dateiablage.sql =====
-- Dateiablage fuer Fotos, PDFs und Unterschriften des digitalen Baustellenordners.
-- Pfad: <organisation_id>/<baustelle>/<datei-id>-<name>. Dateien koennen hochgeladen und gelesen,
-- aber nicht ueberschrieben oder geloescht werden (Nachweis fuer die Suva).
insert into storage.buckets (id, name, public, file_size_limit)
values ('baustellenordner', 'baustellenordner', false, 26214400)
on conflict (id) do nothing;

create policy "Ordner lesen" on storage.objects for select to authenticated using (
  bucket_id = 'baustellenordner'
  and (storage.foldername(name))[1] = public.meine_organisation_id()::text
  and exists(select 1 from public.profile where id=auth.uid() and aktiv and rolle in ('admin','vorarbeiter'))
);
create policy "Ordner hochladen" on storage.objects for insert to authenticated with check (
  bucket_id = 'baustellenordner'
  and (storage.foldername(name))[1] = public.meine_organisation_id()::text
  and exists(select 1 from public.profile where id=auth.uid() and aktiv and rolle in ('admin','vorarbeiter'))
);
