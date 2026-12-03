-- =====================================================================
--  Calm Days – database setup
--  ---------------------------------------------------------------------
--  HOW TO USE: In Supabase, open "SQL Editor" -> "New query",
--  paste this WHOLE file, and press "Run". You only do this once.
--
--  It creates two tables:
--    1. tasks    – the things you want to do (name, category, which days)
--    2. records  – one row per task per day (done?, note, minutes)
--
--  "Row Level Security" (RLS) makes sure that only YOU (the logged-in
--  user) can read or change your own rows. Without it, anyone with the
--  public key could read the data – so please don't skip that part.
-- =====================================================================


-- ---------- 1. TASKS ------------------------------------------------
create table if not exists public.tasks (
  id          uuid primary key default gen_random_uuid(),
  -- auth.uid() = the id of whoever is logged in. Filled automatically.
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 80),
  category    text not null check (category in ('Career','Money','Health','Fun','Learning')),
  -- 'daily' = every day, 'weekdays' = only the days listed in "weekdays"
  frequency   text not null default 'daily' check (frequency in ('daily','weekdays')),
  -- Day numbers like JavaScript uses them: 0=Sun, 1=Mon ... 6=Sat
  weekdays    smallint[] not null default '{}',
  archived    boolean not null default false,
  created_at  timestamptz not null default now()
);


-- ---------- 2. RECORDS ----------------------------------------------
create table if not exists public.records (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  task_id     uuid not null references public.tasks(id) on delete cascade,
  day         date not null,                 -- the calendar day, e.g. 2026-12-03
  done        boolean not null default false,
  note        text not null default '' check (char_length(note) <= 500),
  minutes     integer check (minutes is null or (minutes >= 0 and minutes <= 1440)),
  updated_at  timestamptz not null default now(),
  -- Only ONE record per task per day (so saving again just updates it)
  unique (task_id, day)
);

-- Makes "give me all records between two dates" fast
create index if not exists records_user_day_idx on public.records (user_id, day);


-- ---------- 3. SECURITY (Row Level Security) -------------------------
alter table public.tasks   enable row level security;
alter table public.records enable row level security;

-- Tasks: you can see / add / change / delete only your own tasks
drop policy if exists "own tasks" on public.tasks;
create policy "own tasks" on public.tasks
  for all
  using      (user_id = auth.uid())
  with check (user_id = auth.uid());

-- Records: same rule
drop policy if exists "own records" on public.records;
create policy "own records" on public.records
  for all
  using      (user_id = auth.uid())
  with check (user_id = auth.uid());

-- ---------- 4. LET LOGGED-IN USERS USE THE TABLES ----------------------
-- (Some newer Supabase projects don't do this automatically.
--  The security rules above still limit you to your own rows.)
grant usage on schema public to authenticated;
grant select, insert, update, delete on table public.tasks   to authenticated;
grant select, insert, update, delete on table public.records to authenticated;

-- ---------- 5. TELL SUPABASE'S API ABOUT THE NEW TABLES ------------------
notify pgrst, 'reload schema';

-- Done! You should see "Success. No rows returned".
-- It's safe to run this whole file again at any time; nothing is deleted.
