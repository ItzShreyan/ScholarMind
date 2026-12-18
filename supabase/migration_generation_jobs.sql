-- Migration: durable AI generation jobs
-- Run this in the Supabase SQL editor.
--
-- A study-tool generation (notes, flashcards, quiz, exam...) used to live only
-- in the open Studio component's state: closing the panel or navigating lost
-- it. This table makes the job durable so the student can leave and come back.
--
-- The job stores only what is needed to resume safely: the action, the studio,
-- a short focus prompt and the idempotency key. No document contents are copied
-- here — the worker reads the studio's sources at run time.

create table if not exists public.study_generation_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  session_id uuid not null references public.study_sessions(id) on delete cascade,
  action text not null,
  status text not null default 'queued'
    check (status in ('queued', 'running', 'completed', 'failed', 'cancelled')),
  progress_stage text,
  result_id text references public.study_tool_results(id) on delete set null,
  input jsonb not null default '{}'::jsonb,
  error_code text,
  error_message text,
  idempotency_key text not null,
  attempts integer not null default 0,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (user_id, idempotency_key)
);

create index if not exists study_generation_jobs_user_session_idx
  on public.study_generation_jobs (user_id, session_id, created_at desc);

create index if not exists study_generation_jobs_status_idx
  on public.study_generation_jobs (status, updated_at);

alter table public.study_generation_jobs enable row level security;

drop policy if exists "generation jobs owner access" on public.study_generation_jobs;
create policy "generation jobs owner access"
on public.study_generation_jobs for all
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

-- Keep updated_at fresh on every write.
create or replace function public.touch_generation_job_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_generation_jobs_touch on public.study_generation_jobs;
create trigger trg_generation_jobs_touch
before update on public.study_generation_jobs
for each row execute function public.touch_generation_job_updated_at();

-- Housekeeping: delete finished jobs older than 7 days. Safe to call from a
-- cron / SQL task; does not touch queued or running work.
create or replace function public.cleanup_old_generation_jobs()
returns void language sql security definer as $$
  delete from public.study_generation_jobs
  where status in ('completed', 'failed', 'cancelled')
    and completed_at is not null
    and completed_at < now() - interval '7 days';
$$;
