import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { page, rss, markdown } from "../src/page.js";
import { LABELS } from "../src/labels.js";
import { message, send, issue } from "../src/send.js";
import { annotate } from "../src/ai.js";
import { read, write, history, already, today } from "../src/build.js";
import { readFeed } from "../src/feeds.js";
import { DEFAULTS } from "../src/config.js";

const day = (change = {}) => ({
  day: "2026-12-30", made: "2026-12-30T01:17:00.000Z", title: "Enough News", language: "en", read: 316, hidden: 1, repeated: 0, failed: [],
  stories: [{ title: `<script>alert("x")</script> & [link](y) @everyone`, url: "https://a.example/?a=1&b=(2)", source: "A <b>", date: Date.parse("2026-12-30T00:00:00Z"), text: "Text", topic: "privacy", outlets: ["A", "B"], keys: ["a.example/"], also: [{ source: "B", url: "https://b.example/" }], points: 300, pointsFrom: "Hacker News", comments: 12, discussion: "https://news.ycombinator.com/item?id=1" }],
  ...change,
});

test("headlines from strangers cannot become code", () => {
  const html = page(day());
  assert.ok(!html.includes('<script>alert('));
  assert.match(html, /You asked for privacy · 2 places have it · 300 points on Hacker News/);
  assert.ok(markdown(day()).includes("\\[link\\](y)"));
  assert.ok(!/@everyone/.test(markdown(day())));
  const { items } = readFeed(rss([day()], "https://me.example/"), "https://me.example/");
  assert.equal(items[0].url, "https://a.example/?a=1&b=(2)");
});

test("every language says everything", () => {
  const names = Object.keys(LABELS.en).sort();
  for (const [language, say] of Object.entries(LABELS)) {
    assert.deepEqual(Object.keys(say).sort(), names, language);
    assert.deepEqual(Object.keys(say.regions).sort(), Object.keys(LABELS.en.regions).sort());
    for (const name of names) if (name !== "regions") assert.deepEqual(say[name].match(/\{\w\}/g)?.sort() ?? [], LABELS.en[name].match(/\{\w\}/g)?.sort() ?? [], `${language}.${name}`);
  }
  assert.match(page(day({ language: "ur" })), /<html lang="ur" dir="rtl">/);
  assert.match(page(day({ language: "hi" })), /बस, इतना काफ़ी है।/);
});

test("each chat service gets what it understands", () => {
  const slack = message("https://hooks.slack.com/services/T/B/x", day(), "https://me.example/").body.text;
  assert.ok(slack.includes("&lt;script&gt;") && slack.includes("<https://a.example/?a=1&b=(2)|"));
  assert.deepEqual(message("https://discord.com/api/webhooks/1/x", day(), "").body.allowed_mentions, { parse: [] });
  const telegram = message("https://api.telegram.org/botSECRET/sendMessage?chat_id=5", day(), "");
  assert.equal(telegram.body.chat_id, "5");
  assert.ok(!telegram.url.includes("chat_id"));
  assert.throws(() => message("https://api.telegram.org/botSECRET/sendMessage", day(), ""), /chat_id/);
  assert.ok(!message("https://notslack.com.evil.example/", day(), "").body.text.includes("*Enough"));
});

test("a webhook that fails does not give away its address", async () => {
  await assert.rejects(send("https://hooks.slack.com/services/SECRET", day(), "", async () => ({ ok: false, status: 404 })), (error) => !error.message.includes("SECRET"));
});

test("opens one issue a day and closes yesterday's", async () => {
  const calls = [];
  const fetch = async (url, { method, body }) => (calls.push([method, url.split("/repos/me/news")[1], body && JSON.parse(body)]), { ok: true, json: async () => (method === "GET" ? [{ number: 3, title: "Enough News: Tuesday, December 29" }] : {}) });
  await issue(day(), { repo: "me/news", token: "t", fetch });
  assert.deepEqual(calls.map(([m, p]) => `${m} ${p.split("?")[0]}`), ["GET /issues", "POST /issues", "PATCH /issues/3"]);
  assert.equal(calls[2][2].state, "closed");
});

test("AI notes: sends only what every service accepts, and copes with chatty replies", async () => {
  let sent;
  const one = day();
  await annotate(one, { key: "k", url: "https://ai.example/v1/", model: "m", fetch: async (url, { body }) => ((sent = [url, JSON.parse(body)]), { ok: true, json: async () => ({ choices: [{ message: { content: 'Sure!\n```json\n{"1": "It matters.", "9": "no"}\n```' } }] }) }) });
  assert.equal(sent[0], "https://ai.example/v1/chat/completions");
  assert.deepEqual(Object.keys(sent[1]).sort(), ["messages", "model"]);
  assert.equal(one.stories[0].note, "It matters.");
});

test("a whole day: read, write, remember, and survive a damaged file", async () => {
  const folder = mkdtempSync(join(tmpdir(), "news-"));
  const days = join(folder, "days");
  const site = join(folder, "site");
  const now = Date.parse("2026-12-30T01:17:00Z");
  const get = async (url) => ({ url, text: `<rss><title>P</title>${["Library closes", "Ferry opens"].map((t, i) => `<item><title>${t} for good reason</title><link>https://p.example/${i}</link><pubDate>Wed, 30 Dec 2026 00:00:00 GMT</pubDate></item>`).join("")}</rss>` });
  const config = { topics: [], never: [], sources: ["https://p.example/feed"], ...DEFAULTS, timezone: "Asia/Kolkata" };
  const first = await read(config, { now, get });
  assert.equal(first.stories.length, 2);
  write(first, { days, site });
  writeFileSync(join(days, "2026-12-29.json"), "{broken");
  for (const name of ["index.html", "2026-12-30.html", "latest.json", "latest.md", "feed.xml"]) assert.ok(existsSync(join(site, name)), name);
  const past = history(days);
  assert.equal(past.length, 1);
  const again = await read(config, { now: now + 60_000, get, seen: already(past, "2026-12-30") });
  assert.equal(again.stories.length, 2, "running twice in a day gives the same day, not an empty one");
  const next = await read(config, { now: now + 20 * 3_600_000, get, seen: already(past, "2026-12-31") });
  assert.equal(next.stories.length, 0);
  write(next, { days, site });
  assert.match(readFileSync(join(site, "index.html"), "utf8"), /A quiet day/);
  assert.ok(!existsSync(join(site, "sitemap.xml")), "no sitemap without an address");
  write({ ...next, footer: 'By "me" https://me.example/<x>' }, { days, site, address: "https://me.example/news/" });
  const html = readFileSync(join(site, "index.html"), "utf8");
  assert.match(html, /canonical" href="https:\/\/me.example\/news\/"/);
  assert.ok(html.includes("By &#34;me&#34; <a href") && !html.includes("<x>"));
  assert.match(readFileSync(join(site, "sitemap.xml"), "utf8"), /news\/2026-12-31.html/);
  assert.equal(today("Asia/Kolkata", Date.parse("2026-12-30T20:00:00Z")), "2026-12-31");
});

test("when nothing at all can be read it fails, and leaves yesterday's page alone", async () => {
  await assert.rejects(read({ topics: [], never: [], sources: ["https://a.example/"], ...DEFAULTS }, { get: async () => { throw new Error("did not answer"); } }), /could not read a single source/);
});
