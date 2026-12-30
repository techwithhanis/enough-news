// Draws a day as one web page with nothing to download but itself.
import { labels, fill, reasons, RTL } from "./labels.js";

export const escape = (text) => String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const link = (url, text, attributes = "") => `<a href="${escape(url)}"${attributes}>${escape(text)}</a>`;

export const longDate = (day, language) => new Intl.DateTimeFormat(language, { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${day}T12:00:00Z`));

export const STYLE = `
:root{--paper:#f4f7f0;--ink:#12241b;--soft:#52665a;--rule:#cfdacb;--hot:#c8390f;--end:#0f5f43;--end-ink:#f4f7f0}
@media(prefers-color-scheme:dark){:root{--paper:#101914;--ink:#e6efe6;--soft:#9db1a4;--rule:#2b3b32;--hot:#ff8a61;--end:#0c4a35}}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--paper);color:var(--ink);font:17px/1.5 system-ui,"Noto Sans","Noto Sans Devanagari","Noto Sans Gurmukhi","Noto Nastaliq Urdu",sans-serif}
header,main,.inner{max-width:720px;margin:0 auto;padding:0 20px}
header{padding-top:40px;padding-bottom:20px}
h1{font-size:clamp(34px,9.5vw,60px);line-height:1.05;letter-spacing:-.03em;margin:0;font-weight:800;text-wrap:balance}
header p{color:var(--soft);margin:12px 0 0}
#left{position:sticky;top:0;z-index:1;background:var(--paper);border-bottom:2px solid var(--ink);font-weight:700}
#left div{max-width:720px;margin:0 auto;padding:9px 20px;font-variant-numeric:tabular-nums}
ol{list-style:none;margin:0;padding:0}
li{padding:24px 0 20px;border-bottom:1px solid var(--rule)}
li:last-child{border:0}
h2{font-size:clamp(21px,5.6vw,27px);line-height:1.22;letter-spacing:-.012em;margin:0;font-weight:700;text-wrap:pretty;overflow-wrap:anywhere}
h2 a{color:inherit;text-decoration:none}h2 a:hover{text-decoration:underline;text-underline-offset:4px;text-decoration-thickness:2px}
.from{font-size:15px;color:var(--soft);margin:0 0 5px;overflow-wrap:anywhere}
.text{margin:9px 0 0;max-width:62ch;overflow-wrap:anywhere}
.reasons{margin:10px 0 0;font-size:15px;color:var(--hot);font-weight:600}
.more{margin:4px 0 0;font-size:15px;color:var(--soft)}
.more a{color:inherit;display:inline-block;padding:7px 0;margin-inline-end:14px;text-underline-offset:3px}
li.read h2,li.read .text,li.read .reasons{opacity:.5}
#end{background:var(--end);color:var(--end-ink);padding:72px 0 84px;margin-top:26px}
#end .big{font-size:clamp(46px,14vw,104px);line-height:1;letter-spacing:-.04em;font-weight:800;margin:0 0 18px;text-wrap:balance}
#end p{margin:0;font-size:19px;max-width:34ch}
#end a{color:inherit;text-underline-offset:4px}
#end .small{font-size:15px;margin-top:40px;max-width:none;line-height:1.9;overflow-wrap:anywhere}
#end .world{font-size:19px;font-weight:700}
#end nav a{display:inline-block;padding:8px 0;margin-inline-end:18px}
:focus-visible{outline:3px solid var(--hot);outline-offset:3px}
:lang(ur){line-height:2}:lang(hi) h1,:lang(pa) h1,:lang(ur) h1,:lang(hi) .big,:lang(pa) .big{line-height:1.3;letter-spacing:0}:lang(ur) h1,:lang(ur) h2,:lang(ur) .big{line-height:1.9;letter-spacing:0}
@media print{#left,#end nav{display:none}#end{background:none;color:inherit;padding:20px 0}}`;

// Remembers what you have read in this browser. The page works without it.
const SCRIPT = `
(()=>{const box=document.getElementById("left"),items=[...document.querySelectorAll("li[data-id]")],name="read "+document.body.dataset.day;
let read;try{read=new Set(JSON.parse(localStorage.getItem(name)||"[]"))}catch{read=new Set()}
const show=()=>{let n=0;for(const i of items){const r=read.has(i.dataset.id);i.classList.toggle("read",r);n+=!r}
box.firstChild.textContent=n?box.dataset.left.replace("{n}",n.toLocaleString(document.documentElement.lang)):box.dataset.done};
for(const i of items)for(const event of["click","auxclick"])i.addEventListener(event,e=>{if(!e.target.closest("a"))return;read.add(i.dataset.id);try{localStorage.setItem(name,JSON.stringify([...read]))}catch{}show()});
if(items.length){box.hidden=false;show()}})()`;

function item(story, language) {
  const say = labels(language);
  const more = [
    story.discussion && story.discussion !== story.url ? link(story.discussion, story.comments ? `${say.talk} (${story.comments.toLocaleString(language)})` : say.talk) : "",
    ...(story.also.length ? [`${escape(say.also)}: ${story.also.map((other) => link(other.url, other.source)).join("")}`] : []),
  ].filter(Boolean);
  const why = reasons(story, language);
  return `<li data-id="${escape(story.keys[0])}"><p class="from"><bdi>${escape(story.source)}</bdi></p>
<h2 dir="auto">${link(story.url, story.title)}</h2>
${story.note ? `<p class="text" dir="auto"><b>${escape(say.why)}:</b> ${escape(story.note)}</p>` : story.text ? `<p class="text" dir="auto">${escape(story.text)}</p>` : ""}
${why.length ? `<p class="reasons">${why.map(escape).join(" · ")}</p>` : ""}
${more.length ? `<p class="more">${more.join(" ")}</p>` : ""}</li>`;
}

/** Your own line at the bottom. An address in it becomes a link. */
export const footer = (text) => text.split(/(https?:\/\/\S+)/).map((part, i) => (i % 2 && URL.canParse(part) ? link(part, new URL(part).host) : escape(part))).join("");

export function page(day, { days = [], home = "./", address = "" } = {}) {
  const { language, title, stories, read, failed } = day;
  const say = labels(language);
  const number = (n) => n.toLocaleString(language);
  const summary = stories.length ? fill(say.picked, { n: number(stories.length), m: number(read) }) : say.quiet;
  const date = longDate(day.day, language);
  return `<!doctype html>
<html lang="${escape(language)}"${RTL.has(language.split("-")[0]) ? ' dir="rtl"' : ""}>
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escape(title)}: ${escape(date)}</title>
<meta name="description" content="${escape(`${summary} ${stories.slice(0, 3).map((s) => s.title).join(". ")}`.slice(0, 300))}">
<meta property="og:title" content="${escape(title)}: ${escape(date)}"><meta property="og:description" content="${escape(summary)}">
${address ? `<link rel="canonical" href="${escape(address)}"><meta property="og:url" content="${escape(address)}">\n` : ""}<link rel="alternate" type="application/rss+xml" title="${escape(title)}" href="${home}feed.xml">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='7' fill='%230f5f43'/%3E%3Ctext x='16' y='22.5' font-family='system-ui' font-size='17' font-weight='800' fill='%23f4f7f0' text-anchor='middle'%3E10%3C/text%3E%3C/svg%3E">
<style>${STYLE}</style>
</head>
<body data-day="${escape(day.day)}">
<header><h1>${escape(date)}</h1><p>${escape(summary)}</p></header>
<div id="left" hidden data-left="${escape(say.left)}" data-done="${escape(say.done)}" role="status"><div></div></div>
<main><ol>
${stories.map((story) => item(story, language)).join("\n")}
</ol></main>
<footer id="end"><div class="inner"><p class="big">${escape(say.enough)}</p><p>${escape(say.after)}</p>
${day.world ? `<p class="small world"><a href="${home}world.html">${escape(fill(say.worldLink, { n: number(day.world) }))}</a></p>` : ""}
${days.length > 1 ? `<nav class="small" aria-label="${escape(say.earlier)}">${escape(say.earlier)}<br>${days.filter((d) => d !== day.day).slice(0, 14).map((d) => link(`${home}${d}.html`, longDate(d, language))).join("")}</nav>` : ""}
${failed.length ? `<p class="small">${escape(say.failed)}: ${failed.map((f) => `${escape(f.line)} (${escape(f.why)})`).join(", ")}</p>` : ""}
<p class="small"><a href="${home}feed.xml">RSS</a> &nbsp; <a href="${home}latest.json">JSON</a> &nbsp; <a href="https://github.com/techwithhanis/enough-news">Enough News</a></p>
${day.footer ? `<p class="small">${footer(day.footer)}</p>` : ""}
</div></footer>
<script>${SCRIPT.trim()}</script>
</body></html>
`;
}

export function rss(days, address) {
  const latest = days[0];
  const items = days.flatMap((day) => day.stories.map((story) => ({ day, story }))).slice(0, 100);
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel><title>${escape(latest.title)}</title><link>${escape(address || latest.stories[0]?.url || "https://github.com/techwithhanis/enough-news")}</link><description>${escape(labels(latest.language).enough)}</description><language>${escape(latest.language)}</language>
${items.map(({ day, story }) => `<item><title>${escape(story.title)}</title><link>${escape(story.url)}</link><guid isPermaLink="false">${escape(story.keys[0])}</guid><pubDate>${new Date(story.date ?? day.made).toUTCString()}</pubDate><description>${escape([story.note || story.text, reasons(story, day.language).join(" · ")].filter(Boolean).join(" — "))}</description></item>`).join("\n")}
</channel></rss>
`;
}

export const sitemap = (days, address) => `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
<url><loc>${escape(address)}</loc><lastmod>${days[0].day}</lastmod></url>
${days[0].world ? `<url><loc>${escape(address)}world.html</loc><lastmod>${days[0].day}</lastmod></url>\n` : ""}${days.map(({ day }) => `<url><loc>${escape(address)}${day}.html</loc><lastmod>${day}</lastmod></url>`).join("\n")}
</urlset>
`;

export function markdown(day) {
  const say = labels(day.language);
  const safe = (text) => text.replace(/([\\`*_[\]<>#|])/g, "\\$1").replace(/@(?=\w)/g, "@\u200b");
  const lines = day.stories.map((story, i) => {
    const more = [...reasons(story, day.language).map(safe), story.discussion && story.discussion !== story.url ? `[${say.talk}](${story.discussion})` : ""].filter(Boolean).join(" · ");
    return `${i + 1}. **[${safe(story.title)}](${story.url.replace(/[()\s]/g, encodeURIComponent)})** (${safe(story.source)})${story.note || story.text ? `\n   ${safe(story.note || story.text)}` : ""}${more ? `\n   ${more}` : ""}`;
  });
  return `# ${longDate(day.day, day.language)}\n\n${lines.join("\n\n") || say.quiet}\n\n**${say.enough}**\n`;
}
