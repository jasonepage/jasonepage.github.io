// Run: node --test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const html = readFileSync(root + "index.html", "utf8");
const unescape = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&amp;/g, "&");
const data = JSON.parse(unescape(html.match(/<pre id="raw"[^>]*>([\s\S]*?)<\/pre>/)[1]));
const apps = [...data.apps, ...data.in_beta];

test("portfolio JSON has the expected shape", () => {
  assert.ok(data.apps.length > 0 && data.in_beta.length > 0);
  for (const app of apps) {
    assert.deepEqual(Object.keys(app), ["name", "description", "platform", "link", "screenshots"], app.name);
    assert.ok(app.platform.length > 0, app.name);
    for (const url of Object.values(app.link)) assert.match(url, /^https:\/\//, app.name);
    for (const s of app.screenshots) {
      assert.ok(existsSync(root + s.src), s.src);
      assert.ok(s.alt, s.src);
    }
  }
});

const chrome = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
test("rendered cards read as valid JSON", { skip: !existsSync(chrome) && "Chrome not installed" }, () => {
  const dom = execFileSync(chrome, ["--headless=new", "--disable-gpu", "--virtual-time-budget=3000", "--dump-dom", "file://" + root + "index.html"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  for (const id of ["apps", "in_beta"]) {
    const section = dom.match(new RegExp(`id="${id}">([\\s\\S]*?)</(main|div)>\\s*(<div class="section-label"|</div>)`))[1];
    // Visible text only: the closed dropdown's images carry no text, so "screenshots": [3] is what a reader sees.
    const text = unescape(section.replace(/<\/div>/g, "\n").replace(/<[^>]+>/g, ""));
    const cards = JSON.parse("[" + text + "]");
    assert.equal(cards.length, data[id].length, id);
    cards.forEach((c, i) => {
      assert.equal(c.name, data[id][i].name);
      assert.deepEqual(c.link, data[id][i].link);
      assert.deepEqual(c.screenshots, data[id][i].screenshots.length ? [data[id][i].screenshots.length] : []);
    });
  }
});
