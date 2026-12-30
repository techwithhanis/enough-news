import test from "node:test";
import assert from "node:assert/strict";
import { pick, group, key } from "../src/pick.js";
import { fold, words, contains } from "../src/words.js";

const NOW = Date.parse("2026-12-30T12:00:00Z");
const config = { topics: [], never: [], stories: 10, hours: 24 };
let n = 0;
const story = (title, change = {}) => ({ title, url: `https://site${++n}.example/a`, date: NOW - 3_600_000, text: "", points: null, comments: null, discussion: null, asked: null, source: `Paper ${n}`, line: "x", ...change });
// Enough other news for words to have a weight, as on a real day.
const OTHER = ["Council votes to close the old library", "Rain expected across the north this weekend", "Bakery wins prize for sourdough loaf", "New ferry route opens between two islands", "Teachers agree a pay deal after long talks", "Museum returns stolen vase to its village", "Farmers worry about a dry winter", "Local team signs a young goalkeeper", "Train fares rise again in January", "Whale seen in the harbour for a second day"].map((t) => story(t));

test("one event told four ways is one story", () => {
  const four = ["Astronauts conduct third spacewalk to repair ISS cooling system", "NASA astronauts complete final spacewalk to repair ISS cooling system", "Two astronauts complete third spacewalk to fix broken ISS pump", "ISS astronauts fix cooling pump on third and final spacewalk"].map((t) => story(t));
  const groups = group([...four, ...OTHER]);
  assert.equal(groups.length, OTHER.length + 1);
  assert.equal(Math.max(...groups.map((g) => g.reports.length)), 4);
});

test("different versions of the same thing stay apart", () => {
  const groups = group([story("Node.js 24.1 security release is out now"), story("Node.js 22.9 security release is out now"), ...OTHER]);
  assert.equal(groups.length, OTHER.length + 2);
});

test("the same page under two addresses is one page", () => {
  assert.equal(key("https://www.a.example/post/?utm_source=x&b=2&a=1#top"), key("http://a.example/post?a=1&b=2"));
  assert.notEqual(key("https://a.example/?id=1"), key("https://a.example/?id=2"));
});

test("puts what you asked for first and says why", () => {
  const day = pick([...OTHER, story("Small open source project gets a grant")], { ...config, topics: ["Open Source"] }, { now: NOW });
  assert.equal(day.stories[0].topic, "Open Source");
  assert.equal(day.stories.length, 1, "nothing else was asked for or talked about");
});

test("never shows what you never want, even when it is popular", () => {
  const day = pick([...OTHER, story("Crypto coin doubles overnight", { points: 900 })], { ...config, never: ["crypto"] }, { now: NOW });
  assert.equal(day.hidden, 1);
  assert.ok(!day.stories.some((s) => /crypto/i.test(s.title)));
});

test("does not tell you the same thing tomorrow", () => {
  const items = OTHER.map((item) => ({ ...item }));
  const seen = new Set(pick(items, config, { now: NOW }).stories.flatMap((s) => s.keys));
  assert.equal(pick(items, config, { now: NOW, seen }).stories.length, 0);
});

test("leaves out old news and never goes over the number you set", () => {
  const day = pick([...OTHER, story("Ancient news from last week", { date: NOW - 7 * 86_400_000 })], { ...config, stories: 4 }, { now: NOW });
  assert.equal(day.stories.length, 4);
  assert.equal(day.read, OTHER.length);
});

test("one loud subject cannot fill the page", () => {
  const cats = ["Cats learn to open doors", "Why cats purr at night", "Cats prefer cardboard boxes", "Old cats need warmer beds", "Ship cats of the navy", "Cats banned from the bakery"].map((t) => story(t, { source: "Cat Daily" }));
  const dogs = ["Dogs can smell time passing", "Rescue dogs find lost hiker"].map((t) => story(t));
  const day = pick([...cats, ...dogs, ...OTHER], { ...config, topics: ["cats", "dogs"], stories: 4 }, { now: NOW });
  assert.equal(day.stories.filter((s) => s.topic === "dogs").length, 2);
});

test("words match whatever their accents, endings or alphabet", () => {
  assert.equal(fold("İstanbul"), fold("istanbul"));
  assert.notEqual(fold("İstanbul"), fold("İzmir"));
  assert.ok(contains(words("New batteries for electric cars"), words("electric car")));
  assert.ok(contains(words("भारत ने नया उपग्रह छोड़ा"), words("नया उपग्रह")));
  assert.ok(contains(words("中国发射新卫星"), words("卫星")));
  assert.ok(!contains(words("The rainy season"), words("AI")));
  assert.ok(!contains(words("कमल खिला"), words("कमला")));
});

test("a very big day is still quick", () => {
  const many = [...Array(3000)].map((_, i) => story(`${OTHER[i % 10].title} number${i % 700} place${(i * 7) % 900}`));
  const start = Date.now();
  pick(many, { ...config, topics: ["library", "ferry"] }, { now: NOW });
  assert.ok(Date.now() - start < 8000, `${Date.now() - start} ms`);
});
