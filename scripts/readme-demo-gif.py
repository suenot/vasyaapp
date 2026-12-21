#!/usr/bin/env python3
"""Record the README demo GIF from the clickable demo in the vasya.app hero.

The demo lives in vasya-landing-astro (src/scripts/demo.ts). This script plays it
in headless Camoufox: the hero chat story, the agent drafting a reply, then
WhatsApp and the email account in the Work folder, with a drawn cursor. Frames
are taken at 15 fps and turned into a looping GIF with ffmpeg; the last 0.7 s
fades back into the first frame so the loop has no jump.

Needs: Python 3.11+ with camoufox (pip install camoufox), ffmpeg on PATH, and
the landing served locally, for example:

    cd vasya-landing-astro && bun run build && python3 -m http.server 4329 -d dist
    python3 scripts/readme-demo-gif.py --url http://127.0.0.1:4329/

The texts are English only: the page language is pinned to en.
"""
import argparse
import asyncio
import json
import math
import os
import shutil
import subprocess
import tempfile
import time

from camoufox.async_api import AsyncCamoufox

FPS = 15
FADE = 0.7  # seconds of crossfade from the last frame back to the first

CURSOR = r"""
(() => {
  const wrap = document.createElement('div');
  wrap.style.cssText = 'position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;opacity:0';
  wrap.innerHTML = '<svg width="28" height="28" viewBox="0 0 28 28"><path d="M5 3 L5 22.5 L10.2 17.8 L13.4 25 L16.8 23.5 L13.7 16.5 L20.6 16.5 Z" fill="#fff" stroke="#0b0f14" stroke-width="1.5" stroke-linejoin="round"/></svg>';
  const svg = wrap.firstElementChild;
  svg.style.cssText = 'display:block;transform-origin:5px 3px;filter:drop-shadow(0 3px 4px rgba(0,0,0,.5))';
  document.body.appendChild(wrap);
  let cx = 0, cy = 0;
  const tf = (x, y) => 'translate(' + (x - 5) + 'px,' + (y - 3) + 'px)';
  window.__cur = {
    show(x, y) {
      cx = x; cy = y;
      wrap.animate([{ opacity: 0, transform: tf(x, y + 16) }, { opacity: 1, transform: tf(x, y) }], { duration: 350, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'forwards' });
    },
    hide() { wrap.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 350, fill: 'forwards' }); },
    // A slight arc, eased in and out, like a hand moving a mouse.
    move(x, y, ms) {
      const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy) || 1, k = Math.min(70, d * 0.14);
      const mx = (cx + x) / 2 - (dy / d) * k, my = (cy + y) / 2 + (dx / d) * k;
      const kf = [];
      for (let i = 0; i <= 20; i++) {
        const t = i / 20, u = 1 - t;
        kf.push({ transform: tf(u * u * cx + 2 * u * t * mx + t * t * x, u * u * cy + 2 * u * t * my + t * t * y) });
      }
      wrap.animate(kf, { duration: ms, easing: 'cubic-bezier(.6,0,.25,1)', fill: 'forwards' });
      cx = x; cy = y;
    },
    press() {
      svg.animate([{ scale: 1 }, { scale: 0.8 }, { scale: 1 }], { duration: 280, easing: 'ease-out' });
      const r = document.createElement('div');
      r.style.cssText = 'position:fixed;left:' + (cx - 24) + 'px;top:' + (cy - 24) + 'px;width:48px;height:48px;border-radius:50%;border:2px solid rgba(255,255,255,.9);background:rgba(255,255,255,.12);pointer-events:none;z-index:2147483646';
      document.body.appendChild(r);
      r.animate([{ transform: 'scale(.2)', opacity: 1 }, { transform: 'scale(1)', opacity: 0 }], { duration: 560, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'forwards' }).onfinish = () => r.remove();
    },
  };
})();
"""

# The agent has finished its n-th draft: n "Insert" buttons and no run in progress.
DRAFTS = "(n) => { const runs = [...document.querySelectorAll('.dockRun')]; const r = runs[runs.length - 1]; return document.querySelectorAll('.dockInsert').length >= n && r && !r.classList.contains('pending'); }"


async def record(url, fdir):
    async with AsyncCamoufox(headless=True, locale="en-US", os="macos") as browser:
        # A short viewport keeps the mockup off screen, so its story does not start on load.
        page = await browser.new_page(viewport={"width": 1440, "height": 160}, device_scale_factor=1)
        await page.add_init_script("try { localStorage.setItem('lang', 'en'); } catch (e) {}")
        await page.goto(url, wait_until="networkidle")
        await page.evaluate("document.fonts.ready.then(() => 1)")
        top = await page.evaluate("document.querySelector('.appMockup').getBoundingClientRect().top + scrollY")
        await page.evaluate(f"window.scrollTo(0, {top} - 110)")
        await page.wait_for_timeout(700)
        if await page.evaluate("document.querySelector('.appMockup').classList.contains('play')"):
            raise SystemExit("the hero story started before recording; check the viewport trick")
        # Full viewport: the mockup is on screen and its story starts now.
        await page.set_viewport_size({"width": 1440, "height": 900})
        await page.evaluate(f"window.scrollTo(0, {top} - 110)")
        await page.wait_for_timeout(60)
        box = await page.evaluate("(() => { const r = document.querySelector('.appMockup').getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; })()")
        clip = {"x": math.floor(box[0]), "y": math.floor(box[1])}
        clip["width"] = (math.ceil(box[2]) - clip["x"]) // 2 * 2
        clip["height"] = (math.ceil(box[3]) - clip["y"]) // 2 * 2
        await page.evaluate(CURSOR)

        frames = []
        state = {"done": False}

        async def capture():
            t0 = time.monotonic()
            while not state["done"]:
                t = time.monotonic()
                name = f"f{len(frames):05d}.png"
                await page.screenshot(path=os.path.join(fdir, name), clip=clip)
                t2 = time.monotonic()
                frames.append([name, (t + t2) / 2 - t0])
                await asyncio.sleep(max(0, 1 / FPS - (t2 - t)))

        task = asyncio.create_task(capture())

        async def center(sel):
            bb = await page.locator(sel).last.bounding_box()
            return bb["x"] + bb["width"] / 2, bb["y"] + bb["height"] / 2

        async def click(sel, ms=850):
            x, y = await center(sel)
            await page.evaluate(f"window.__cur.move({x}, {y}, {ms})")
            await asyncio.sleep(ms / 1000 + 0.05)
            await page.mouse.move(x, y)
            await asyncio.sleep(0.18)
            await page.evaluate("window.__cur.press()")
            await page.mouse.click(x, y)
            await asyncio.sleep(0.3)

        async def drafts(n):
            await page.wait_for_function(DRAFTS, arg=n, timeout=20000)

        # 1. Telegram: the voice-message story, then the agent drafts a reply; insert and send it.
        await drafts(1)
        await asyncio.sleep(0.5)
        x, y = await center(".chatArea .messageList")
        await page.evaluate(f"window.__cur.show({x + 120}, {y + 140})")
        await asyncio.sleep(0.45)
        await click(".dockInsert")
        await asyncio.sleep(1.0)
        await page.keyboard.press("Enter")
        await asyncio.sleep(2.0)
        # 2. WhatsApp: the agent follows the open chat; insert and send again.
        await click('.railAcc[data-acc="wa"]', 950)
        await drafts(2)
        await asyncio.sleep(0.5)
        await click(".dockInsert")
        await asyncio.sleep(1.0)
        await page.keyboard.press("Enter")
        await asyncio.sleep(2.0)
        # 3. Email in the Work folder: the agent reads the contract email.
        await click('.railFolder[data-folder="work"] .railFolderHead', 950)
        await asyncio.sleep(0.7)
        await click('.railAcc[data-acc="mail"]', 600)
        await drafts(3)
        await asyncio.sleep(1.6)
        await page.evaluate("window.__cur.hide()")
        await asyncio.sleep(1.0)

        state["done"] = True
        await task
        return frames


def build_gif(fdir, frames, out):
    work = os.path.dirname(fdir)
    listing = os.path.join(work, "frames.txt")
    with open(listing, "w") as f:
        for i, (name, t) in enumerate(frames):
            d = frames[i + 1][1] - t if i + 1 < len(frames) else 1 / FPS
            f.write(f"file '{os.path.join(fdir, name)}'\nduration {d:.4f}\n")
        f.write(f"file '{os.path.join(fdir, frames[-1][0])}'\n")
    main = os.path.join(work, "main.mkv")
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", listing,
                    "-vf", f"fps={FPS},format=rgb24", "-c:v", "ffv1", main], check=True)
    dur = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", main],
                               check=True, capture_output=True, text=True).stdout)
    graph = (
        "[0:v]settb=AVTB,setpts=PTS-STARTPTS[a];"
        f"[1:v]fps={FPS},format=rgb24,settb=AVTB,setpts=PTS-STARTPTS[b];"
        f"[a][b]xfade=transition=fade:duration={FADE}:offset={dur - FADE:.3f},split[s0][s1];"
        "[s0]palettegen=max_colors=256:stats_mode=diff[p];"
        "[s1][p]paletteuse=dither=bayer:bayer_scale=5:diff_mode=rectangle"
    )
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", main, "-loop", "1", "-t", f"{FADE + 0.4}",
                    "-i", os.path.join(fdir, frames[0][0]), "-filter_complex", graph, "-loop", "0", out], check=True)


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--url", default="http://127.0.0.1:4329/", help="where the built landing is served")
    ap.add_argument("--out", default=os.path.join(os.path.dirname(__file__), "..", "docs", "assets", "vasyaapp-demo.gif"))
    args = ap.parse_args()
    work = tempfile.mkdtemp(prefix="vasya-demo-gif-")
    fdir = os.path.join(work, "frames")
    os.makedirs(fdir)
    try:
        frames = asyncio.run(record(args.url, fdir))
        build_gif(fdir, frames, os.path.abspath(args.out))
        print(json.dumps({"frames": len(frames), "seconds": round(frames[-1][1], 1), "out": os.path.abspath(args.out),
                          "bytes": os.path.getsize(args.out)}))
    finally:
        shutil.rmtree(work, ignore_errors=True)


if __name__ == "__main__":
    main()
