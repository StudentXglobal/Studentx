-- Keep Live Gifts on the same StudentX coin balance shown in dashboard.html.
-- profiles.coin_balance is the canonical balance; live_wallets remains a live-gift statistics mirror.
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
as $function$
declare
  v_sender_id uuid := auth.uid();
  v_receiver_id uuid;
  v_status text;
  v_price bigint;
  v_total bigint;
  v_gift_record_id uuid;
  v_sender_balance integer;
  v_receiver_balance integer;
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
  if v_total > 2147483647 then
    raise exception 'Gift total is too large';
  end if;

  -- Lock both profile rows in a consistent order before changing either balance.
  perform p.id
  from public.profiles p
  where p.id in (v_sender_id, v_receiver_id)
  order by p.id
  for update;

  if (select count(*) from public.profiles p where p.id in (v_sender_id, v_receiver_id)) <> 2 then
    raise exception 'Sender or receiver profile not found';
  end if;

  update public.profiles
  set coin_balance = coin_balance - v_total::integer
  where id = v_sender_id and coin_balance >= v_total::integer
  returning coin_balance into v_sender_balance;

  if not found then
    raise exception 'Not enough coins';
  end if;

  update public.profiles
  set coin_balance = coin_balance + v_total::integer
  where id = v_receiver_id
  returning coin_balance into v_receiver_balance;

  insert into public.live_gifts(
    session_id, sender_id, receiver_id, gift_id, quantity, total_coins
  ) values (
    p_session_id, v_sender_id, v_receiver_id, p_gift_id, p_quantity, v_total
  ) returning id into v_gift_record_id;

  insert into public.coin_transactions(user_id, type, amount, description)
  values
    (v_sender_id, 'gift_sent', -v_total::integer, 'Live gift sent'),
    (v_receiver_id, 'gift_received', v_total::integer, 'Live gift received');

  insert into public.live_wallets(user_id)
  values (v_sender_id), (v_receiver_id)
  on conflict (user_id) do nothing;

  update public.live_wallets
  set coins = v_sender_balance,
      lifetime_spent_coins = lifetime_spent_coins + v_total,
      updated_at = now()
  where user_id = v_sender_id;

  update public.live_wallets
  set coins = v_receiver_balance,
      lifetime_received_coins = lifetime_received_coins + v_total,
      updated_at = now()
  where user_id = v_receiver_id;

  insert into public.live_coin_transactions(
    user_id, amount, transaction_type, reference_id, description
  ) values
    (v_sender_id, -v_total, 'gift_sent', v_gift_record_id, 'Live gift sent'),
    (v_receiver_id, v_total, 'gift_received', v_gift_record_id, 'Live gift received');

  return v_gift_record_id;
end;
$function$;
