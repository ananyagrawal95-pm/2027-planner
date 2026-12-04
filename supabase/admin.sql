-- 2027 Planner — admin tools
-- Run this once in the Supabase SQL Editor, after schema.sql.
--
-- How it's kept safe:
--  * Admins are listed in public.admins. That table has RLS on and no policies,
--    so nobody can read or change it through the API — only from the SQL Editor.
--  * The admin functions run with elevated rights (security definer) but refuse
--    anyone who isn't in public.admins.
--
-- To make yourself an admin, run this in the SQL Editor (with your own email):
--   insert into public.admins (user_id) select id from auth.users where email = 'you@example.com';

create table if not exists public.admins (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now()
);
alter table public.admins enable row level security;
revoke all on public.admins from anon, authenticated;

-- Is the signed-in person an admin? (Used to show the Admin link.)
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.admins where user_id = (select auth.uid()));
$$;

-- Every account, newest first, with a little context.
create or replace function public.admin_list_users()
returns table (
  id               uuid,
  email            text,
  display_name     text,
  created_at       timestamptz,
  last_sign_in_at  timestamptz,
  goal_count       bigint,
  is_admin         boolean
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  return query
    select u.id, u.email::text, coalesce(p.display_name, ''), u.created_at, u.last_sign_in_at,
           (select count(*) from public.goals g where g.user_id = u.id),
           exists (select 1 from public.admins a where a.user_id = u.id)
    from auth.users u
    left join public.profiles p on p.id = u.id
    order by u.created_at desc;
end $$;

-- Permanently delete an account. Their profile, categories and goals go with it (on delete cascade).
create or replace function public.admin_delete_user(target uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  if target = (select auth.uid()) then
    raise exception 'You can''t delete your own account from here.';
  end if;
  delete from auth.users where id = target;
end $$;

revoke execute on function public.is_admin(), public.admin_list_users(), public.admin_delete_user(uuid) from public, anon;
grant  execute on function public.is_admin(), public.admin_list_users(), public.admin_delete_user(uuid) to authenticated;
