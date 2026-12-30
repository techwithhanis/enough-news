import { mkdirSync, readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { collect } from "./sources.js";
import { fetcher } from "./fetch.js";
import { pick } from "./pick.js";
import { page, rss, markdown, sitemap } from "./page.js";

export const today = (timezone, now = Date.now()) => new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);

/** Reads the news and picks the day. */
export async function read(config, { now = Date.now(), seen, get = fetcher() } = {}) {
  const { items, failed } = await collect(config.sources, get, { language: config.language, now });
  if (!items.length) throw Object.assign(new Error("I could not read a single source."), { failed });
  const picked = pick(items, config, { now, seen });
  return { day: today(config.timezone, now), made: new Date(now).toISOString(), title: config.title, language: config.language, footer: config.footer, ...picked, failed };
}

export function history(folder) {
  if (!existsSync(folder)) return [];
  return readdirSync(folder)
    .filter((name) => /^\d{4}-\d\d-\d\d\.json$/.test(name))
    .sort()
    .reverse()
    .flatMap((name) => {
      try {
        return [JSON.parse(readFileSync(join(folder, name), "utf8"))];
      } catch {
        return []; // One damaged day should not stop today's news.
      }
    });
}

/** What the last week already told you. */
export const already = (days, except) => new Set(days.filter((d) => d.day !== except).slice(0, 7).flatMap((d) => d.stories.flatMap((s) => s.keys)));

export function write(day, { days: folder, site, address = "" }) {
  mkdirSync(folder, { recursive: true });
  mkdirSync(site, { recursive: true });
  writeFileSync(join(folder, `${day.day}.json`), JSON.stringify(day, null, 1) + "\n");
  const all = history(folder);
  const names = all.map((d) => d.day);
  for (const each of all.slice(0, 60)) writeFileSync(join(site, `${each.day}.html`), page(each, { days: names, address: address && `${address}${each.day}.html` }));
  writeFileSync(join(site, "index.html"), page(all[0], { days: names, address }));
  writeFileSync(join(site, "latest.json"), JSON.stringify(all[0], null, 1));
  writeFileSync(join(site, "latest.md"), markdown(all[0]));
  writeFileSync(join(site, "feed.xml"), rss(all.slice(0, 10), address));
  if (address) writeFileSync(join(site, "sitemap.xml"), sitemap(all.slice(0, 60), address));
}
