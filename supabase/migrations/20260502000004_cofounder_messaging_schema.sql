-- Co-founder threads: map the requester's auth user on connections + message storage in deal_room_messages.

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
