alter table public.messages
  add column if not exists read_at timestamptz;

create index if not exists idx_messages_connection_read
  on public.messages (connection_id)
  where read_at is null;
