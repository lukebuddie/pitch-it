-- Let founders read co-founder requests they sent (e.g. confirmation in client UIs).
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
