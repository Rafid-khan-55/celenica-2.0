-- Universities: a full list, "Not listed", and a queue of new names for the organiser.
-- Run once, in the Supabase SQL editor, after 6-submissions.sql.
--
-- A participant whose university is not listed types its name and signs up at once. The name is saved as
-- not approved: visitors do not see it. The organiser approves it (fixing the spelling) or merges it.

do $$ begin
  if to_regclass('app.submissions') is null then raise exception 'Run 6-submissions.sql first.'; end if;
end $$;

alter table app.universities add column if not exists approved boolean not null default true;

---------------------------------------------------------------- the list
-- Give the first made-up list its full names. Profiles follow the rename by themselves.
update app.universities u set name = m.new_name
from (values
  ('BUET', 'Bangladesh University of Engineering & Technology (BUET)'),
  ('RUET', 'Rajshahi University of Engineering & Technology (RUET)'),
  ('CUET', 'Chittagong University of Engineering & Technology (CUET)'),
  ('KUET', 'Khulna University of Engineering & Technology (KUET)'),
  ('SUST', 'Shahjalal University of Science and Technology (SUST)'),
  ('IUT', 'Islamic University of Technology (IUT)'),
  ('MIST', 'Military Institute of Science and Technology (MIST)'),
  ('BUTEX', 'Bangladesh University of Textiles (BUTEX)'),
  ('DUET', 'Dhaka University of Engineering & Technology (DUET)'),
  ('AUST', 'Ahsanullah University of Science and Technology (AUST)'),
  ('AIUB', 'American International University-Bangladesh (AIUB)'),
  ('IUB', 'Independent University, Bangladesh (IUB)'),
  ('University of Dhaka', 'University of Dhaka (DU)'),
  ('Jahangirnagar University', 'Jahangirnagar University (JU)'),
  ('Jagannath University', 'Jagannath University (JnU)'),
  ('University of Rajshahi', 'University of Rajshahi (RU)'),
  ('University of Chittagong', 'University of Chittagong (CU)'),
  ('Khulna University', 'Khulna University (KU)'),
  ('BRAC University', 'BRAC University (BRACU)'),
  ('North South University', 'North South University (NSU)'),
  ('East West University', 'East West University (EWU)'),
  ('United International University', 'United International University (UIU)'),
  ('Daffodil International University', 'Daffodil International University (DIU)')
) m(old_name, new_name)
where u.name = m.old_name and not exists (select 1 from app.universities x where x.name = m.new_name);

insert into app.universities (name) values
  ('ASA University Bangladesh (ASAUB)'),
  ('Ahsanullah University of Science and Technology (AUST)'),
  ('American International University-Bangladesh (AIUB)'),
  ('Anwer Khan Modern University (AKMU)'),
  ('Asian University for Women (AUW)'),
  ('Asian University of Bangladesh (AUB)'),
  ('Atish Dipankar University of Science and Technology (ADUST)'),
  ('Aviation and Aerospace University Bangladesh (AAUB)'),
  ('BGC Trust University Bangladesh (BGCTUB)'),
  ('BGMEA University of Fashion & Technology (BUFT)'),
  ('BRAC University (BRACU)'),
  ('Bandarban University (BdU)'),
  ('Bangladesh Agricultural University (BAU)'),
  ('Bangladesh Army International University of Science & Technology (BAIUST)'),
  ('Bangladesh Army University of Engineering & Technology (BAUET)'),
  ('Bangladesh Army University of Science & Technology, Khulna (BAUST Khulna)'),
  ('Bangladesh Army University of Science and Technology, Saidpur (BAUST Saidpur)'),
  ('Bangladesh Islami University (BIU)'),
  ('Bangladesh Maritime University (BMU)'),
  ('Bangladesh Medical University (BMU)'),
  ('Bangladesh Open University (BOU)'),
  ('Bangladesh University (BU)'),
  ('Bangladesh University of Business and Technology (BUBT)'),
  ('Bangladesh University of Engineering & Technology (BUET)'),
  ('Bangladesh University of Health Sciences (BUHS)'),
  ('Bangladesh University of Professionals (BUP)'),
  ('Bangladesh University of Textiles (BUTEX)'),
  ('Begum Rokeya University (BRUR)'),
  ('Brahmaputra International University (BIU)'),
  ('Britannia University (BU)'),
  ('CCN University of Science & Technology (CCNUST)'),
  ('Canadian University of Bangladesh (CUB)'),
  ('Central University of Science and Technology (CUST)'),
  ('Central Women''s University (CWU)'),
  ('Chandpur Science and Technology University (CSTU)'),
  ('Chittagong Independent University (CIU)'),
  ('Chittagong Medical University (CMU)'),
  ('Chittagong University of Engineering & Technology (CUET)'),
  ('Chittagong Veterinary and Animal Sciences University (CVASU)'),
  ('City University, Bangladesh (CUB)'),
  ('Comilla University (CoU)'),
  ('Cox''s Bazar International University (CBIU)'),
  ('Daffodil International University (DIU)'),
  ('Dhaka Central University (DCU)'),
  ('Dhaka International University (DIU)'),
  ('Dhaka University of Engineering & Technology (DUET)'),
  ('Dr. Momtaz Begum University of Science and Technology (MUST)'),
  ('East Delta University (EDU)'),
  ('East West University (EWU)'),
  ('Eastern University, Bangladesh (EU)'),
  ('Eco University of Science and Technology'),
  ('European University of Bangladesh (EUB)'),
  ('Exim Bank Agricultural University Bangladesh (EBAUB)'),
  ('Fareast International University (FIU)'),
  ('Feni University (FU)'),
  ('First Capital University Of Bangladesh (FCUB)'),
  ('Gazipur Agricultural University (GAU)'),
  ('German University Bangladesh (GUB)'),
  ('Global University Bangladesh (GUB)'),
  ('Gono Bishwabidyalay (GB)'),
  ('Gopalganj Science and Technology University (GSTU)'),
  ('Grameen University (GU)'),
  ('Green University of Bangladesh (GUB)'),
  ('Habiganj Agricultural University (HAU)'),
  ('Hajee Mohammad Danesh Science & Technology University (HSTU)'),
  ('Hamdard University Bangladesh (HUB)'),
  ('IBAIS University (IU)'),
  ('Independent University, Bangladesh (IUB)'),
  ('International Islami University of Science and Technology Bangladesh (IIUSTB)'),
  ('International Islamic University, Chittagong (IIUC)'),
  ('International Standard University (ISU)'),
  ('International University of Business Agriculture and Technology (IUBAT)'),
  ('Ishakha International University (IIUB)'),
  ('Islamic Arabic University (IAU)'),
  ('Islamic University of Technology (IUT)'),
  ('Islamic University, Bangladesh (IU)'),
  ('Jagannath University (JnU)'),
  ('Jahangirnagar University (JU)'),
  ('Jamalpur Science and Technology University (JSTU)'),
  ('Jashore University of Science and Technology (JUST)'),
  ('Jatiya Kabi Kazi Nazrul Islam University (JKKNIU)'),
  ('Khulna Agricultural University (KAU)'),
  ('Khulna Khan Bahadur Ahsanullah University (KKBAU)'),
  ('Khulna Medical University (KMU)'),
  ('Khulna University (KU)'),
  ('Khulna University of Engineering & Technology (KUET)'),
  ('Khwaja Yunus Ali University (KYAU)'),
  ('Kishoreganj University (KgU)'),
  ('Kurigram Agricultural University (KuriAU)'),
  ('Lakshmipur Science and Technology University (LSTU)'),
  ('Lalon University of Science & Arts (LUSA)'),
  ('Leading University (LU)'),
  ('Manarat International University (MIU)'),
  ('Mawlana Bhashani Science and Technology University (MBSTU)'),
  ('Meherpur University (MU)'),
  ('Metropolitan University (MU)'),
  ('Microland University of Science and Technology (MUST)'),
  ('Military Institute of Science and Technology (MIST)'),
  ('Millennium University (MU)'),
  ('NPI University of Bangladesh (NPIUB)'),
  ('Naogaon University (NaU)'),
  ('Narayanganj Science and Technology University (NGSTU)'),
  ('National University Bangladesh (NU)'),
  ('Netrokona University (NkU)'),
  ('Noakhali Science and Technology University (NSTU)'),
  ('North Bengal International University (NBIU)'),
  ('North East University Bangladesh (NEUB)'),
  ('North South University (NSU)'),
  ('North Western University, Bangladesh (NWU)'),
  ('Northern University of Business and Technology Khulna (NUB)'),
  ('Northern University, Bangladesh (NUB)'),
  ('Notre Dame University Bangladesh (NDUB)'),
  ('Pabna University of Science and Technology (PUST)'),
  ('Patuakhali Science and Technology University (PSTU)'),
  ('People''s University of Bangladesh (PUB)'),
  ('Pirojpur Science and Technology University (PrSTU)'),
  ('Port City International University (PCIU)'),
  ('Premier University, Chittagong (PU)'),
  ('Presidency University (PU)'),
  ('Prime University (PU)'),
  ('Primeasia University (PAU)'),
  ('Pundra University of Science and Technology (PDUST)'),
  ('Queens University (QU)'),
  ('RTM Al-Kabir Technical University (RTM-AKTU)'),
  ('Rabindra Maitree University (RMU)'),
  ('Rabindra University, Bangladesh (RUB)'),
  ('Rajshahi Medical University (RMU)'),
  ('Rajshahi Science & Technology University (RSTU)'),
  ('Rajshahi University of Engineering & Technology (RUET)'),
  ('Ranada Prasad Shaha University (RPSU)'),
  ('Rangamati Science and Technology University (RmSTU)'),
  ('Royal University of Dhaka (RUD)'),
  ('Satkhira University of Science and Technology (SaUST)'),
  ('Shahjalal University of Science and Technology (SUST)'),
  ('Shanto-Mariam University of Creative Technology (SMUCT)'),
  ('Shariatpur Agriculture University (ShAU)'),
  ('Sher-e-Bangla Agricultural University (SBAU)'),
  ('Sonargaon University (SU)'),
  ('Southeast University (SEU)'),
  ('Southern University, Bangladesh (SUB)'),
  ('Stamford University Bangladesh (SU)'),
  ('State University of Bangladesh (SUB)'),
  ('Sunamganj Science and Technology University (SSTU)'),
  ('Sylhet Agricultural University (SAU)'),
  ('Sylhet International University (SIU)'),
  ('Sylhet Medical University (SMU)'),
  ('Tagore University of Creative Arts (TUCA)'),
  ('Thakurgaon University (TU)'),
  ('Times University Bangladesh (TMUB)'),
  ('Trust University, Barishal (TUB)'),
  ('United International University (UIU)'),
  ('University of Asia Pacific (UAP)'),
  ('University of Barisal (BU)'),
  ('University of Bogura (UB)'),
  ('University of Brahmanbaria (UOB)'),
  ('University of Chittagong (CU)'),
  ('University of Creative Technology Chittagong (UCTC)'),
  ('University of Development Alternative (UODA)'),
  ('University of Dhaka (DU)'),
  ('University of Frontier Technology, Bangladesh (UFTB)'),
  ('University of Global Village (UIGV)'),
  ('University of Information Technology and Sciences (UITS)'),
  ('University of Liberal Arts Bangladesh (ULAB)'),
  ('University of Rajshahi (RU)'),
  ('University of Scholars (IUS)'),
  ('University of Science & Technology Chittagong (USTC)'),
  ('University of Skill Enrichment and Technology (USET)'),
  ('University of South Asia, Bangladesh (USAB)'),
  ('Uttara University (UU)'),
  ('Varendra University (VU)'),
  ('Victoria University of Bangladesh (VUB)'),
  ('World University of Bangladesh (WUB)'),
  ('ZH Sikder University of Science & Technology (ZHSUST)'),
  ('ZNRF University of Management Sciences (ZUMS)')
on conflict (name) do nothing;

drop trigger if exists log on app.universities;
create trigger log after insert or update or delete on app.universities for each row execute function app.log_change();

---------------------------------------------------------------- matching typed names

-- Two names with the same key are the same: capitals, spaces, punctuation and "&"/"and" do not count.
create or replace function app.uni_key(t text) returns text language sql immutable set search_path = '' as $$
  select regexp_replace(replace(lower(coalesce(t, '')), '&', 'and'), '[[:space:][:punct:]]', '', 'g') $$;

-- The saved name that means what was typed, or null.
create or replace function app.uni_find(typed text) returns text language plpgsql stable set search_path = '' as $$
declare k text := app.uni_key(typed); hit text;
begin
  if k = '' then return null; end if;
  select name into hit from app.universities where name = typed;
  if hit is null then
    select name into hit from app.universities where app.uni_key(name) = k order by approved desc, name limit 1;
  end if;
  if hit is null then     -- without the short form at the end
    select name into hit from app.universities
      where app.uni_key(regexp_replace(name, '\s*\([^()]*\)\s*$', '')) = k order by approved desc, name limit 1;
  end if;
  if hit is null then     -- the short form alone, only if exactly one university has it
    select min(name) into hit from app.universities
      where app.uni_key(substring(name from '\(([^()]*)\)\s*$')) = k having count(*) = 1;
  end if;
  return hit;
end $$;

create or replace function app.save_profile(own int, p_email text, p_name text, p_phone text, p_university text,
                                 p_student_id text, p_tshirt text) returns int
language plpgsql set search_path = '' as $$
declare
  v_email text := lower(app.plain(p_email));
  v_name text := app.plain(p_name);
  v_phone text := app.phone(p_phone);
  v_student text := upper(regexp_replace(app.plain(p_student_id), '[^[:alnum:]]', '', 'g'));
  v_uni text := app.plain(p_university);
  n int;
begin
  if v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then perform app.fail('Enter a valid email address.', 'email'); end if;
  if exists (select 1 from app.profiles where email = v_email and number is distinct from own)
    then perform app.fail('This email already has a profile.', 'email'); end if;
  if length(v_name) not between 3 and 100 then perform app.fail('Enter your full name.', 'name'); end if;
  if v_phone is null then perform app.fail('Enter an 11 digit Bangladeshi mobile number.', 'phone'); end if;
  if exists (select 1 from app.profiles where phone = v_phone and number is distinct from own)
    then perform app.fail('This phone number is already used by another ID.', 'phone'); end if;
  v_uni := coalesce(app.uni_find(v_uni), v_uni);
  if v_uni = '' then perform app.fail('Choose your university.', 'university'); end if;
  if not exists (select 1 from app.universities where name = v_uni) and length(v_uni) not between 6 and 150
    then perform app.fail('Type the full name of your university.', 'university'); end if;
  if length(v_student) not between 1 and 30 then perform app.fail('Enter your student ID.', 'studentId'); end if;
  if exists (select 1 from app.profiles where university = v_uni and student_id = v_student and number is distinct from own)
    then perform app.fail('This student ID from your university is already registered.', 'studentId'); end if;
  if p_tshirt is null or p_tshirt not in ('S', 'M', 'L', 'XL', 'XXL')
    then perform app.fail('Choose a T-shirt size.', 'tshirt'); end if;

  -- a name that is not in the list joins the organiser's queue
  insert into app.universities (name, approved) values (v_uni, false) on conflict (name) do nothing;

  if own is null then
    insert into app.profiles (email, name, phone, university, student_id, tshirt)
    values (v_email, v_name, v_phone, v_uni, v_student, p_tshirt) returning number into n;
  else
    update app.profiles set email = v_email, name = v_name, phone = v_phone, university = v_uni,
      student_id = v_student, tshirt = p_tshirt where number = own returning number into n;
  end if;
  return n;
end $$;

---------------------------------------------------------------- what visitors see: approved names only

create or replace function public.public_info() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'settings', (select to_jsonb(s) - 'only_row' from app.settings s),
    'universities', (select coalesce(jsonb_agg(name order by name), '[]') from app.universities where approved),
    'contests', (select coalesce(jsonb_agg(to_jsonb(c) order by c.sort, c.name), '[]') from app.contests c))
$$;

---------------------------------------------------------------- the organiser's queue

create or replace function public.admin_new_universities() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.require_role('admin');
  return (select coalesce(jsonb_agg(jsonb_build_object('name', u.name,
            'people', (select count(*) from app.profiles p where p.university = u.name)) order by u.name), '[]')
          from app.universities u where not u.approved);
end $$;

-- Add a waiting name to the list, with its spelling corrected if wanted.
create or replace function public.admin_approve_university(uni text, new_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare v text := coalesce(nullif(app.plain(new_name), ''), uni); other text;
begin
  perform app.require_role('admin');
  if not exists (select 1 from app.universities u where u.name = uni and not u.approved)
    then perform app.fail('That name is no longer waiting.'); end if;
  if length(v) not between 3 and 150 then perform app.fail('Type the full name.'); end if;
  select u.name into other from app.universities u where u.name <> uni and app.uni_key(u.name) = app.uni_key(v) limit 1;
  if other is not null then perform app.fail(format('"%s" already exists. Merge into it instead.', other)); end if;
  update app.universities set name = v, approved = true where name = uni;   -- profiles follow
end $$;

-- Move everyone to a listed university and delete the waiting name. With no people, it is just deleted.
create or replace function public.admin_merge_university(uni text, into_uni text) returns void
language plpgsql security definer set search_path = '' as $$
declare a int; b int;
begin
  perform app.require_role('admin');
  if not exists (select 1 from app.universities u where u.name = uni and not u.approved)
    then perform app.fail('That name is no longer waiting.'); end if;
  if coalesce(into_uni, '') = '' then
    if exists (select 1 from app.profiles p where p.university = uni)
      then perform app.fail('Choose which university to merge into.'); end if;
  else
    if not exists (select 1 from app.universities u where u.name = into_uni and u.approved)
      then perform app.fail('Choose a university from the list.'); end if;
    select x.number, y.number into a, b from app.profiles x
      join app.profiles y on y.student_id = x.student_id and y.university = into_uni
      where x.university = uni limit 1;
    if a is not null then
      perform app.fail(format('%s and %s have the same student ID, so they may be one person. Fix or delete one first.',
                              app.code(a), app.code(b)));
    end if;
    update app.profiles set university = into_uni where university = uni;
  end if;
  delete from app.universities where name = uni;
end $$;

---------------------------------------------------------------- who may call what

revoke all on function app.uni_key(text), app.uni_find(text) from public, anon, authenticated;
do $$
declare f text;
begin
  foreach f in array array[
    'public.admin_new_universities()',
    'public.admin_approve_university(text, text)',
    'public.admin_merge_university(text, text)'
  ] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
