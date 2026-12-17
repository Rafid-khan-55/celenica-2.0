-- Truss contest. Run once, in the Supabase SQL editor, after 14-receiving.sql. Safe to run again.
-- (If 14 is ever run again, run this one again after it.)
-- Each confirmed team gets a truss ID. The desk accepts a truss with its weight and it joins the shortest
-- station queue. Stations call teams and enter results. Only the organiser moves trusses between stations.

---------------------------------------------------------------- tables

create table if not exists app.truss_setup (
  only_row boolean primary key default true check (only_row),                   -- there is one row
  contest text references app.contests(id) on update cascade on delete set null,  -- which contest is the truss one
  stations int not null default 6 check (stations between 1 and 20),
  closed jsonb not null default '[]',        -- station numbers that are closed
  paused_at timestamptz                      -- results newer than this stay off the big screen
);
insert into app.truss_setup default values on conflict do nothing;

create table if not exists app.trusses (
  entry int primary key references app.entries(id) on delete cascade,   -- one team, one truss
  number int not null unique check (number > 0),                        -- shown as T-001
  weight numeric check (weight > 0),                                    -- grams, taken at the desk
  received_at timestamptz,
  received_by text,
  station int check (station >= 1),
  place numeric,                              -- order in the station's queue, lowest first
  called_at timestamptz,                      -- the station is calling or testing it
  missed int not null default 0,
  load_kg numeric check (load_kg >= 0),
  deform_mm numeric check (deform_mm >= 0),
  tested_at timestamptz,
  tested_by text,
  check ((received_at is null) = (station is null)),
  check (tested_at is null or received_at is not null)
);
create sequence if not exists app.truss_place;

alter table app.truss_setup enable row level security;
alter table app.trusses enable row level security;
revoke all on app.truss_setup, app.trusses from public, anon, authenticated;
revoke all on sequence app.truss_place from public, anon, authenticated;

drop trigger if exists log on app.truss_setup;
create trigger log after insert or update or delete on app.truss_setup for each row execute function app.log_change();
drop trigger if exists log on app.trusses;
create trigger log after insert or update or delete on app.trusses for each row execute function app.log_change();

---------------------------------------------------------------- roles

alter table app.staff drop constraint if exists staff_role_check;
alter table app.staff add constraint staff_role_check
  check (role in ('admin', 'payments', 'volunteer', 'helpdesk', 'truss_desk', 'truss_station'));

-- What each role may do here. To give a role a new power, change this one list (in a new SQL file).
create or replace function app.permissions(role text) returns text[] language sql immutable as $$
  select case role
    when 'admin'         then array['receive', 'helpdesk', 'receiving_admin', 'truss_desk', 'truss_station', 'truss_admin']
    when 'helpdesk'      then array['receive', 'helpdesk']
    when 'volunteer'     then array['receive']
    when 'truss_desk'    then array['truss_desk']
    when 'truss_station' then array['truss_station']
    else '{}'::text[] end $$;

create or replace function public.add_staff(email text, role text) returns void
language plpgsql security definer set search_path = '' as $$
declare v text := lower(app.plain(email));
begin
  perform app.require_role('admin');
  if v !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then perform app.fail('Enter a valid email address.', 'email'); end if;
  if role is null or role not in ('admin', 'payments', 'volunteer', 'helpdesk', 'truss_desk', 'truss_station')
    then perform app.fail('Choose a role.', 'role'); end if;
  if v = app.email() and role <> 'admin' then perform app.fail('You cannot remove your own admin access.'); end if;
  insert into app.staff as s (email, role) values (v, add_staff.role)
  on conflict on constraint staff_pkey do update set role = excluded.role;
end $$;

---------------------------------------------------------------- helpers

-- Takes the one setup row, so the queues are changed by one person at a time.
create or replace function app.truss_lock() returns app.truss_setup language plpgsql set search_path = '' as $$
declare s app.truss_setup;
begin
  select * into s from app.truss_setup for update;
  return s;
end $$;

create or replace function app.truss_open(s app.truss_setup, n int) returns boolean language sql immutable as
  $$ select coalesce(n between 1 and s.stations and not s.closed @> to_jsonb(n), false) $$;

-- The open station with the fewest waiting, the lowest number on a tie. js/rules/truss.js does the same.
create or replace function app.truss_shortest(s app.truss_setup) returns int language sql stable set search_path = '' as $$
  select n from generate_series(1, s.stations) n where not s.closed @> to_jsonb(n)
  order by (select count(*) from app.trusses t where t.station = n and t.tested_at is null), n limit 1 $$;

-- What staff may see about one truss. No phone numbers, emails or payment details.
create or replace function app.truss_json(n int) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('number', t.number, 'team', e.team_name, 'university', p.university,
    'weight', t.weight, 'received_at', t.received_at, 'station', t.station, 'place', t.place,
    'called', t.called_at is not null, 'missed', t.missed, 'kg', t.load_kg, 'mm', t.deform_mm,
    'tested_at', t.tested_at, 'paid', e.pay_status = 'verified')
  from app.trusses t join app.entries e on e.id = t.entry join app.profiles p on p.number = e.leader
  where t.number = n $$;

create or replace function app.truss_members(n int) returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(p.name order by m.profile <> e.leader, p.name), '[]')
  from app.trusses t join app.entries e on e.id = t.entry
  join app.members m on m.entry_id = e.id and m.status = 'accepted' join app.profiles p on p.number = m.profile
  where t.number = n $$;

-- The truss a station has to deal with now.
create or replace function app.truss_head(at_station int) returns int language sql stable set search_path = '' as $$
  select number from app.trusses where station = at_station and tested_at is null order by place, number limit 1 $$;

---------------------------------------------------------------- website: everyone (the big screen)

-- Team names, universities, queues and results. No people's names and nothing else.
create or replace function public.truss_board() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare s app.truss_setup;
begin
  select * into s from app.truss_setup;
  return jsonb_build_object(
    'tested', (select count(*) from app.trusses where tested_at is not null),
    'waiting', (select count(*) from app.trusses where received_at is not null and tested_at is null),
    'paused_at', s.paused_at,
    'stations', (select jsonb_agg(jsonb_build_object('station', n, 'closed', s.closed @> to_jsonb(n),
        'waiting', (select count(*) from app.trusses t where t.station = n and t.tested_at is null),
        'queue', (select coalesce(jsonb_agg(jsonb_build_object('number', q.number, 'team', e.team_name,
              'university', p.university, 'called', q.called_at is not null) order by q.place, q.number), '[]')
          from (select * from app.trusses t where t.station = n and t.tested_at is null order by t.place, t.number limit 5) q
          join app.entries e on e.id = q.entry join app.profiles p on p.number = e.leader)) order by n)
      from generate_series(1, s.stations) n),
    'results', (select coalesce(jsonb_agg(jsonb_build_object('number', r.number, 'team', e.team_name,
          'university', p.university, 'weight', r.weight, 'kg', r.load_kg, 'mm', r.deform_mm)
          order by r.tested_at desc, r.number), '[]')
      from (select * from app.trusses t where t.tested_at <= coalesce(s.paused_at, 'infinity')
            order by t.tested_at desc, t.number limit 8) r
      join app.entries e on e.id = r.entry join app.profiles p on p.number = e.leader));
end $$;

---------------------------------------------------------------- website: participants

create or replace function public.my_truss() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare me int; s app.truss_setup; t app.trusses;
begin
  select p.number into me from app.profiles p where p.email = app.email();
  if me is null then return null; end if;
  select * into s from app.truss_setup;
  select x.* into t from app.trusses x join app.entries e on e.id = x.entry
    join app.members m on m.entry_id = e.id and m.profile = me and m.status = 'accepted'
    where e.contest_id = s.contest limit 1;
  if t.number is null then return null; end if;
  return app.truss_json(t.number) || jsonb_build_object(
    'ahead', (select count(*) from app.trusses o where o.station = t.station and o.tested_at is null
              and (o.place, o.number) < (t.place, t.number)),
    'closed', t.station is not null and not app.truss_open(s, t.station));
end $$;

---------------------------------------------------------------- website: the truss desk

-- One truss by its number (or none, for just the counter).
create or replace function public.truss_find(truss int) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.require_permission('truss_desk');
  return jsonb_build_object(
    'received', (select count(*) from app.trusses where received_at is not null),
    'total', (select count(*) from app.trusses),
    'truss', app.truss_json(truss), 'members', app.truss_members(truss));
end $$;

-- result: 'accepted', or 'again' when it was received already.
create or replace function public.truss_accept(truss int, grams numeric) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s app.truss_setup; t app.trusses; st int;
begin
  perform app.require_permission('truss_desk');
  s := app.truss_lock();
  select * into t from app.trusses x where x.number = truss;
  if t.number is null then perform app.fail('No team has this truss ID.', 'truss'); end if;
  if t.received_at is not null then return jsonb_build_object('result', 'again', 'truss', app.truss_json(truss)); end if;
  if (select pay_status from app.entries where id = t.entry) <> 'verified'
    then perform app.fail('This team''s payment is not confirmed.', 'truss'); end if;
  if grams is null or grams <= 0 or grams > 100000 then perform app.fail('Enter the weight in grams.', 'grams'); end if;
  st := app.truss_shortest(s);
  if st is null then perform app.fail('No station is open.'); end if;
  update app.trusses set weight = grams, received_at = now(), received_by = app.email(), station = st,
    place = nextval('app.truss_place') where entry = t.entry;
  return jsonb_build_object('result', 'accepted', 'truss', app.truss_json(truss),
    'ahead', (select count(*) - 1 from app.trusses o where o.station = st and o.tested_at is null));
end $$;

-- The desk can take back its own accept for 2 minutes. After that, only the organiser.
create or replace function public.truss_undo(truss int) returns void
language plpgsql security definer set search_path = '' as $$
declare r text := app.require_permission('truss_desk'); t app.trusses;
begin
  perform app.truss_lock();
  select * into t from app.trusses x where x.number = truss;
  if t.received_at is null then return; end if;
  if t.tested_at is not null or t.called_at is not null
    then perform app.fail('This truss is being tested or is done. It cannot be taken out.'); end if;
  if r <> 'admin' and (t.received_by <> app.email() or t.received_at < now() - interval '2 minutes')
    then perform app.fail('Only the organiser can undo this now.'); end if;
  update app.trusses set weight = null, received_at = null, received_by = null, station = null, place = null, missed = 0
    where entry = t.entry;
end $$;

---------------------------------------------------------------- website: testing stations

create or replace function public.truss_station(at_station int) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare r text := app.require_permission('truss_station'); s app.truss_setup; l app.trusses;
begin
  select * into s from app.truss_setup;
  select * into l from app.trusses where station = at_station and tested_at is not null order by tested_at desc, number limit 1;
  return jsonb_build_object('stations', s.stations, 'closed', not app.truss_open(s, at_station),
    'waiting', (select count(*) from app.trusses where station = at_station and tested_at is null),
    'queue', (select coalesce(jsonb_agg(app.truss_json(q.number) order by q.place, q.number), '[]')
      from (select number, place from app.trusses where station = at_station and tested_at is null
            order by place, number limit 5) q),
    'last', app.truss_json(l.number),
    'can_fix', l.number is not null and (r = 'admin' or (l.tested_by = app.email() and l.tested_at > now() - interval '2 minutes')));
end $$;

-- call, away and result name the truss, so a queue that changed under the operator is noticed.
create or replace function public.truss_call(at_station int, truss int) returns void
language plpgsql security definer set search_path = '' as $$
declare s app.truss_setup;
begin
  perform app.require_permission('truss_station');
  s := app.truss_lock();
  if not app.truss_open(s, at_station) then perform app.fail('This station is closed.'); end if;
  if app.truss_head(at_station) is distinct from truss then perform app.fail('The queue changed. Check the screen again.'); end if;
  update app.trusses x set called_at = coalesce(called_at, now()) where x.number = truss;
end $$;

-- The team did not come: to the back of this station's line.
create or replace function public.truss_away(at_station int, truss int) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app.require_permission('truss_station');
  perform app.truss_lock();
  if app.truss_head(at_station) is distinct from truss then perform app.fail('The queue changed. Check the screen again.'); end if;
  update app.trusses x set place = nextval('app.truss_place'), called_at = null, missed = missed + 1 where x.number = truss;
end $$;

create or replace function app.check_result(kg numeric, mm numeric) returns void language plpgsql set search_path = '' as $$
begin
  if kg is null or kg < 0 or kg > 100000 then perform app.fail('Enter the failure load in kg.', 'kg'); end if;
  if mm < 0 or mm > 100000 then perform app.fail('Enter the deformation in mm, or leave it empty.', 'mm'); end if;
end $$;

create or replace function public.truss_result(at_station int, truss int, kg numeric, mm numeric default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app.require_permission('truss_station');
  perform app.truss_lock();
  if app.truss_head(at_station) is distinct from truss then perform app.fail('The queue changed. Check the screen again.'); end if;
  if (select called_at from app.trusses x where x.number = truss) is null then perform app.fail('Call the team first.'); end if;
  perform app.check_result(kg, mm);
  update app.trusses x set load_kg = kg, deform_mm = mm, tested_at = now(), tested_by = app.email(), called_at = null
    where x.number = truss;
end $$;

-- A station can fix its own slip for 2 minutes. After that, only the organiser.
create or replace function public.truss_fix(truss int, kg numeric, mm numeric default null) returns void
language plpgsql security definer set search_path = '' as $$
declare r text := app.require_permission('truss_station'); t app.trusses;
begin
  select * into t from app.trusses x where x.number = truss for update;
  if t.tested_at is null then perform app.fail('This truss has no result yet.'); end if;
  if r <> 'admin' and (t.tested_by <> app.email() or t.tested_at < now() - interval '2 minutes')
    then perform app.fail('Only the organiser can change this now.'); end if;
  perform app.check_result(kg, mm);
  update app.trusses set load_kg = kg, deform_mm = mm where entry = t.entry;
end $$;

---------------------------------------------------------------- website: the organiser

create or replace function public.admin_truss() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare s app.truss_setup;
begin
  perform app.require_permission('truss_admin');
  select * into s from app.truss_setup;
  return jsonb_build_object(
    'setup', jsonb_build_object('contest', s.contest, 'stations', s.stations, 'closed', s.closed, 'paused_at', s.paused_at),
    'contests', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name) order by sort, name), '[]')
                 from app.contests where type = 'team'),
    'confirmed', (select count(*) from app.entries where contest_id = s.contest and pay_status = 'verified'),
    'without_id', (select count(*) from app.entries e where e.contest_id = s.contest and e.pay_status = 'verified'
                   and not exists (select 1 from app.trusses t where t.entry = e.id)),
    'trusses', (select coalesce(jsonb_agg(app.truss_json(number) || jsonb_build_object('members', app.truss_members(number))
                order by number), '[]') from app.trusses));
end $$;

-- changes may hold any of: contest, stations, closed (a list of station numbers), paused
create or replace function public.admin_truss_set(changes jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare s app.truss_setup; v_contest text; v_stations int; v_closed jsonb; n int;
begin
  perform app.require_permission('truss_admin');
  s := app.truss_lock();

  v_contest := case when changes ? 'contest' then nullif(changes ->> 'contest', '') else s.contest end;
  if v_contest is distinct from s.contest then
    if exists (select 1 from app.trusses where received_at is not null)
      then perform app.fail('Trusses have been received already, so the contest cannot be changed.', 'contest'); end if;
    if v_contest is not null and not exists (select 1 from app.contests where id = v_contest and type = 'team')
      then perform app.fail('Choose a team contest.', 'contest'); end if;
    delete from app.trusses where entry is not null;
  end if;

  v_stations := coalesce((changes ->> 'stations')::int, s.stations);
  if v_stations not between 1 and 20 then perform app.fail('Stations can be 1 to 20.', 'stations'); end if;
  select min(station) into n from app.trusses where station > v_stations and tested_at is null;
  if n is not null then perform app.fail('Station ' || n || ' still has trusses. Close it and share them out first.', 'stations'); end if;

  select coalesce(jsonb_agg(distinct x::int order by x::int), '[]') into v_closed
    from jsonb_array_elements_text(coalesce(changes -> 'closed', s.closed)) x where x::int between 1 and v_stations;
  if jsonb_array_length(v_closed) >= v_stations then perform app.fail('At least one station has to stay open.'); end if;
  -- nothing is being tested at a closed station
  update app.trusses set called_at = null
    where called_at is not null and tested_at is null and v_closed @> to_jsonb(station) and not s.closed @> to_jsonb(station);

  update app.truss_setup set contest = v_contest, stations = v_stations, closed = v_closed,
    paused_at = case when changes ->> 'paused' is null then paused_at
                     when (changes ->> 'paused')::boolean then coalesce(paused_at, now()) end
  where only_row;
end $$;

-- Gives a number to every confirmed team that has none, in random order. Returns how many.
create or replace function public.admin_truss_ids() returns int language plpgsql security definer set search_path = '' as $$
declare s app.truss_setup; made int;
begin
  perform app.require_permission('truss_admin');
  s := app.truss_lock();
  if s.contest is null then perform app.fail('Choose the truss contest first.', 'contest'); end if;
  insert into app.trusses (entry, number)
  select x.id, (select coalesce(max(number), 0) from app.trusses) + row_number() over ()
  from (select e.id from app.entries e where e.contest_id = s.contest and e.pay_status = 'verified'
        and not exists (select 1 from app.trusses t where t.entry = e.id) order by random()) x;
  get diagnostics made = row_count;
  return made;
end $$;

create or replace function public.admin_truss_move(truss int, to_station int, as_next boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare s app.truss_setup; t app.trusses; head app.trusses; after_head numeric; p numeric;
begin
  perform app.require_permission('truss_admin');
  s := app.truss_lock();
  select * into t from app.trusses x where x.number = truss;
  if t.received_at is null or t.tested_at is not null then perform app.fail('That truss is not waiting.'); end if;
  if t.called_at is not null
    then perform app.fail('That truss is being called or tested at station ' || t.station || '.'); end if;
  if not app.truss_open(s, to_station) then perform app.fail('That station is closed.'); end if;
  if as_next then
    select * into head from app.trusses where station = to_station and tested_at is null and entry <> t.entry
      order by place, number limit 1;
    if head.number is not null and head.called_at is null then
      p := head.place - 1;
    elsif head.number is not null then   -- right after the one being tested
      select place into after_head from app.trusses
        where station = to_station and tested_at is null and entry not in (t.entry, head.entry) order by place, number limit 1;
      p := (head.place + after_head) / 2;    -- empty when nobody else waits, so the end of the line it is
    end if;
  end if;
  update app.trusses set station = to_station, place = coalesce(p, nextval('app.truss_place')) where entry = t.entry;
end $$;

-- Empties closed stations and evens out the open ones, moving from the back of the longest lines.
-- With apply = false it only says what would move. js/rules/truss.js does the same for the demo.
create or replace function public.admin_truss_share(apply boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s app.truss_setup; r record; lo int; hi int; top numeric; moves jsonb;
begin
  perform app.require_permission('truss_admin');
  s := app.truss_lock();
  drop table if exists pg_temp.truss_q;
  create temp table truss_q as
    select entry, number, station as was, station, place from app.trusses where received_at is not null and tested_at is null;
  select coalesce(max(place), 0) into top from pg_temp.truss_q;

  for r in select * from pg_temp.truss_q q where not app.truss_open(s, q.station) order by q.was, q.place, q.number loop
    select n into lo from generate_series(1, s.stations) n where app.truss_open(s, n)
      order by (select count(*) from pg_temp.truss_q q where q.station = n), n limit 1;
    top := top + 1;
    update pg_temp.truss_q set station = lo, place = top where entry = r.entry;
  end loop;

  loop
    select n into lo from generate_series(1, s.stations) n where app.truss_open(s, n)
      order by (select count(*) from pg_temp.truss_q q where q.station = n), n limit 1;
    select n into hi from generate_series(1, s.stations) n where app.truss_open(s, n)
      order by (select count(*) from pg_temp.truss_q q where q.station = n) desc, n limit 1;
    exit when (select count(*) from pg_temp.truss_q where station = hi) - (select count(*) from pg_temp.truss_q where station = lo) <= 1;
    top := top + 1;
    update pg_temp.truss_q set station = lo, place = top
      where entry = (select entry from pg_temp.truss_q where station = hi order by place desc, number desc limit 1);
  end loop;

  select coalesce(jsonb_agg(jsonb_build_object('number', number, 'from', was, 'to', station) order by station, place), '[]')
    into moves from pg_temp.truss_q where station <> was;
  if apply then
    for r in select * from pg_temp.truss_q where station <> was order by place loop
      update app.trusses set station = r.station, place = nextval('app.truss_place'), called_at = null where entry = r.entry;
    end loop;
  end if;
  drop table pg_temp.truss_q;
  return moves;
end $$;

---------------------------------------------------------------- backup, now with the trusses

create or replace function public.admin_backup() returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare data jsonb;
begin
  perform app.require_role('admin');
  select jsonb_build_object(
    'format', 'celenica-backup', 'schema', 15, 'made_at', now(),
    'tables', jsonb_build_object(
      'settings',     (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from app.settings x),
      'universities', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from app.universities x),
      'contests',     (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from app.contests x),
      'profiles',     (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from app.profiles x),
      'entries',      (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') from app.entries x),
      'members',      (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from app.members x),
      'ambassadors',  (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from app.ambassadors x),
      'submissions',  (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from app.submissions x),
      'staff',        (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from app.staff x),
      'notices',      (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') from app.notices x),
      'kits',         (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from app.kits x),
      'truss_setup',  (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from app.truss_setup x),
      'trusses',      (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from app.trusses x),
      'audit_log',    (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') from app.audit_log x)))
  into data;
  insert into app.backups (who) values (app.email());
  return data;
end $$;

---------------------------------------------------------------- permissions

revoke all on all functions in schema app from public, anon, authenticated;

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace
    and p.proname in ('truss_board', 'my_truss', 'truss_find', 'truss_accept', 'truss_undo', 'truss_station', 'truss_call',
      'truss_away', 'truss_result', 'truss_fix', 'admin_truss', 'admin_truss_set', 'admin_truss_ids', 'admin_truss_move',
      'admin_truss_share')
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
-- the big screen needs no sign-in
grant execute on function public.truss_board() to anon;
