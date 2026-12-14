"""Click-through of the LIVE mode, against the real SQL in a local PostgreSQL.
Supabase itself is replaced by a small stand-in (FAKE below), so Google sign-in is not tested here.
Needs PostgreSQL (superuser), `pip install playwright psycopg[binary]`.
Usage: python tests/e2e_live.py     (set PGHOST / PGPORT / PGUSER if your server is elsewhere)"""
import json, os, pathlib, re, subprocess, sys
import psycopg
from psycopg.types.json import Jsonb
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
DB = "celenica_live_test"
SITE = "http://celenica.test/"
FAKE = """
window.supabase = { createClient: function () {
  var who = function () { return localStorage.getItem("fake-email"); };
  return {
    rpc: function (name, args) { return window.fakeRpc(who() || "", name, args || {}); },
    auth: {
      getSession: function () { return Promise.resolve({ data: { session: who() ? { user: { email: who() } } : null }, error: null }); },
      signInWithOAuth: function () { localStorage.setItem("fake-email", localStorage.getItem("fake-next")); location.reload(); return Promise.resolve({}); },
      signOut: function () { localStorage.removeItem("fake-email"); return Promise.resolve({}); }
    }
  };
} };
"""


def build_database():
    subprocess.run(["dropdb", "--if-exists", DB], check=True)
    subprocess.run(["createdb", DB], check=True)
    for f in ["database/test/fake-supabase.sql", "database/1-setup.sql", "database/2-placeholder-data.sql", "database/4-random-ids.sql", "database/5-reference-codes.sql", "database/6-submissions.sql", "database/7-universities.sql", "database/8-ambassadors.sql"]:
        subprocess.run(["psql", "-q", "-v", "ON_ERROR_STOP=1", "-d", DB, "-f", str(ROOT / f)], check=True, capture_output=True)
    with psycopg.connect(dbname=DB, autocommit=True) as c:
        c.execute("insert into app.staff (email, role) values ('admin@x.com', 'admin')")


def rpc(email, name, args):
    """Does what Supabase does: sets who is calling, then calls public.<name> as that database role."""
    with psycopg.connect(dbname=DB) as c:
        try:
            returns_set, kind = c.execute(
                "select proretset, prorettype::regtype::text from pg_proc "
                "where pronamespace = 'public'::regnamespace and proname = %s", [name]).fetchone()
            claims = json.dumps({"email": email, "app_metadata": {"providers": ["google"]}}) if email else ""
            c.execute("select set_config('request.jwt.claims', %s, true)", [claims])
            c.execute("set local role " + ("authenticated" if email else "anon"))
            call = "public.%s(%s)" % (name, ", ".join('"%s" => %%s' % k for k in args))
            values = [Jsonb(v) if isinstance(v, dict) else v for v in args.values()]
            if returns_set:
                data = c.execute("select coalesce(jsonb_agg(t), '[]') from %s t" % call, values).fetchone()[0]
            elif kind == "void":
                c.execute("select " + call, values)
                data = None
            else:
                data = c.execute("select to_jsonb(%s)" % call, values).fetchone()[0]
            return {"data": data, "error": None}
        except psycopg.Error as e:
            c.rollback()
            return {"data": None, "error": {"message": e.diag.message_primary, "details": e.diag.message_detail, "code": e.sqlstate}}


def serve(route):
    path = route.request.url[len(SITE):].split("?")[0].split("#")[0] or "index.html"
    if path == "js/vendor/supabase.js":
        return route.fulfill(body=FAKE, content_type="application/javascript")
    f = ROOT / path
    if not f.is_file():
        return route.fulfill(status=404)
    kind = {".js": "application/javascript", ".css": "text/css", ".html": "text/html"}.get(f.suffix, "text/plain")
    route.fulfill(body=f.read_bytes(), content_type=kind + "; charset=utf-8")


def check(what, ok):
    print(("ok   " if ok else "FAIL ") + what)
    if not ok:
        print(page.url, errors, page.inner_text("body")[:1500])
        sys.exit(1)


def see(text, selector="#app"):
    """Waits for text to appear, because the live site answers a moment later."""
    try:
        page.locator(selector).get_by_text(text).first.wait_for(timeout=5000)
        return True
    except Exception:
        return False


def sign_in(email):
    page.evaluate("e => localStorage.setItem('fake-next', e)", email)
    page.click("text=Continue with Google")


def switch(email):
    page.evaluate("localStorage.removeItem('fake-email')")
    page.goto(SITE)
    page.wait_for_selector("text=Continue with Google")
    sign_in(email)


def make_profile(name, phone, sid):
    page.fill("[name=name]", name)
    page.fill("[name=phone]", phone)
    page.fill("[name=university]", "BUET")
    page.fill("[name=studentId]", sid)
    page.select_option("[name=tshirt]", "L")
    page.click("text=Get my Celenica ID")


def pay(trx):
    page.select_option("[name=method]", "bKash")
    page.fill("[name=sender]", "01711000001")
    page.fill("[name=trxId]", trx)
    page.click("button:text-is('Register')")


def open_contest(cid):
    page.click(f"[data-contest={cid}]")
    page.wait_for_selector(".page")


def home():
    page.click("text=Back to my profile")
    page.wait_for_selector(".pass")


build_database()
errors = []
with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page(viewport={"width": 390, "height": 800})
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.expose_function("fakeRpc", rpc)
    page.route("http://celenica.test/**", serve)
    page.route("https://fonts.googleapis.com/**", lambda r: r.abort())

    page.goto(SITE)
    check("visitor gets the Google button", see("Continue with Google"))
    check("visitor has no organiser tab", page.locator("#tab-organiser").is_hidden())
    check("test banner is shown", "Do not send money" in page.inner_text(".demo-strip"))

    sign_in("a@x.com")
    check("new person is asked for a profile", see("Create your profile"))
    page.fill("[name=university]", "military")
    check("the university box searches the list", page.locator(".choices button", has_text="(MIST)").count() == 1)
    make_profile("Arif Hasan", "01711000001", "2100001")
    check("profile gets a random 5 digit ID", see("CEL-") and re.search(r"CEL-[1-9]\d{4}\b", page.inner_text(".pass")))

    with psycopg.connect(dbname=DB, autocommit=True) as c:   # an ambassador for the code checks below
        c.execute("insert into app.profiles (email, name, phone, university, student_id, tshirt) "
                  "select 'amb@x.com', 'Amb Person', '+8801799999999', name, 'AMB1', 'M' from app.universities where name like '%(BUET)%'")
        c.execute("insert into app.ambassadors (code, profile, token_limit) "
                  "select 'AMB07', number, 50 from app.profiles where email = 'amb@x.com'")
    open_contest("solo")
    page.fill("[name=refCode]", "amb 07")
    pay("TRX00000001")
    check("database error shows by the field", see("This is needed for this contest."))
    page.select_option("[name=info_year]", "2nd")
    page.click("button:text-is('Register')")
    check("solo registration is saved", see("Your registration"))
    check("reference code is saved and shown", see("Ambassador code AMB07"))
    page.click("text=Edit answers")
    page.select_option("[name=info_year]", "3rd")
    page.click("text=Save answers")
    check("answer can be edited", see("Year of study: 3rd"))
    page.reload()
    check("still there after a reload", see("Year of study: 3rd"))

    switch("b@x.com")
    make_profile("Nadia Karim", "01711000001", "2100002")
    check("duplicate phone is refused", see("already used by another ID"))
    page.fill("[name=phone]", "01711000002")
    page.click("text=Get my Celenica ID")
    check("second profile", see("CEL-"))
    nadia = page.inner_text(".pass .code")

    switch("a@x.com")
    page.wait_for_selector(".pass")
    open_contest("team")
    page.fill("[name=teamName]", "Null Pointers")
    page.fill("[name=member1]", nadia)
    pay("TRX00000001")
    check("used transaction ID is refused", see("already been submitted"))
    page.fill("[name=trxId]", "TRX00000002")
    page.click("button:text-is('Register')")
    check("team is registered", see("Team Null Pointers"))
    check("invited name is hidden", "Nadia" not in page.inner_text("#app"))

    switch("b@x.com")
    page.wait_for_selector(".pass")
    open_contest("team")
    page.click("text=Join team")
    check("invite can be accepted", see("Your registration"))
    page.evaluate("location.hash = '#/organiser'")
    page.reload()
    check("participant is refused the organiser page", see("no organiser access"))

    switch("admin@x.com")
    page.wait_for_selector("#tab-organiser:visible")
    page.click("#tab-organiser")
    check("admin sees the payments", see("TRX00000002"))
    switch("n@x.com")
    check("new person for the university check", see("Create your profile"))
    page.fill("[name=name]", "Nadia Unlisted")
    page.fill("[name=phone]", "01911000009")
    page.fill("[name=university]", "Hill Tracts Test")
    page.click("text=Not listed? Type the full name")
    page.fill("[name=otherUni]", "Hill Tracts Test Universty")
    page.fill("[name=studentId]", "5500")
    page.select_option("[name=tshirt]", "M")
    page.click("text=Get my Celenica ID")
    check("an unlisted university signs up at once", see("Hill Tracts Test Universty"))

    switch("admin@x.com")
    page.wait_for_selector("#tab-organiser:visible")
    page.click("#tab-organiser")
    check("the organiser sees the new name", see("New universities (1)"))
    if os.environ.get("SHOTS"):
        page.locator(".newuni").screenshot(path="/tmp/shot-queue.png")
    page.fill("[name=approve]", "Hill Tracts Test University")
    page.click("text=Add to list")
    check("the name can be approved with its spelling fixed", see("Nothing waiting"))
    page.fill("[name=email]", "money@x.com")
    page.click("text=Give access")
    check("admin adds a checker", see("money@x.com"))

    switch("money@x.com")
    page.wait_for_selector("#tab-organiser:visible")
    page.click("#tab-organiser")
    check("checker sees the queue", see("Payments to check"))
    text = page.inner_text("#app")
    check("checker sees no names or emails", not any(x in text for x in ["Arif", "Nadia", "@x.com", "CEL-", "Null"]))
    page.locator("li", has_text="TRX00000002").locator("text=Confirm").click()
    check("checker confirms", see("Confirmed"))
    page.locator("li", has_text="TRX00000001").locator("text=Reject").click()
    check("checker rejects", see("Payment rejected"))
    check("no buttons left to change a decision", page.locator("li.payment button").count() == 0)

    switch("a@x.com")
    page.wait_for_selector(".pass")
    open_contest("solo")
    page.select_option("[name=method]", "Nagad")
    page.fill("[name=sender]", "01711000001")
    page.fill("[name=trxId]", "TRX00000003")
    page.click("text=Send payment details again")
    check("rejected payment can be resent", see("checking the payment"))

    with psycopg.connect(dbname=DB, autocommit=True) as c:
        c.execute("insert into app.submissions (contest_id, form_url) values ('team', 'https://forms.example/f?entry.1=CELID')")
    switch("a@x.com")
    page.wait_for_selector(".pass")
    my_id = page.inner_text(".pass .code")
    open_contest("team")
    check("confirmed leader sees the file button",
          page.locator("a.button", has_text="Submit your file").get_attribute("href") == "https://forms.example/f?entry.1=" + my_id)

    switch("admin@x.com")
    page.set_viewport_size({"width": 1200, "height": 850})
    page.wait_for_selector("#tab-organiser:visible")
    page.click("#tab-organiser")
    page.wait_for_selector(".headline")
    check("headcount", page.locator(".headline b").all_inner_texts() == ["2", "2", "4"])
    with page.expect_download() as dl:
        page.click("text=Download participants")
    csv = pathlib.Path(dl.value.path()).read_text(encoding="utf-8-sig")
    check("export has both people", "Arif Hasan" in csv and "Nadia Karim" in csv)
    with psycopg.connect(dbname=DB, autocommit=True) as c:
        c.execute("update app.profiles set name = 'Arif Changed' where name = 'Arif Hasan'")
    with page.expect_download() as dl:
        page.click("text=Download list")
    csv = pathlib.Path(dl.value.path()).read_text(encoding="utf-8-sig")
    check("list is fetched fresh at download", "Arif Changed" in csv)
    with psycopg.connect(dbname=DB, autocommit=True) as c:
        c.execute("update app.profiles set name = 'Arif Hasan' where name = 'Arif Changed'")
    page.wait_for_selector(".headline")
    with page.expect_download() as dl:
        page.click("text=Download money back list")
    csv = pathlib.Path(dl.value.path()).read_text(encoding="utf-8-sig")
    check("money back list downloads", '"AMB07"' in csv and "Arif Hasan" in csv)
    page.wait_for_selector(".headline")
    page.fill("[name=memberId]", nadia)
    page.fill("[name=uses]", "2")
    page.fill("[name=code]", "fix 9")
    page.click("text=Add ambassador")
    fix = page.locator("[data-code=FIX9]")
    fix.wait_for(timeout=5000)
    check("admin adds an ambassador", "Nadia Karim" in fix.inner_text() and "00/02" in fix.inner_text())
    page.locator("tr", has_text="TRX00000002").locator("text=Manage").click()
    page.fill("[name=teamName]", "Renamed")
    page.fill("[name=refCode]", "FIX9")
    page.click("text=Save changes")
    check("admin renames a team", see("Team Renamed"))
    with psycopg.connect(dbname=DB) as c:
        check("admin fixes an ambassador code", c.execute("select ref_code from app.entries where team_name = 'Renamed'").fetchone()[0] == "FIX9")
    member = page.locator(f"[data-member={nadia}]")
    member.locator("button", has_text="Remove").click()
    member.locator("button", has_text="Press again").click()
    member.wait_for(state="detached", timeout=5000)
    check("admin removes a member", member.count() == 0)
    page.fill("[name=memberId]", nadia)
    page.click("text=Add member")
    check("admin adds a member", see("Nadia Karim"))
    page.click("button:has-text('Delete entry')")
    page.click("button:has-text('Press again to delete entry')")
    page.wait_for_selector(".headline")
    check("admin deletes an entry", page.locator("tr", has_text="TRX00000002").count() == 0)
    page.locator("tr", has_text="Nadia Karim").last.locator("text=Manage").click()
    page.fill("[name=studentId]", "99-99")
    page.click("text=Save changes")
    page.wait_for_function("document.querySelector('[name=studentId]').value === '9999'")
    check("admin fixes a student ID", True)
    page.click("text=Back to organiser page")
    page.wait_for_selector(".headline")
    page.locator("tr", has_text="money@x.com").locator("button", has_text="Remove").click()
    page.locator("tr", has_text="money@x.com").locator("button", has_text="Press again").click()
    page.locator("tr", has_text="money@x.com").wait_for(state="detached", timeout=5000)
    check("admin removes the checker", True)
    fix = page.locator("[data-code=FIX9]")
    check("a deleted entry frees its place", "00/02" in fix.inner_text())
    fix.locator("input.uses").fill("1")
    fix.locator("text=Change places").click()
    page.locator("[data-code=FIX9]", has_text="00/01").wait_for(timeout=5000)
    check("admin changes the number of places", True)
    page.locator("[data-code=FIX9] >> text=Switch off").click()
    page.locator("[data-code=FIX9]", has_text="Switched off").wait_for(timeout=5000)
    page.locator("[data-code=FIX9] >> text=Switch on").click()
    page.locator("[data-code=FIX9] >> text=Switch off").wait_for(timeout=5000)
    check("admin switches a code off and on", True)
    page.click("button:text-is('Sign out')")
    check("sign out", see("Continue with Google"))

    # a shared link: the code survives sign-in and fills the box
    page.goto(SITE + "?ref=fix9")
    page.wait_for_selector("text=Continue with Google")
    page.goto(SITE)   # Google sends people back without the ?ref part
    page.wait_for_selector("text=Continue with Google")
    sign_in("c@x.com")
    make_profile("Sakib Rahman", "01711000003", "2100003")
    open_contest("solo")
    check("shared link fills in the code", page.input_value("[name=refCode]") == "FIX9")
    page.select_option("[name=info_year]", "1st")
    pay("TRX00000031")
    check("the place is shown to the participant", see("A money back place is held for you"))

    switch("d@x.com")
    make_profile("Mitu Das", "01711000004", "2100004")
    open_contest("solo")
    page.select_option("[name=info_year]", "1st")
    pay("TRX00000032")
    check("a full code is refused", see("All places on this code are taken"))

    switch("b@x.com")
    page.wait_for_selector(".ambassador")
    card = page.inner_text(".ambassador")
    check("ambassador sees the code and counter", "FIX9" in card and "01/01" in card and "Sakib" not in card)
    check("ambassador gets a link to share", page.input_value("#share-link") == SITE + "?ref=FIX9")
    page.set_viewport_size({"width": 380, "height": 800})
    check("ambassador card fits a phone", page.evaluate("document.documentElement.scrollWidth <= innerWidth"))
    if os.environ.get("SHOTS"):
        page.screenshot(path="/tmp/amb-card.png", full_page=True)
        switch("admin@x.com")
        page.click("#tab-organiser")
        page.wait_for_selector("[data-code=FIX9]")
        page.screenshot(path="/tmp/amb-admin.png", full_page=True)

    page.goto(SITE + "?demo")
    check("?demo still opens the demo", see("Or open a sample account"))
    check("no script errors", not errors)
    browser.close()
subprocess.run(["dropdb", DB], check=True)
