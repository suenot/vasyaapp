#!/usr/bin/env python3
"""Functional parity checks for the web build: actions that change nothing on the account.

Usage (needs the camoufox package):
  VASYA_TOKEN=... PROBE_ACCOUNTS='[...]' functional.py <ui-url> <api-url> [out.json]
Never sends, edits, deletes, leaves, forwards, creates folders or submits a
login form. Opening a chat marks it read, as it does for a user, so the
checks only open the first chats of the list. Prints one JSON line:
{"checks": {name: {"ok", "note"}}, "writes": [...], "logs": [...]}.
"writes" lists every non-GET /api call and GraphQL mutation the page made.
"""
import json, os, re, sys
from camoufox.sync_api import Camoufox

ui, api = sys.argv[1], sys.argv[2]
out_path = sys.argv[3] if len(sys.argv) > 3 else None
token = os.environ["VASYA_TOKEN"]
mask = lambda s: re.sub(r"[0-9a-f]{8}-[0-9a-f-]{27}|-?\d{5,}", "ID", s)
res = {"checks": {}, "writes": [], "logs": []}


recover = []  # set once the main page is up: reloads it after a failed check


def check(name, fn):
    try:
        res["checks"][name] = {"ok": True, "note": fn()}
    except Exception as e:  # one failing check must not stop the rest
        res["checks"][name] = {"ok": False, "note": mask(str(e).splitlines()[0][:300])}
        for r in recover:  # a failed check can leave a dialog open over the next one
            try:
                r()
            except Exception:
                pass


def watch(page):
    page.on("pageerror", lambda e: res["logs"].append("pageerror: " + str(e)[:300]))
    page.on("console", lambda m: res["logs"].append(m.type + ": " + mask(m.text[:300])) if m.type == "error" else None)
    page.on("dialog", lambda d: d.dismiss())

    def on_request(r):
        if "/api/" in r.url and r.method != "GET":
            res["writes"].append(r.method + " " + mask(r.url.split("/api/v1", 1)[-1]))

    def on_response(r):
        if r.status >= 400 and "/api/" in r.url:
            res["logs"].append("http %d %s %s" % (r.status, r.request.method, mask(r.url.split("/api/v1", 1)[-1])))

    def on_ws(ws):
        def sent(p):
            if isinstance(p, str) and '"mutation' in p.replace(" ", "").lower()[:400]:
                res["writes"].append("ws " + mask(p[:120]))
        ws.on("framesent", sent)

    page.on("request", on_request)
    page.on("response", on_response)
    page.on("websocket", on_ws)


def setup(page, accounts=True):
    page.goto(ui)
    page.evaluate("([k, v]) => localStorage.setItem(k, v)", ["vasya-server-config", json.dumps({"baseUrl": api, "token": token})])
    acc = os.environ.get("PROBE_ACCOUNTS")
    if acc and accounts:
        page.evaluate("([k, v]) => localStorage.setItem(k, v)", ["telegram-accounts", acc])


with Camoufox(headless=True) as browser:
    page = browser.new_page(viewport={"width": 1400, "height": 900})
    watch(page)
    setup(page)

    def wait(js, t=8000, arg=None):
        page.wait_for_function(js, arg=arg, timeout=t)

    def blur():
        page.evaluate("() => document.activeElement && document.activeElement.blur && document.activeElement.blur()")

    def fresh():
        page.reload()
        page.wait_for_selector(".chat-avatar", timeout=60000)
        page.wait_for_timeout(1200)

    def selected_title():
        return page.evaluate("() => document.querySelector('.chat-item.selected .chat-title')?.textContent ?? null")

    def open_chat(i):
        page.locator(".chat-item").nth(i).click()
        page.wait_for_selector(".messages-area .message-content", timeout=20000)
        page.wait_for_timeout(800)

    def ctx_item(label):
        page.locator(".message-bubble").last.click(button="right")
        page.wait_for_selector(".message-context-menu", timeout=3000)
        page.locator(".message-context-menu .context-menu-item", has_text=label).first.click()

    state = {"chat": None}  # the chat a check expects to be open

    def restore():
        fresh()
        if state["chat"] is not None:
            open_chat(state["chat"])

    fresh()
    recover.append(restore)

    # ---------- chat list and global hotkeys ----------
    def focus_search():
        page.keyboard.press("Meta+k")
        wait("() => document.activeElement?.classList.contains('inline-search-input')", 3000)
        page.keyboard.type("a", delay=30)
        page.wait_for_timeout(800)
        n = page.locator(".chat-item").count()
        page.keyboard.press("Escape")
        wait("() => !document.activeElement?.classList.contains('inline-search-input')", 3000)
        assert not page.locator(".search-container-inline.expanded").count(), "Esc left the search expanded"
        return "Meta+K focuses search, query 'a' lists %d rows, Esc closes" % n
    check("hotkey_focus_search", focus_search)

    def settings_hotkeys():
        page.keyboard.press("Meta+,")
        page.wait_for_selector(".account-settings-overlay", timeout=3000)
        page.keyboard.press("Escape")
        page.wait_for_selector(".account-settings-overlay", state="detached", timeout=3000)
        page.keyboard.press("Meta+,")
        page.wait_for_selector(".account-settings-overlay", timeout=3000)
        page.keyboard.press("Control+w")
        page.wait_for_selector(".account-settings-overlay", state="detached", timeout=3000)
        return "Meta+, opens settings; Esc and Ctrl+W close them"
    check("hotkey_open_settings", settings_hotkeys)

    def settings_sections():
        page.keyboard.press("Meta+,")
        page.wait_for_selector(".settings-nav-item", timeout=3000)
        items = page.locator(".settings-nav-item:not(.logout-button)")
        seen, empty = [], []
        for i in range(items.count()):
            items.nth(i).click()
            page.wait_for_timeout(350)
            label = items.nth(i).inner_text().strip().split("\n")[0]
            size = page.evaluate("() => document.querySelector('.settings-main')?.innerText.trim().length ?? 0")
            seen.append(label)
            if size < 20:
                empty.append(label)
        page.keyboard.press("Escape")
        assert not empty, "empty sections: %s" % empty
        return "%d sections render: %s" % (len(seen), ", ".join(seen))
    check("settings_sections", settings_sections)

    def theme_switch():
        page.keyboard.press("Meta+,")
        page.wait_for_selector(".settings-nav-item", timeout=3000)
        page.locator(".settings-nav-item", has_text="General").first.click()
        page.wait_for_selector(".theme-option", timeout=3000)
        state = "() => [document.documentElement.getAttribute('data-theme'), document.documentElement.className, document.body.className].join('|')"
        before_val = page.evaluate("() => document.querySelector('.theme-option.active input')?.value")
        before = page.evaluate(state)
        target = "light" if before_val != "light" else "dark"
        page.locator(".theme-option", has=page.locator("input[value=%s]" % target)).click()
        page.wait_for_timeout(400)
        after = page.evaluate(state)
        page.locator(".theme-option", has=page.locator("input[value=%s]" % before_val)).click()
        page.wait_for_timeout(400)
        back = page.evaluate(state)
        page.keyboard.press("Escape")
        assert after != before and back == before, "theme state %r -> %r -> %r" % (before, after, back)
        return "%s -> %s -> %s restores the root theme" % (before_val, target, before_val)
    check("theme_switch", theme_switch)

    def resizer():
        width = "() => getComputedStyle(document.querySelector('.main-layout')).getPropertyValue('--sidebar-width').trim()"
        saved = page.evaluate("() => localStorage.getItem('sidebarWidth')")
        w0 = page.evaluate(width)
        page.locator(".sidebar-resizer").focus()
        page.keyboard.press("ArrowRight"); page.keyboard.press("ArrowRight")
        w1 = page.evaluate(width)
        page.keyboard.press("ArrowLeft"); page.keyboard.press("ArrowLeft")
        w2 = page.evaluate(width)
        box = page.locator(".sidebar-resizer").bounding_box()
        x, y = box["x"] + box["width"] / 2, box["y"] + box["height"] / 2
        page.mouse.move(x, y); page.mouse.down(); page.mouse.move(x + 60, y, steps=6); page.mouse.up()
        w3 = page.evaluate(width)
        page.mouse.move(x + 60, y); page.mouse.down(); page.mouse.move(x, y, steps=6); page.mouse.up()
        w4 = page.evaluate(width)
        page.evaluate("(v) => v === null ? localStorage.removeItem('sidebarWidth') : localStorage.setItem('sidebarWidth', v)", saved)
        assert w1 != w0 and w2 == w0 and w3 != w0, "widths %s %s %s %s %s" % (w0, w1, w2, w3, w4)
        return "keys %s -> %s -> %s, drag -> %s -> %s" % (w0, w1, w2, w3, w4)
    check("sidebar_resizer", resizer)

    def folders():
        tabs = page.locator(".filter-button")
        n = tabs.count()
        assert n >= 2, "only %d folder tabs" % n
        active = "() => document.querySelector('.filter-button.active')?.innerText.trim()"
        blur()
        a0 = page.evaluate(active)
        page.keyboard.press("Control+2"); page.wait_for_timeout(500)
        a1 = page.evaluate(active)
        page.keyboard.press("Control+1"); page.wait_for_timeout(500)
        a2 = page.evaluate(active)
        assert a1 != a0 and a2 == a0, "active tab %r -> %r -> %r" % (a0, a1, a2)
        return "%d tabs; Ctrl+2 and Ctrl+1 switch" % n
    check("hotkey_folder_n", folders)

    # ---------- one open chat ----------
    fresh()
    open_chat(1)
    state["chat"] = 1

    def next_prev():
        blur()
        t0 = selected_title()
        page.keyboard.press("Alt+ArrowDown"); page.wait_for_timeout(1200)
        t1 = selected_title()
        blur()
        page.keyboard.press("Alt+ArrowUp"); page.wait_for_timeout(1200)
        t2 = selected_title()
        assert t0 and t1 != t0 and t2 == t0, "selected changes %s" % [bool(t0), t1 != t0, t2 == t0]
        return "Alt+Down opens the next chat, Alt+Up comes back"
    check("hotkey_next_prev_chat", next_prev)

    def mute_hotkey():
        muted = "() => localStorage.getItem('mutedChats')"
        blur()
        m0 = page.evaluate(muted)
        page.keyboard.press("Control+Shift+M"); page.wait_for_timeout(300)
        m1 = page.evaluate(muted)
        page.keyboard.press("Control+Shift+M"); page.wait_for_timeout(300)
        m2 = page.evaluate(muted)
        assert m1 != m0 and (m2 == m0 or json.loads(m2 or "[]") == json.loads(m0 or "[]")), "mutedChats did not toggle back"
        return "Ctrl+Shift+M toggles local mute, second press restores"
    check("hotkey_mute_chat", mute_hotkey)

    def chat_search():
        # Telegram matches whole words: take plain words from the visible messages.
        words = page.evaluate("""() => {
          const out = [];
          for (const e of [...document.querySelectorAll('.messages-area .message-text')].reverse())
            for (const w of e.innerText.split(/\\s+/)) if (/^\\p{L}{5,}$/u.test(w) && !out.includes(w)) out.push(w);
          return out.slice(0, 4); }""")
        assert words, "no plain word in the visible messages"
        blur()
        page.keyboard.press("Meta+f")
        page.wait_for_selector(".header-search-input", timeout=3000)
        info = "() => document.querySelector('.header-search-info')?.innerText.trim() ?? ''"
        found = "() => { const s = document.querySelector('.header-search-info')?.innerText.trim() ?? ''; return s !== '' && s !== '0' && s !== '...'; }"
        status = ""
        for w in words:
            page.locator(".header-search-input").fill(w)
            try:
                # Hits on the device answer at once, the server later: wait for the first answer.
                page.wait_for_function(found, timeout=4000)
            except Exception:
                continue
            status = page.evaluate(info)
            break
        assert status, "no results for %d words" % len(words)
        # The jump highlight lasts 2 s (MainLayout): read it now, then let it fade so Enter shows its own.
        try:
            page.wait_for_selector(".message.highlighted", timeout=1500)
            lit0 = 1
        except Exception:
            lit0 = 0
        page.wait_for_timeout(2200)
        page.keyboard.press("Enter")
        page.wait_for_timeout(600)
        lit = page.locator(".message.highlighted").count()
        page.keyboard.press("Escape")
        page.wait_for_selector(".header-search-input", state="detached", timeout=3000)
        still_open = page.locator(".chat-item.selected").count()
        assert lit0 > 0, "the search did not jump to and highlight the newest hit"
        assert lit > 0, "Enter did not highlight a result"
        assert still_open, "Esc in the search box also closed the chat"
        return "Meta+F search finds %r, Enter jumps to and highlights the result; Esc closes only the search" % mask(status)
    check("search_in_chat_jump", chat_search)

    container = ".messages-area .messages-container"

    def scroll_keys():
        blur()
        page.evaluate("(s) => { const c = document.querySelector(s); c.scrollTop = Math.max(0, c.scrollHeight - c.clientHeight - 1500); }", container)
        page.wait_for_timeout(300)
        page.keyboard.press("Control+End"); page.wait_for_timeout(500)
        gap = page.evaluate("(s) => { const c = document.querySelector(s); return Math.round(c.scrollHeight - c.clientHeight - c.scrollTop); }", container)
        assert gap < 10, "Ctrl+End left %dpx to the bottom" % gap
        return "Ctrl+End scrolls to the bottom"
    check("hotkey_scroll_to_bottom", scroll_keys)

    def load_older():
        # 1px from the top renders the first rows without loading (that starts at scrollTop 0).
        page.evaluate("(s) => { document.querySelector(s).scrollTop = 1; }", container)
        page.wait_for_timeout(500)
        # The list is virtual: follow the first row's message by id, not by DOM node.
        a = page.evaluate("""(s) => { const c = document.querySelector(s);
          const m = c.querySelector('[data-index="0"] [data-message-id]'); if (!m) return null;
          c.scrollTop = 0;
          return {id: m.getAttribute('data-message-id'), top: m.getBoundingClientRect().top - c.getBoundingClientRect().top}; }""", container)
        assert a, "no first row"
        at = """(id) => { const c = document.querySelector('.messages-area .messages-container');
          const m = c.querySelector('[data-message-id="' + id + '"]'); const r = m && m.closest('[data-index]');
          return r ? {idx: Number(r.dataset.index), top: m.getBoundingClientRect().top - c.getBoundingClientRect().top} : null; }"""
        try:
            wait("(id) => { const r = (%s)(id); return r && r.idx > 0; }" % at, 15000, a["id"])
        except Exception:
            raise AssertionError("no older messages loaded")
        page.wait_for_timeout(600)
        b = page.evaluate(at, a["id"])
        shift = round(b["top"] - a["top"])
        assert abs(shift) < 80, "anchor moved by %s px" % shift
        return "scroll to top loads %d older rows, anchor moved %dpx" % (b["idx"], shift)
    check("load_older_keeps_anchor", load_older)

    def reply_bar():
        page.evaluate("(s) => { const c = document.querySelector(s); c.scrollTop = c.scrollHeight; }", container)
        ctx_item("Reply")
        page.wait_for_selector(".composer-context", timeout=3000)
        page.locator(".composer-context button").click()
        page.wait_for_selector(".composer-context", state="detached", timeout=3000)
        return "context menu Reply shows the reply bar, x hides it"
    check("reply_bar_cancel", reply_bar)

    def selection():
        ctx_item("Select")
        page.wait_for_selector(".selection-bar", timeout=3000)
        c1 = page.locator(".selection-bar-count").inner_text()
        page.locator(".message-bubble").nth(-2).click()
        page.wait_for_timeout(300)
        c2 = page.locator(".selection-bar-count").inner_text()
        page.keyboard.press("Escape")
        page.wait_for_selector(".selection-bar", state="detached", timeout=3000)
        assert c1 != c2, "count did not change: %r" % c1
        return "Select opens the bar (%s), click adds (%s), Esc exits" % (c1, c2)
    check("selection_mode", selection)

    def forward():
        ctx_item("Forward")
        page.wait_for_selector(".forward-dialog", timeout=3000)
        page.wait_for_timeout(800)
        n = page.locator(".forward-dialog-item").count()
        page.locator(".forward-dialog-search").fill("zzzzqqqq")
        page.wait_for_timeout(300)
        m = page.locator(".forward-dialog-item").count()
        page.locator(".forward-dialog-close").click()
        page.wait_for_selector(".forward-dialog", state="detached", timeout=3000)
        assert n > 0 and m == 0, "items %d, after filter %d" % (n, m)
        return "dialog lists %d chats, filter narrows to 0, close works (nothing sent)" % n
    check("forward_dialog_open_close", forward)

    def autoresize():
        box = page.locator(".message-input")
        box.fill("")
        h0 = box.evaluate("e => e.offsetHeight")
        box.fill("a\nb\nc\nd\ne")
        page.wait_for_timeout(200)
        h1 = box.evaluate("e => e.offsetHeight")
        box.fill("")
        page.wait_for_timeout(200)
        h2 = box.evaluate("e => e.offsetHeight")
        assert h1 > h0 and h2 == h0, "heights %d %d %d" % (h0, h1, h2)
        return "5 lines grow the composer %d -> %dpx, clearing returns to %dpx" % (h0, h1, h2)
    check("composer_autoresize", autoresize)

    def draft():
        box = page.locator(".message-input")
        box.fill("parity draft check")
        t0 = selected_title()
        page.locator(".chat-item").nth(2).click(); page.wait_for_timeout(1200)
        other = page.locator(".message-input").input_value()
        page.locator(".chat-item").nth(1).click(); page.wait_for_timeout(1200)
        back = page.locator(".message-input").input_value()
        page.locator(".message-input").fill("")
        assert selected_title() == t0 and other != "parity draft check" and back == "parity draft check", "other=%r back=%r" % (other, back)
        return "draft stays with its chat across a switch"
    check("draft_per_chat", draft)

    def up_edit():
        box = page.locator(".message-input")
        box.fill("")
        box.focus()
        page.keyboard.press("ArrowUp"); page.wait_for_timeout(400)
        editing = page.evaluate("() => document.querySelector('.composer-context')?.innerText ?? ''")
        val = box.input_value()
        page.keyboard.press("Escape"); page.wait_for_timeout(300)
        left = page.locator(".composer-context").count()
        val2 = box.input_value()
        if not editing:
            return "no own message in this chat: Up does nothing (not verified)"
        assert val and left == 0 and val2 == "", "edit left %d, value %r" % (left, val2)
        return "Up loads the last own message for edit, Esc cancels (nothing saved)"
    check("up_arrow_edit_cancel", up_edit)

    def image_viewer():
        found = None
        for i in (1, 2):
            open_chat(i)
            for _ in range(6):
                if page.locator(container + " .media-photo img").count():
                    found = i; break
                page.evaluate("(s) => { const c = document.querySelector(s); c.scrollTop = Math.max(0, c.scrollTop - 1200); }", container)
                page.wait_for_timeout(700)
            if found:
                break
        if not found:
            return "no photo in the first two chats (not verified)"
        page.locator(container + " .media-photo img").last.click()
        page.wait_for_selector(".image-viewer-img", timeout=5000)
        page.keyboard.press("Escape")
        page.wait_for_selector(".image-viewer-img", state="detached", timeout=3000)
        assert page.locator(".chat-item.selected").count(), "Esc in the viewer also closed the chat"
        return "photo opens the viewer, Esc closes only the viewer"
    check("image_viewer", image_viewer)

    def avatar_viewer():
        # A chat whose list avatar is a photo, so its info panel has one too.
        idx = page.evaluate("() => [...document.querySelectorAll('.chat-item')].slice(0, 15).findIndex(e => e.querySelector('.chat-avatar img'))")
        if idx < 0:
            return "no chat with a photo in the first rows (not verified)"
        open_chat(idx)
        page.locator(".content-header button[title]").last.click()
        page.wait_for_selector(".chat-options-menu", timeout=3000)
        page.locator(".chat-options-menu .chat-options-menu-item").nth(1).click()
        page.wait_for_selector(".chat-info-avatar", timeout=3000)
        page.wait_for_timeout(800)
        if not page.locator(".chat-info-avatar img").count():
            return "chat has no photo (not verified)"
        page.locator(".chat-info-avatar").click()
        page.wait_for_selector(".avatar-viewer-overlay", timeout=5000)
        page.locator(".avatar-viewer-close").click()
        page.wait_for_selector(".avatar-viewer-overlay", state="detached", timeout=3000)
        return "info panel avatar opens the viewer, x closes it"
    check("avatar_viewer", avatar_viewer)

    def close_chat():
        blur()
        page.keyboard.press("Escape"); page.wait_for_timeout(300)
        blur()
        page.keyboard.press("Escape"); page.wait_for_timeout(500)
        assert page.locator(".chat-item.selected").count() == 0, "chat still open"
        open_chat(1)
        blur()
        page.keyboard.press("Control+w"); page.wait_for_timeout(500)
        assert page.locator(".chat-item.selected").count() == 0, "Ctrl+W did not close the chat"
        return "Esc and Ctrl+W close the open chat"
    check("hotkey_close_chat", close_chat)
    state["chat"] = None

    def forum():
        fresh()
        rows = page.locator(".chat-item", has=page.locator(".chat-forum-badge"))
        if not rows.count():
            return "no forum in the rendered rows (not verified)"
        rows.first.click()
        page.wait_for_selector(".topic-item", timeout=15000)
        n = page.locator(".topic-item").count()
        read = page.locator(".topic-item:not(:has(.topic-unread))")
        note = "forum opens %d topics" % n
        if read.count():
            read.first.click()
            page.wait_for_selector(".back-to-topics", timeout=15000)
            page.locator(".back-to-topics").click()
            page.wait_for_selector(".topic-item", timeout=5000)
            note += "; a read topic opens and Back returns to the list"
        return note
    check("forum_topics", forum)

    def add_account():
        fresh()
        page.locator(".account-circle.add-account").click()
        page.wait_for_selector(".login-card", timeout=3000)
        page.locator(".login-button-secondary", has_text="Cancel").click()
        page.wait_for_selector(".chat-avatar", timeout=10000)
        page.locator(".account-circle.add-account").click()
        page.wait_for_selector(".login-card", timeout=3000)
        page.locator(".login-card button", has_text="Telegram").first.click()
        page.wait_for_selector(".login-input", timeout=5000)
        has_qr = page.locator(".login-button-secondary").count()
        page.locator(".login-back-button").click()
        page.wait_for_timeout(800)
        back = page.locator(".chat-avatar").count() > 0 or page.locator(".login-card").count() > 0
        assert back, "Back did not leave the login form"
        return "chooser opens and cancels; Telegram login form renders (%d secondary buttons), Back leaves it; nothing submitted" % has_qr
    check("add_account_and_login_render", add_account)

    def switch_account():
        fresh()
        circles = page.locator(".circles-group .account-circle")
        n = circles.count()
        if n < 2:
            return "one account (not verified)"
        active = "() => [...document.querySelectorAll('.circles-group .account-circle')].findIndex(e => e.classList.contains('active'))"
        a0 = page.evaluate(active)
        circles.nth(1 if a0 == 0 else 0).click(); page.wait_for_timeout(2500)
        a1 = page.evaluate(active)
        circles.nth(a0).click()
        page.wait_for_selector(".chat-avatar", timeout=30000)
        a2 = page.evaluate(active)
        assert a1 != a0 and a2 == a0, "active %s -> %s -> %s" % (a0, a1, a2)
        return "%d accounts; switch and back works" % n
    check("account_switch", switch_account)

    # ---------- screens before sign-in, in a clean context ----------
    auth = browser.new_page(viewport={"width": 1200, "height": 800})
    watch(auth)

    def language_and_connect():
        auth.goto(ui)
        auth.wait_for_selector(".login-lang-button", timeout=15000)
        auth.locator(".login-lang-button").click()
        auth.wait_for_selector(".login-lang-menu", timeout=3000)
        n = auth.locator(".login-lang-menu button").count()
        auth.locator(".login-lang-menu button", has_text="العربية").click()
        auth.wait_for_function("() => document.documentElement.dir === 'rtl'", timeout=5000)
        auth.locator(".login-lang-button").click()
        auth.locator(".login-lang-menu button", has_text="English").click()
        auth.wait_for_function("() => document.documentElement.dir !== 'rtl'", timeout=5000)
        inputs = auth.locator(".login-form input")
        inputs.first.fill(api)
        tok = auth.locator(".login-form input[placeholder*='oken' i]")
        if not tok.count():
            return "%d languages, Arabic sets rtl, English back; token field not shown (connect not run)" % n
        tok.first.fill(token)
        auth.locator(".login-form button[type=submit]").click()
        auth.wait_for_selector(".chat-avatar, .login-card", timeout=30000)
        where = "chat list" if auth.locator(".chat-avatar").count() else "account screen"
        return "%d languages, Arabic sets rtl, English back; connect with a token opens the %s" % (n, where)
    check("language_picker_and_server_connect", language_and_connect)

print(json.dumps(res))
if out_path:
    with open(out_path, "w") as f:
        json.dump(res, f, indent=1)
