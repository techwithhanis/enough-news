#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { readConfig } from "../src/config.js";
import { read, history, already, write, today } from "../src/build.js";
import { reasons, labels } from "../src/labels.js";
import { longDate } from "../src/page.js";
import { annotate } from "../src/ai.js";
import { send, issue } from "../src/send.js";

const HERE = join(dirname(fileURLToPath(import.meta.url)), "..");
const HELP = `Enough News: the ten stories worth your time today, and then it stops.

  enough-news            read the news here in the terminal
  enough-news init       put news.txt and the daily workflow in this folder
  enough-news build      make the web page, RSS and JSON in ./site

  --file news.txt        another settings file
  --site site            another folder for the page
  --days days            where past days are kept
  --json                 print the day as JSON

Optional environment: WEBHOOK_URL (Slack, Discord, Telegram or your own),
AI_MODEL with AI_KEY and AI_URL (any OpenAI-compatible service).`;

const colour = process.stdout.isTTY && !process.env.NO_COLOR;
const paint = (code, text) => (colour ? `\x1b[${code}m${text}\x1b[0m` : text);
// Headlines come from strangers: no control characters reach the terminal.
const clean = (text) => text.replace(/[\u0000-\u001f\u007f-\u009f]/g, "");

function init() {
  for (const [from, to] of [["docs/starter.txt", "news.txt"], ["docs/daily.yml", ".github/workflows/news.yml"]]) {
    if (existsSync(to)) {
      console.log(`${to} is already here, so I left it alone.`);
      continue;
    }
    mkdirSync(dirname(to), { recursive: true });
    writeFileSync(to, readFileSync(join(HERE, from)));
    console.log(`Wrote ${to}`);
  }
  console.log("\nChange news.txt to what you care about, then run enough-news.");
}

function print(day) {
  console.log(`\n${paint(1, longDate(day.day, day.language))}\n`);
  day.stories.forEach((story, i) => {
    console.log(`${String(i + 1).padStart(2)}. ${paint(1, clean(story.title))}`);
    console.log(`    ${clean([story.source, ...reasons(story, day.language)].join(" · "))}`);
    if (story.note) console.log(`    ${clean(story.note)}`);
    console.log(`    ${paint(36, clean(story.url))}\n`);
  });
  console.log(paint(1, day.stories.length ? labels(day.language).enough : labels(day.language).quiet));
}

async function main() {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { file: { type: "string" }, site: { type: "string", default: "site" }, days: { type: "string", default: "days" }, json: { type: "boolean" }, help: { type: "boolean", short: "h" } } });
  const [command = "read"] = positionals;
  if (values.help) return console.log(HELP);
  if (command === "init") return init();
  if (!["read", "build"].includes(command)) throw new Error(`I don't know "${command}".\n\n${HELP}`);

  const file = values.file ?? (existsSync("news.txt") ? "news.txt" : join(HERE, "docs/starter.txt"));
  if (!existsSync(file)) throw new Error(`There is no ${file}. Run enough-news init to make one.`);
  const { config, problems } = readConfig(readFileSync(file, "utf8"));
  const warn = (text) => console.error(process.env.GITHUB_ACTIONS ? `::warning::${clean(text)}` : clean(text));
  problems.forEach((problem) => warn(`${file}, ${problem}`));

  const past = history(values.days);
  let day;
  try {
    day = await read(config, { seen: already(past, today(config.timezone)) });
  } catch (error) {
    error.failed?.forEach(({ line, why }) => warn(`${line} ${why}`));
    throw error;
  }
  day.failed.forEach(({ line, why }) => warn(`${line} ${why}`));

  if (process.env.AI_MODEL && day.stories.length) {
    await annotate(day, { key: process.env.AI_KEY, url: process.env.AI_URL || undefined, model: process.env.AI_MODEL }).catch((error) => warn(`No AI notes today: ${error instanceof SyntaxError ? "the reply was not JSON" : error.message}`));
  }
  if (values.json) return console.log(JSON.stringify(day, null, 2));
  if (command === "read") return print(day);

  const address = process.env.SITE_URL ?? "";
  write(day, { days: values.days, site: values.site, address });
  console.log(`${day.stories.length} stories from ${day.read}, in ${join(values.site, "index.html")}`);
  if (!day.stories.length) return;
  if (process.env.WEBHOOK_URL) await send(process.env.WEBHOOK_URL, day, address).then(() => console.log("Sent to your webhook."), (error) => warn(error.name === "TypeError" ? "The webhook address did not answer." : error.message));
  if (config.issue && process.env.GITHUB_TOKEN && process.env.GITHUB_REPOSITORY) await issue(day, { repo: process.env.GITHUB_REPOSITORY, token: process.env.GITHUB_TOKEN, api: process.env.GITHUB_API_URL }).then(() => console.log("Opened today's issue."), (error) => warn(error.message));
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
