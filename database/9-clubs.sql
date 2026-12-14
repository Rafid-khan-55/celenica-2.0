-- Club codes, and closing or reopening a contest from the organiser page.
-- Run once, in the Supabase SQL editor, after 8-ambassadors.sql. Running it again does no harm.
--
-- A club code works like an ambassador code and lives in the same table (kind 'club').
-- It is held by the club president's profile. Its number of places is optional: empty means no limit.

do $$ begin
  if to_regclass('app.ambassadors') is null then raise exception 'Run 8-ambassadors.sql first.'; end if;
end $$;

alter table app.ambassadors add column if not exists kind text not null default 'amb' check (kind in ('amb', 'club'));
alter table app.ambassadors add column if not exists club text not null default '';   -- "ASCE, RUET"
alter table app.ambassadors alter column token_limit drop not null;
alter table app.ambassadors drop constraint if exists ambassadors_need_limit;
alter table app.ambassadors add constraint ambassadors_need_limit check (kind = 'club' or token_limit is not null);

-- Decides has_token whenever a code is typed or a payment is rejected or brought back.
create or replace function app.hold_token() returns trigger language plpgsql set search_path = '' as $$
declare a app.ambassadors; typed boolean := true; revived boolean := false;
begin
  if tg_op = 'UPDATE' then
    typed := new.ref_code is distinct from old.ref_code;
    revived := old.pay_status = 'rejected' and new.pay_status <> 'rejected';
  end if;
  if new.ref_code = '' then new.has_token := false; return new; end if;
  if not typed and not revived then
    if new.pay_status = 'rejected' then new.has_token := false; end if;
    return new;
  end if;

  select * into a from app.ambassadors x where x.code = new.ref_code for update;   -- the last place goes to one person
  if typed then
    if a.code is null then perform app.fail('This code does not exist. Check it, or clear the box.', 'refCode'); end if;
    if not a.active then perform app.fail('This code is switched off. Clear the box to register.', 'refCode'); end if;
    if a.profile = new.leader then perform app.fail('You cannot use your own code.', 'refCode'); end if;
  end if;

  new.has_token := false;
  if new.pay_status = 'rejected' or a.code is null or not a.active then return new; end if;
  new.has_token := a.token_limit is null or app.tokens_used(a.code, new.id) < a.token_limit
    or ((select s.token_per from app.settings s) = 'person' and exists (select 1 from app.entries e
          where e.ref_code = a.code and e.has_token and e.leader = new.leader and e.id <> new.id));
  if typed and not new.has_token
    then perform app.fail('All places on this code are taken. Clear the box to register without money back.', 'refCode'); end if;
  return new;
end $$;

create or replace function app.keep_ambassador() returns trigger language plpgsql set search_path = '' as $$
begin
  if exists (select 1 from app.ambassadors a where a.profile = old.number)
    then perform app.fail('This person holds an ambassador or club code. Remove the code first.'); end if;
  return old;
end $$;

---------------------------------------------------------------- admin

create or replace function public.admin_ambassadors() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.require_role('admin');
  return (select coalesce(jsonb_agg(jsonb_build_object(
            'code', a.code, 'kind', a.kind, 'club', a.club,
            'id', app.code(p.number), 'name', p.name, 'university', p.university, 'phone', p.phone,
            'limit', a.token_limit, 'active', a.active, 'used', app.tokens_used(a.code, null),
            'confirmed', (select case when (select s.token_per from app.settings s) = 'person'
                            then count(distinct e.leader) else count(*) end
                          from app.entries e where e.ref_code = a.code and e.has_token and e.pay_status = 'verified')
          ) order by a.added_at, a.code), '[]')
          from app.ambassadors a join app.profiles p on p.number = a.profile);
end $$;

-- custom may be empty: a 5 character code without look-alike letters is made.
-- uses may be empty (null) for a club: no limit. The old three value call still works.
drop function if exists public.admin_add_ambassador(text, int, text);
create or replace function public.admin_add_ambassador(member_id text, uses int, custom text,
                                                       holder_kind text default 'amb', club_name text default '')
returns text language plpgsql security definer set search_path = '' as $$
declare n int; v text := app.ref_code(custom); letters text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
        c text := app.plain(coalesce(club_name, ''));
begin
  perform app.require_role('admin');
  if holder_kind is null or holder_kind not in ('amb', 'club') then perform app.fail('Choose ambassador or club.'); end if;
  n := app.find(member_id);
  if (uses is null and holder_kind = 'amb') or uses < 1 or uses > 100000
    then perform app.fail('Enter how many places the code gets.', 'uses'); end if;
  if holder_kind = 'club' and length(c) not between 2 and 80
    then perform app.fail('Enter the club and university.', 'club'); end if;
  if exists (select 1 from app.ambassadors a where a.profile = n)
    then perform app.fail('This person already has a code.', 'memberId'); end if;
  if v = '' then
    loop
      select string_agg(substr(letters, 1 + floor(random() * length(letters))::int, 1), '') into v from generate_series(1, 5);
      exit when not exists (select 1 from app.ambassadors a where a.code = v);
    end loop;
  elsif length(v) < 3 then perform app.fail('A code needs at least 3 characters.', 'code');
  elsif exists (select 1 from app.ambassadors a where a.code = v) then perform app.fail('That code is already in use.', 'code');
  end if;
  insert into app.ambassadors (code, profile, token_limit, kind, club)
    values (v, n, uses, holder_kind, case when holder_kind = 'club' then c else '' end);
  return v;
end $$;

create or replace function public.admin_update_ambassador(amb text, uses int, is_active boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare a app.ambassadors;
begin
  perform app.require_role('admin');
  select * into a from app.ambassadors x where x.code = amb;
  if a.code is null then perform app.fail('Unknown code.'); end if;
  if (uses is null and a.kind = 'amb') or uses < 0 or uses > 100000 then perform app.fail('Enter a number of places.'); end if;
  update app.ambassadors set token_limit = uses, active = is_active where code = amb;
end $$;

-- A closed contest takes no new registrations. Existing ones are untouched.
create or replace function public.admin_set_contest_open(contest text, is_open boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app.require_role('admin');
  if is_open is null then perform app.fail('Choose open or closed.'); end if;
  update app.contests c set open = is_open where c.id = admin_set_contest_open.contest;
  if not found then perform app.fail('Unknown contest.'); end if;
end $$;

---------------------------------------------------------------- the participant's page

create or replace function public.my_page() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_email text := app.email(); p app.profiles;
begin
  select * into p from app.profiles where email = v_email;
  if p.number is null then return jsonb_build_object('profile', null, 'entries', '[]'::jsonb, 'ambassador', null); end if;
  return jsonb_build_object(
    'profile', to_jsonb(p) - 'number' || jsonb_build_object('id', app.code(p.number)),
    -- A code holder sees their own code and counter, never who used it.
    'ambassador', (select jsonb_build_object('code', a.code, 'kind', a.kind, 'club', a.club, 'limit', a.token_limit,
                          'used', app.tokens_used(a.code, null), 'active', a.active)
                   from app.ambassadors a where a.profile = p.number),
    'entries', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', e.id, 'contest', e.contest_id, 'team_name', e.team_name, 'info', e.info,
        'ref_code', case when e.leader = p.number then e.ref_code end,
        'has_token', case when e.leader = p.number then e.has_token end,
        -- The form link goes only to the person who registered, and only after the payment is confirmed.
        'submit_url', case when e.leader = p.number and e.pay_status = 'verified'
          then (select s.form_url from app.submissions s where s.contest_id = e.contest_id) end,
        'submit_until', case when e.leader = p.number and e.pay_status = 'verified'
          then (select s.closes_at from app.submissions s where s.contest_id = e.contest_id) end,
        'is_leader', e.leader = p.number, 'my_status', mine.status,
        'payment', case when e.leader = p.number
          then jsonb_build_object('status', e.pay_status, 'method', e.pay_method, 'sender', e.pay_sender,
                                  'trx_id', e.pay_trx, 'amount', e.pay_amount)
          else jsonb_build_object('status', e.pay_status) end,
        -- A teammate's name is shown only after they accept, so IDs cannot be used to look people up.
        'members', (select jsonb_agg(jsonb_build_object('id', app.code(m.profile), 'status', m.status,
                      'leader', m.profile = e.leader,
                      'name', case when m.status = 'accepted' then o.name end) order by m.profile <> e.leader, m.profile)
                    from app.members m join app.profiles o on o.number = m.profile where m.entry_id = e.id)
      ) order by e.id), '[]')
      from app.members mine join app.entries e on e.id = mine.entry_id
      where mine.profile = p.number and mine.status <> 'declined'));
end $$;

---------------------------------------------------------------- who may call what

revoke all on function app.hold_token(), app.keep_ambassador() from public, anon, authenticated;
do $$
declare f text;
begin
  foreach f in array array[
    'public.admin_add_ambassador(text, int, text, text, text)',
    'public.admin_set_contest_open(text, boolean)'
  ] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
