-- Optional. Run after setup.sql to let only these Google accounts START live sessions and CREATE project links.
-- Students can still join a session from its link.
create table if not exists private.live_teachers (email text primary key check (email = lower(email)));

-- Put your teachers here, in lower case:
insert into private.live_teachers values ('teacher@example.com') on conflict do nothing;

create or replace function private.live_teacher_check() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from private.live_teachers t join auth.users u on lower(u.email) = t.email where u.id = auth.uid()) then
    raise exception 'Only teachers can do this' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists live_teacher_check on public.live_sessions;
create trigger live_teacher_check before insert on public.live_sessions for each row execute function private.live_teacher_check();

-- Delete these two lines if students may create their own project links.
drop trigger if exists live_teacher_check on public.shared_projects;
create trigger live_teacher_check before insert on public.shared_projects for each row execute function private.live_teacher_check();
