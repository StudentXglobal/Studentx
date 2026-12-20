-- StudentX Live co-host permissions
-- RLS remains enabled. Only the live host and the requesting co-host can read a request.
drop policy if exists "live_cohosts_select_participants" on public.live_cohosts;
create policy "live_cohosts_select_participants"
on public.live_cohosts for select to authenticated
using (auth.uid() = host_id or auth.uid() = cohost_id);

drop policy if exists "live_cohosts_insert_self_request" on public.live_cohosts;
create policy "live_cohosts_insert_self_request"
on public.live_cohosts for insert to authenticated
with check (
  auth.uid() = cohost_id
  and status = 'pending'
  and exists (
    select 1 from public.live_sessions s
    where s.id = session_id
      and s.user_id = host_id
      and s.status = 'live'
      and s.user_id <> auth.uid()
  )
);

drop policy if exists "live_cohosts_host_update" on public.live_cohosts;
create policy "live_cohosts_host_update"
on public.live_cohosts for update to authenticated
using (auth.uid() = host_id and status in ('pending','accepted'))
with check (
  auth.uid() = host_id
  and status in ('accepted','rejected','ended')
);

drop policy if exists "live_signals_select_participants" on public.live_signals;
create policy "live_signals_select_participants"
on public.live_signals for select to authenticated
using (auth.uid() = sender_id or auth.uid() = receiver_id);

drop policy if exists "live_signals_insert_live_participants" on public.live_signals;
create policy "live_signals_insert_live_participants"
on public.live_signals for insert to authenticated
with check (
  auth.uid() = sender_id
  and exists (
    select 1 from public.live_sessions s
    where s.room_id = live_signals.room_id
      and s.status = 'live'
      and (
        auth.uid() = s.user_id
        or receiver_id = s.user_id
        or exists (
          select 1 from public.live_cohosts c
          where c.session_id = s.id
            and c.status = 'accepted'
            and c.cohost_id = auth.uid()
            and c.host_id = receiver_id
        )
      )
  )
);

-- Allow a co-host to withdraw a request that is still pending.
drop policy if exists "live_cohosts_cohost_cancel_pending" on public.live_cohosts;
create policy "live_cohosts_cohost_cancel_pending"
on public.live_cohosts for update to authenticated
using (auth.uid() = cohost_id and status = 'pending')
with check (auth.uid() = cohost_id and status = 'cancelled');
