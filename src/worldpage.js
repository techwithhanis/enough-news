// The page with one story from every country.
import { escape, link, footer, longDate, STYLE } from "./page.js";
import { labels, fill, RTL } from "./labels.js";
import { countryName, flag } from "./world.js";

const EXTRA = `
#find{position:sticky;top:0;z-index:1;background:var(--paper);border-bottom:2px solid var(--ink)}
#find div{max-width:720px;margin:0 auto;padding:10px 20px}
input{width:100%;font:17px system-ui,sans-serif;padding:11px 14px;border:2px solid var(--ink);border-radius:10px;background:var(--paper);color:var(--ink)}
main h2{font-size:30px;margin:44px 0 4px;letter-spacing:-.02em}
main li{padding:15px 0;scroll-margin-top:80px}
h3{font-size:15px;margin:0 0 3px;color:var(--soft);font-weight:600}
li p{margin:0;font-size:18.5px;line-height:1.35;font-weight:600;overflow-wrap:anywhere}
li p a{color:inherit;text-decoration:none}li p a:hover{text-decoration:underline;text-underline-offset:4px}
li small{font-size:14px;color:var(--soft)}`;

const SCRIPT = `(()=>{const f=document.getElementById("q"),fold=t=>t.normalize("NFKD").replace(/\\p{M}/gu,"").toLowerCase();
const rows=[...document.querySelectorAll("main li")].map(e=>[e,fold(e.textContent+" "+e.dataset.also)]);
f.addEventListener("input",()=>{const q=fold(f.value.trim());for(const[e,t]of rows)e.hidden=!t.includes(q);
for(const s of document.querySelectorAll("main section"))s.hidden=!s.querySelector("li:not([hidden])")});document.getElementById("find").hidden=false})()`;

export function worldPage(world, day, address = "") {
  const { language } = day;
  const say = labels(language);
  const number = (n) => n.toLocaleString(language);
  const names = new Intl.Collator(language);
  const summary = fill(say.worldLink, { n: number(world.length) });
  const old = (c) => Date.parse(day.made) - c.date > 36 * 3_600_000;
  const when = new Intl.DateTimeFormat(language, { day: "numeric", month: "short" });
  const row = (c) =>
    `<li id="${c.code}" data-also="${escape(countryName(c.code))}"><h3>${flag(c.code)} ${escape(countryName(c.code, language))}</h3><p dir="auto">${link(c.url, c.title)}</p><small><bdi>${escape(c.source)}</bdi>${c.outlets > 1 ? ` · ${escape(fill(say.outlets, { n: number(c.outlets) }))}` : ""}${old(c) ? ` · ${escape(when.format(c.date))}` : ""}</small></li>`;
  const regions = Object.keys(say.regions).map((region) => [region, world.filter((c) => c.region === region).sort((a, b) => names.compare(countryName(a.code, language), countryName(b.code, language)))]);
  return `<!doctype html>
<html lang="${escape(language)}"${RTL.has(language.split("-")[0]) ? ' dir="rtl"' : ""}>
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escape(say.world)}: ${escape(longDate(day.day, language))}</title>
<meta name="description" content="${escape(`${summary}. ${world.slice(0, 3).map((c) => `${countryName(c.code, language)}: ${c.title}`).join(". ")}`.slice(0, 300))}">
<meta property="og:title" content="${escape(say.world)}"><meta property="og:description" content="${escape(summary)}">
${address ? `<link rel="canonical" href="${escape(address)}world.html">` : ""}
<style>${STYLE}${EXTRA}</style>
</head>
<body>
<header><h1>${escape(say.world)}</h1><p>${escape(summary)}. ${escape(longDate(day.day, language))}.</p></header>
<div id="find" hidden><div><input id="q" type="search" placeholder="${escape(say.search)}" aria-label="${escape(say.search)}" autocomplete="off"></div></div>
<main>
${regions.filter(([, list]) => list.length).map(([region, list]) => `<section><h2>${escape(say.regions[region])}</h2><ol>\n${list.map(row).join("\n")}\n</ol></section>`).join("\n")}
</main>
<footer id="end"><div class="inner"><p class="big">${escape(say.enough)}</p>
<p class="small"><a href="./">${escape(day.title)}</a> &nbsp; <a href="world.json">JSON</a> &nbsp; <a href="https://github.com/techwithhanis/enough-news">Enough News</a> &nbsp; <a href="https://www.gdeltproject.org/">The GDELT Project</a></p>
${day.footer ? `<p class="small">${footer(day.footer)}</p>` : ""}
</div></footer>
<script>${SCRIPT}</script>
</body></html>
`;
}
