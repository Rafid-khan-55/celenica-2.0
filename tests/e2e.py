# Full click-through in a real browser. Needs: pip install playwright && playwright install chromium
# Run from the demo folder with: python tests/e2e.py
from pathlib import Path
from playwright.sync_api import sync_playwright

URL = (Path(__file__).resolve().parent.parent / "index.html").as_uri()

def check(label, ok):
    print(("ok   " if ok else "FAIL ") + label)
    if not ok:
        raise SystemExit(1)

with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page(viewport={"width": 1200, "height": 850})
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: m.type == "error" and errors.append(m.text))
    page.goto(URL)

    def sign_in(email):
        page.fill("[name=email]", email)
        page.click("text=Continue")

    # The page changes on the address event, so wait for the new screen before checking it.
    def open_contest(contest):
        page.click(f"[data-contest={contest}]")
        page.wait_for_selector(".page")

    def back():
        page.click("text=Back to my profile")
        page.wait_for_selector(".pass")

    def headline():
        return page.locator(".headline b").all_inner_texts()

    sign_in("new@example.com")
    page.fill("[name=name]", "Demo <img src=x onerror=alert(1)>")
    page.fill("[name=phone]", "+880 1700-000001")
    page.fill("[name=university]", "buet")
    check("typing a short form finds the university", page.locator(".choices button", has_text="Bangladesh University of Engineering").count() == 1)
    page.click(".choices button:has-text('Bangladesh University of Engineering')")
    page.fill("[name=studentId]", "2100001")
    page.select_option("[name=tshirt]", "L")
    page.click("text=Get my Celenica ID")
    check("duplicate phone and student ID are blocked", page.locator(".error:not(:empty)").count() == 2)
    page.fill("[name=phone]", "01800000000")
    page.fill("[name=studentId]", "2199999")
    page.click("text=Get my Celenica ID")
    check("profile gets an ID", page.inner_text(".pass .code") == "CEL-0007")

    check("all contests are listed", page.locator("button.contest").count() == page.evaluate("() => CONFIG.segments.length"))
    check("no payment form on the profile", page.locator("[name=trxId]").count() == 0)

    page.click("text=Edit profile")
    page.fill("[name=phone]", "01700000002")
    page.click("text=Save changes")
    check("edit cannot take another person's phone", page.locator(".error:not(:empty)").count() == 1)
    page.fill("[name=phone]", "01800000000")
    page.select_option("[name=tshirt]", "XL")
    page.click("text=Save changes")
    check("profile edit is saved", "T-shirt XL" in page.inner_text(".pass"))

    open_contest("team")
    check("contest page has details", page.locator("text=Rules").count() == 1)
    page.go_back()
    page.wait_for_selector(".pass")
    check("back button returns to the profile", page.locator(".pass").count() == 1)
    open_contest("team")
    page.fill("[name=teamName]", "Demo Team")
    page.fill("[name=member1]", "CEL-0005")
    page.select_option("[name=method]", "Nagad")
    page.fill("[name=sender]", "01800000000")
    page.fill("[name=trxId]", "NEWTRX0001")
    page.click("button[type=submit]")
    check("team is registered", page.locator("text=Team Demo Team").count() == 1)
    page.fill("[name=memberId]", "6")
    page.click("text=Send invite")
    check("second teammate can be invited", page.locator("li", has_text="CEL-0006").count() == 1)
    back()
    check("registered contest moves to the top",
          page.locator("button.contest").first.get_attribute("data-contest") == "team")

    open_contest("cad")
    page.click("button[type=submit]")
    check("required contest question is enforced", "needed for this contest" in page.inner_text("#app"))
    back()

    page.click("text=Sign out")
    sign_in("arif.second@example.com")
    check("invite shows in the list", page.locator("[data-contest=team] .status.invited").count() == 1)
    open_contest("team")
    page.click("text=Join team")
    check("invite can be accepted", page.locator("text=Team Demo Team").count() == 1)
    back()

    page.click("#tab-organiser")
    check("unique headcount", headline() == ["3", "6", "7"])
    row = page.locator("tr", has_text="NEWTRX0001")
    row.locator("text=Reject").click()
    check("rejected payment leaves the count", headline() == ["3", "4", "7"])
    with page.expect_download() as download:
        page.click("text=Download participants")
    check("CSV downloads", "CEL-0007" in Path(download.value.path()).read_text(encoding="utf-8-sig"))
    page.select_option("#export-contest", "team")
    page.check(".ticks input[value=phone]")
    with page.expect_download() as download:
        page.click("text=Download list")
    lines = Path(download.value.path()).read_text(encoding="utf-8-sig").splitlines()
    check("list has the chosen columns", '"Phone"' in lines[0] and '"Email"' not in lines[0] and len(lines) > 1)
    page.reload()
    page.click("#tab-organiser")
    check("data survives a reload", headline() == ["3", "4", "7"])

    page.set_viewport_size({"width": 390, "height": 800})
    page.click("#tab-participant")
    page.click("text=CEL-0002")
    check("no sideways scroll on a phone", page.evaluate("document.documentElement.scrollWidth <= innerWidth"))

    # Participant changes an answer
    open_contest("solo")
    page.click("text=Edit answers")
    page.select_option("[name=info_year]", "3rd")
    page.click("text=Save answers")
    check("answer can be edited", "Year of study: 3rd" in page.inner_text("#app"))
    page.go_back()
    page.wait_for_selector(".pass")

    # Organiser fixes a confirmed team, then a profile
    page.set_viewport_size({"width": 1200, "height": 850})
    page.click("#tab-organiser")
    page.locator("tr", has_text="DEMO0000T1").locator("text=Manage").click()
    page.fill("[name=teamName]", "Renamed Team")
    page.click("text=Save changes")
    check("organiser can rename a team", "Team Renamed Team" in page.inner_text("#app"))
    member = page.locator("[data-member=CEL-0003]")
    member.locator("button", has_text="Remove").click()
    check("removing asks first", member.count() == 1)
    member.locator("button", has_text="Press again").click()
    check("member is removed", page.locator("[data-member=CEL-0003]").count() == 0)
    page.fill("[name=memberId]", "3")
    page.click("text=Add member")
    check("member is added back", page.locator("[data-member=CEL-0003]").count() == 1)
    page.go_back()
    page.wait_for_selector(".headline")
    check("back returns to the organiser page", page.locator(".headline").count() == 1)

    page.fill("[name=search]", "01700000002")
    row = page.locator("section", has_text="Find by name").locator("tbody tr")
    check("search finds by phone", row.count() == 1)
    row.locator("text=Manage").click()
    page.fill("[name=studentId]", "DU-9999")
    page.click("text=Save changes")
    check("organiser can fix a student ID", page.input_value("[name=studentId]") == "DU9999")
    page.click("text=Back to organiser page")
    page.wait_for_selector(".headline")
    check("no script errors", not errors)

    # One broken part must not blank the page.
    page.set_viewport_size({"width": 1200, "height": 850})
    page.evaluate("() => { Celenica.views.profilePanel = () => { throw new Error('test break'); }; }")
    page.click("#tab-organiser")
    page.click("#tab-participant")
    check("pass still shows when another part breaks", page.locator(".pass").count() == 1)
    check("broken part says so", page.locator(".broken").count() > 0)
    browser.close()
