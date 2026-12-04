-- 2027 Planner — end-to-end encryption (run once, after schema.sql)
--
-- Goal and category contents are encrypted in the browser and stored in `secret`.
-- The database never sees the plain text, and the old plain-text columns are left empty.
-- Profiles store the person's data key only in wrapped (encrypted) form.

alter table public.profiles
  add column if not exists dek_pass     text,   -- data key, wrapped with the planner passphrase
  add column if not exists dek_recovery text;   -- data key, wrapped with the recovery key

alter table public.categories add column if not exists secret text;   -- encrypted {name}
alter table public.goals      add column if not exists secret text;   -- encrypted {title, doneMeans, notes, milestones}
