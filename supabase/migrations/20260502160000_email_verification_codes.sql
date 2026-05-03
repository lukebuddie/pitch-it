-- One-time codes for founder university email verification (API uses service role).

create table if not exists public.email_verification_codes (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  code text not null,
  pitch_id uuid not null references public.pitches (id) on delete cascade,
  expires_at timestamptz not null default (now() + interval '15 minutes'),
  used boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_email_verification_codes_pitch_email
  on public.email_verification_codes (pitch_id, email, used, expires_at desc);

alter table public.email_verification_codes enable row level security;

comment on table public.email_verification_codes is 'Short-lived codes emailed to verify .edu / chapter-domain addresses for pitches.';
