-- Harden the existing Live gift transfer while preserving its UUID return contract.
-- All wallet debits, credits, gift rows and coin ledger entries remain atomic.
create or replace function public.send_live_gift(
  p_session_id uuid,
  p_gift_id uuid,
  p_receiver_id uuid,
  p_quantity integer default 1
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sender_id uuid := auth.uid();
  v_receiver_id uuid;
  v_status text;
  v_price bigint;
  v_total bigint;
  v_gift_record_id uuid;
  v_sender_balance bigint;
begin
  if v_sender_id is null then
    raise exception 'You must be logged in';
  end if;

  if p_quantity is null or p_quantity < 1 or p_quantity > 100 then
    raise exception 'Gift quantity must be between 1 and 100';
  end if;

  select coalesce(s.broadcaster_id, s.user_id), s.status
    into v_receiver_id, v_status
  from public.live_sessions s
  where s.id = p_session_id
  for update;

  if not found then
    raise exception 'Live session not found';
  end if;

  if v_status <> 'live' then
    raise exception 'This live session has ended';
  end if;

  if p_receiver_id is distinct from v_receiver_id then
    raise exception 'Gift receiver does not match the live host';
  end if;

  if v_sender_id = v_receiver_id then
    raise exception 'You cannot send a gift to yourself';
  end if;

  select g.price into v_price
  from public.live_gift_catalog g
  where g.id = p_gift_id and g.is_active = true;

  if v_price is null then
    raise exception 'Gift not found';
  end if;

  v_total := v_price * p_quantity;

  insert into public.live_wallets(user_id)
  values (v_sender_id)
  on conflict (user_id) do nothing;

  update public.live_wallets
  set coins = coins - v_total,
      lifetime_spent_coins = lifetime_spent_coins + v_total,
      updated_at = now()
  where user_id = v_sender_id and coins >= v_total
  returning coins into v_sender_balance;

  if not found then
    raise exception 'Not enough coins';
  end if;

  insert into public.live_gifts(
    session_id, sender_id, receiver_id, gift_id, quantity, total_coins
  ) values (
    p_session_id, v_sender_id, v_receiver_id, p_gift_id, p_quantity, v_total
  ) returning id into v_gift_record_id;

  insert into public.live_wallets(user_id)
  values (v_receiver_id)
  on conflict (user_id) do nothing;

  update public.live_wallets
  set coins = coins + v_total,
      lifetime_received_coins = lifetime_received_coins + v_total,
      updated_at = now()
  where user_id = v_receiver_id;

  insert into public.live_coin_transactions(
    user_id, amount, transaction_type, reference_id, description
  ) values (
    v_sender_id, -v_total, 'gift_sent', v_gift_record_id, 'Live gift sent'
  );

  insert into public.live_coin_transactions(
    user_id, amount, transaction_type, reference_id, description
  ) values (
    v_receiver_id, v_total, 'gift_received', v_gift_record_id, 'Live gift received'
  );

  return v_gift_record_id;
end;
$$;

revoke all on function public.send_live_gift(uuid, uuid, uuid, integer) from public;
grant execute on function public.send_live_gift(uuid, uuid, uuid, integer) to authenticated;
