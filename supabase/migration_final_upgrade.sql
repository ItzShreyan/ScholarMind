-- Migration: ScholarMind final quality & reliability upgrade (foundation)
-- ---------------------------------------------------------------------------
-- Run in the Supabase SQL editor. Additive and idempotent: nothing here drops
-- a column, deletes a row or rewrites user data. Safe to run more than once.
--
-- Order:
--   1. this file                         (tables, columns, public config RPC)
--   2. migration_token_usage.sql         (token reservation / reconciliation RPCs)
--   3. migration_host_analytics.sql      (owner-only aggregation RPCs)
-- ---------------------------------------------------------------------------

-- ===========================================================================
-- 1. Host owners
-- ---------------------------------------------------------------------------
-- RLS policies used to hard-code one email. A table lets SECURITY DEFINER
-- functions check ownership the same way the app's ADMIN_EMAILS does.
-- ===========================================================================

create table if not exists public.study_host_owners (
  email text primary key check (email = lower(trim(email))),
  created_at timestamptz not null default now()
);

alter table public.study_host_owners enable row level security;
-- No policies: only SECURITY DEFINER functions read this table.

insert into public.study_host_owners (email)
values ('shreyanmadi@gmail.com')
on conflict (email) do nothing;

create or replace function public.is_host_owner()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.study_host_owners
    where email = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

revoke all on function public.is_host_owner() from public;
grant execute on function public.is_host_owner() to authenticated;

-- ===========================================================================
-- 2. Site settings: announcements, token allowances, feature switches
-- ===========================================================================

alter table public.study_site_settings
  add column if not exists banner_enabled boolean not null default false,
  add column if not exists banner_text text not null default '',
  add column if not exists banner_type text not null default 'info',
  add column if not exists banner_starts_at timestamptz,
  add column if not exists banner_ends_at timestamptz,
  add column if not exists banner_timezone text not null default 'Europe/London',
  add column if not exists banner_dismissible boolean not null default true,
  add column if not exists banner_audience text not null default 'all',
  add column if not exists banner_revision integer not null default 1,
  add column if not exists token_daily_allowance integer not null default 60000,
  add column if not exists token_monthly_allowance integer not null default 1000000,
  add column if not exists global_daily_token_budget bigint not null default 600000,
  add column if not exists global_monthly_token_budget bigint not null default 15000000,
  add column if not exists max_concurrent_generations integer not null default 2,
  add column if not exists requests_per_minute integer not null default 6,
  add column if not exists feature_flags jsonb not null default '{}'::jsonb;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'study_site_settings_banner_type_check') then
    alter table public.study_site_settings
      add constraint study_site_settings_banner_type_check
      check (banner_type in ('info', 'maintenance', 'warning', 'success'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'study_site_settings_banner_audience_check') then
    alter table public.study_site_settings
      add constraint study_site_settings_banner_audience_check
      check (banner_audience in ('all', 'signed_in', 'signed_out'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'study_site_settings_banner_window_check') then
    alter table public.study_site_settings
      add constraint study_site_settings_banner_window_check
      check (banner_starts_at is null or banner_ends_at is null or banner_ends_at > banner_starts_at);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'study_site_settings_token_limits_check') then
    alter table public.study_site_settings
      add constraint study_site_settings_token_limits_check
      check (
        token_daily_allowance between 1000 and 5000000
        and token_monthly_allowance between token_daily_allowance and 100000000
        and global_daily_token_budget between 10000 and 1000000000
        and global_monthly_token_budget between global_daily_token_budget and 50000000000
        and max_concurrent_generations between 1 and 10
        and requests_per_minute between 1 and 60
      );
  end if;
end $$;

-- The legacy free-form maintenance message is never shown publicly any more
-- unless it is migrated into a deliberate, enabled announcement by the host.
-- Existing text is preserved in maintenance_message; it is not copied.

insert into public.study_site_settings (id) values (true) on conflict (id) do nothing;

-- Signed-out visitors (the auth pages) still need to see an active
-- announcement and which sign-in methods are enabled, but never the internal
-- limits. This function returns only those public fields.
create or replace function public.get_public_site_config()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'banner', case
      when s.banner_enabled
        and length(trim(s.banner_text)) > 0
        and (s.banner_starts_at is null or s.banner_starts_at <= now())
        and (s.banner_ends_at is null or s.banner_ends_at > now())
      then jsonb_build_object(
        'text', s.banner_text,
        'type', s.banner_type,
        'dismissible', s.banner_dismissible,
        'audience', s.banner_audience,
        'revision', s.banner_revision,
        'endsAt', s.banner_ends_at
      )
      else null
    end,
    'features', s.feature_flags,
    'serverTime', now()
  )
  from public.study_site_settings s
  where s.id = true;
$$;

revoke all on function public.get_public_site_config() from public;
grant execute on function public.get_public_site_config() to anon, authenticated;

-- ===========================================================================
-- 3. Token usage ledger
-- ---------------------------------------------------------------------------
-- One row per AI request. Rows are written only by the SECURITY DEFINER
-- functions in migration_token_usage.sql, so a client cannot forge usage.
-- `measurement` is 'verified' only when the provider returned usage metadata.
-- ===========================================================================

create table if not exists public.study_ai_token_usage (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id text not null unique,
  request_type text not null check (request_type in ('chat', 'tool', 'vision', 'research')),
  feature text not null default '',
  tier text not null default 'flash' check (tier in ('flash', 'pro', 'vision', 'study')),
  model text,
  provider text,
  job_id uuid,
  status text not null default 'reserved' check (status in ('reserved', 'completed', 'failed', 'cancelled')),
  reserved_tokens integer not null default 0 check (reserved_tokens >= 0),
  input_tokens integer not null default 0 check (input_tokens >= 0),
  output_tokens integer not null default 0 check (output_tokens >= 0),
  total_tokens integer not null default 0 check (total_tokens >= 0),
  measurement text not null default 'estimated' check (measurement in ('verified', 'estimated')),
  latency_ms integer,
  ttft_ms integer,
  error_class text,
  fallback_used boolean not null default false,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create index if not exists study_ai_token_usage_user_created_idx
  on public.study_ai_token_usage (user_id, created_at desc);
create index if not exists study_ai_token_usage_created_idx
  on public.study_ai_token_usage (created_at desc);
create index if not exists study_ai_token_usage_status_idx
  on public.study_ai_token_usage (status, created_at desc);

alter table public.study_ai_token_usage enable row level security;

drop policy if exists "token usage owner read" on public.study_ai_token_usage;
create policy "token usage owner read"
on public.study_ai_token_usage for select
to authenticated
using (auth.uid() = user_id);

-- ===========================================================================
-- 4. Operational events for host analytics and diagnostics
-- ---------------------------------------------------------------------------
-- New event types; metadata must never contain document contents, prompts,
-- answers, emails or credentials.
-- ===========================================================================

do $$
declare
  constraint_name text;
begin
  select con.conname into constraint_name
  from pg_constraint con
  join pg_class rel on rel.oid = con.conrelid
  join pg_namespace nsp on nsp.oid = rel.relnamespace
  where nsp.nspname = 'public'
    and rel.relname = 'study_site_events'
    and con.contype = 'c'
    and pg_get_constraintdef(con.oid) like '%event_type%';

  if constraint_name is not null then
    execute format('alter table public.study_site_events drop constraint %I', constraint_name);
  end if;

  alter table public.study_site_events
    add constraint study_site_events_event_type_check
    check (event_type in (
      'page_view', 'feature_use', 'source_search', 'source_import',
      'upload_attempt', 'upload_succeeded', 'upload_failed',
      'extraction_succeeded', 'extraction_failed',
      'browser_nav', 'browser_nav_failed',
      'provider_error', 'generation_failed'
    ));
end $$;

-- ===========================================================================
-- 5. Preferences: AI chat, sound, density
-- ===========================================================================

alter table public.study_user_preferences
  add column if not exists ai_model_preference text not null default 'auto',
  add column if not exists ai_learning_mode text not null default 'explain',
  add column if not exists ai_web_research text not null default 'auto',
  add column if not exists ai_response_style text[] not null default '{}'::text[],
  add column if not exists ai_include_studio_context boolean not null default true,
  add column if not exists sound_enabled boolean not null default true,
  add column if not exists chat_density text not null default 'comfortable',
  add column if not exists motion_preference text not null default 'auto';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'study_user_preferences_ai_model_check') then
    alter table public.study_user_preferences
      add constraint study_user_preferences_ai_model_check
      check (ai_model_preference in ('auto', 'flash', 'pro'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'study_user_preferences_ai_web_research_check') then
    alter table public.study_user_preferences
      add constraint study_user_preferences_ai_web_research_check
      check (ai_web_research in ('auto', 'when_requested', 'off'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'study_user_preferences_chat_density_check') then
    alter table public.study_user_preferences
      add constraint study_user_preferences_chat_density_check
      check (chat_density in ('comfortable', 'compact'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'study_user_preferences_motion_preference_check') then
    alter table public.study_user_preferences
      add constraint study_user_preferences_motion_preference_check
      check (motion_preference in ('auto', 'reduced', 'off'));
  end if;
end $$;

-- ===========================================================================
-- 6. Files: partial extraction and warnings
-- ===========================================================================

alter table public.study_files
  add column if not exists extraction_status text not null default 'ready',
  add column if not exists extraction_error text,
  add column if not exists extraction_warnings text[] not null default '{}'::text[],
  add column if not exists page_count integer;

do $$
declare
  constraint_name text;
begin
  select con.conname into constraint_name
  from pg_constraint con
  join pg_class rel on rel.oid = con.conrelid
  join pg_namespace nsp on nsp.oid = rel.relnamespace
  where nsp.nspname = 'public'
    and rel.relname = 'study_files'
    and con.contype = 'c'
    and pg_get_constraintdef(con.oid) like '%extraction_status%';

  if constraint_name is not null then
    execute format('alter table public.study_files drop constraint %I', constraint_name);
  end if;

  alter table public.study_files
    add constraint study_files_extraction_status_check
    check (extraction_status in ('pending', 'processing', 'ready', 'partial', 'failed'));
end $$;
