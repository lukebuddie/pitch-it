-- Per-user term sheet analyzer usage (monthly limits for free tier).

create table if not exists public.term_sheet_analyses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create index if not exists idx_term_sheet_analyses_user_created
  on public.term_sheet_analyses (user_id, created_at desc);

alter table public.term_sheet_analyses enable row level security;

comment on table public.term_sheet_analyses is 'Logged successful term sheet API analyses for usage limits.';
