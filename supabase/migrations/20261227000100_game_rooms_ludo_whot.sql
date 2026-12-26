-- StudentX multiplayer rooms for Ludo, Whot and Snooker
-- Hardened, idempotent setup. All mutations go through authenticated RPCs.

create table if not exists public.game_rooms (
  id uuid primary key default gen_random_uuid(),
  game text not null check (game in ('ludo','whot','snooker')),
  code text not null unique,
  host_id uuid not null references auth.users(id) on delete cascade,
  max_players integer not null default 2 check (max_players between 2 and 4),
  status text not null default 'waiting' check (status in ('waiting','playing','finished')),
  players jsonb not null default '[]'::jsonb,
  state jsonb,
  version integer not null default 0,
  winner_id uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists game_rooms_open_idx
  on public.game_rooms (game, status, created_at desc);

alter table public.game_rooms enable row level security;
revoke all on public.game_rooms from anon, authenticated;
grant select on public.game_rooms to authenticated;

drop policy if exists game_rooms_select on public.game_rooms;
create policy game_rooms_select on public.game_rooms
for select to authenticated
using (
  status = 'waiting'
  or host_id = (select auth.uid())
  or players @> jsonb_build_array(jsonb_build_object('id', (select auth.uid())::text))
);

create or replace function public.create_game_room(p_game text, p_max integer)
returns public.game_rooms
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_code text;
  v_name text;
  v_avatar text;
  v_room public.game_rooms;
  v_chars text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  i integer;
begin
  if v_uid is null then raise exception 'Not signed in'; end if;
  if p_game not in ('ludo','whot','snooker') then raise exception 'Unknown game'; end if;
  if p_max is null or p_max < 2 or p_max > 4 then raise exception 'Choose 2 to 4 players'; end if;
  if p_game = 'snooker' then p_max := 2; end if;

  delete from public.game_rooms where host_id = v_uid and status = 'waiting';

  select coalesce(full_name, username, 'Player'), avatar_url
    into v_name, v_avatar
    from public.profiles where id = v_uid;

  loop
    v_code := '';
    for i in 1..6 loop
      v_code := v_code || substr(v_chars, 1 + floor(random() * length(v_chars))::int, 1);
    end loop;
    exit when not exists (select 1 from public.game_rooms where code = v_code);
  end loop;

  insert into public.game_rooms (game, code, host_id, max_players, players)
  values (p_game, v_code, v_uid, p_max,
    jsonb_build_array(jsonb_build_object('id', v_uid::text, 'name', coalesce(v_name,'Player'), 'avatar', v_avatar)))
  returning * into v_room;
  return v_room;
end;
$$;

create or replace function public.join_game_room(p_code text)
returns public.game_rooms
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.game_rooms;
  v_name text;
  v_avatar text;
begin
  if v_uid is null then raise exception 'Not signed in'; end if;
  if nullif(trim(p_code), '') is null then raise exception 'Enter a room code'; end if;

  select * into v_room from public.game_rooms
   where code = upper(trim(p_code)) for update;
  if not found then raise exception 'Room not found'; end if;

  if v_room.players @> jsonb_build_array(jsonb_build_object('id', v_uid::text)) then
    return v_room;
  end if;
  if v_room.status <> 'waiting' then raise exception 'This game has already started'; end if;
  if jsonb_array_length(v_room.players) >= v_room.max_players then raise exception 'Room is full'; end if;

  select coalesce(full_name, username, 'Player'), avatar_url
    into v_name, v_avatar
    from public.profiles where id = v_uid;

  update public.game_rooms
     set players = players || jsonb_build_array(jsonb_build_object('id', v_uid::text, 'name', coalesce(v_name,'Player'), 'avatar', v_avatar)),
         version = version + 1, updated_at = now()
   where id = v_room.id
   returning * into v_room;
  return v_room;
end;
$$;

create or replace function public.start_game_room(p_room uuid, p_state jsonb)
returns public.game_rooms
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_uid uuid := auth.uid(); v_room public.game_rooms;
begin
  if v_uid is null then raise exception 'Not signed in'; end if;
  select * into v_room from public.game_rooms where id = p_room for update;
  if not found then raise exception 'Room not found'; end if;
  if v_room.host_id <> v_uid then raise exception 'Only the host can start the game'; end if;
  if v_room.status <> 'waiting' then return v_room; end if;
  if jsonb_array_length(v_room.players) < 2 then raise exception 'Wait for at least 2 players'; end if;
  if p_state is null then raise exception 'Game state is required'; end if;

  update public.game_rooms
     set status = 'playing', state = p_state, version = version + 1, updated_at = now()
   where id = p_room returning * into v_room;
  return v_room;
end;
$$;

create or replace function public.push_game_state(
  p_room uuid, p_state jsonb, p_version integer,
  p_status text default 'playing', p_winner uuid default null)
returns public.game_rooms
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_uid uuid := auth.uid(); v_room public.game_rooms;
begin
  if v_uid is null then raise exception 'Not signed in'; end if;
  select * into v_room from public.game_rooms where id = p_room for update;
  if not found then raise exception 'Room not found'; end if;
  if not (v_room.players @> jsonb_build_array(jsonb_build_object('id', v_uid::text))) then
    raise exception 'You are not in this room';
  end if;
  if v_room.status <> 'playing' then raise exception 'Game is not in progress'; end if;
  if v_room.version <> p_version then raise exception 'version conflict'; end if;
  if p_status not in ('playing','finished') then raise exception 'Bad status'; end if;
  if p_winner is not null and not (v_room.players @> jsonb_build_array(jsonb_build_object('id', p_winner::text))) then
    raise exception 'Winner must be a player in this room';
  end if;
  if p_status = 'finished' and p_winner is null then raise exception 'Winner is required'; end if;

  update public.game_rooms
     set state = p_state, status = p_status, winner_id = p_winner,
         version = version + 1, updated_at = now()
   where id = p_room returning * into v_room;
  return v_room;
end;
$$;

create or replace function public.leave_game_room(p_room uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.game_rooms;
  v_rest jsonb;
begin
  if v_uid is null then raise exception 'Not signed in'; end if;
  select * into v_room from public.game_rooms where id = p_room for update;
  if not found then return; end if;
  if not (v_room.players @> jsonb_build_array(jsonb_build_object('id', v_uid::text))) then
    raise exception 'You are not in this room';
  end if;
  if v_room.status <> 'waiting' then return; end if;

  select coalesce(jsonb_agg(p), '[]'::jsonb) into v_rest
    from jsonb_array_elements(v_room.players) p
   where p->>'id' <> v_uid::text;

  if jsonb_array_length(v_rest) = 0 then
    delete from public.game_rooms where id = p_room;
  else
    update public.game_rooms
       set players = v_rest,
           host_id = case when host_id = v_uid then ((v_rest->0)->>'id')::uuid else host_id end,
           version = version + 1, updated_at = now()
     where id = p_room;
  end if;
end;
$$;

revoke all on function public.create_game_room(text, integer) from public, anon;
revoke all on function public.join_game_room(text) from public, anon;
revoke all on function public.start_game_room(uuid, jsonb) from public, anon;
revoke all on function public.push_game_state(uuid, jsonb, integer, text, uuid) from public, anon;
revoke all on function public.leave_game_room(uuid) from public, anon;

grant execute on function public.create_game_room(text, integer) to authenticated;
grant execute on function public.join_game_room(text) to authenticated;
grant execute on function public.start_game_room(uuid, jsonb) to authenticated;
grant execute on function public.push_game_state(uuid, jsonb, integer, text, uuid) to authenticated;
grant execute on function public.leave_game_room(uuid) to authenticated;

-- Enable Supabase Realtime for room updates, without failing if already enabled.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
        where pubname = 'supabase_realtime'
          and schemaname = 'public' and tablename = 'game_rooms'
     ) then
    alter publication supabase_realtime add table public.game_rooms;
  end if;
end;
$$;
