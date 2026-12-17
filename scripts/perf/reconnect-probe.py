import json, os, sys, time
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


subs = []
SCROLL = """
(sel) => new Promise((resolve) => {
  let el = document.querySelector(sel);
  while (el && !(el.scrollHeight > el.clientHeight + 50 && /auto|scroll/.test(getComputedStyle(el).overflowY))) el = el.parentElement;
  if (!el) return resolve({ error: 'no scroller' });
  const times = []; const start = performance.now(); let dir = 1;
  const step = (t) => {
    times.push(t);
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 5) dir = -1;
    if (el.scrollTop <= 0) dir = 1;
    el.scrollTop += dir * 60;
    if (t - start < 3000) requestAnimationFrame(step); else {
      const gaps = times.slice(1).map((x, i) => x - times[i]);
      gaps.sort((a, b) => a - b);
      resolve({ frames: times.length, fps: Math.round(times.length / ((times.at(-1) - times[0]) / 1000)), p50: +gaps[Math.floor(gaps.length / 2)].toFixed(1), p95: +gaps[Math.floor(gaps.length * 0.95)].toFixed(1), max: +gaps.at(-1).toFixed(1), over25: gaps.filter(g => g > 25).length, rows: el.querySelectorAll(sel).length });
    }
  };
  requestAnimationFrame(step);
})
"""
out = {"logs": [], "ws": []}
with Camoufox(headless=True, main_world_eval=True) as browser:
    page = browser.new_page(viewport={"width": 1400, "height": 900})
    page.add_init_script(FIRST_ROW)
    page.add_init_script("""mw:(() => { const W = window.WebSocket; window.__ws = []; window.WebSocket = class extends W { constructor(...a) { super(...a); window.__ws.push(this); } }; })();""")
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
        def sent(p):
            rec["sent"] += 1
            try:
                m = json.loads(p)
                if m.get("type") == "subscribe":
                    v = m["payload"].get("variables", {})
                    subs.append({"since": v.get("since"), "epoch": bool(v.get("epoch")), "t": round(time.time(), 1)})
            except Exception:
                pass
        ws.on("framesent", sent)
        ws.on("framereceived", recv)
        ws.on("close", lambda _: rec.__setitem__("closed", True))
    page.on("websocket", on_ws)
    page.goto(ui)
    page.evaluate("() => indexedDB.deleteDatabase(" + json.dumps(db) + ")")
    page.evaluate("([k, v]) => localStorage.setItem(k, v)", ["vasya-server-config", json.dumps({"baseUrl": api, "token": token})])
    acc = os.environ.get("PROBE_ACCOUNTS")
    if acc:
        page.evaluate("([k, v]) => localStorage.setItem(k, v)", ["telegram-accounts", acc])
    page.evaluate("() => localStorage.removeItem('chats-storage')")
    page.reload(); out["first_row_ms"] = first_row(page)
    page.wait_for_timeout(5000)
    out["idb_before"] = page.evaluate(IDB, db)
    reqs = []
    page.on("request", lambda r: reqs.append(r.method + " " + r.url.split("?")[0].split("/api/v1")[-1]) if "/api/" in r.url and "graphql/ws" not in r.url else None)
    out["subs_before"] = list(subs)
    t0 = time.time()
    out["ws_count_in_page"] = page.evaluate("mw:window.__ws ? window.__ws.length : -1")
    page.evaluate("mw:window.__ws.at(-1).close(4000, 'probe')")
    n0 = len(subs)
    while len(subs) <= n0 and time.time() - t0 < 60:
        page.wait_for_timeout(250)
    out["resubscribe_s"] = round(time.time() - t0, 2) if len(subs) > n0 else None
    page.wait_for_timeout(3000)
    out["subs_all"] = list(subs)
    out["api_requests_after_reconnect"] = reqs
    out["idb_after"] = page.evaluate(IDB, db)
    out["rows"] = page.locator('.chat-avatar').count()
    out["scroll_chats"] = page.evaluate(SCROLL, ".chat-avatar")
    page.locator('.chat-avatar').nth(1).click()
    page.wait_for_timeout(2500)
    out["scroll_messages"] = page.evaluate(SCROLL, ".message-content")
    out["logs"] = out["logs"][-30:]
print(json.dumps(out))
