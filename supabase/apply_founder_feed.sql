-- One-shot script for Supabase SQL Editor (Dashboard → SQL → New query).
-- Run this on the SAME project as NEXT_PUBLIC_SUPABASE_URL in .env.local.
-- Requires public.pitches to already exist.
--
-- After running: restart Next.js (npm run dev). If likes RPC still errors, in Dashboard try
-- Settings → General → Restart project (refreshes PostgREST schema cache).

-- ========== 20260502000001_founder_social_layer.sql ==========

-- Linked to pitch owner for RLS (co_founder_requests_select_pitch_owner).
alter table public.pitches
  add column if not exists founder_id uuid references auth.users (id) on delete set null;

alter table public.pitches
add column if not exists startup_stage text not null default 'idea',
add column if not exists public_likes_count integer not null default 0;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'pitches_startup_stage_check'
      and conrelid = 'public.pitches'::regclass
  ) then
    alter table public.pitches
    add constraint pitches_startup_stage_check
    check (startup_stage in ('idea', 'pre-seed', 'seed', 'series-a', 'series-b'));
  end if;
end
$$;

create table if not exists public.pitch_public_likes (
  id uuid primary key default gen_random_uuid(),
  pitch_id uuid not null references public.pitches (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (pitch_id, user_id)
);

alter table public.pitch_public_likes enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'pitch_public_likes'
      and policyname = 'pitch_public_likes_select_authenticated'
  ) then
    create policy "pitch_public_likes_select_authenticated"
      on public.pitch_public_likes
      for select
      to authenticated
      using (true);
  end if;
end
$$;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'pitch_public_likes'
      and policyname = 'pitch_public_likes_insert_own'
  ) then
    create policy "pitch_public_likes_insert_own"
      on public.pitch_public_likes
      for insert
      to authenticated
      with check (auth.uid() = user_id);
  end if;
end
$$;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'pitch_public_likes'
      and policyname = 'pitch_public_likes_delete_own'
  ) then
    create policy "pitch_public_likes_delete_own"
      on public.pitch_public_likes
      for delete
      to authenticated
      using (auth.uid() = user_id);
  end if;
end
$$;

create table if not exists public.co_founder_requests (
  id uuid primary key default gen_random_uuid(),
  pitch_id uuid not null references public.pitches (id) on delete cascade,
  requester_id uuid not null references auth.users (id) on delete cascade,
  requester_name text,
  requester_email text,
  message text,
  status text not null default 'pending',
  created_at timestamptz not null default now(),
  unique (pitch_id, requester_id),
  constraint co_founder_requests_status_check check (status in ('pending', 'accepted', 'declined'))
);

alter table public.co_founder_requests enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'co_founder_requests'
      and policyname = 'co_founder_requests_insert_own'
  ) then
    create policy "co_founder_requests_insert_own"
      on public.co_founder_requests
      for insert
      to authenticated
      with check (auth.uid() = requester_id);
  end if;
end
$$;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'co_founder_requests'
      and policyname = 'co_founder_requests_select_pitch_owner'
  ) then
    create policy "co_founder_requests_select_pitch_owner"
      on public.co_founder_requests
      for select
      to authenticated
      using (
        exists (
          select 1
          from public.pitches p
          where p.id = co_founder_requests.pitch_id
            and p.founder_id = auth.uid()
        )
      );
  end if;
end
$$;

create or replace function public.toggle_public_like(p_pitch_id uuid)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_like_id uuid;
  v_count integer;
  v_liked boolean;
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;

  select id
  into v_like_id
  from public.pitch_public_likes
  where pitch_id = p_pitch_id
    and user_id = v_user_id
  limit 1;

  if v_like_id is null then
    insert into public.pitch_public_likes (pitch_id, user_id)
    values (p_pitch_id, v_user_id);

    update public.pitches
    set public_likes_count = public_likes_count + 1
    where id = p_pitch_id
    returning public_likes_count into v_count;

    v_liked := true;
  else
    delete from public.pitch_public_likes
    where id = v_like_id;

    update public.pitches
    set public_likes_count = greatest(public_likes_count - 1, 0)
    where id = p_pitch_id
    returning public_likes_count into v_count;

    v_liked := false;
  end if;

  if v_count is null then
    raise exception 'Pitch not found';
  end if;

  return json_build_object(
    'liked', v_liked,
    'count', v_count
  );
end;
$$;

grant execute on function public.toggle_public_like(uuid) to authenticated;

-- ========== 20260502120000_pitch_video_caption.sql ==========

alter table public.pitches
  add column if not exists video_caption text;

comment on column public.pitches.video_caption is 'One-line elevator pitch / caption for the pitch video (founder explore feed).';

-- ========== 20260502140000_co_founder_requester_select.sql ==========

do $$
begin
  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'co_founder_requests'
      and policyname = 'co_founder_requests_select_requester'
  ) then
    create policy "co_founder_requests_select_requester"
      on public.co_founder_requests
      for select
      to authenticated
      using (auth.uid() = requester_id);
  end if;
end
$$;

-- ========== 20260502160000_email_verification_codes.sql ==========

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

-- ========== 20260502170000_term_sheet_analyses.sql ==========

create table if not exists public.term_sheet_analyses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create index if not exists idx_term_sheet_analyses_user_created
  on public.term_sheet_analyses (user_id, created_at desc);

alter table public.term_sheet_analyses enable row level security;

comment on table public.term_sheet_analyses is 'Logged successful term sheet API analyses for usage limits.';

-- ========== Messaging (investor vs co-founder channels) ==========
-- Requires public.connections to exist. Apply 20260502000004 before 20260502000003 body below.

-- ---------- 20260502000004_cofounder_messaging_schema.sql ----------
alter table public.connections
  add column if not exists investor_user_id uuid references auth.users (id) on delete set null;

create table if not exists public.deal_room_messages (
  id uuid primary key default gen_random_uuid(),
  connection_id uuid not null references public.connections (id) on delete cascade,
  sender_id uuid references auth.users (id) on delete set null,
  content text not null,
  channel_type text not null default 'investor',
  read_at timestamptz,
  created_at timestamptz not null default now(),
  constraint deal_room_messages_channel_type_check check (channel_type in ('investor', 'cofounder'))
);

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'deal_room_messages_channel_type_check'
      and conrelid = 'public.deal_room_messages'::regclass
  ) then
    alter table public.deal_room_messages
      add constraint deal_room_messages_channel_type_check
      check (channel_type in ('investor', 'cofounder'));
  end if;
end
$$;

create index if not exists idx_deal_room_messages_connection_created
  on public.deal_room_messages (connection_id, created_at asc);

-- ---------- 20260502000003_messaging_channels.sql ----------
alter table public.connections
  add column if not exists channel_type text default 'investor';

update public.connections
set channel_type = 'investor'
where channel_type is null;

alter table public.connections
  alter column channel_type set default 'investor';

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'connections_channel_type_check'
      and conrelid = 'public.connections'::regclass
  ) then
    alter table public.connections
      add constraint connections_channel_type_check
      check (channel_type in ('investor', 'cofounder'));
  end if;
end
$$;

alter table public.connections
  add column if not exists cofounder_request_id uuid references public.co_founder_requests (id) on delete set null;

alter table public.deal_room_messages
  add column if not exists channel_type text default 'investor',
  add column if not exists read_at timestamptz;

update public.deal_room_messages
set channel_type = 'investor'
where channel_type is null;

alter table public.deal_room_messages
  alter column channel_type set default 'investor';

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'deal_room_messages_channel_type_check'
      and conrelid = 'public.deal_room_messages'::regclass
  ) then
    alter table public.deal_room_messages
      add constraint deal_room_messages_channel_type_check
      check (channel_type in ('investor', 'cofounder'));
  end if;
end
$$;

create or replace view public.investor_connections as
select *
from public.connections
where channel_type = 'investor';

create or replace view public.cofounder_connections as
select *
from public.connections
where channel_type = 'cofounder';

create index if not exists idx_connections_channel_type
  on public.connections (channel_type);

create index if not exists idx_connections_investor_user_id_channel_type
  on public.connections (investor_user_id, channel_type);

create index if not exists idx_connections_pitch_id_channel_type
  on public.connections (pitch_id, channel_type);

-- Investor thread read receipts (optional; app degrades if missing)
alter table public.messages
  add column if not exists read_at timestamptz;

create index if not exists idx_messages_connection_read_at
  on public.messages (connection_id)
  where read_at is null;

-- Investor Calendly on profile (optional; founders see it in messaging)
alter table public.investor_profiles
  add column if not exists calendly_url text;
