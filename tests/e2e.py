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

    def headline():
        return page.locator(".headline b").all_inner_texts()

    sign_in("new@example.com")
    page.fill("[name=name]", "Demo <img src=x onerror=alert(1)>")
    page.fill("[name=phone]", "+880 1700-000001")
    page.select_option("[name=university]", "BUET")
    page.fill("[name=studentId]", "2100001")
    page.select_option("[name=tshirt]", "L")
    page.click("text=Get my Celenica ID")
    check("duplicate phone and student ID are blocked", page.locator(".error:not(:empty)").count() == 2)
    page.fill("[name=phone]", "01800000000")
    page.fill("[name=studentId]", "2199999")
    page.click("text=Get my Celenica ID")
    check("profile gets an ID", page.inner_text(".pass .code") == "CEL-0007")

    team_name = page.evaluate("() => CONFIG.segments.find(s => s.type === 'team').name")
    team = page.locator("section", has_text=team_name)
    team.locator("[name=teamName]").fill("Demo Team")
    team.locator("[name=member1]").fill("CEL-0005")
    team.locator("[name=method]").select_option("Nagad")
    team.locator("[name=sender]").fill("01800000000")
    team.locator("[name=trxId]").fill("NEWTRX0001")
    team.locator("button[type=submit]").click()
    check("team is registered", page.locator("text=Team Demo Team").count() == 1)
    team.locator("[name=memberId]").fill("6")
    team.locator("button", has_text="Send invite").click()
    check("second teammate can be invited", page.locator("li", has_text="CEL-0006").count() == 1)

    page.click("text=Sign out")
    sign_in("arif.second@example.com")
    page.click("text=Join team")
    check("invite can be accepted", page.locator("text=Team Demo Team").count() == 1)

    page.click("#tab-organiser")
    check("unique headcount", headline() == ["3", "6", "7"])
    row = page.locator("tr", has_text="NEWTRX0001")
    row.locator("text=Reject").click()
    check("rejected payment leaves the count", headline() == ["3", "4", "7"])
    with page.expect_download() as download:
        page.click("text=Download participants")
    check("CSV downloads", "CEL-0007" in Path(download.value.path()).read_text(encoding="utf-8-sig"))
    page.reload()
    page.click("#tab-organiser")
    check("data survives a reload", headline() == ["3", "4", "7"])

    page.set_viewport_size({"width": 390, "height": 800})
    page.click("#tab-participant")
    page.click("text=CEL-0002")
    check("no sideways scroll on a phone", page.evaluate("document.documentElement.scrollWidth <= innerWidth"))
    check("no script errors", not errors)

    # One broken part must not blank the page.
    page.set_viewport_size({"width": 1200, "height": 850})
    page.evaluate("() => { Celenica.views.registrationCard = () => { throw new Error('test break'); }; }")
    page.click("#tab-organiser")
    page.click("#tab-participant")
    check("pass still shows when a card breaks", page.locator(".pass").count() == 1)
    check("broken card says so", page.locator(".broken").count() > 0)
    browser.close()
