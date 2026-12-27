-- Everything the editor needs: live sessions, shared projects and uploaded files.
-- Run once in Supabase: SQL Editor > New query > paste > Run. Safe to run again.

create schema if not exists private;
grant usage on schema private to authenticated;

create table if not exists public.live_sessions (
  id text primary key default replace(gen_random_uuid()::text, '-', ''),
  title text not null check (char_length(title) between 1 and 120),
  host uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  active_at timestamptz not null default now(),
  ended_at timestamptz
);
create table if not exists public.live_members (
  session_id text not null references public.live_sessions (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  primary key (session_id, user_id)
);
-- Every edit is added as its own row, so two people saving at once can't overwrite each other.
create table if not exists public.live_updates (
  id bigint generated always as identity primary key,
  session_id text not null references public.live_sessions (id) on delete cascade,
  data text not null check (char_length(data) <= 2000000),
  created_at timestamptz not null default now()
);
create index if not exists live_updates_session on public.live_updates (session_id, id);

alter table public.live_sessions enable row level security;
alter table public.live_members enable row level security;
alter table public.live_updates enable row level security;
-- Sessions and members have no policies on purpose: they are only reached through the functions below,
-- so nobody can list sessions or find links that weren't shared with them.
revoke all on public.live_sessions, public.live_members, public.live_updates from anon, authenticated;
grant select, insert on public.live_updates to authenticated;

-- True when the signed-in person has opened this session's link and it's still running.
create or replace function private.live_can_use(sid text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.live_members m join public.live_sessions s on s.id = m.session_id
    where m.session_id = sid and m.user_id = (select auth.uid())
      and s.ended_at is null and s.active_at > now() - interval '30 days');
$$;
revoke all on function private.live_can_use(text) from public, anon;
grant execute on function private.live_can_use(text) to authenticated;

drop policy if exists "live updates read" on public.live_updates;
create policy "live updates read" on public.live_updates for select to authenticated
  using (private.live_can_use(session_id));
drop policy if exists "live updates add" on public.live_updates;
create policy "live updates add" on public.live_updates for insert to authenticated
  with check (private.live_can_use(session_id));

create or replace function private.live_touch() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.live_sessions set active_at = now() where id = new.session_id;
  return null;
end $$;
drop trigger if exists live_touch on public.live_updates;
create trigger live_touch after insert on public.live_updates for each row execute function private.live_touch();

-- Start a session. To let only certain teachers start one, see the README.
create or replace function public.live_create(p_title text, p_data text) returns text
language plpgsql security definer set search_path = '' as $$
declare sid text;
begin
  if auth.uid() is null then raise exception 'sign in first' using errcode = '42501'; end if;
  insert into public.live_sessions (title, host) values (left(coalesce(nullif(trim(p_title), ''), 'Project'), 120), auth.uid())
    returning id into sid;
  insert into public.live_members values (sid, auth.uid());
  insert into public.live_updates (session_id, data) values (sid, p_data);
  return sid;
end $$;

-- Open a link. Anyone signed in who has the link may join while the session is running.
create or replace function public.live_open(p_id text) returns json
language plpgsql security definer set search_path = '' as $$
declare s public.live_sessions;
begin
  if auth.uid() is null then raise exception 'sign in first' using errcode = '42501'; end if;
  select * into s from public.live_sessions where id = p_id;
  if not found then return json_build_object('state', 'missing'); end if;
  if s.ended_at is not null or s.active_at <= now() - interval '30 days' then
    return json_build_object('state', 'ended', 'title', s.title);
  end if;
  insert into public.live_members values (s.id, auth.uid()) on conflict do nothing;
  return json_build_object('state', 'open', 'title', s.title, 'host', s.host = auth.uid());
end $$;

create or replace function public.live_end(p_id text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.live_sessions set ended_at = now() where id = p_id and host = auth.uid() and ended_at is null;
  return found;
end $$;

-- Replaces many small saved edits with one combined edit.
create or replace function public.live_compact(p_id text, p_ids bigint[], p_data text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.live_can_use(p_id) then raise exception 'not in this session' using errcode = '42501'; end if;
  insert into public.live_updates (session_id, data) values (p_id, p_data);
  delete from public.live_updates where session_id = p_id and id = any (p_ids);
end $$;

revoke all on function public.live_create(text, text), public.live_open(text), public.live_end(text),
  public.live_compact(text, bigint[], text) from public, anon;
grant execute on function public.live_create(text, text), public.live_open(text), public.live_end(text),
  public.live_compact(text, bigint[], text) to authenticated;

-- The live channel ("live:<session id>") follows the same rule as the saved edits.
drop policy if exists "live channel listen" on realtime.messages;
create policy "live channel listen" on realtime.messages for select to authenticated
  using (realtime.messages.extension = 'broadcast' and (select realtime.topic()) like 'live:%'
    and private.live_can_use(substr((select realtime.topic()), 6)));
drop policy if exists "live channel send" on realtime.messages;
create policy "live channel send" on realtime.messages for insert to authenticated
  with check (realtime.messages.extension = 'broadcast' and (select realtime.topic()) like 'live:%'
    and private.live_can_use(substr((select realtime.topic()), 6)));

-- ------------------------------------------------------------------ shared projects
create table if not exists public.shared_projects (
  id text primary key default substr(replace(gen_random_uuid()::text, '-', ''), 1, 12),
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  code text not null check (char_length(code) <= 500000),
  files jsonb not null default '{}' check (jsonb_typeof(files) = 'object' and char_length(files::text) <= 100000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists shared_projects_owner on public.shared_projects (owner, updated_at desc);
alter table public.shared_projects enable row level security;
revoke all on public.shared_projects from anon, authenticated;   -- only reached through these functions

-- Anyone with a project's link can see it.
create or replace function public.project_get(p_id text) returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('id', id, 'title', title, 'code', code, 'files', files, 'mine', coalesce(owner = auth.uid(), false))
  from public.shared_projects where id = p_id;
$$;

-- Updates your own project. Anything else is saved as a new project of yours.
create or replace function public.project_save(p_id text, p_title text, p_code text, p_files jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare pid text; t text := left(coalesce(nullif(trim(p_title), ''), 'Project'), 120);
begin
  if auth.uid() is null then raise exception 'sign in first' using errcode = '42501'; end if;
  update public.shared_projects set title = t, code = p_code, files = p_files, updated_at = now()
    where id = p_id and owner = auth.uid() returning id into pid;
  if pid is null then
    insert into public.shared_projects (owner, title, code, files) values (auth.uid(), t, p_code, p_files) returning id into pid;
  end if;
  return pid;
end $$;

create or replace function public.project_mine() returns json
language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(json_build_object('id', id, 'title', title, 'updated_at', updated_at) order by updated_at desc), '[]')
  from public.shared_projects where owner = auth.uid();
$$;

create or replace function public.project_delete(p_id text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.shared_projects where id = p_id and owner = auth.uid();
  return found;
end $$;

revoke all on function public.project_get(text), public.project_save(text, text, text, jsonb), public.project_mine(), public.project_delete(text) from public, anon;
grant execute on function public.project_get(text) to anon, authenticated;
grant execute on function public.project_save(text, text, text, jsonb), public.project_mine(), public.project_delete(text) to authenticated;

-- Uploaded pictures and sounds. Anyone can load a file by its link; people can only add to and remove from their own folder.
insert into storage.buckets (id, name, public, file_size_limit) values ('project-files', 'project-files', true, 10485760) on conflict (id) do nothing;
drop policy if exists "project files add" on storage.objects;
create policy "project files add" on storage.objects for insert to authenticated
  with check (bucket_id = 'project-files' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "project files own" on storage.objects;
create policy "project files own" on storage.objects for select to authenticated
  using (bucket_id = 'project-files' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "project files remove" on storage.objects;
create policy "project files remove" on storage.objects for delete to authenticated
  using (bucket_id = 'project-files' and (storage.foldername(name))[1] = (select auth.uid())::text);
