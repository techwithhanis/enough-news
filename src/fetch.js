// Fetches many addresses at once without being rude to any one site.

const AGENT = "enough-news (+https://github.com/techwithhanis/enough-news)";
const MOST = 6_000_000;

export class Unreachable extends Error {}

async function readBody(response, raw) {
  const reader = response.body?.getReader();
  if (!reader) return raw ? Buffer.alloc(0) : "";
  const parts = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > (raw ? 4 * MOST : MOST)) {
      await reader.cancel();
      throw new Unreachable("is far too big");
    }
    parts.push(value);
  }
  const bytes = Buffer.concat(parts);
  if (raw) return bytes;
  const named = `${response.headers.get("content-type") ?? ""} ${bytes.subarray(0, 200).toString("latin1")}`.match(/(?:charset|encoding)\s*=\s*["']?([\w-]+)/i)?.[1];
  try {
    return new TextDecoder(named ?? "utf-8").decode(bytes);
  } catch {
    return new TextDecoder().decode(bytes);
  }
}

/**
 * Returns get(url). At most two requests at a time go to one site, and once a
 * site says "slow down" for longer than we can wait, its other addresses are
 * dropped at once instead of each one waiting its turn to hear the same thing.
 */
export function fetcher({ timeout = 12_000, patience = 8_000, perHost = 2, fetch = globalThis.fetch, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  const hosts = new Map();
  const host = (url) => {
    const name = new URL(url).host;
    if (!hosts.has(name)) hosts.set(name, { busy: 0, queue: [], closed: null });
    return hosts.get(name);
  };
  const enter = (site) => (site.busy < perHost ? void site.busy++ : new Promise((go) => site.queue.push(go)));
  const leave = (site) => {
    const next = site.queue.shift();
    if (next) next();
    else site.busy--;
  };

  async function attempt(url, site, raw) {
    for (let tries = 0; ; tries++) {
      if (site.closed) throw new Unreachable(site.closed);
      let response;
      try {
        response = await fetch(url, { headers: { "user-agent": AGENT, accept: "application/rss+xml, application/atom+xml, application/json, text/html;q=0.8, */*;q=0.5" }, signal: AbortSignal.timeout(timeout), redirect: "follow" });
        if (response.ok) return { [raw ? "bytes" : "text"]: await readBody(response, raw), url: response.url || url };
      } catch (error) {
        if (error instanceof Unreachable) throw error;
        if (tries) throw new Unreachable(error.name === "TimeoutError" ? "took too long" : "did not answer");
        await sleep(500);
        continue;
      }
      const { status } = response;
      await response.body?.cancel().catch(() => {});
      const asked = response.headers.get("retry-after");
      const wait = asked ? (/^\d+$/.test(asked) ? asked * 1000 : Date.parse(asked) - Date.now()) : 1500;
      if (status === 429 && (tries || !(wait <= patience))) {
        site.closed = "asked us to slow down";
        throw new Unreachable(site.closed);
      }
      if ((status === 429 || status >= 500) && !tries) {
        await sleep(Math.min(Math.max(wait || 0, 500), patience));
        continue;
      }
      throw new Unreachable(status === 404 ? "is not there (404)" : status === 401 || status === 403 ? `won't let us in (${status})` : `answered with an error (${status})`);
    }
  }

  return async (url, { bytes = false } = {}) => {
    const site = host(url);
    await enter(site);
    try {
      return await attempt(url, site, bytes);
    } finally {
      leave(site);
    }
  };
}
