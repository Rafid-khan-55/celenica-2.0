-- Campus ambassadors: each has a code with a limited number of money back places.
-- Run once, in the Supabase SQL editor, after 7-universities.sql.
--
-- A code takes a place when someone registers with it, and gives it back if the payment is rejected or the
-- registration is removed. The setting token_per says what one place covers:
--   'entry'   one registration (three contests use three places)   <- the default
--   'person'  one person, for all their registrations with that code
-- To change it later:  update app.settings set token_per = 'person';

do $$ begin
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'app' and table_name = 'universities' and column_name = 'approved')
  then raise exception 'Run 7-universities.sql first.'; end if;
end $$;

create table if not exists app.ambassadors (
  code text primary key check (code ~ '^[A-Z0-9_-]{3,20}$'),
  profile int not null unique references app.profiles(number),
  token_limit int not null check (token_limit >= 0),
  active boolean not null default true,
  added_at timestamptz not null default now()
);
alter table app.ambassadors enable row level security;
revoke all on app.ambassadors from public, anon, authenticated;
drop trigger if exists log on app.ambassadors;
create trigger log after insert or update or delete on app.ambassadors for each row execute function app.log_change();

alter table app.entries add column if not exists has_token boolean not null default false;
alter table app.settings add column if not exists token_per text not null default 'entry'
  check (token_per in ('entry', 'person'));

-- Places taken on a code, leaving out one registration if wanted.
create or replace function app.tokens_used(p_code text, skip int) returns int language sql stable set search_path = '' as $$
  select (case when (select s.token_per from app.settings s) = 'person' then count(distinct e.leader) else count(*) end)::int
  from app.entries e where e.ref_code = p_code and e.has_token and e.id is distinct from skip $$;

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
    if a.code is null then perform app.fail('No ambassador has this code. Check it, or clear the box.', 'refCode'); end if;
    if not a.active then perform app.fail('This code is switched off. Clear the box to register.', 'refCode'); end if;
    if a.profile = new.leader then perform app.fail('You cannot use your own code.', 'refCode'); end if;
  end if;

  new.has_token := false;
  if new.pay_status = 'rejected' or a.code is null or not a.active then return new; end if;
  new.has_token := app.tokens_used(a.code, new.id) < a.token_limit
    or ((select s.token_per from app.settings s) = 'person' and exists (select 1 from app.entries e
          where e.ref_code = a.code and e.has_token and e.leader = new.leader and e.id <> new.id));
  if typed and not new.has_token
    then perform app.fail('All places on this code are taken. Clear the box to register without money back.', 'refCode'); end if;
  return new;
end $$;
drop trigger if exists hold_token on app.entries;
create trigger hold_token before insert or update on app.entries for each row execute function app.hold_token();

create or replace function app.keep_ambassador() returns trigger language plpgsql set search_path = '' as $$
begin
  if exists (select 1 from app.ambassadors a where a.profile = old.number)
    then perform app.fail('This person is a campus ambassador. Remove them as ambassador first.'); end if;
  return old;
end $$;
drop trigger if exists keep_ambassador on app.profiles;
create trigger keep_ambassador before delete on app.profiles for each row execute function app.keep_ambassador();

---------------------------------------------------------------- admin

create or replace function public.admin_ambassadors() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.require_role('admin');
  return (select coalesce(jsonb_agg(jsonb_build_object(
            'code', a.code, 'id', app.code(p.number), 'name', p.name, 'university', p.university, 'phone', p.phone,
            'limit', a.token_limit, 'active', a.active, 'used', app.tokens_used(a.code, null),
            'confirmed', (select case when (select s.token_per from app.settings s) = 'person'
                            then count(distinct e.leader) else count(*) end
                          from app.entries e where e.ref_code = a.code and e.has_token and e.pay_status = 'verified')
          ) order by a.added_at, a.code), '[]')
          from app.ambassadors a join app.profiles p on p.number = a.profile);
end $$;

-- custom may be empty: a 5 character code without look-alike letters is made.
create or replace function public.admin_add_ambassador(member_id text, uses int, custom text) returns text
language plpgsql security definer set search_path = '' as $$
declare n int; v text := app.ref_code(custom); letters text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
begin
  perform app.require_role('admin');
  n := app.find(member_id);
  if uses is null or uses < 1 or uses > 100000 then perform app.fail('Enter how many places the code gets.', 'uses'); end if;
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
  insert into app.ambassadors (code, profile, token_limit) values (v, n, uses);
  return v;
end $$;

create or replace function public.admin_update_ambassador(amb text, uses int, is_active boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app.require_role('admin');
  if uses is null or uses < 0 or uses > 100000 then perform app.fail('Enter a number of places.'); end if;
  update app.ambassadors set token_limit = uses, active = is_active where code = amb;
end $$;

create or replace function public.admin_remove_ambassador(amb text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app.require_role('admin');
  if exists (select 1 from app.entries e where e.ref_code = amb)
    then perform app.fail('People have used this code. Switch it off instead.'); end if;
  delete from app.ambassadors where code = amb;
end $$;

---------------------------------------------------------------- the participant's page

create or replace function public.my_page() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_email text := app.email(); p app.profiles;
begin
  select * into p from app.profiles where email = v_email;
  if p.number is null then return jsonb_build_object('profile', null, 'entries', '[]'::jsonb, 'ambassador', null); end if;
  return jsonb_build_object(
    'profile', to_jsonb(p) - 'number' || jsonb_build_object('id', app.code(p.number)),
    -- An ambassador sees their own code and counter, never who used it.
    'ambassador', (select jsonb_build_object('code', a.code, 'limit', a.token_limit, 'used', app.tokens_used(a.code, null),
                          'active', a.active) from app.ambassadors a where a.profile = p.number),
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

revoke all on function app.tokens_used(text, int), app.hold_token(), app.keep_ambassador() from public, anon, authenticated;
do $$
declare f text;
begin
  foreach f in array array[
    'public.admin_ambassadors()',
    'public.admin_add_ambassador(text, int, text)',
    'public.admin_update_ambassador(text, int, boolean)',
    'public.admin_remove_ambassador(text)'
  ] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
