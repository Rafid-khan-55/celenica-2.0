-- Adds an optional reference code to each registration (money back after the contest).
-- Run once, in the Supabase SQL editor, after 1-setup.sql. Existing registrations get an empty code.

alter table app.entries add column if not exists ref_code text not null default '';

create or replace function app.ref_code(t text) returns text language plpgsql set search_path = '' as $$
declare v text := upper(replace(app.plain(t), ' ', ''));
begin
  if v !~ '^[A-Z0-9_-]{0,20}$' then perform app.fail('Use up to 20 letters and digits.', 'refCode'); end if;
  return v;
end $$;
revoke all on function app.ref_code(text) from public, anon, authenticated;

-- Same checks as register(), then saves the code. Both happen or neither does.
create or replace function public.register_with_code(contest text, team_name text, member_ids text[], info jsonb,
                                          method text, sender text, trx_id text, ref_code text)
returns int language plpgsql security definer set search_path = '' as $$
declare v_code text := app.ref_code(ref_code); new_id int;
begin
  new_id := public.register(contest, team_name, member_ids, info, method, sender, trx_id);
  update app.entries x set ref_code = v_code where x.id = new_id;
  return new_id;
end $$;

-- Admin only: admin_update_entry() checks that before anything changes.
create or replace function public.admin_update_entry_with_code(entry int, team_name text, info jsonb,
                                          method text, sender text, trx_id text, ref_code text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.admin_update_entry(entry, team_name, info, method, sender, trx_id);
  update app.entries x set ref_code = app.ref_code(admin_update_entry_with_code.ref_code)
  where x.id = admin_update_entry_with_code.entry;
end $$;

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace
    and p.proname in ('register_with_code', 'admin_update_entry_with_code')
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

-- The caller's profile and entries. Null profile means "not signed up yet".
create or replace function public.my_page() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_email text := app.email(); p app.profiles;
begin
  select * into p from app.profiles where email = v_email;
  if p.number is null then return jsonb_build_object('profile', null, 'entries', '[]'::jsonb); end if;
  return jsonb_build_object(
    'profile', to_jsonb(p) - 'number' || jsonb_build_object('id', app.code(p.number)),
    'entries', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', e.id, 'contest', e.contest_id, 'team_name', e.team_name, 'info', e.info,
        'ref_code', case when e.leader = p.number then e.ref_code end,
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
