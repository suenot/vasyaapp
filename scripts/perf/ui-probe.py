#!/usr/bin/env python3
"""UI speed probe for the VasyaApp web client (React 0.x and Solid 1.x share DOM classes).

Usage: VASYA_TOKEN=... [PROBE_ACCOUNTS=<telegram-accounts json>] [SHOT=<path prefix>] \
       python ui-probe.py <ui_url> <api_url> [chats_to_open]
Needs the camoufox Python package (headless Firefox).
Prints one JSON object: cold/warm time to first chat row, chat open times, reopen times.
The token is read from the environment and never printed.
"""
import json, os, sys, time
from camoufox.sync_api import Camoufox

ui, api = sys.argv[1], sys.argv[2]
n_open = int(sys.argv[3]) if len(sys.argv) > 3 else 4
token = os.environ["VASYA_TOKEN"]

FIRST_ROW = """
(() => {
  const start = performance.now();
  window.__firstRow = null;
  const check = () => {
    if (!window.__firstRow && document.querySelector('.chat-avatar')) {
      window.__firstRow = performance.now();
      return true;
    }
    return false;
  };
  const mo = new MutationObserver(() => { if (check()) mo.disconnect(); });
  document.addEventListener('DOMContentLoaded', () => {
    mo.observe(document.body, { childList: true, subtree: true });
    check();
  });
})();
"""

MARK = """
() => {
  document.querySelectorAll('.message-content').forEach(e => e.setAttribute('data-old', '1'));
  window.__t1 = null;
  window.__t0 = performance.now();
  const mo = new MutationObserver(() => {
    if (!window.__t1 && document.querySelector('.message-content:not([data-old])')) {
      window.__t1 = performance.now();
      mo.disconnect();
    }
  });
  mo.observe(document.body, { childList: true, subtree: true });
}
"""

def first_row(page):
    page.wait_for_function("window.__firstRow !== null", timeout=120000)
    return round(page.evaluate("window.__firstRow"))

def open_chat(page, i):
    page.evaluate(MARK)
    page.locator('.chat-avatar').nth(i).click()
    try:
        page.wait_for_function("window.__t1 !== null", timeout=30000)
        return round(page.evaluate("window.__t1 - window.__t0"))
    except Exception:
        return None

out = {"ui": ui}
with Camoufox(headless=True) as browser:
    page = browser.new_page(viewport={"width": 1400, "height": 900})
    page.add_init_script(FIRST_ROW)
    page.goto(ui)
    page.evaluate(
        "([k, v]) => localStorage.setItem(k, v)",
        ["vasya-server-config", json.dumps({"baseUrl": api, "token": token})],
    )
    acc = os.environ.get("PROBE_ACCOUNTS")
    if acc:
        page.evaluate("([k, v]) => localStorage.setItem(k, v)", ["telegram-accounts", acc])
    t = time.time(); page.reload(); out["cold_first_row_ms"] = first_row(page)
    page.wait_for_timeout(3000)
    page.reload(); out["warm_first_row_ms"] = first_row(page)
    page.wait_for_timeout(2000)
    out["rows_visible"] = page.locator('.chat-avatar').count()
    out["open_ms"] = [open_chat(page, i) for i in range(1, n_open + 1)]
    out["reopen_ms"] = [open_chat(page, i) for i in range(1, n_open + 1)]
    page.screenshot(path=os.environ.get("SHOT", "/dev/null") + "-end.png")
print(json.dumps(out))
