-- Tighten legacy Live policies so they cannot bypass co-host participant checks.
-- PostgreSQL permissive policies are OR-combined, so older broad policies must be removed.
drop policy if exists "live_cohosts_insert" on public.live_cohosts;
drop policy if exists "live_cohosts_update" on public.live_cohosts;

drop policy if exists "Authenticated users can send live signals" on public.live_signals;
drop policy if exists "live_signals_insert" on public.live_signals;
drop policy if exists "live_signals_insert_sender" on public.live_signals;

drop policy if exists "Live signals can be viewed" on public.live_signals;
drop policy if exists "live_signals_select" on public.live_signals;
drop policy if exists "live_signals_select_receiver" on public.live_signals;

-- The participant-scoped policies created in the previous migration remain active.
