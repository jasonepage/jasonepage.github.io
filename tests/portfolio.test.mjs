// Run: node --test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const html = readFileSync(root + "index.html", "utf8");
const unescape = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&amp;/g, "&");
const data = JSON.parse(unescape(html.match(/<pre id="raw"[^>]*>([\s\S]*?)<\/pre>/)[1]));
const apps = [...data.apps, ...data.in_beta];

test("portfolio JSON has the expected shape", () => {
  assert.ok(data.apps.length > 0 && data.in_beta.length > 0);
  for (const app of apps) {
    assert.deepEqual(Object.keys(app), ["name", "description", "platform", "tech", "link", ...(app.video ? ["video"] : []), "screenshots"], app.name);
    assert.ok(app.platform.length > 0, app.name);
    assert.ok(app.tech.length > 0, app.name);
    for (const url of Object.values(app.link)) assert.match(url, /^https:\/\//, app.name);
    if (app.video) {
      assert.ok(existsSync(root + app.video.src) && existsSync(root + app.video.poster), app.name);
      assert.ok(app.video.alt, app.name);
    }
    for (const s of app.screenshots) {
      assert.ok(existsSync(root + s.src), s.src);
      assert.ok(s.alt, s.src);
    }
  }
});

const chrome = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const render = (file) => execFileSync(chrome, ["--headless=new", "--disable-gpu", "--virtual-time-budget=5000", "--dump-dom", "file://" + file], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
const skip = !existsSync(chrome) && "Chrome not installed";

test("rendered cards read as valid JSON with visible screenshots", { skip }, () => {
  const cards = [...render(root + "index.html").matchAll(/<article[^>]*>([\s\S]*?)<\/article>/g)].map((m) => m[1]);
  assert.equal(cards.length, apps.length);
  cards.forEach((card, i) => {
    // Media carry no text, so the screenshots array reads as [] and the video as {}.
    assert.deepEqual(JSON.parse(unescape(card.replace(/<[^>]+>/g, ""))), { ...apps[i], ...(apps[i].video && { video: {} }), screenshots: [] });
    assert.equal(card.match(/<video src="([^"]+)"/)?.[1], apps[i].video?.src);
    if (apps[i].video) assert.match(card, /<video[^>]* loop[^>]* playsinline/);
    assert.deepEqual([...card.matchAll(/<img src="([^"]+)"/g)].map((m) => m[1]), apps[i].screenshots.map((s) => s.src));
    assert.doesNotMatch(card, /<details/);
  });
});

test("carousel moves by button, index, keyboard and scroll", { skip }, () => {
  const dir = mkdtempSync(tmpdir() + "/portfolio-");
  try {
    const script = `<script>(async () => {
      const $ = (id) => document.getElementById(id), seen = [];
      const key = (k, o) => $("slides").dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, ...o }));
      const log = () => seen.push(document.querySelector("[aria-current]").textContent);
      $("slides").style.scrollBehavior = "auto";
      const before = $("rotate").textContent;
      $("next").click(); log(); $("prev").click(); $("prev").click(); log();
      key("Home"); log(); key("ArrowRight"); key("ArrowRight"); log(); key("ArrowLeft", { altKey: true }); log();
      key("End"); log(); document.querySelectorAll("#project-index button")[3].click(); log();
      $("slides").dispatchEvent(new Event("touchstart")); // a swipe
      $("slides").scrollLeft = $("slides").clientWidth * 5;
      await new Promise((r) => setTimeout(r, 500)); log();
      document.body.dataset.seen = seen.map((s) => JSON.parse(s)).join("|");
      document.body.dataset.rotate = before + "|" + $("rotate").textContent;
    })()</script></body>`;
    writeFileSync(dir + "/t.html", html.replace("<head>", `<head><base href="${pathToFileURL(root)}">`).replace("</body>", () => script));
    const n = apps.map((a) => a.name);
    const dom = render(dir + "/t.html");
    assert.match(dom, /data-rotate="(true|false)\|false"/); // moving by hand stops auto rotate
    assert.equal(dom.match(/data-seen="([^"]*)"/)?.[1], [n[1], n.at(-1), n[0], n[2], n[2], n.at(-1), n[3], n[5]].join("|"));
  } finally {
    rmSync(dir, { recursive: true });
  }
});

test("videos ask for sound, fall back to muted, and remember a visitor's mute", { skip }, () => {
  const dir = mkdtempSync(tmpdir() + "/portfolio-");
  try {
    // A stand-in player: sound is refused until "allowed", as in a real browser before the first click.
    const fake = `<script>
      let allowed = false, show; // show(video, isIntersecting): headless Chrome's fake clock doesn't run observers reliably
      window.IntersectionObserver = class {
        constructor(cb) { show ??= (target, isIntersecting) => cb([{ target, isIntersecting }]); }
        observe() {}
      };
      const on = new WeakSet(), P = HTMLMediaElement.prototype;
      Object.defineProperty(P, "paused", { get() { return !on.has(this); } });
      P.pause = function () { on.delete(this); };
      P.play = function () {
        if (!this.muted && !allowed) return Promise.reject(new DOMException("", "NotAllowedError"));
        on.add(this);
        return Promise.resolve();
      };
    </script>`;
    const script = `<script>(async () => {
      const wait = () => new Promise((r) => setTimeout(r, 100)), seen = [];
      const [a, b] = document.querySelectorAll("video");
      const log = (v) => seen.push((v.paused ? "paused" : "playing") + (v.muted ? " muted" : " sound"));
      show(a, true); await wait(); log(a);
      allowed = true; document.body.click(); await wait(); log(a);
      a.muted = true; await wait(); document.body.click(); await wait(); log(a);
      show(a, false); show(b, true); await wait(); log(a); log(b);
      document.body.dataset.sound = seen.join("|");
    })()</script></body>`;
    writeFileSync(dir + "/t.html", html.replace("<head>", () => `<head><base href="${pathToFileURL(root)}">` + fake).replace("</body>", () => script));
    const dom = render(dir + "/t.html");
    assert.equal(dom.match(/data-sound="([^"]*)"/)?.[1], "playing muted|playing sound|playing muted|paused muted|playing muted");
  } finally {
    rmSync(dir, { recursive: true });
  }
});
