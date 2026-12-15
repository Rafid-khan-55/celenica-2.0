-- Makes Celencia IDs random 5 digit numbers (like CEL-48213) instead of counting up,
-- so an ID does not show how many people signed up, and other IDs are hard to guess.
-- Run once, in the Supabase SQL editor, after 1-setup.sql. IDs already given out do not change.

create or replace function app.new_number() returns int language plpgsql volatile set search_path = '' as $$
declare n int;
begin
  perform pg_advisory_xact_lock(hashtext('app.new_number'));  -- two sign-ups at once cannot get the same number
  loop
    n := 10000 + floor(random() * 90000)::int;
    exit when not exists (select 1 from app.profiles where number = n);
  end loop;
  return n;
end $$;

alter table app.profiles alter column number drop identity if exists;
alter table app.profiles alter column number set default app.new_number();
