-- Migration: race-safe token reservation, reconciliation, and student usage summary
-- ---------------------------------------------------------------------------
-- Run AFTER migration_final_upgrade.sql in the Supabase SQL editor.
-- Uses pg_advisory_xact_lock per user + global lock so concurrent requests
-- cannot bypass daily/monthly user allowances or global site token budgets.
-- ---------------------------------------------------------------------------

-- Clean up stale 'reserved' rows older than 15 minutes so a crashed serverless
-- invocation never permanently locks a student's token allowance.
create or replace function public.expire_stale_token_reservations()
returns void
language sql
security definer
set search_path = public
as $$
  update public.study_ai_token_usage
  set status = 'failed',
      error_class = 'timeout',
      reserved_tokens = 0,
      completed_at = now()
  where status = 'reserved'
    and created_at < now() - interval '15 minutes';
$$;

revoke all on function public.expire_stale_token_reservations() from public;

-- Reserve tokens atomically before calling an AI provider.
create or replace function public.reserve_ai_tokens(
  p_request_id text,
  p_request_type text,
  p_feature text,
  p_tier text,
  p_reserved_tokens integer,
  p_job_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_now timestamptz := now();
  v_day_start timestamptz := date_trunc('day', v_now at time zone 'UTC') at time zone 'UTC';
  v_month_start timestamptz := date_trunc('month', v_now at time zone 'UTC') at time zone 'UTC';
  v_day_reset timestamptz := v_day_start + interval '1 day';
  v_month_reset timestamptz := v_month_start + interval '1 month';
  v_settings record;
  v_user_day_used bigint := 0;
  v_user_month_used bigint := 0;
  v_global_day_used bigint := 0;
  v_global_month_used bigint := 0;
  v_recent_rpm integer := 0;
  v_reserve integer := greatest(100, least(coalesce(p_reserved_tokens, 1500), 100000));
begin
  if v_user_id is null then
    return jsonb_build_object('allowed', false, 'reason', 'unauthorized');
  end if;

  -- Serialize reservations per user and globally for the transaction.
  perform pg_advisory_xact_lock(hashtext('ai_tokens_user_' || v_user_id::text));
  perform pg_advisory_xact_lock(hashtext('ai_tokens_global'));

  perform public.expire_stale_token_reservations();

  select
    token_daily_allowance,
    token_monthly_allowance,
    global_daily_token_budget,
    global_monthly_token_budget,
    requests_per_minute
  into v_settings
  from public.study_site_settings
  where id = true;

  if v_settings is null then
    v_settings := row(60000, 1000000, 600000, 15000000, 6);
  end if;

  -- Per-minute anti-spam rate limit
  select count(*)::integer into v_recent_rpm
  from public.study_ai_token_usage
  where user_id = v_user_id
    and created_at >= v_now - interval '1 minute'
    and status in ('reserved', 'completed', 'cancelled');

  if v_recent_rpm >= coalesce(v_settings.requests_per_minute, 6) then
    return jsonb_build_object(
      'allowed', false,
      'reason', 'rate_limit',
      'resetAt', (v_now + interval '1 minute'),
      'dailyAllowance', v_settings.token_daily_allowance,
      'monthlyAllowance', v_settings.token_monthly_allowance
    );
  end if;

  -- User daily & monthly usage (completed/cancelled actuals + in-flight reservations)
  select
    coalesce(sum(case when created_at >= v_day_start then case when status = 'reserved' then reserved_tokens else total_tokens end else 0 end), 0),
    coalesce(sum(case when status = 'reserved' then reserved_tokens else total_tokens end), 0)
  into v_user_day_used, v_user_month_used
  from public.study_ai_token_usage
  where user_id = v_user_id
    and created_at >= v_month_start
    and status in ('reserved', 'completed', 'cancelled');

  if v_user_day_used + v_reserve > v_settings.token_daily_allowance then
    return jsonb_build_object(
      'allowed', false,
      'reason', 'user_daily_exhausted',
      'usedToday', v_user_day_used,
      'usedMonth', v_user_month_used,
      'dailyAllowance', v_settings.token_daily_allowance,
      'monthlyAllowance', v_settings.token_monthly_allowance,
      'resetAt', v_day_reset
    );
  end if;

  if v_user_month_used + v_reserve > v_settings.token_monthly_allowance then
    return jsonb_build_object(
      'allowed', false,
      'reason', 'user_monthly_exhausted',
      'usedToday', v_user_day_used,
      'usedMonth', v_user_month_used,
      'dailyAllowance', v_settings.token_daily_allowance,
      'monthlyAllowance', v_settings.token_monthly_allowance,
      'resetAt', v_month_reset
    );
  end if;

  -- Global site-wide budget check
  select
    coalesce(sum(case when created_at >= v_day_start then case when status = 'reserved' then reserved_tokens else total_tokens end else 0 end), 0),
    coalesce(sum(case when status = 'reserved' then reserved_tokens else total_tokens end), 0)
  into v_global_day_used, v_global_month_used
  from public.study_ai_token_usage
  where created_at >= v_month_start
    and status in ('reserved', 'completed', 'cancelled');

  if v_global_day_used + v_reserve > v_settings.global_daily_token_budget
     or v_global_month_used + v_reserve > v_settings.global_monthly_token_budget then
    return jsonb_build_object(
      'allowed', false,
      'reason', 'global_budget_exhausted',
      'usedToday', v_user_day_used,
      'usedMonth', v_user_month_used,
      'dailyAllowance', v_settings.token_daily_allowance,
      'monthlyAllowance', v_settings.token_monthly_allowance,
      'resetAt', case when v_global_day_used + v_reserve > v_settings.global_daily_token_budget then v_day_reset else v_month_reset end
    );
  end if;

  insert into public.study_ai_token_usage (
    user_id, request_id, request_type, feature, tier, job_id, status, reserved_tokens
  ) values (
    v_user_id,
    p_request_id,
    case when p_request_type in ('chat', 'tool', 'vision', 'research') then p_request_type else 'chat' end,
    coalesce(p_feature, ''),
    case when p_tier in ('flash', 'pro', 'vision', 'study') then p_tier else 'flash' end,
    p_job_id,
    'reserved',
    v_reserve
  )
  on conflict (request_id) do nothing;

  return jsonb_build_object(
    'allowed', true,
    'reason', 'ok',
    'requestId', p_request_id,
    'reservedTokens', v_reserve,
    'usedToday', v_user_day_used + v_reserve,
    'usedMonth', v_user_month_used + v_reserve,
    'dailyAllowance', v_settings.token_daily_allowance,
    'monthlyAllowance', v_settings.token_monthly_allowance,
    'resetAt', v_day_reset
  );
end;
$$;

revoke all on function public.reserve_ai_tokens(text, text, text, text, integer, uuid) from public;
grant execute on function public.reserve_ai_tokens(text, text, text, text, integer, uuid) to authenticated;

-- Reconcile a reservation on completion, cancellation, or failure.
create or replace function public.reconcile_ai_tokens(
  p_request_id text,
  p_status text,
  p_input_tokens integer default 0,
  p_output_tokens integer default 0,
  p_total_tokens integer default 0,
  p_measurement text default 'estimated',
  p_model text default null,
  p_provider text default null,
  p_tier text default null,
  p_latency_ms integer default null,
  p_ttft_ms integer default null,
  p_error_class text default null,
  p_fallback_used boolean default false
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_status text := case when p_status in ('completed', 'failed', 'cancelled') then p_status else 'failed' end;
  v_input integer := case when v_status = 'failed' then 0 else greatest(0, coalesce(p_input_tokens, 0)) end;
  v_output integer := case when v_status = 'failed' then 0 else greatest(0, coalesce(p_output_tokens, 0)) end;
  v_total integer := case when v_status = 'failed' then 0 else greatest(v_input + v_output, coalesce(p_total_tokens, 0)) end;
begin
  if v_user_id is null then
    return;
  end if;

  update public.study_ai_token_usage
  set status = v_status,
      reserved_tokens = 0,
      input_tokens = v_input,
      output_tokens = v_output,
      total_tokens = v_total,
      measurement = case when p_measurement = 'verified' then 'verified' else 'estimated' end,
      model = coalesce(p_model, model),
      provider = coalesce(p_provider, provider),
      tier = case when p_tier in ('flash', 'pro', 'vision', 'study') then p_tier else tier end,
      latency_ms = coalesce(p_latency_ms, latency_ms),
      ttft_ms = coalesce(p_ttft_ms, ttft_ms),
      error_class = p_error_class,
      fallback_used = coalesce(p_fallback_used, false),
      completed_at = now()
  where request_id = p_request_id
    and user_id = v_user_id;
end;
$$;

revoke all on function public.reconcile_ai_tokens(text, text, integer, integer, integer, text, text, text, text, integer, integer, text, boolean) from public;
grant execute on function public.reconcile_ai_tokens(text, text, integer, integer, integer, text, text, text, text, integer, integer, text, boolean) to authenticated;

-- Student-facing AI usage summary for Settings -> AI Usage.
create or replace function public.get_my_ai_usage_summary()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_now timestamptz := now();
  v_day_start timestamptz := date_trunc('day', v_now at time zone 'UTC') at time zone 'UTC';
  v_week_start timestamptz := v_day_start - interval '6 days';
  v_month_start timestamptz := date_trunc('month', v_now at time zone 'UTC') at time zone 'UTC';
  v_settings record;
  v_today bigint := 0;
  v_week bigint := 0;
  v_month bigint := 0;
  v_by_type jsonb := '{}'::jsonb;
  v_by_tier jsonb := '{}'::jsonb;
  v_daily jsonb := '[]'::jsonb;
  v_recent jsonb := '[]'::jsonb;
begin
  if v_user_id is null then
    return null;
  end if;

  select token_daily_allowance, token_monthly_allowance
  into v_settings
  from public.study_site_settings
  where id = true;

  select
    coalesce(sum(case when created_at >= v_day_start then total_tokens else 0 end), 0),
    coalesce(sum(case when created_at >= v_week_start then total_tokens else 0 end), 0),
    coalesce(sum(total_tokens), 0)
  into v_today, v_week, v_month
  from public.study_ai_token_usage
  where user_id = v_user_id
    and created_at >= v_month_start
    and status in ('completed', 'cancelled');

  select coalesce(jsonb_object_agg(k, v), '{}'::jsonb) into v_by_type
  from (
    select request_type as k, sum(total_tokens)::bigint as v
    from public.study_ai_token_usage
    where user_id = v_user_id and created_at >= v_month_start and status in ('completed', 'cancelled')
    group by request_type
  ) t;

  select coalesce(jsonb_object_agg(k, v), '{}'::jsonb) into v_by_tier
  from (
    select tier as k, sum(total_tokens)::bigint as v
    from public.study_ai_token_usage
    where user_id = v_user_id and created_at >= v_month_start and status in ('completed', 'cancelled')
    group by tier
  ) t;

  select coalesce(jsonb_agg(jsonb_build_object('day', d, 'tokens', tokens) order by d), '[]'::jsonb) into v_daily
  from (
    select to_char(gs::date, 'YYYY-MM-DD') as d,
           coalesce(sum(u.total_tokens), 0)::bigint as tokens
    from generate_series(v_day_start - interval '13 days', v_day_start, interval '1 day') gs
    left join public.study_ai_token_usage u
      on u.user_id = v_user_id
      and u.status in ('completed', 'cancelled')
      and u.created_at >= gs
      and u.created_at < gs + interval '1 day'
    group by gs
  ) d;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', id,
    'requestType', request_type,
    'feature', feature,
    'tier', tier,
    'model', model,
    'inputTokens', input_tokens,
    'outputTokens', output_tokens,
    'totalTokens', total_tokens,
    'measurement', measurement,
    'status', status,
    'createdAt', created_at
  ) order by created_at desc), '[]'::jsonb) into v_recent
  from (
    select *
    from public.study_ai_token_usage
    where user_id = v_user_id
      and status in ('completed', 'cancelled')
    order by created_at desc
    limit 20
  ) r;

  return jsonb_build_object(
    'usedToday', v_today,
    'usedWeek', v_week,
    'usedMonth', v_month,
    'dailyAllowance', coalesce(v_settings.token_daily_allowance, 60000),
    'monthlyAllowance', coalesce(v_settings.token_monthly_allowance, 1000000),
    'remainingToday', greatest(0, coalesce(v_settings.token_daily_allowance, 60000) - v_today),
    'remainingMonth', greatest(0, coalesce(v_settings.token_monthly_allowance, 1000000) - v_month),
    'nextDailyResetAt', (v_day_start + interval '1 day'),
    'nextMonthlyResetAt', (v_month_start + interval '1 month'),
    'byType', v_by_type,
    'byTier', v_by_tier,
    'dailyHistory', v_daily,
    'recent', v_recent
  );
end;
$$;

revoke all on function public.get_my_ai_usage_summary() from public;
grant execute on function public.get_my_ai_usage_summary() to authenticated;
