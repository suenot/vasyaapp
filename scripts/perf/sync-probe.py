import json
import re, os, sys, time
from camoufox.sync_api import Camoufox

ui, api = sys.argv[1], sys.argv[2]
n_open = int(sys.argv[3]) if len(sys.argv) > 3 else 3
token = os.environ["VASYA_TOKEN"]
db = "vasya-sync:" + api

FIRST_ROW = """
(() => {
  window.__firstRow = null;
  const check = () => {
    if (!window.__firstRow && document.querySelector('.chat-avatar')) { window.__firstRow = performance.now(); return true; }
    return false;
  };
  const mo = new MutationObserver(() => { if (check()) mo.disconnect(); });
  document.addEventListener('DOMContentLoaded', () => { mo.observe(document.body, { childList: true, subtree: true }); check(); });
})();
"""
MARK = """
() => {
  document.querySelectorAll('.message-content').forEach(e => e.setAttribute('data-old', '1'));
  window.__t1 = null; window.__t0 = performance.now();
  const mo = new MutationObserver(() => {
    if (!window.__t1 && document.querySelector('.message-content:not([data-old])')) { window.__t1 = performance.now(); mo.disconnect(); }
  });
  mo.observe(document.body, { childList: true, subtree: true });
}
"""
IDB = """
(name) => new Promise((resolve) => {
  const req = indexedDB.open(name);
  req.onerror = () => resolve({ error: String(req.error) });
  req.onsuccess = () => {
    const d = req.result;
    if (![...d.objectStoreNames].includes('chats')) { d.close(); return resolve({ stores: [...d.objectStoreNames] }); }
    const tx = d.transaction(['chats', 'messages', 'meta'], 'readonly');
    const out = {};
    tx.objectStore('chats').count().onsuccess = (e) => { out.chats = e.target.result; };
    tx.objectStore('messages').count().onsuccess = (e) => { out.messages = e.target.result; };
    tx.objectStore('meta').get('cursor').onsuccess = (e) => { const c = e.target.result; out.seq = c && c.seq; out.hasEpoch = !!(c && c.epoch); };
    tx.oncomplete = () => { d.close(); resolve(out); };
  };
})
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

out = {"logs": [], "ws": []}
with Camoufox(headless=True) as browser:
    page = browser.new_page(viewport={"width": 1400, "height": 900})
    page.add_init_script(FIRST_ROW)
    page.on("pageerror", lambda e: out["logs"].append("pageerror: " + str(e)[:300]))
    page.on("console", lambda m: out["logs"].append(m.type + ": " + m.text[:300]) if m.type in ("error", "warning") or "[sync]" in m.text else None)
    def on_ws(ws):
        rec = {"url": ws.url, "sent": 0, "recv": 0, "closed": False, "types": {}}
        out["ws"].append(rec)
        def recv(p):
            rec["recv"] += 1
            try:
                t = json.loads(p)["type"]; rec["types"][t] = rec["types"].get(t, 0) + 1
            except Exception:
                pass
        ws.on("framesent", lambda p: rec.__setitem__("sent", rec["sent"] + 1))
        ws.on("framereceived", recv)
        ws.on("close", lambda _: rec.__setitem__("closed", True))
    page.on("websocket", on_ws)
    # Failed API calls, with ids masked: the console only says "Error".
    mask = lambda s: re.sub(r"[0-9a-f]{8}-[0-9a-f-]{27}|-?\d{5,}", "ID", s)
    def on_response(r):
        if r.status < 400 or "/api/" not in r.url:
            return
        try:
            body = r.text()[:200]
        except Exception:
            body = ""
        out["logs"].append("http %d %s %s %s" % (r.status, r.request.method, mask(r.url.split("/api/v1", 1)[-1]), mask(body)))
    page.on("response", on_response)
    page.goto(ui)
    page.evaluate("() => indexedDB.deleteDatabase(" + json.dumps(db) + ")")
    page.evaluate("([k, v]) => localStorage.setItem(k, v)", ["vasya-server-config", json.dumps({"baseUrl": api, "token": token})])
    acc = os.environ.get("PROBE_ACCOUNTS")
    if acc:
        page.evaluate("([k, v]) => localStorage.setItem(k, v)", ["telegram-accounts", acc])
    page.evaluate("() => localStorage.removeItem('chats-storage')")
    page.reload(); out["cold_first_row_ms"] = first_row(page)
    page.wait_for_timeout(4000)
    out["idb_after_cold"] = page.evaluate(IDB, db)
    out["rows_cold"] = page.locator('.chat-avatar').count()
    out["open_ms"] = [open_chat(page, i) for i in range(1, n_open + 1)]
    page.wait_for_timeout(2000)
    out["idb_after_open"] = page.evaluate(IDB, db)
    # Warm start: localStorage list cleared, so the first row comes from IndexedDB.
    page.evaluate("() => localStorage.removeItem('chats-storage')")
    page.reload(); out["warm_first_row_ms"] = first_row(page)
    out["rows_warm_at_first_row"] = page.locator('.chat-avatar').count()
    page.wait_for_timeout(1500)
    out["reopen_after_reload_ms"] = [open_chat(page, i) for i in range(1, n_open + 1)]
    page.wait_for_timeout(1500)
    out["idb_end"] = page.evaluate(IDB, db)
    if os.environ.get("SHOT"):
        page.screenshot(path=os.environ["SHOT"] + "-end.png")
print(json.dumps(out))
