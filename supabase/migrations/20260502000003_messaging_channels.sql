-- Separate investor vs co-founder messaging channels on connections and messages.
-- connections / deal_room_messages may already exist in your project (not defined in earlier repo migrations).

-- 1) connections.channel_type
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

-- 2) Link co-founder threads back to the originating request
alter table public.connections
  add column if not exists cofounder_request_id uuid references public.co_founder_requests (id) on delete set null;

-- 3) deal_room_messages — mirror channel + read receipts (Pro)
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

-- 4) Views
create or replace view public.investor_connections as
select *
from public.connections
where channel_type = 'investor';

create or replace view public.cofounder_connections as
select *
from public.connections
where channel_type = 'cofounder';

-- 5) Indexes
create index if not exists idx_connections_channel_type
  on public.connections (channel_type);

create index if not exists idx_connections_investor_user_id_channel_type
  on public.connections (investor_user_id, channel_type);

create index if not exists idx_connections_pitch_id_channel_type
  on public.connections (pitch_id, channel_type);
