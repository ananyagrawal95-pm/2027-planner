-- 2027 Planner — database schema
-- Run this once in the Supabase SQL Editor (Dashboard → SQL Editor → New query → paste → Run).
--
-- Privacy model: every row belongs to one user, and Row Level Security
-- makes sure people can only ever read or change their own rows.

-- ---------- tables ----------

create table if not exists public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  display_name  text not null default '',
  tagline       text not null default '',
  active_limit  int  not null default 4 check (active_limit between 1 and 20),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table if not exists public.categories (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name        text not null,
  color       text not null,
  position    int  not null default 0,
  created_at  timestamptz not null default now()
);

create table if not exists public.goals (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  category_id  uuid not null references public.categories (id) on delete cascade,
  title        text not null default '',
  status       text not null default 'planned'
               check (status in ('someday', 'planned', 'active', 'done', 'dropped')),
  start_month  smallint not null default 0 check (start_month between 0 and 11),
  end_month    smallint not null default 0 check (end_month between 0 and 11),
  done_means   text  not null default '',
  notes        text  not null default '',
  milestones   jsonb not null default '[]'::jsonb,   -- [{id, text, done}]
  is_demo      boolean not null default false,        -- example goals new users start with
  position     int not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  check (end_month >= start_month)
);

create index if not exists categories_user_idx on public.categories (user_id);
create index if not exists goals_user_idx      on public.goals (user_id);
create index if not exists goals_category_idx  on public.goals (category_id);

-- ---------- keep updated_at fresh ----------

create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

drop trigger if exists profiles_touch on public.profiles;
create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();

drop trigger if exists goals_touch on public.goals;
create trigger goals_touch before update on public.goals
  for each row execute function public.touch_updated_at();

-- ---------- row level security ----------

alter table public.profiles   enable row level security;
alter table public.categories enable row level security;
alter table public.goals      enable row level security;

drop policy if exists "own profile" on public.profiles;
create policy "own profile" on public.profiles
  for all to authenticated
  using      (id = (select auth.uid()))
  with check (id = (select auth.uid()));

drop policy if exists "own categories" on public.categories;
create policy "own categories" on public.categories
  for all to authenticated
  using      (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- A goal can only point at one of your own categories.
drop policy if exists "own goals" on public.goals;
create policy "own goals" on public.goals
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.categories c
                where c.id = category_id and c.user_id = (select auth.uid()))
  );

grant select, insert, update, delete on public.profiles, public.categories, public.goals to authenticated;

-- ---------- end-to-end encryption columns (same as encryption.sql) ----------
alter table public.profiles
  add column if not exists dek_pass     text,
  add column if not exists dek_recovery text;
alter table public.categories add column if not exists secret text;
alter table public.goals      add column if not exists secret text;
