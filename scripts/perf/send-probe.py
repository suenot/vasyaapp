#!/usr/bin/env python3
"""Send to paint and chat open with 10k cached messages, without sending anything.

Usage (needs the camoufox package):
  VASYA_TOKEN=... PROBE_ACCOUNTS='[...]' send-probe.py <ui-url> <api-url> [sends]
Every /api request that is not a GET goes through a deny-by-default route:
a send is answered inside the browser with a made-up message, chat loading,
read marks and GraphQL queries pass, anything else is aborted. A self-test
checks the route before the first key press. The 10k messages are written
into the temporary browser profile only. Prints one JSON line of timings.
"""
import json, os, re, sys, time
from camoufox.sync_api import Camoufox

ui, api = sys.argv[1], sys.argv[2]
n_send = int(sys.argv[3]) if len(sys.argv) > 3 else 5
token = os.environ["VASYA_TOKEN"]
db = "vasya-sync:" + api
mask = lambda s: re.sub(r"[0-9a-f]{8}-[0-9a-f-]{27}|-?\d{5,}", "ID", s)
SEND = re.compile(r"/api/v1/accounts/[^/]+/chats/(-?\d+)/messages$")
PASS = re.compile(r"/api/v1/accounts/[^/]+/chats/(load|-?\d+/read)$")
MSGS = re.compile(r"/api/v1/accounts/([^/]+)/chats/(-?\d+)/messages")
out = {"send": [], "answered": 0, "blocked": [], "logs": []}
opened = []


def route(r):
    req = r.request
    path = req.url.split("?", 1)[0]
    if req.method in ("GET", "HEAD", "OPTIONS"):
        return r.continue_()
    m = SEND.search(path)
    if req.method == "POST" and m:
        body = json.loads(req.post_data or "{}")
        out["answered"] += 1
        msg = {"id": 2_000_000_000 + out["answered"], "chatId": int(m.group(1)), "text": body.get("text", ""),
               "date": int(time.time()), "isOutgoing": True, "fromUserId": None, "senderName": None, "media": None}
        return r.fulfill(status=200, content_type="application/json", body=json.dumps(msg))
    if req.method == "POST" and PASS.search(path):
        return r.continue_()
    if req.method == "POST" and path.endswith("/graphql") and "mutation" not in (req.post_data or "").lower():
        return r.continue_()
    out["blocked"].append(req.method + " " + mask(path.split("/api/v1", 1)[-1]))
    return r.abort()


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
ARM_SEND = """
() => {
  const ta = document.querySelector('.message-input');
  if (!ta || ta.__probe) return !!ta;
  ta.__probe = true;
  ta.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.shiftKey) return;
    const text = ta.value.trim();
    const s = { t0: performance.now(), dom: null, raf: null };
    window.__send = s;
    requestAnimationFrame(() => { s.raf = performance.now(); });
    const has = () => [...document.querySelectorAll('.message-content')].some((n) => n.textContent.includes(text));
    const mo = new MutationObserver(() => {
      if (s.dom === null && has()) { s.dom = performance.now(); mo.disconnect(); }
    });
    mo.observe(document.body, { childList: true, subtree: true, characterData: true });
  }, { capture: true });
  return true;
}
"""
MARK = """
() => {
  document.querySelectorAll('.message-content').forEach(e => e.setAttribute('data-old', '1'));
  window.__t1 = null; window.__t0 = performance.now(); window.__tc = null;
  document.addEventListener('pointerdown', () => { if (window.__tc === null) window.__tc = performance.now(); }, { capture: true, once: true });
  const mo = new MutationObserver(() => {
    if (!window.__t1 && document.querySelector('.message-content:not([data-old])')) { window.__t1 = performance.now(); mo.disconnect(); }
  });
  mo.observe(document.body, { childList: true, subtree: true });
}
"""
SEED = """
([name, account, chat, total]) => new Promise((resolve) => {
  const req = indexedDB.open(name);
  req.onerror = () => resolve({ error: String(req.error) });
  req.onsuccess = () => {
    const d = req.result;
    const tx = d.transaction(['chats', 'messages'], 'readwrite');
    const chats = tx.objectStore('chats'), messages = tx.objectStore('messages');
    const all = chats.getAll();
    all.onsuccess = () => {
      const recs = all.result.filter((r) => r.a === account);
      const ids = [chat, ...recs.map((r) => r.c).filter((c) => c !== chat)].slice(0, Math.ceil(total / 200));
      const now = Math.floor(Date.now() / 1000);
      let n = 0;
      for (const c of ids) {
        for (let k = 0; k < 200 && n < total; k++, n++) {
          const id = 1_000_000_000 + k;
          messages.put({ a: account, c, id, data: { id, chatId: c, text: 'seeded message ' + k + ' of a 10k local copy', date: now - (200 - k) * 60, isOutgoing: k % 3 === 0, fromUserId: null, senderName: null, media: null } });
        }
      }
      tx.oncomplete = () => {
        const t = d.transaction('messages', 'readonly');
        const count = t.objectStore('messages').count();
        count.onsuccess = () => { d.close(); resolve({ chats: ids.length, messages: count.result }); };
      };
    };
  };
})
"""
READ = """
([name, account, chat]) => new Promise((resolve) => {
  const req = indexedDB.open(name);
  req.onsuccess = () => {
    const d = req.result;
    const t0 = performance.now();
    const out = [];
    const walk = d.transaction('messages', 'readonly').objectStore('messages')
      .openCursor(IDBKeyRange.bound([account, chat, -Infinity], [account, chat, Infinity]), 'prev');
    walk.onsuccess = () => {
      const cur = walk.result;
      if (!cur || out.length >= 200) { d.close(); return resolve({ ms: performance.now() - t0, rows: out.length }); }
      out.push(cur.value); cur.continue();
    };
  };
})
"""

with Camoufox(headless=True) as browser:
    page = browser.new_page(viewport={"width": 1400, "height": 900})
    page.on("pageerror", lambda e: out["logs"].append("pageerror: " + str(e)[:200]))
    page.on("console", lambda m: out["logs"].append("error: " + mask(m.text[:200])) if m.type == "error" else None)
    page.on("dialog", lambda d: d.dismiss())

    def on_request(r):
        m = MSGS.search(r.url)
        if r.method == "GET" and m:
            opened.append((m.group(1), int(m.group(2))))
    page.on("request", on_request)
    page.route("**/api/**", route)
    page.add_init_script(FIRST_ROW)

    def warm():
        page.reload()
        page.wait_for_function("window.__firstRow !== null", timeout=120000)
        t = round(page.evaluate("window.__firstRow"))
        page.wait_for_timeout(2500)
        return t

    page.goto(ui)
    page.evaluate("([k, v]) => localStorage.setItem(k, v)", ["vasya-server-config", json.dumps({"baseUrl": api, "token": token})])
    if os.environ.get("PROBE_ACCOUNTS"):
        page.evaluate("([k, v]) => localStorage.setItem(k, v)", ["telegram-accounts", os.environ["PROBE_ACCOUNTS"]])
    page.reload()
    page.wait_for_selector(".chat-avatar", timeout=60000)
    page.wait_for_timeout(1500)

    # Self-test: a send to a placeholder account must be answered here, not by the server.
    before = out["answered"]
    page.evaluate("() => fetch('/api/v1/accounts/None/chats/1/messages', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{\"text\":\"route self-test\"}' }).then(r => r.status)")
    if out["answered"] != before + 1:
        print(json.dumps({"error": "send route not active, stopped before typing"}))
        sys.exit(1)

    # Open the first chat that has a composer.
    chat_index = None
    for i in range(6):
        page.locator(".chat-item").nth(i).click()
        page.wait_for_selector(".messages-area .message-content", timeout=20000)
        page.wait_for_timeout(800)
        if page.evaluate(ARM_SEND):
            chat_index = i
            break
    if chat_index is None:
        print(json.dumps({"error": "no chat with a composer in the first 6"}))
        sys.exit(1)
    account, chat = opened[-1]

    for k in range(n_send):
        page.evaluate("() => { window.__send = null; }")
        page.locator(".message-input").fill("perf probe %d (never sent)" % (k + 1))
        page.keyboard.press("Enter")
        page.wait_for_function("window.__send && window.__send.dom !== null && window.__send.raf !== null", timeout=5000)
        s = page.evaluate("window.__send")
        out["send"].append({"ms": round(s["dom"] - s["t0"], 1), "sameFrame": s["dom"] <= s["raf"]})
        page.wait_for_timeout(400)

    # Timing runs below type nothing; the route only adds interception overhead, so drop it.
    out["warmFirstRowRouted"] = [warm() for _ in range(2)]
    page.unroute("**/api/**")
    out["warmFirstRowBeforeSeed"] = [warm() for _ in range(3)]

    # 10k messages in the local copy: 200 in the open chat and in 49 more of the account.
    out["seed"] = page.evaluate(SEED, [db, account, chat, 10000])
    out["idbRead200"] = []
    for _ in range(3):
        r = page.evaluate(READ, [db, account, chat])
        out["idbRead200"].append(round(r["ms"], 1))

    # Warm starts with that copy, then open the seeded chat and two neighbours.
    out["warmFirstRow"] = [warm() for _ in range(4)]
    out["open"] = []
    for i in [chat_index, chat_index + 1] * 4:
        page.evaluate(MARK)
        page.locator(".chat-item").nth(i).click()
        try:
            page.wait_for_function("window.__t1 !== null", timeout=30000)
            t = page.evaluate("[window.__t1 - window.__t0, window.__t1 - window.__tc]")
            out["open"].append(round(t[0]))
            out.setdefault("openFromClick", []).append(round(t[1]))
        except Exception:
            out["open"].append(None)
        page.wait_for_timeout(1200)

print(json.dumps(out))
