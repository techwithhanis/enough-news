// Picks the stories, and can say why it picked each one. No AI: every point
// a story gets comes from a rule below.
import { words, meaningful, contains } from "./words.js";

const HOUR = 3_600_000;
const SAME = 0.36; // Two headlines this alike are the same event. At 0.32, two different events first got mixed up on a real day.
const RELATED = 0.2; // This alike, and a reader would feel they had read it already.
const TRACKING = /^(utm_\w+|fbclid|gclid|dclid|igshid|mc_[ce]id|msclkid|twclid|ttclid|ref|ref_src|smid|cmpid|at_\w+|ocid)$/i;

/** The same page under different addresses gives the same key. */
export function key(address) {
  const url = new URL(address);
  for (const name of [...url.searchParams.keys()]) if (TRACKING.test(name)) url.searchParams.delete(name);
  url.searchParams.sort();
  const host = url.host.toLowerCase().replace(/^(www|m|amp|mobile)\./, "");
  return `${host}${url.pathname.replace(/\/(amp|index\.html?)?\/?$/, "")}${url.search}`;
}

/** Rare words say more about a story than common ones. */
function weigh(items) {
  const seen = new Map();
  for (const item of items) for (const word of item.bag) seen.set(word, (seen.get(word) ?? 0) + 1);
  return new Map([...seen].map(([word, times]) => [word, Math.log(1 + items.length / times)]));
}

/** What a set of headlines has in common: each word, by how many of them use it. */
function gist(reports, weight) {
  const found = new Map();
  for (const { bag } of reports) for (const word of bag) found.set(word, (found.get(word) ?? 0) + weight.get(word) / reports.length);
  let size = 0;
  for (const value of found.values()) size += value ** 2;
  return { found, size: Math.sqrt(size) || 1 };
}

/** How alike two gists are, from 0 to 1. */
function alike(a, b) {
  const [few, many] = a.found.size < b.found.size ? [a, b] : [b, a];
  let shared = 0;
  let count = 0;
  for (const [word, value] of few.found) {
    const other = many.found.get(word);
    if (other) {
      shared += value * other;
      count++;
    }
  }
  return count < 3 ? 0 : shared / (a.size * b.size);
}

const numbers = (item) => [...item.bag].filter((word) => /^\d/.test(word));
/** "Version 5 is out" and "Version 6 is out" are different news. */
const clash = (a, b) => {
  const [x, y] = [numbers(a), numbers(b)];
  return x.length > 0 && y.length > 0 && !x.some((n) => y.includes(n));
};

/** Puts reports of the same event together, whoever wrote them and however they put it. */
export function group(items) {
  for (const item of items) item.bag = new Set(meaningful(words(item.title)));
  const weight = weigh(items);
  const stories = [];
  const byKey = new Map();
  // Best known first, so the story is named after the report most people read.
  for (const item of [...items].sort((a, b) => (b.points ?? 0) - (a.points ?? 0) || (b.text?.length ?? 0) - (a.text?.length ?? 0))) {
    const same = byKey.get(key(item.url));
    if (same) {
      same.reports.push(item);
      continue;
    }
    const story = { lead: item, reports: [item] };
    byKey.set(key(item.url), story);
    stories.push(story);
  }

  // Join the two closest stories, again and again, until no two are close.
  // Comparing whole groups and not single headlines is what brings together
  // reports that share an event but few words.
  let id = 0;
  const live = new Map();
  const byWord = new Map();
  const pairs = [];
  const add = (story) => {
    story.id = id++;
    story.gist = gist(story.reports, weight);
    const near = new Map();
    for (const word of story.gist.found.keys()) for (const other of byWord.get(word) ?? []) if (live.has(other)) near.set(other, (near.get(other) ?? 0) + 1);
    for (const [other, shared] of near) {
      if (shared < 3) continue;
      const score = alike(story.gist, live.get(other).gist);
      if (score >= SAME && !clash(story.lead, live.get(other).lead)) pairs.push([score, story.id, other]);
    }
    live.set(story.id, story);
    for (const word of story.gist.found.keys()) byWord.get(word)?.push(story.id) ?? byWord.set(word, [story.id]);
  };
  stories.forEach(add);
  for (;;) {
    let best = -1;
    pairs.forEach(([score, a, b], i) => {
      if (live.has(a) && live.has(b) && (best < 0 || score > pairs[best][0])) best = i;
    });
    if (best < 0) break;
    const [, a, b] = pairs[best];
    const [one, two] = [live.get(a), live.get(b)].sort((x, y) => (y.lead.points ?? 0) - (x.lead.points ?? 0) || y.reports.length - x.reports.length);
    live.delete(a);
    live.delete(b);
    add({ lead: one.lead, reports: [...one.reports, ...two.reports] });
  }
  return [...live.values()];
}

const typical = (report, story) => alike({ found: new Map([...report.bag].map((word) => [word, story.gist.found.get(word)])), size: Math.sqrt(report.bag.size) || 1 }, story.gist);

/** 0 to 1: how much of a topic this story is about, and which topic. */
function interest(story, topics) {
  let best = { score: 0, topic: null };
  const title = words(story.reports.map((r) => r.title).join(" | "));
  const text = words(story.reports.map((r) => r.text ?? "").join(" | "));
  const both = new Set([...title, ...text]);
  for (const topic of topics) {
    let score = 0;
    if (contains(title, topic.words)) score = 1;
    else if (story.reports.some((r) => r.asked && r.asked.toLowerCase() === topic.name.toLowerCase())) score = 0.8;
    else if (contains(text, topic.words)) score = 0.6;
    else if (topic.words.length > 1 && topic.words.every((word) => both.has(word))) score = 0.45;
    if (score > best.score) best = { score, topic: topic.name };
  }
  // A source like "country: Kenya" is a wish too.
  const asked = story.reports.find((r) => r.asked)?.asked;
  if (asked && best.score < 0.7) best = { score: 0.7, topic: asked };
  return best;
}

export function pick(items, config, { now = Date.now(), seen = new Set() } = {}) {
  const topics = config.topics.map((name) => ({ name, words: words(name) })).filter((topic) => topic.words.length);
  const never = config.never.map(words).filter((phrase) => phrase.length);
  const fresh = items.filter((item) => item.date === null || now - item.date <= config.hours * HOUR);

  // How a story did against the others in the same place: 300 points is a lot in one and little in another.
  const places = new Map();
  for (const item of fresh) if (item.points !== null) places.set(item.line, [...(places.get(item.line) ?? []), item]);
  const standing = (item) => {
    const place = places.get(item.line);
    if (item.points === null || !place || place.length < 5 || item.points < 3) return 0;
    const rank = place.filter((other) => other.points < item.points).length / (place.length - 1);
    return rank * Math.min(1, Math.log10(item.points + 1) / 2);
  };

  let hidden = 0;
  let repeated = 0;
  const stories = group(fresh).filter((story) => {
    const text = words(story.reports.map((r) => `${r.title} | ${r.text ?? ""}`).join(" | "));
    if (never.some((phrase) => contains(text, phrase))) return hidden++, false;
    if (story.reports.some((r) => seen.has(key(r.url)))) return repeated++, false;
    return true;
  });

  for (const story of stories) {
    const about = interest(story, topics);
    const outlets = [...new Set(story.reports.map((r) => r.source))];
    const popular = story.reports.reduce((best, r) => (standing(r) > standing(best) ? r : best));
    const dates = story.reports.map((r) => r.date).filter(Boolean);
    const age = dates.length ? (now - Math.max(...dates)) / HOUR : config.hours / 2;
    // Name it after the report with a following, or else the headline most like all the others.
    if (story.lead.points === null) story.lead = story.reports.reduce((best, r) => (typical(r, story) > typical(best, story) ? r : best));
    Object.assign(story, { about, outlets, popular, date: dates.length ? Math.max(...dates) : null });
    story.score = 4 * about.score + 2.6 * standing(popular) + 1.6 * Math.log2(Math.min(outlets.length, 8)) + 1.2 * 0.5 ** (age / 12);
  }

  // Take the best one, then mark down stories like it, so one loud subject can't fill the page.
  const chosen = [];
  const used = new Map();
  const count = (name) => used.get(name) ?? 0;
  const pool = new Set(stories);
  while (chosen.length < config.stories && pool.size) {
    let best = null;
    let most = -Infinity;
    for (const story of pool) {
      const value = story.score - 0.9 * count(`from ${story.lead.source}`) - 1.1 * (story.about.topic ? count(`about ${story.about.topic}`) : 0);
      if (value > most && !chosen.some((other) => alike(other.gist, story.gist) >= RELATED)) [most, best] = [value, story];
    }
    if (!best) break;
    // Nobody asked for it and nobody is talking about it: better a short day than padding.
    if (topics.length && !best.about.topic && most < 2) break;
    pool.delete(best);
    chosen.push(best);
    used.set(`from ${best.lead.source}`, count(`from ${best.lead.source}`) + 1);
    if (best.about.topic) used.set(`about ${best.about.topic}`, count(`about ${best.about.topic}`) + 1);
  }

  return {
    read: fresh.length,
    hidden,
    repeated,
    stories: chosen.map(({ lead, reports, about, outlets, popular, date }) => ({
      title: lead.title,
      url: lead.url,
      source: lead.source,
      date,
      text: excerpt(lead.text || reports.find((r) => r.text)?.text || "", lead.title),
      topic: about.topic,
      outlets,
      keys: [...new Set(reports.map((r) => key(r.url)))],
      also: reports.filter((r) => r !== lead && key(r.url) !== key(lead.url)).filter((r, i, all) => all.findIndex((o) => o.source === r.source) === i).slice(0, 4).map(({ source, url }) => ({ source, url })),
      points: popular.points,
      pointsFrom: popular.points === null ? null : popular.source,
      comments: popular.comments,
      discussion: popular.discussion ?? reports.find((r) => r.discussion)?.discussion ?? null,
    })),
  };
}

function excerpt(text, title) {
  let short = text.replace(/^\s*(article url|comments url):.*$/i, "").trim();
  if (short.toLowerCase().startsWith(title.toLowerCase())) short = short.slice(title.length).replace(/^[\s.:|–—-]+/, "");
  if (short.length < 30) return "";
  if (short.length <= 200) return short;
  return short.slice(0, 197).replace(/\s+\S*$/, "") + "…";
}
