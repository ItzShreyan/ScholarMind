-- Migration: ScholarMind Learning World (dashboard analytics + first-run state)
--
-- Additive only. Safe to run on a live database before the code that reads it
-- ships: every new object is `if not exists`, every column is nullable, and
-- existing rows are only backfilled with facts they already imply.
--
-- Run in the Supabase SQL editor. Nothing here drops, renames or rewrites an
-- existing column, policy or row.

-- ===========================================================================
-- 1. Durable learning activity
-- ---------------------------------------------------------------------------
-- A small append-only log of genuine learning actions that had no durable
-- record anywhere else (quiz answers checked, flashcards flipped, focus
-- blocks completed, revision tasks completed). Anything already persisted in
-- its own table (sources in study_files, tool runs in study_tool_results,
-- SRS reviews in flashcard_reviews) is read from there instead of being
-- duplicated here.
--
-- No document contents, prompts, answers or credentials are ever stored in
-- `metadata`: only small counters such as { "correct": true } or
-- { "minutes": 25 }.
-- ===========================================================================

create table if not exists public.study_learning_activity (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  session_id uuid references public.study_sessions(id) on delete set null,
  activity_type text not null,
  metadata jsonb not null default '{}'::jsonb,
  occurred_at timestamptz not null default now(),
  constraint study_learning_activity_type_check
    check (activity_type in (
      'quiz_answer_checked',
      'flashcard_flipped',
      'flashcard_reviewed',
      'focus_session_completed',
      'revision_task_completed'
    ))
);

create index if not exists study_learning_activity_user_date_idx
on public.study_learning_activity (user_id, occurred_at desc);

create index if not exists study_learning_activity_session_idx
on public.study_learning_activity (session_id, occurred_at desc);

alter table public.study_learning_activity enable row level security;

drop policy if exists "Users can read their own learning activity" on public.study_learning_activity;
create policy "Users can read their own learning activity"
on public.study_learning_activity
for select
to authenticated
using (auth.uid() = user_id);

drop policy if exists "Users can insert their own learning activity" on public.study_learning_activity;
create policy "Users can insert their own learning activity"
on public.study_learning_activity
for insert
to authenticated
with check (auth.uid() = user_id);

-- ===========================================================================
-- 2. First-launch completion marker
-- ---------------------------------------------------------------------------
-- Records that the one-time introduction + dashboard reveal has been seen.
-- `completed_at` says "the study profile was saved"; this column says "the
-- opening sequence has also been seen", which is what stops the introduction
-- replaying on every refresh.
-- ===========================================================================

alter table public.study_user_onboarding
add column if not exists first_launch_completed_at timestamptz;

-- Existing students who already finished onboarding must not be forced
-- through the new introduction. Backfill from the fact already stored.
update public.study_user_onboarding
set first_launch_completed_at = coalesce(completed_at, created_at, now())
where completed_at is not null
  and first_launch_completed_at is null;

-- ===========================================================================
-- 3. Explicit weekly study goal
-- ---------------------------------------------------------------------------
-- Nullable with no default on purpose: ScholarMind must never invent a weekly
-- target and present it as if the student chose it. A percentage toward the
-- goal is only shown once the student has set one.
-- ===========================================================================

alter table public.study_user_preferences
add column if not exists weekly_goal_minutes integer
check (weekly_goal_minutes is null or (weekly_goal_minutes >= 5 and weekly_goal_minutes <= 10080));
