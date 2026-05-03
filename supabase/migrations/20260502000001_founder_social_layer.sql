-- Founder social layer:
-- - startup_stage + public_likes_count on pitches
-- - pitch_public_likes table + RLS
-- - co_founder_requests table + RLS
-- - toggle_public_like RPC

-- 0) pitches.founder_id (for co-founder RLS; safe if already present)
alter table public.pitches
  add column if not exists founder_id uuid references auth.users (id) on delete set null;

-- 1) pitches.startup_stage with constrained values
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

-- 2) pitch_public_likes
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

-- 3) co_founder_requests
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

-- 5) RPC: toggle_public_like(p_pitch_id uuid)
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
