-- Enable realtime delivery for StudentX Live chat messages.
-- This is additive and leaves existing table policies unchanged.
do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'live_chat_messages'
  ) then
    alter publication supabase_realtime add table public.live_chat_messages;
  end if;
end
$$;
