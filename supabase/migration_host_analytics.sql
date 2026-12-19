-- Migration: owner-only server-aggregated host analytics and diagnostics RPCs
-- ---------------------------------------------------------------------------
-- Run AFTER migration_final_upgrade.sql and migration_token_usage.sql.
-- Every RPC enforces public.is_host_owner() server-side and never returns
-- student emails, raw prompts, document contents, or secrets.
-- ---------------------------------------------------------------------------

create or replace function public.get_host_analytics(
  p_start timestamptz,
  p_end timestamptz default now()
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, auth
as $$
declare
  v_start timestamptz := coalesce(p_start, now() - interval '30 days');
  v_end timestamptz := coalesce(p_end, now());
  v_now timestamptz := now();
  v_users jsonb;
  v_ai jsonb;
  v_uploads jsonb;
  v_browser jsonb;
  v_feature_adoption jsonb;
  v_daily_series jsonb;
begin
  if not public.is_host_owner() then
    raise exception 'Forbidden' using errcode = '42501';
  end if;

  with reg as (
    select id, created_at from auth.users
  ),
  active_events as (
    select distinct user_id, created_at::date as day
    from public.study_site_events
    where user_id is not null and created_at >= v_now - interval '30 days'
  ),
  user_days as (
    select user_id, count(distinct day) as active_days
    from active_events
    group by user_id
  ),
  activated as (
    select distinct user_id from public.study_sessions where created_at between v_start and v_end
  )
  select jsonb_build_object(
    'totalRegistered', (select count(*) from reg),
    'newInRange', (select count(*) from reg where created_at between v_start and v_end),
    'dau', (select count(distinct user_id) from active_events where day >= (v_now - interval '1 day')::date),
    'wau', (select count(distinct user_id) from active_events where day >= (v_now - interval '7 days')::date),
    'mau', (select count(distinct user_id) from active_events),
    'returningUsers', (select count(*) from user_days where active_days >= 2),
    'onboardingCompleted', (select count(*) from public.study_user_onboarding where completed_at is not null),
    'activatedUsers', (select count(*) from activated),
    'studiosCreated', (select count(*) from public.study_sessions where created_at between v_start and v_end),
    'sourceUploads', (select count(*) from public.study_files where created_at between v_start and v_end)
  ) into v_users;

  select coalesce(jsonb_agg(jsonb_build_object(
    'feature', feature,
    'uniqueUsers', unique_users,
    'events', total_events
  ) order by unique_users desc, total_events desc), '[]'::jsonb)
  into v_feature_adoption
  from (
    select feature,
           count(distinct coalesce(user_id::text, visitor_key))::integer as unique_users,
           count(*)::integer as total_events
    from public.study_site_events
    where event_type = 'feature_use'
      and feature is not null
      and created_at between v_start and v_end
    group by feature
    limit 12
  ) f;

  select jsonb_build_object(
    'totalRequests', count(*)::integer,
    'completedRequests', count(*) filter (where status = 'completed')::integer,
    'failedRequests', count(*) filter (where status = 'failed')::integer,
    'cancelledRequests', count(*) filter (where status = 'cancelled')::integer,
    'avgLatencyMs', round(avg(latency_ms) filter (where status = 'completed' and latency_ms is not null))::integer,
    'avgTtftMs', round(avg(ttft_ms) filter (where status = 'completed' and ttft_ms is not null))::integer,
    'tokensConsumed', coalesce(sum(total_tokens) filter (where status in ('completed', 'cancelled')), 0)::bigint,
    'fallbackCount', count(*) filter (where fallback_used)::integer,
    'rateLimitErrors', count(*) filter (where error_class = 'rate_limit')::integer,
    'providerOutages', count(*) filter (where error_class in ('unavailable', 'server', 'timeout'))::integer,
    'byModel', coalesce((
      select jsonb_agg(jsonb_build_object('model', model_key, 'tokens', tokens, 'requests', reqs) order by tokens desc)
      from (
        select coalesce(model, 'unknown') as model_key, sum(total_tokens)::bigint as tokens, count(*)::integer as reqs
        from public.study_ai_token_usage
        where created_at between v_start and v_end and status in ('completed', 'cancelled')
        group by coalesce(model, 'unknown')
        order by tokens desc
        limit 10
      ) bm
    ), '[]'::jsonb),
    'byFeature', coalesce((
      select jsonb_agg(jsonb_build_object('feature', feature_key, 'tokens', tokens, 'requests', reqs) order by tokens desc)
      from (
        select coalesce(nullif(feature, ''), request_type) as feature_key, sum(total_tokens)::bigint as tokens, count(*)::integer as reqs
        from public.study_ai_token_usage
        where created_at between v_start and v_end and status in ('completed', 'cancelled')
        group by coalesce(nullif(feature, ''), request_type)
        order by tokens desc
        limit 10
      ) bf
    ), '[]'::jsonb)
  ) into v_ai
  from public.study_ai_token_usage
  where created_at between v_start and v_end;

  select jsonb_build_object(
    'attempts', count(*) filter (where event_type = 'upload_attempt')::integer,
    'succeeded', count(*) filter (where event_type = 'upload_succeeded')::integer,
    'failed', count(*) filter (where event_type = 'upload_failed')::integer,
    'extractionFailed', count(*) filter (where event_type = 'extraction_failed')::integer,
    'avgTransferMs', round(avg((metadata ->> 'transferMs')::numeric) filter (where event_type = 'upload_succeeded' and (metadata ? 'transferMs')))::integer,
    'avgExtractionMs', round(avg((metadata ->> 'extractionMs')::numeric) filter (where event_type = 'extraction_succeeded' and (metadata ? 'extractionMs')))::integer,
    'topFormats', coalesce((
      select jsonb_agg(jsonb_build_object('format', fmt, 'count', cnt) order by cnt desc)
      from (
        select coalesce(nullif(file_type, ''), 'unknown') as fmt, count(*)::integer as cnt
        from public.study_files
        where created_at between v_start and v_end
        group by coalesce(nullif(file_type, ''), 'unknown')
        order by cnt desc
        limit 8
      ) tf
    ), '[]'::jsonb)
  ) into v_uploads
  from public.study_site_events
  where created_at between v_start and v_end;

  select jsonb_build_object(
    'searches', count(*) filter (where event_type = 'source_search')::integer,
    'imports', count(*) filter (where event_type = 'source_import')::integer,
    'navSuccesses', count(*) filter (where event_type = 'browser_nav')::integer,
    'navFailures', count(*) filter (where event_type = 'browser_nav_failed')::integer,
    'avgLoadMs', round(avg((metadata ->> 'elapsedMs')::numeric) filter (where event_type in ('browser_nav', 'source_search') and (metadata ? 'elapsedMs')))::integer
  ) into v_browser
  from public.study_site_events
  where created_at between v_start and v_end;

  select coalesce(jsonb_agg(jsonb_build_object(
    'day', to_char(d.day, 'YYYY-MM-DD'),
    'activeUsers', coalesce(e.users, 0),
    'aiTokens', coalesce(t.tokens, 0)
  ) order by d.day), '[]'::jsonb)
  into v_daily_series
  from generate_series(date_trunc('day', v_start), date_trunc('day', v_end), interval '1 day') as d(day)
  left join (
    select date_trunc('day', created_at) as day, count(distinct coalesce(user_id::text, visitor_key))::integer as users
    from public.study_site_events
    where created_at between v_start and v_end
    group by 1
  ) e on e.day = d.day
  left join (
    select date_trunc('day', created_at) as day, sum(total_tokens)::bigint as tokens
    from public.study_ai_token_usage
    where created_at between v_start and v_end and status in ('completed', 'cancelled')
    group by 1
  ) t on t.day = d.day;

  return jsonb_build_object(
    'range', jsonb_build_object('start', v_start, 'end', v_end),
    'users', v_users,
    'featureAdoption', v_feature_adoption,
    'ai', v_ai,
    'uploads', v_uploads,
    'browser', v_browser,
    'dailySeries', v_daily_series
  );
end;
$$;

revoke all on function public.get_host_analytics(timestamptz, timestamptz) from public;
grant execute on function public.get_host_analytics(timestamptz, timestamptz) to authenticated;

create or replace function public.get_host_diagnostics()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_host_owner() then
    raise exception 'Forbidden' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'recentProviderErrors', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id,
        'model', model,
        'provider', provider,
        'errorClass', error_class,
        'requestType', request_type,
        'latencyMs', latency_ms,
        'createdAt', created_at
      ) order by created_at desc)
      from (
        select id, model, provider, error_class, request_type, latency_ms, created_at
        from public.study_ai_token_usage
        where status = 'failed'
        order by created_at desc
        limit 15
      ) pe
    ), '[]'::jsonb),
    'failedJobs', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id,
        'action', action,
        'errorCode', error_code,
        'errorMessage', error_message,
        'attempts', attempts,
        'updatedAt', updated_at
      ) order by updated_at desc)
      from (
        select id, action, error_code, error_message, attempts, updated_at
        from public.study_generation_jobs
        where status = 'failed'
        order by updated_at desc
        limit 15
      ) fj
    ), '[]'::jsonb),
    'extractionFailures', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id,
        'fileType', file_type,
        'error', extraction_error,
        'createdAt', created_at
      ) order by created_at desc)
      from (
        select id, file_type, extraction_error, created_at
        from public.study_files
        where extraction_status = 'failed'
        order by created_at desc
        limit 15
      ) ef
    ), '[]'::jsonb),
    'slowBrowserRequests', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id,
        'feature', feature,
        'elapsedMs', (metadata ->> 'elapsedMs')::integer,
        'createdAt', created_at
      ) order by created_at desc)
      from (
        select id, feature, metadata, created_at
        from public.study_site_events
        where event_type in ('browser_nav', 'browser_nav_failed', 'source_search')
          and (metadata ? 'elapsedMs')
          and (metadata ->> 'elapsedMs')::numeric >= 3000
        order by created_at desc
        limit 15
      ) sb
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.get_host_diagnostics() from public;
grant execute on function public.get_host_diagnostics() to authenticated;
