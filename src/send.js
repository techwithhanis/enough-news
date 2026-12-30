// Sends the day somewhere: a chat webhook, or a GitHub issue that GitHub then
// emails to you, which saves setting up a mail server.
import { labels, reasons } from "./labels.js";
import { longDate, markdown, escape } from "./page.js";

const cut = (text, most) => (text.length > most ? text.slice(0, most - 1) + "…" : text);

/** The address and body each service expects. */
export function message(address, day, home) {
  const url = new URL(address);
  const heading = `${day.title}: ${longDate(day.day, day.language)}`;
  const end = labels(day.language).enough;
  const why = (story) => reasons(story, day.language).join(" · ");
  if (/(^|\.)slack\.com$/.test(url.host)) {
    const safe = (text) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const lines = day.stories.map((s, i) => `${i + 1}. <${s.url.replace(/[<>|]/g, encodeURIComponent)}|${safe(s.title)}>\n     _${safe([s.source, why(s)].filter(Boolean).join(" · "))}_`);
    return { url: address, body: { text: [`*${safe(heading)}*`, ...lines, safe(end), home].filter(Boolean).join("\n") } };
  }
  if (/(^|\.)discord(app)?\.com$/.test(url.host)) {
    const embeds = day.stories.slice(0, 10).map((s) => ({ title: cut(s.title, 250), url: s.url, description: cut(s.note || s.text || "", 300), footer: { text: cut([s.source, why(s)].filter(Boolean).join(" · "), 200) } }));
    return { url: address, body: { content: cut([`**${heading}**`, home].filter(Boolean).join("\n"), 1900), embeds, allowed_mentions: { parse: [] } } };
  }
  if (url.host === "api.telegram.org") {
    const chat = url.searchParams.get("chat_id");
    if (!chat) throw new Error("A Telegram address needs ?chat_id= at the end.");
    url.search = "";
    let text = `<b>${escape(heading)}</b>\n`;
    day.stories.forEach((s, i) => {
      const next = `\n${i + 1}. <a href="${escape(s.url)}">${escape(s.title)}</a>\n<i>${escape([s.source, why(s)].filter(Boolean).join(" · "))}</i>\n`;
      if (text.length + next.length < 3900) text += next;
    });
    return { url: url.href, body: { chat_id: chat, text: `${text}\n${escape(end)}${home ? `\n${escape(home)}` : ""}`, parse_mode: "HTML", link_preview_options: { is_disabled: true } } };
  }
  return { url: address, body: { ...day, text: markdown(day) } };
}

export async function send(address, day, home, fetch = globalThis.fetch) {
  const { url, body } = message(address, day, home);
  const response = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(15_000) });
  // The address is a secret, so it stays out of the message.
  if (!response.ok) throw new Error(`The webhook answered ${response.status}.`);
}

/** Opens today's issue and closes the one before it. */
export async function issue(day, { repo, token, api = "https://api.github.com", fetch = globalThis.fetch }) {
  const call = async (method, path, body) => {
    const response = await fetch(`${api}/repos/${repo}${path}`, { method, headers: { accept: "application/vnd.github+json", authorization: `Bearer ${token}`, "user-agent": "enough-news" }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(15_000) });
    if (!response.ok) throw new Error(`GitHub answered ${response.status} when I tried to open today's issue.`);
    return response.json();
  };
  const title = `${day.title}: ${longDate(day.day, day.language)}`;
  const open = await call("GET", "/issues?state=open&labels=enough-news&per_page=20");
  const body = markdown(day).replace(/^# .*\n\n/, "");
  const today = open.find((i) => i.title === title);
  if (today) await call("PATCH", `/issues/${today.number}`, { body });
  else await call("POST", "/issues", { title, body, labels: ["enough-news"] });
  for (const old of open) if (old !== today) await call("PATCH", `/issues/${old.number}`, { state: "closed" });
}
