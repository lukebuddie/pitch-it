-- Platform foundation: pitch metadata, notifications, tiers, university chapters.

-- 1) pitches — new columns
alter table public.pitches
  add column if not exists skill_seeking text,
  add column if not exists one_liner text,
  add column if not exists university text,
  add column if not exists university_email text,
  add column if not exists university_email_verified boolean not null default false,
  add column if not exists share_token text,
  add column if not exists is_quick_post boolean not null default false;

-- Backfill share_token for any existing rows that are null (unique per row).
update public.pitches
set share_token = encode(gen_random_bytes(6), 'hex')
where share_token is null;

-- Unique constraint on share_token (one partial unique index if duplicates possible — use constraint).
do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'pitches_share_token_key'
      and conrelid = 'public.pitches'::regclass
  ) then
    alter table public.pitches add constraint pitches_share_token_key unique (share_token);
  end if;
end
$$;

alter table public.pitches
  alter column share_token set default encode(gen_random_bytes(6), 'hex');

alter table public.pitches
  alter column share_token set not null;

comment on column public.pitches.skill_seeking is 'Co-founder skill the founder is seeking (e.g. engineer, designer).';
comment on column public.pitches.one_liner is 'Single-sentence idea summary for quick-post and card previews.';
comment on column public.pitches.university is 'Founder university or institution.';
comment on column public.pitches.university_email is 'Verified .edu email.';
comment on column public.pitches.university_email_verified is 'Whether university_email has been verified.';
comment on column public.pitches.share_token is 'Public share link token (hex).';
comment on column public.pitches.is_quick_post is 'True if pitch came from QR / quick-post flow.';

-- 5) Indexes (share_token is indexed by unique constraint)
create index if not exists idx_pitches_university on public.pitches (university);
create index if not exists idx_pitches_skill_seeking on public.pitches (skill_seeking);

-- 2) notifications
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_user_id uuid not null references auth.users (id) on delete cascade,
  pitch_id uuid references public.pitches (id) on delete cascade,
  type text not null,
  title text not null,
  body text not null,
  read boolean not null default false,
  created_at timestamptz not null default now(),
  constraint notifications_type_check check (
    type in (
      'new_believer',
      'co_founder_request',
      'vc_match',
      'co_founder_accepted'
    )
  )
);

alter table public.notifications enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'notifications'
      and policyname = 'notifications_select_own'
  ) then
    create policy "notifications_select_own"
      on public.notifications
      for select
      to authenticated
      using (recipient_user_id = auth.uid());
  end if;
end
$$;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'notifications'
      and policyname = 'notifications_update_own'
  ) then
    create policy "notifications_update_own"
      on public.notifications
      for update
      to authenticated
      using (recipient_user_id = auth.uid())
      with check (recipient_user_id = auth.uid());
  end if;
end
$$;

create index if not exists idx_notifications_recipient_created
  on public.notifications (recipient_user_id, created_at desc);

-- 3) user_tiers
create table if not exists public.user_tiers (
  user_id uuid primary key references auth.users (id) on delete cascade,
  tier text not null default 'free',
  stripe_customer_id text,
  stripe_subscription_id text,
  tier_expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint user_tiers_tier_check check (tier in ('free', 'founder_pro', 'university', 'vc'))
);

alter table public.user_tiers enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'user_tiers'
      and policyname = 'user_tiers_select_own'
  ) then
    create policy "user_tiers_select_own"
      on public.user_tiers
      for select
      to authenticated
      using (user_id = auth.uid());
  end if;
end
$$;

-- Writes via service_role (bypasses RLS). No insert/update/delete for authenticated.

create or replace function public.user_tiers_set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists user_tiers_set_updated_at on public.user_tiers;
create trigger user_tiers_set_updated_at
  before update on public.user_tiers
  for each row
  execute procedure public.user_tiers_set_updated_at();

-- 4) university_chapters
create table if not exists public.university_chapters (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  university_domain text not null,
  logo_url text,
  created_at timestamptz not null default now(),
  constraint university_chapters_university_domain_key unique (university_domain)
);

alter table public.university_chapters enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'university_chapters'
      and policyname = 'university_chapters_select_public'
  ) then
    create policy "university_chapters_select_public"
      on public.university_chapters
      for select
      to anon, authenticated
      using (true);
  end if;
end
$$;

-- Inserts/updates/deletes: service_role only (bypasses RLS).
