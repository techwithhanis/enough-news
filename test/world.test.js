import test from "node:test";
import assert from "node:assert/strict";
import { deflateRawSync } from "node:zlib";
import { unzip, readWorld, loadWorld, tour, remember, findCountry, countryName, COUNTRIES } from "../src/world.js";
import { worldPage } from "../src/worldpage.js";
import { collect } from "../src/sources.js";
import { fetcher } from "../src/fetch.js";

const NOW = Date.parse("2026-12-30T12:00:00Z");

/** One row the way GDELT writes it. `places`: [type, name, code] each. */
function row(title, places, { site = "paper.example", url = `https://${site}/${encodeURIComponent(title)}` } = {}) {
  const cells = Array(27).fill("");
  cells[2] = "1";
  cells[3] = site;
  cells[4] = url;
  cells[10] = places.map(([type, name, code], i) => `${type}#${name}#${code}#${code}#0#0#0#${code}#${i * 9}`).join(";");
  cells[26] = `<PAGE_TITLE>${title}</PAGE_TITLE>`;
  return cells.join("\t");
}

function zip(text) {
  const data = deflateRawSync(Buffer.from(text));
  const name = Buffer.from("a.csv");
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50);
  local.writeUInt16LE(name.length, 26);
  const entry = Buffer.alloc(46);
  entry.writeUInt32LE(0x02014b50);
  entry.writeUInt16LE(8, 10);
  entry.writeUInt32LE(data.length, 20);
  entry.writeUInt16LE(name.length, 28);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt32LE(30 + name.length + data.length, 16);
  return Buffer.concat([local, name, data, entry, name, end]);
}

test("knows a country by its names, its code and its name in your language", () => {
  assert.equal(findCountry("india"), "IN");
  assert.equal(findCountry("भारत", "hi"), "IN");
  assert.equal(findCountry("Cote d'Ivoire") ?? findCountry("Ivory Coast"), "CI");
  assert.equal(findCountry("UK"), "GB");
  assert.equal(findCountry("Narnia"), null);
  for (const code of COUNTRIES.keys()) assert.notEqual(countryName(code), code, code);
  assert.ok(COUNTRIES.size > 200);
});

test("opens the zip files GDELT sends, and refuses a damaged one", () => {
  assert.equal(unzip(zip("hello world")).toString(), "hello world");
  assert.throws(() => unzip(Buffer.from("not a zip at all, sorry")), /damaged/);
});

test("puts a story in the country it is about, not every country it mentions", () => {
  const items = readWorld([
    row("Farmers in Zambia fight a giant new copper mine", [["1", "Zambia", "ZA"], ["4", "Lusaka, Zambia", "ZA"], ["1", "United States", "US"]]),
    row("Michael Jordan sells his favourite old golf cart", [["1", "Jordan", "JO"], ["1", "Jordan", "JO"], ["1", "Jordan", "JO"]]),
    row("Stock tips and horoscope for the lucky week ahead", [["1", "Kenya", "KE"], ["1", "Kenya", "KE"], ["1", "Kenya", "KE"]]),
    row("Floods close three schools in Suva today | The Paper", [["4", "Suva, Fiji", "FJ"]]),
    "broken row",
  ].join("\n"), NOW);
  assert.deepEqual(items.map((i) => [i.country, i.title]), [["ZM", "Farmers in Zambia fight a giant new copper mine"], ["FJ", "Floods close three schools in Suva today"]]);
});

test("a country's story is the one most papers carry, and a puppy does not beat a parliament", () => {
  const italy = [["1", "Italy", "IT"], ["4", "Rome, Italy", "IT"]];
  const rows = [
    ...["a", "b", "c"].map((s) => row("Italy meets a new puppy given to a famous singer", italy, { site: `${s}.example` })),
    ...["d", "e"].map((s) => row("Italy parliament passes the long delayed budget law", italy, { site: `${s}.example` })),
    row("Italy opens a small museum about old keys", italy),
  ];
  const [one] = tour(readWorld(rows.join("\n"), NOW));
  assert.match(one.title, /parliament/);
  assert.equal(one.outlets, 2);
});

test("remembers a quiet country's last story for a week, and no longer", () => {
  const at = (code, days) => ({ code, date: NOW - days * 86_400_000 });
  const kept = remember([at("IN", 0)], [at("IN", 1), at("TV", 6), at("NR", 8), { code: "??", date: NOW }], NOW);
  assert.deepEqual(kept.map((c) => c.code), ["IN", "TV"]);
});

test("reads one day in 24 files, once, however many countries you ask for", async () => {
  const asked = [];
  const file = zip(row("Kenya signs a new rail deal with its neighbours", [["1", "Kenya", "KE"]]));
  const get = async (url) => {
    asked.push(url);
    if (asked.length % 3 === 0) throw new Error("missing");
    return { bytes: file };
  };
  let loading;
  const world = () => (loading ??= loadWorld(get, NOW));
  const { items, failed } = await collect(["country: Kenya", "country: Peru", "country: Narnia"], get, { now: NOW, world });
  assert.equal(asked.length, 24);
  assert.match(asked[0], /\/20261230113000\.gkg\.csv\.zip$/);
  assert.equal(items[0].asked, "Kenya");
  assert.deepEqual(failed.map((f) => f.line), ["country: Narnia"]);
  await assert.rejects(loadWorld(async () => { throw new Error("no"); }, NOW), /did not answer/);
});

test("the fetcher can hand over raw bytes", async () => {
  const bytes = zip("raw");
  const get = fetcher({ fetch: async () => new Response(bytes) });
  assert.equal(unzip((await get("https://a.example/", { bytes: true })).bytes).toString(), "raw");
});

test("the world page is safe, sorted and works in another alphabet", () => {
  const world = [{ code: "ZM", region: "africa", title: "<img src=x>", url: "https://a.example/", source: "a.example", outlets: 4, date: NOW }, { code: "DZ", region: "africa", title: "Old news", url: "https://b.example/", source: "b.example", outlets: 1, date: NOW - 4 * 86_400_000 }];
  const html = worldPage(world, { day: "2026-12-30", made: new Date(NOW).toISOString(), language: "hi", title: "T" }, "https://me.example/");
  assert.ok(!html.includes("<img"));
  assert.ok(html.includes("ज़ाम्बिया") && html.includes("अफ़्रीका"));
  assert.ok(html.includes("gdeltproject.org"), "GDELT asks to be named");
  assert.ok(html.includes("26 दिस"), "an older story shows its date");
});
