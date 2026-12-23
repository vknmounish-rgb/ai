-- VJCT multi-provider AI router: private usage, health, cache and chat telemetry.
create table if not exists public.ai_provider_usage_windows (
  provider_id text not null,
  window_kind text not null,
  window_started_at timestamptz not null,
  window_ends_at timestamptz not null,
  requests_used bigint not null default 0,
  input_tokens bigint not null default 0,
  output_tokens bigint not null default 0,
  failures bigint not null default 0,
  updated_at timestamptz not null default now(),
  primary key (provider_id, window_kind, window_started_at)
);

create table if not exists public.ai_provider_health (
  provider_id text primary key,
  state text not null default 'not_configured'
    check (state in ('not_configured','healthy','cooling_down','quota_exhausted','credits_exhausted','invalid_key','configuration_error','unavailable')),
  cooldown_until timestamptz,
  last_status integer,
  last_error text,
  last_success_at timestamptz,
  last_used_at timestamptz,
  updated_at timestamptz not null default now()
);

create table if not exists public.ai_chat_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  provider_id text,
  model text,
  status text not null default 'completed',
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  latency_ms integer,
  fallback_count integer not null default 0,
  eval_pass boolean not null default false,
  eval_flags jsonb not null default '[]'::jsonb,
  error_code text,
  created_at timestamptz not null default now()
);

create table if not exists public.ai_chat_cache (
  cache_key text primary key,
  reply text not null,
  provider_id text not null,
  model text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists ai_provider_usage_windows_recent_idx
  on public.ai_provider_usage_windows (provider_id, window_ends_at desc);
create index if not exists ai_chat_events_recent_idx
  on public.ai_chat_events (created_at desc);
create index if not exists ai_chat_cache_expiry_idx
  on public.ai_chat_cache (expires_at);

alter table public.ai_provider_usage_windows enable row level security;
alter table public.ai_provider_health enable row level security;
alter table public.ai_chat_events enable row level security;
alter table public.ai_chat_cache enable row level security;

revoke all on public.ai_provider_usage_windows from anon, authenticated;
revoke all on public.ai_provider_health from anon, authenticated;
revoke all on public.ai_chat_events from anon, authenticated;
revoke all on public.ai_chat_cache from anon, authenticated;
grant all on public.ai_provider_usage_windows to service_role;
grant all on public.ai_provider_health to service_role;
grant all on public.ai_chat_events to service_role;
grant all on public.ai_chat_cache to service_role;

create or replace function public.record_ai_provider_usage(
  p_provider_id text,
  p_window_kind text,
  p_window_started_at timestamptz,
  p_window_ends_at timestamptz,
  p_input_tokens bigint default 0,
  p_output_tokens bigint default 0,
  p_status integer default 200,
  p_error text default null,
  p_state text default 'healthy',
  p_cooldown_until timestamptz default null
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.ai_provider_usage_windows (
    provider_id, window_kind, window_started_at, window_ends_at,
    requests_used, input_tokens, output_tokens, failures, updated_at
  ) values (
    p_provider_id, p_window_kind, p_window_started_at, p_window_ends_at,
    1, greatest(p_input_tokens,0), greatest(p_output_tokens,0),
    case when p_status >= 400 then 1 else 0 end, now()
  )
  on conflict (provider_id, window_kind, window_started_at) do update set
    requests_used = public.ai_provider_usage_windows.requests_used + 1,
    input_tokens = public.ai_provider_usage_windows.input_tokens + greatest(p_input_tokens,0),
    output_tokens = public.ai_provider_usage_windows.output_tokens + greatest(p_output_tokens,0),
    failures = public.ai_provider_usage_windows.failures + case when p_status >= 400 then 1 else 0 end,
    window_ends_at = excluded.window_ends_at,
    updated_at = now();

  insert into public.ai_provider_health (
    provider_id, state, cooldown_until, last_status, last_error,
    last_success_at, last_used_at, updated_at
  ) values (
    p_provider_id, p_state, p_cooldown_until, p_status,
    left(p_error,500), case when p_status < 400 then now() else null end,
    now(), now()
  )
  on conflict (provider_id) do update set
    state = excluded.state,
    cooldown_until = excluded.cooldown_until,
    last_status = excluded.last_status,
    last_error = excluded.last_error,
    last_success_at = case when excluded.last_status < 400 then now()
                           else public.ai_provider_health.last_success_at end,
    last_used_at = now(),
    updated_at = now();
end;
$$;

revoke all on function public.record_ai_provider_usage(text,text,timestamptz,timestamptz,bigint,bigint,integer,text,text,timestamptz) from public, anon, authenticated;
grant execute on function public.record_ai_provider_usage(text,text,timestamptz,timestamptz,bigint,bigint,integer,text,text,timestamptz) to service_role;
