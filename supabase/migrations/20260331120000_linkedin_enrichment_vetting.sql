-- LinkedIn OAuth sync, async enrichment jobs, and AI vetting reports (Layer 1–3)
-- Run in Supabase SQL Editor or via CLI migrate.

-- Synced profile from LinkedIn OIDC (Layer 1). auth.users remains canonical identity.
create table if not exists public.linkedin_oauth_accounts (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid not null references auth.users (id) on delete cascade,
  linkedin_sub text not null unique,
  email text,
  full_name text,
  picture_url text,
  raw_userinfo jsonb,
  access_token text,
  refresh_token text,
  token_expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (auth_user_id)
);

create index if not exists idx_linkedin_oauth_accounts_auth_user on public.linkedin_oauth_accounts (auth_user_id);

-- Async enrichment (Layer 2). idempotency_key = hash(user_id + profile_url) to save API credits.
create table if not exists public.enrichment_jobs (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid not null references auth.users (id) on delete cascade,
  linkedin_profile_url text not null,
  status text not null check (status in ('queued', 'processing', 'complete', 'failed')),
  provider text not null default 'proxycurl',
  raw_json jsonb,
  error_code text,
  error_message text,
  idempotency_key text not null unique,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create index if not exists idx_enrichment_jobs_auth_user on public.enrichment_jobs (auth_user_id);
create index if not exists idx_enrichment_jobs_status on public.enrichment_jobs (status);

-- AI vetting output (Layer 3)
create table if not exists public.investor_vetting_reports (
  auth_user_id uuid primary key references auth.users (id) on delete cascade,
  enrichment_job_id uuid references public.enrichment_jobs (id) on delete set null,
  investment_thesis text,
  preferred_stage text,
  habits_and_red_flags jsonb,
  raw_ai_output jsonb,
  updated_at timestamptz not null default now()
);

alter table public.linkedin_oauth_accounts enable row level security;
alter table public.enrichment_jobs enable row level security;
alter table public.investor_vetting_reports enable row level security;

-- Users can read their own rows (no token columns needed in select — use views if desired)
create policy "linkedin_oauth_select_own"
  on public.linkedin_oauth_accounts for select
  using (auth.uid() = auth_user_id);

create policy "enrichment_jobs_select_own"
  on public.enrichment_jobs for select
  using (auth.uid() = auth_user_id);

create policy "vetting_reports_select_own"
  on public.investor_vetting_reports for select
  using (auth.uid() = auth_user_id);

-- Inserts/updates from server use service role (bypass RLS). No client write policies.

comment on table public.linkedin_oauth_accounts is 'Layer 1: LinkedIn OIDC profile + tokens (server-only writes)';
comment on table public.enrichment_jobs is 'Layer 2: Proxycurl/Apollo enrichment jobs';
comment on table public.investor_vetting_reports is 'Layer 3: Structured AI vetting from enrichment JSON';
