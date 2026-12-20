-- Atomic coin transfer for StudentX Live gifts.
-- The caller must be authenticated; all wallet changes and the gift record
-- commit or roll back together.
create or replace function public.send_live_gift(
  p_session_id uuid,
  p_gift_id uuid,
  p_receiver_id uuid,
  p_quantity integer default 1
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_sender_id uuid := auth.uid();
  v_receiver_id uuid;
  v_session_status text;
  v_price integer;
  v_gift_name text;
  v_gift_icon text;
  v_total bigint;
  v_new_balance bigint;
begin
  if v_sender_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  if p_quantity is null or p_quantity < 1 or p_quantity > 100 then
    raise exception 'Gift quantity must be between 1 and 100' using errcode = '22023';
  end if;

  select coalesce(s.broadcaster_id, s.user_id), s.status
    into v_receiver_id, v_session_status
  from public.live_sessions s
  where s.id = p_session_id
  for update;

  if not found then
    raise exception 'Live session not found' using errcode = 'P0002';
  end if;

  if v_session_status <> 'live' then
    raise exception 'This live session has ended' using errcode = '22023';
  end if;

  if p_receiver_id is distinct from v_receiver_id then
    raise exception 'Gift receiver does not match the live host' using errcode = '22023';
  end if;

  if v_sender_id = v_receiver_id then
    raise exception 'You cannot send a gift to yourself' using errcode = '22023';
  end if;

  select g.price, g.name, g.icon
    into v_price, v_gift_name, v_gift_icon
  from public.live_gift_catalog g
  where g.id = p_gift_id
    and g.is_active = true;

  if not found then
    raise exception 'Gift is unavailable' using errcode = 'P0002';
  end if;

  v_total := v_price::bigint * p_quantity::bigint;

  update public.live_wallets
     set coins = coins - v_total,
         lifetime_spent_coins = coalesce(lifetime_spent_coins, 0) + v_total,
         updated_at = now()
   where user_id = v_sender_id
     and coins >= v_total
  returning coins into v_new_balance;

  if not found then
    raise exception 'Insufficient coins' using errcode = '22023';
  end if;

  insert into public.live_wallets (
    user_id, coins, lifetime_received_coins, lifetime_spent_coins, updated_at
  )
  values (v_receiver_id, v_total, v_total, 0, now())
  on conflict (user_id) do update
    set coins = public.live_wallets.coins + excluded.coins,
        lifetime_received_coins = coalesce(public.live_wallets.lifetime_received_coins, 0)
                                  + excluded.lifetime_received_coins,
        updated_at = now();

  insert into public.live_gifts (
    session_id, sender_id, receiver_id, gift_id, quantity, total_coins
  )
  values (
    p_session_id, v_sender_id, v_receiver_id, p_gift_id, p_quantity, v_total
  );

  return jsonb_build_object(
    'success', true,
    'gift_name', v_gift_name,
    'gift_icon', v_gift_icon,
    'quantity', p_quantity,
    'total_coins', v_total,
    'sender_balance', v_new_balance,
    'receiver_id', v_receiver_id
  );
end;
$$;

revoke all on function public.send_live_gift(uuid, uuid, uuid, integer) from public;
grant execute on function public.send_live_gift(uuid, uuid, uuid, integer) to authenticated;
