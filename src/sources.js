// Every place news can come from. Each one turns a line of news.txt into an
// address to fetch and a way to read what comes back.
import { findCountry, countryName } from "./world.js";
import { plain, readFeed, absolute, date } from "./feeds.js";

const enc = encodeURIComponent;
const firstLine = (text) => {
  const line = text.split(/(?<=[.!?。！？।])\s|\n/)[0].trim();
  return line.length > 140 ? line.slice(0, 137).replace(/\s\S*$/, "") + "…" : line;
};
const feed = (url, name, extra) => ({ url, name, read: (text, from, now) => {
  const { name: title, items } = readFeed(text, from, now);
  return items.map((item) => ({ ...item, source: name ?? (title || new URL(url).host.replace(/^www\./, "")), ...extra?.(item) }));
} });

const KINDS = {
  hackernews: () => ({
    url: "https://hn.algolia.com/api/v1/search?tags=front_page&hitsPerPage=60",
    name: "Hacker News",
    read: (text) =>
      JSON.parse(text).hits.map((hit) => {
        const discussion = `https://news.ycombinator.com/item?id=${hit.objectID}`;
        return { title: hit.title, url: hit.url || discussion, date: hit.created_at_i * 1000, text: plain(hit.story_text ?? "").slice(0, 600), points: hit.points, comments: hit.num_comments, discussion, source: "Hacker News" };
      }),
  }),
  lobsters: () => feed("https://lobste.rs/rss", "Lobsters", () => ({ text: "" })),
  google: (words, language) => {
    const country = { en: "US", hi: "IN", pa: "IN", ur: "PK", es: "ES", zh: "CN", ko: "KR" }[language] ?? "US";
    return feed(`https://news.google.com/rss/search?q=${enc(`${words} when:1d`)}&hl=${language}&gl=${country}&ceid=${country}:${language}`, "Google News", (item) => ({
      // Titles arrive as "Headline | Paper - Paper", and the text is the headline again.
      title: item.via ? [` - ${item.via}`, ` | ${item.via}`, ` - ${item.via}`].reduce((title, end) => (title.endsWith(end) ? title.slice(0, -end.length) : title), item.title) : item.title,
      source: item.via ?? "Google News",
      text: "",
      asked: words,
    }));
  },
  reddit: (name) => feed(`https://www.reddit.com/r/${enc(name.replace(/^\/?r\//, ""))}/.rss`, `r/${name.replace(/^\/?r\//, "")}`),
  github: (repo) => {
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) throw new Error("should look like github: owner/repo");
    return feed(`https://github.com/${repo}/releases.atom`, repo, (item) => ({ title: `${repo} ${item.title}` }));
  },
  youtube: (id) => feed(`https://www.youtube.com/feeds/videos.xml?channel_id=${enc(id)}`),
  arxiv: (words) => feed(`https://export.arxiv.org/api/query?search_query=${enc(`all:"${words}"`)}&sortBy=submittedDate&sortOrder=descending&max_results=30`, "arXiv", () => ({ asked: words })),
  devto: (tag) => ({
    url: `https://dev.to/api/articles?top=1&per_page=30${tag ? `&tag=${enc(tag)}` : ""}`,
    name: "DEV",
    read: (text) => JSON.parse(text).map((post) => ({ title: post.title, url: post.url, date: Date.parse(post.published_at), text: post.description ?? "", points: post.public_reactions_count, comments: post.comments_count, source: "DEV" })),
  }),
  mastodon: (value) => {
    const [, tag, server = "mastodon.social"] = value.match(/^#([\p{L}\p{N}_]+)(?:@([\w.-]+))?$/u) ?? [];
    if (tag) {
      return {
        url: `https://${server}/api/v1/timelines/tag/${enc(tag)}?limit=40`,
        name: `#${tag}`,
        read: (text) => JSON.parse(text).filter((post) => !post.sensitive).map((post) => {
          // Mastodon hides half of every long link; without this the text fills up with bits of addresses.
          const words = plain(post.content.replace(/<a\b[^>]*>(?:(?!<\/a>)[\s\S])*class="invisible"(?:(?!<\/a>)[\s\S])*<\/a>/g, " ")).replace(/ ?# ?(?=[\p{L}\p{N}_])/gu, " #").replace(/(\s#[\p{L}\p{N}_]+)+$/u, "").trim();
          return { title: post.card?.title || firstLine(words) || "", url: post.card?.url || post.url, discussion: post.url, date: Date.parse(post.created_at), text: words.slice(0, 600), points: post.favourites_count + post.reblogs_count * 2, comments: post.replies_count, source: `#${tag} on Mastodon` };
        }),
      };
    }
    const [, user, home] = value.match(/^@?([\w.]+)@([\w.-]+)$/) ?? [];
    if (!user) throw new Error("should look like mastodon: #linux or mastodon: @name@server");
    return feed(`https://${home}/@${user}.rss`, `@${user}`, (item) => ({ title: item.title || firstLine(item.text) }));
  },
  bluesky: (value) => {
    const handle = value.replace(/^@/, "");
    return {
      url: `https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=${enc(handle)}&limit=40&filter=posts_no_replies`,
      name: `@${handle}`,
      read: (text) => JSON.parse(text).feed.filter((row) => !row.reason && row.post.record?.text).map(({ post }) => {
        const card = post.embed?.external;
        const url = `https://bsky.app/profile/${post.author.handle}/post/${post.uri.split("/").pop()}`;
        return { title: card?.title || firstLine(post.record.text), url: card?.uri || url, discussion: url, date: Date.parse(post.record.createdAt), text: post.record.text.slice(0, 600), points: post.likeCount + post.repostCount * 2, comments: post.replyCount, source: `@${handle}` };
      }),
    };
  },
  telegram: (value) => {
    const channel = value.replace(/^@|^https:\/\/t\.me\/(s\/)?/, "");
    if (!/^\w+$/.test(channel)) throw new Error("should look like telegram: channelname");
    return {
      url: `https://t.me/s/${channel}`,
      name: `@${channel} on Telegram`,
      read: (html) => {
        const posts = html.split(/(?=<div class="tgme_widget_message_wrap)/).filter((part) => part.startsWith("<div"));
        if (!posts.length) throw new Error("is private, or does not exist");
        return posts.flatMap((post) => {
          const body = post.match(/<div class="tgme_widget_message_text[^>]*>([\s\S]*?)<\/div>/)?.[1];
          const url = post.match(/class="tgme_widget_message_date"[^>]*href="([^"]+)"/)?.[1];
          const when = post.match(/<time[^>]*datetime="([^"]+)"[^>]*class="time"/)?.[1] ?? post.match(/<time[^>]*datetime="([^"]+)"/)?.[1];
          if (!body || !url) return [];
          const lines = body.split(/<br\s*\/?>/i).map(plain).filter(Boolean);
          return lines.length ? [{ title: firstLine(lines[0]), url: absolute(url), date: when ? date(when) : null, text: lines.join(" ").slice(0, 600), source: `@${channel} on Telegram` }] : [];
        });
      },
    };
  },
};

/** What a line under "Read from:" means. Throws with a reason a person can act on. */
export function source(line, language = "en") {
  if (/^https?:\/\//i.test(line)) return { line, ...feed(new URL(line).href) };
  const [, kind, rest = ""] = line.match(/^([a-z]+)\s*(?::\s*(.*))?$/i) ?? [];
  const make = Object.hasOwn(KINDS, kind?.toLowerCase() ?? "") && KINDS[kind.toLowerCase()];
  if (!make) throw new Error(`is not something I can read from. Use a feed address, or one of: country, ${Object.keys(KINDS).join(", ")}`);
  const value = rest.trim();
  if (!value && !["hackernews", "lobsters", "devto"].includes(kind.toLowerCase())) throw new Error(`needs something after it, such as ${kind}: linux`);
  return { line, ...make(value, language) };
}

const COUNTRY = /^country\s*:\s*(.+)$/i;

/** Reads every source. One that fails is reported and never stops the others. */
export async function collect(lines, get, { language, now = Date.now(), world } = {}) {
  const failed = [];
  const lists = await Promise.all(
    [...new Set(lines)].map(async (line) => {
      try {
        const [, place] = line.match(COUNTRY) ?? [];
        if (place) {
          const code = findCountry(place, language);
          if (!code) throw new Error("is not a country I know. Try its English name");
          const name = countryName(code, language);
          return (await world()).filter((item) => item.country === code).map(({ country, sure, ...item }) => ({ ...item, asked: name, line }));
        }
        const from = source(line, language);
        const { text, url } = await get(from.url);
        let items;
        try {
          items = from.read(text, url, now);
        } catch (error) {
          throw new Error(error instanceof SyntaxError || error instanceof TypeError ? "sent something I can't read" : error.message);
        }
        return items.filter((item) => item.title && /^https?:/.test(item.url)).map((item) => ({ points: null, comments: null, discussion: null, asked: null, ...item, title: item.title.slice(0, 300), date: Number.isFinite(item.date) ? item.date : null, line }));
      } catch (error) {
        failed.push({ line, why: error.message });
        return [];
      }
    }),
  );
  return { items: lists.flat(), failed };
}
