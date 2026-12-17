#!/usr/bin/env python3
"""Run the same UI steps on one build and save DOM class counts and screenshots.

Usage (needs the camoufox package):
  VASYA_TOKEN=... PROBE_ACCOUNTS='[...]' parity.py <ui-url> <api-url> <out-prefix>
Run it once on the React build and once on the Solid build, then:
  compare.py <react-prefix>.json <solid-prefix>.json
The steps only open menus, chats and settings and type into the composer;
they never send, delete or leave anything.
"""
import json, os, sys
from camoufox.sync_api import Camoufox
ui, api, prefix = sys.argv[1], sys.argv[2], sys.argv[3]
token = os.environ["VASYA_TOKEN"]
SIG = """() => {
  const m = {};
  for (const el of document.body.querySelectorAll('*')) {
    if (el.closest('svg') && el.tagName.toLowerCase() !== 'svg') continue;
    const cls = (typeof el.className === 'string' ? el.className : (el.getAttribute('class') || '')).trim().split(/\\s+/).filter(Boolean).sort().join('.');
    const k = el.tagName.toLowerCase() + (cls ? '.' + cls : '');
    m[k] = (m[k] || 0) + 1;
  }
  return { sig: m, dir: document.documentElement.dir || document.body.dir || '', theme: document.documentElement.getAttribute('data-theme') || document.documentElement.className };
}"""
res = {"errors": [], "steps": {}}
with Camoufox(headless=True) as browser:
    page = browser.new_page(viewport={"width": 1400, "height": 900})
    page.on("pageerror", lambda e: res["errors"].append("pageerror: " + str(e)[:300]))
    page.on("dialog", lambda d: d.dismiss())
    def cap(name):
        page.wait_for_timeout(600)
        s = page.evaluate(SIG)
        page.screenshot(path=f"{prefix}-{name}.png")
        res["steps"][name] = s
    def fresh():
        page.reload(); page.wait_for_selector(".chat-avatar", timeout=60000); page.wait_for_timeout(1500)
    def step(name, fn, reset=True):
        try:
            fn(); cap(name)
        except Exception as e:
            res["steps"][name] = {"fail": str(e)[:200]}
        if reset:
            fresh()
    page.goto(ui)
    page.evaluate("([k, v]) => localStorage.setItem(k, v)", ["vasya-server-config", json.dumps({"baseUrl": api, "token": token})])
    acc = os.environ.get("PROBE_ACCOUNTS")
    if acc:
        page.evaluate("([k, v]) => localStorage.setItem(k, v)", ["telegram-accounts", acc])
    page.reload()
    page.wait_for_selector(".chat-avatar", timeout=60000)
    page.wait_for_timeout(2500)
    step("main", lambda: None)
    step("chat_ctx", lambda: page.locator(".chat-avatar").nth(1).click(button="right"))
    step("tab_ctx", lambda: page.locator(".filter-button").nth(0).click(button="right"))
    step("acc_ctx", lambda: page.locator(".account-circle").nth(0).click(button="right"))
    def search():
        page.locator(".search-toggle").first.click(force=True); page.wait_for_timeout(300)
        page.locator(".inline-search-input").first.fill("a"); page.wait_for_timeout(2500)
    step("search", search)
    def safe(fn):
        try:
            fn()
        except Exception as e:
            res["errors"].append("safe: " + str(e)[:120])
    def open_chat():
        page.locator(".chat-avatar").nth(1).click(); page.wait_for_selector(".message-content", timeout=20000); page.wait_for_timeout(1500)
    step("chat_open", open_chat)
    step("msg_ctx", lambda: (open_chat(), page.locator(".message-content").last.click(button="right")))
    def draft():
        open_chat(); page.locator("textarea").first.fill("parity probe draft line one\nline two")
    step("composer", draft, reset=False)
    safe(lambda: page.locator("textarea").first.fill("", timeout=3000))
    fresh()
    def header_menu():
        open_chat(); page.locator('.content-header-actions button[title="More options"]').click()
    step("header_menu", header_menu)
    def chat_search():
        open_chat(); page.locator('.content-header-actions button[title="Search messages"]').click(); page.wait_for_timeout(300)
        page.keyboard.type("a"); page.wait_for_timeout(1500)
    step("chat_search", chat_search)
    def chat_info():
        open_chat(); page.locator(".content-header-info").click(); page.wait_for_timeout(800)
    step("chat_info", chat_info)
    def open_settings():
        page.locator('button.icon-button[title="Settings"]').first.click(); page.wait_for_timeout(500)
    def light():
        open_settings(); page.locator(".settings-nav-item").nth(1).click(); page.get_by_text("Light", exact=True).first.click()
        page.locator(".settings-close").click()
    step("theme_light", light)
    def rtl():
        open_settings(); page.locator(".settings-nav-item").nth(11).click(); page.get_by_text("العربية").first.click()
        page.locator(".settings-close").click()
    step("rtl_ar", rtl)
with open(prefix + ".json", "w") as f:
    json.dump(res, f)
print(json.dumps({"errors": res["errors"][:10], "steps": {k: ("FAIL " + v["fail"]) if "fail" in v else len(v["sig"]) for k, v in res["steps"].items()}}))
