-- "Submit your file" button: one Google Form link per contest, for contests that collect files.
-- Run once, in the Supabase SQL editor, after 5-reference-codes.sql.
-- Then add links in the Table editor: schema "app", table "submissions".
--   contest_id  the contest's id, for example solo
--   form_url    the form's pre-filled link, with CELID where the participant's ID goes
--   closes_at   when to hide the button (empty means never). Set the same time on the form.

do $$ begin
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'app' and table_name = 'entries' and column_name = 'ref_code')
  then raise exception 'Run 5-reference-codes.sql first.'; end if;
end $$;

-- A separate table, because everything in app.contests is visible to visitors.
create table if not exists app.submissions (
  contest_id text primary key references app.contests(id) on update cascade on delete cascade,
  form_url text not null check (form_url like 'https://%'),
  closes_at timestamptz
);
alter table app.submissions enable row level security;
revoke all on app.submissions from public, anon, authenticated;
drop trigger if exists log on app.submissions;
create trigger log after insert or update or delete on app.submissions for each row execute function app.log_change();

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
