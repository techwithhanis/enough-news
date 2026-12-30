// Reads RSS, Atom and RDF feeds, including the untidy ones real sites serve.

const NAMED = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", hellip: "…", mdash: "—", ndash: "–", lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", laquo: "«", raquo: "»", bull: "•", middot: "·", copy: "©", reg: "®", trade: "™", euro: "€", pound: "£", eacute: "é", egrave: "è", agrave: "à", ccedil: "ç", uuml: "ü", ouml: "ö", auml: "ä", szlig: "ß", ntilde: "ñ" };

export const decode = (text) =>
  text.replace(/&(?:#(\d{1,7})|#x([\da-f]{1,6})|([a-z]\w{1,8}));/gi, (whole, dec, hex, name) => {
    if (name) return NAMED[name] ?? NAMED[name.toLowerCase()] ?? whole;
    const point = dec ? Number(dec) : parseInt(hex, 16);
    return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : "";
  });

/** Markup in, one line of plain text out. */
export const plain = (html = "") =>
  decode(
    html
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<(script|style)\b[\s\S]*?(?:<\/\1>|$)/gi, " ")
      .replace(/<\/?[a-z][^<>]*>/gi, " "),
  )
    .replace(/[\u0000-\u001f\u200b\ufeff\s]+/g, " ")
    .trim();

const unwrap = (text) => {
  // CDATA is literal; anything else is escaped once.
  const parts = text.split(/(<!\[CDATA\[[\s\S]*?\]\]>)/);
  return parts.map((part) => (part.startsWith("<![CDATA[") ? part.slice(9, -3) : decode(part))).join("");
};

const tag = (block, ...names) => {
  for (const name of names) {
    const open = block.match(new RegExp(`<${name}(?:\\s[^>]*)?>`, "i"));
    if (!open) continue;
    const start = open.index + open[0].length;
    const end = block.slice(start).search(new RegExp(`</${name}\\s*>`, "i"));
    if (end >= 0) return unwrap(block.slice(start, start + end)).trim();
  }
  return "";
};

const attribute = (element, name) => {
  const found = element.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i"));
  return found ? decode(found[1] ?? found[2]) : "";
};

function link(block) {
  const elements = block.match(/<(?:atom:)?link\b[^>]*>/gi) ?? [];
  const best = elements.find((e) => /\srel\s*=\s*["']alternate/i.test(e)) ?? elements.find((e) => attribute(e, "href") && !/\srel\s*=/i.test(e));
  return (best && attribute(best, "href")) || tag(block, "link") || (/isPermaLink\s*=\s*["']false/i.test(block) ? "" : tag(block, "guid"));
}

export function absolute(href, base) {
  if (!href?.trim()) return "";
  try {
    const url = new URL(href.trim(), base);
    return /^https?:$/.test(url.protocol) ? url.href : "";
  } catch {
    return "";
  }
}

/** A date we can trust, or null. Feeds send plenty that we can't. */
export function date(text, now = Date.now()) {
  const time = Date.parse(text.replace(/\b(\d{1,2}:\d{2}(?::\d{2})?)\s+(?:UT|Z)$/, "$1 GMT"));
  if (Number.isNaN(time)) return null;
  return time > now + 6 * 3_600_000 ? null : Math.min(time, now);
}

export function readFeed(xml, base, now = Date.now()) {
  if (!/<(?:rss|feed|rdf:RDF)\b/i.test(xml.slice(0, 5000))) throw new Error("This address does not hold a feed.");
  const blocks = [];
  // Walk the text by hand: one long regular expression would crawl on a broken feed.
  const opens = /<(item|entry)(?:\s[^>]*)?>/gi;
  let first = xml.length;
  for (let open; (open = opens.exec(xml)); ) {
    first = Math.min(first, open.index);
    const end = xml.indexOf(`</${open[1]}`, opens.lastIndex);
    blocks.push(xml.slice(opens.lastIndex, end < 0 ? undefined : end));
    if (end < 0 || blocks.length >= 300) break;
    opens.lastIndex = end;
  }
  const name = plain(tag(xml.slice(0, first), "title"));
  const items = blocks.map((block) => ({
    title: plain(tag(block, "title", "media:title")),
    url: absolute(link(block), base),
    date: date(tag(block, "pubDate", "published", "dc:date", "updated"), now),
    text: plain(tag(block, "description", "summary", "content:encoded", "content", "media:description")).slice(0, 600),
    discussion: absolute(tag(block, "comments"), base) || null,
    via: plain(tag(block, "source")) || null,
  }));
  return { name, items: items.filter((item) => item.title && item.url) };
}
