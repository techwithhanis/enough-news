import test from "node:test";
import assert from "node:assert/strict";
import { readFeed, plain, date } from "../src/feeds.js";
import { readConfig } from "../src/config.js";
import { source, collect } from "../src/sources.js";
import { fetcher } from "../src/fetch.js";

const NOW = Date.parse("2026-12-30T12:00:00Z");

test("reads RSS with CDATA, entities and relative links", () => {
  const { name, items } = readFeed(`<?xml version="1.0"?><rss><channel><title>My &amp; Paper</title><item><title><![CDATA[Fish & chips <b>win</b>]]></title><link>/a?x=1&amp;y=2</link><description>&lt;p&gt;Hot &amp;amp; salty&lt;/p&gt;</description><pubDate>Wed, 30 Dec 2026 10:00:00 GMT</pubDate></item></channel></rss>`, "https://paper.example/feed", NOW);
  assert.equal(name, "My & Paper");
  assert.deepEqual(items, [{ title: "Fish & chips win", url: "https://paper.example/a?x=1&y=2", date: NOW - 7_200_000, text: "Hot & salty", discussion: null, via: null }]);
});

test("reads Atom and picks the page, not the feed or the comments", () => {
  const { items } = readFeed(`<feed xmlns="http://www.w3.org/2005/Atom"><title>F</title><entry><title type="html">A &amp;amp; B</title><link rel="self" href="https://x.example/self"/><link rel="alternate" href="https://x.example/post"/><updated>2026-12-30T11:00:00Z</updated><content>Text</content></entry></feed>`, "https://x.example/", NOW);
  assert.equal(items[0].url, "https://x.example/post");
  assert.equal(items[0].title, "A & B");
});

test("a page that is not a feed says so, and a broken feed does not hang", () => {
  assert.throws(() => readFeed("<!doctype html><html></html>", "https://x.example/"), /does not hold a feed/);
  const start = Date.now();
  readFeed("<rss>" + "<item><title>".repeat(60_000), "https://x.example/");
  readFeed("<rss>" + "<".repeat(300_000), "https://x.example/");
  plain("<".repeat(200_000));
  assert.ok(Date.now() - start < 3000, `${Date.now() - start} ms`);
});

test("drops links that are not web pages, and dates that can't be true", () => {
  const { items } = readFeed(`<rss><item><title>x</title><link>javascript:alert(1)</link></item><item><title>y</title><link>https://a.example/</link><pubDate>Mon, 01 Jan 2035 00:00:00 GMT</pubDate></item></rss>`, "https://x.example/", NOW);
  assert.equal(items.length, 1);
  assert.equal(items[0].date, null);
  assert.equal(date("not a date"), null);
});

test("news.txt: plain headings, comments and useful complaints", () => {
  const { config, problems } = readConfig("# hello\nI care about:\n- open source\nC#\n\nNever show:\ncrypto # noisy\nRead from:\nmastodon: #linux\nhttps://a.example/feed#top\nSettings:\nstories 5\nhours: lots\nissue yes\nlanguage hi\ntimezone Mars/Base\n");
  assert.deepEqual(config.topics, ["open source", "C#"]);
  assert.deepEqual(config.never, ["crypto"]);
  assert.deepEqual(config.sources, ["mastodon: #linux", "https://a.example/feed#top"]);
  assert.deepEqual([config.stories, config.hours, config.issue, config.language, config.timezone], [5, 24, true, "hi", "UTC"]);
  assert.equal(problems.length, 2);
  assert.match(problems[0], /line 13.*whole number/);
  assert.match(problems[1], /Asia\/Kolkata/);
});

test("a source it can't read explains what to write", () => {
  assert.throws(() => source("myspace: tom"), /not something I can read/);
  assert.throws(() => source("reddit"), /needs something after it/);
  assert.throws(() => source("github: node"), /owner\/repo/);
  assert.throws(() => source("constructor: x"), /not something I can read/);
});

test("reads Telegram, Mastodon and Bluesky without a login", () => {
  const telegram = source("telegram: news").read(`<div class="tgme_widget_message_wrap x"><div class="tgme_widget_message_text js" dir="auto">Big <b>launch</b> today<br/>More here</div><a class="tgme_widget_message_date" href="https://t.me/news/9"><time datetime="2026-12-30T10:00:00+00:00" class="time">10:00</time></a></div>`);
  assert.equal(telegram[0].title, "Big launch today");
  assert.equal(telegram[0].url, "https://t.me/news/9");
  const [toot] = source("mastodon: #linux").read(JSON.stringify([{ content: '<p>Read this <a href="https://a.example/long"><span class="invisible">https://</span><span class="ellipsis">a.example/lo</span><span class="invisible">ng</span></a> <a href="#">#<span>linux</span></a></p>', url: "https://m.example/1", created_at: "2026-12-30T10:00:00Z", favourites_count: 2, reblogs_count: 3, replies_count: 0, sensitive: false }]));
  assert.equal(toot.title, "Read this");
  assert.equal(toot.points, 8);
  const [post] = source("bluesky: @a.example").read(JSON.stringify({ feed: [{ post: { uri: "at://did/app.bsky.feed.post/abc", author: { handle: "a.example" }, record: { text: "Hello there", createdAt: "2026-12-30T10:00:00Z" }, likeCount: 1, repostCount: 0, replyCount: 0 } }, { reason: {}, post: { record: { text: "repost" } } }] }));
  assert.equal(post.url, "https://bsky.app/profile/a.example/post/abc");
});

test("one broken source never stops the others", async () => {
  const get = async (url) => {
    if (url.includes("bad")) throw new Error("did not answer");
    if (url.includes("junk")) return { text: "<html>", url };
    return { text: `<rss><title>Good</title><item><title>Works</title><link>https://g.example/1</link></item></rss>`, url };
  };
  const { items, failed } = await collect(["https://bad.example/", "https://junk.example/", "https://good.example/", "nonsense"], get, { now: NOW });
  assert.equal(items.length, 1);
  assert.deepEqual(failed.map((f) => f.line).sort(), ["https://bad.example/", "https://junk.example/", "nonsense"]);
});

const reply = (status, headers = {}, text = "ok") => ({ ok: status < 400, status, url: "", headers: new Headers(headers), body: new Response(text).body });

test("a site that says slow down is left alone, all of it, at once", async () => {
  let calls = 0;
  const get = fetcher({ sleep: async () => {}, fetch: async (url) => (calls++, url.includes("slow") ? reply(429, { "retry-after": "600" }) : reply(200)) });
  const results = await Promise.allSettled([...Array(30)].map((_, i) => get(`https://slow.example/${i}`)).concat(get("https://fine.example/")));
  assert.equal(results.filter((r) => r.status === "rejected").length, 30);
  assert.equal(results.at(-1).status, "fulfilled");
  assert.ok(calls <= 3, `${calls} calls`);
});

test("tries again once after a hiccup, and never asks one site for more than two things at a time", async () => {
  let first = true;
  const get = fetcher({ sleep: async () => {}, fetch: async () => (first ? ((first = false), reply(503)) : reply(200)) });
  assert.equal((await get("https://a.example/")).text, "ok");
  let now = 0;
  let most = 0;
  const busy = fetcher({ fetch: async () => {
    most = Math.max(most, ++now);
    await new Promise((r) => setTimeout(r, 2));
    now--;
    return reply(200);
  } });
  await Promise.all([...Array(12)].map((_, i) => busy(`https://a.example/${i}`)));
  assert.equal(most, 2);
});
