-- =====================================================================
--  Calm Days – WORKOUT TRACKER tables
--  ---------------------------------------------------------------------
--  HOW TO USE: Supabase -> "SQL Editor" -> "New query",
--  paste this WHOLE file and press "Run". You only do this once.
--  It does NOT touch your existing tasks/records tables.
--  It is safe to run again; nothing is deleted.
--
--  Four new tables:
--   1. workout_days       – your weekly plan: one row per weekday
--                           (name like "Full-body Strength A", focus, intensity)
--   2. workout_exercises  – the exercises planned for each weekday,
--                           with SUGGESTED sets / reps / minutes
--   3. workout_sessions   – one row per date you work out (or rest/skip)
--   4. workout_entries    – what you actually did for each exercise
--                           in a session (sets & reps, or cardio minutes)
-- =====================================================================


-- ---------- 1. PLAN: one row per weekday -----------------------------
create table if not exists public.workout_days (
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  weekday    smallint not null check (weekday between 0 and 6),   -- 0 = Sunday ... 6 = Saturday
  name       text not null check (char_length(name) between 1 and 80),
  focus      text not null check (focus in ('strength','cardio','recovery')),
  intensity  text not null default '' check (char_length(intensity) <= 200),
  primary key (user_id, weekday)
);


-- ---------- 2. PLAN: exercises per weekday ----------------------------
create table if not exists public.workout_exercises (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users(id) on delete cascade,
  weekday          smallint not null check (weekday between 0 and 6),
  position         smallint not null default 0,          -- order in the list
  name             text not null check (char_length(name) between 1 and 80),
  -- 'reps' = count repetitions, 'time' = hold for seconds, 'cardio' = minutes (+ distance)
  kind             text not null check (kind in ('reps','time','cardio')),
  per_side         boolean not null default false,       -- lunges, bird dogs, side plank …
  sug_sets         smallint check (sug_sets is null or sug_sets between 1 and 10),
  sug_value        integer  check (sug_value is null or sug_value between 1 and 3600),     -- reps, seconds or minutes
  sug_value_max    integer  check (sug_value_max is null or sug_value_max between 1 and 3600), -- for ranges like 25–30 min
  default_activity text not null default '',             -- cardio: "Cycling", "Brisk walking" …
  optional         boolean not null default false,       -- recovery items: nice, not required
  archived         boolean not null default false,       -- removed from the plan (history is kept)
  created_at       timestamptz not null default now()
);
create index if not exists workout_exercises_user_day_idx on public.workout_exercises (user_id, weekday, position);


-- ---------- 3. SESSIONS: one per date ----------------------------------
create table if not exists public.workout_sessions (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day          date not null,
  weekday      smallint not null check (weekday between 0 and 6),
  workout_name text not null default '',
  focus        text not null default 'strength' check (focus in ('strength','cardio','recovery')),
  -- in_progress = started, not finished yet
  -- completed / partial = finished, all or some exercises done
  -- skipped = you chose to skip;  rest / active_recovery = recovery day choices
  status       text not null default 'in_progress'
               check (status in ('in_progress','completed','partial','skipped','rest','active_recovery')),
  notes        text not null default '' check (char_length(notes) <= 1000),
  created_at   timestamptz not null default now(),
  finished_at  timestamptz,
  unique (user_id, day)
);


-- ---------- 4. ENTRIES: what you actually did --------------------------
create table if not exists public.workout_entries (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  session_id   uuid not null references public.workout_sessions(id) on delete cascade,
  exercise_id  uuid references public.workout_exercises(id) on delete set null,
  position     smallint not null default 0,
  -- a copy of the exercise details at that time (so editing the plan later
  -- never changes your old records)
  name         text not null,
  kind         text not null check (kind in ('reps','time','cardio')),
  per_side     boolean not null default false,
  -- strength: a list like [{"value":12,"done":true},{"value":10,"done":false}]
  sets         jsonb not null default '[]'::jsonb,
  completed    boolean not null default false,
  -- cardio
  activity     text not null default '',
  minutes      numeric(6,1) check (minutes is null or (minutes >= 0 and minutes <= 600)),
  distance_km  numeric(6,2) check (distance_km is null or (distance_km >= 0 and distance_km <= 500)),
  intensity    text not null default '',
  notes        text not null default '' check (char_length(notes) <= 500),
  updated_at   timestamptz not null default now(),
  unique (session_id, exercise_id)
);
create index if not exists workout_entries_exercise_idx on public.workout_entries (user_id, exercise_id);


-- ---------- SECURITY: only you can see / change your rows ---------------
alter table public.workout_days      enable row level security;
alter table public.workout_exercises enable row level security;
alter table public.workout_sessions  enable row level security;
alter table public.workout_entries   enable row level security;

drop policy if exists "own workout days" on public.workout_days;
create policy "own workout days" on public.workout_days
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "own workout exercises" on public.workout_exercises;
create policy "own workout exercises" on public.workout_exercises
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "own workout sessions" on public.workout_sessions;
create policy "own workout sessions" on public.workout_sessions
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "own workout entries" on public.workout_entries;
create policy "own workout entries" on public.workout_entries
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Let logged-in users use the tables (rules above still apply)
grant usage on schema public to authenticated;
grant select, insert, update, delete on table public.workout_days      to authenticated;
grant select, insert, update, delete on table public.workout_exercises to authenticated;
grant select, insert, update, delete on table public.workout_sessions  to authenticated;
grant select, insert, update, delete on table public.workout_entries   to authenticated;

-- Tell Supabase's API about the new tables
notify pgrst, 'reload schema';

-- Done! You should see "Success. No rows returned".
-- Your weekly plan is filled in automatically the first time you open
-- the Workout screen in the app.
