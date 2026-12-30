// Reads news.txt: one plain file that says what you care about.

export const DEFAULTS = { stories: 10, hours: 24, language: "en", timezone: "UTC", title: "Enough News", footer: "", world: false, issue: false };

const HEADINGS = {
  "i care about": "topics", topics: "topics", interests: "topics",
  "never show": "never", never: "never", "not interested": "never",
  "read from": "sources", sources: "sources",
  settings: "settings",
};

export function readConfig(text) {
  const config = { topics: [], never: [], sources: [], ...DEFAULTS };
  const problems = [];
  let section = null;
  text.replace(/^\uFEFF/, "").split(/\r?\n/).forEach((raw, i) => {
    const line = raw.replace(/(^|\s)#(?=\s|$).*$/, "").trim();
    if (!line) return;
    const heading = line.endsWith(":") && HEADINGS[line.slice(0, -1).trim().toLowerCase()];
    if (heading) {
      section = heading;
      return;
    }
    const where = `line ${i + 1}: "${line.slice(0, 60)}"`;
    if (!section) return problems.push(`${where} comes before any heading. Start with "I care about:".`);
    const value = line.replace(/^[-*•]\s+/, "");
    if (section !== "settings") return config[section].push(value);

    const [, name, rest] = value.match(/^(\w+)[\s:=]+(.+)$/) ?? [];
    const key = name?.toLowerCase();
    if (!(key in DEFAULTS)) return problems.push(`${where} is not a setting. They are: ${Object.keys(DEFAULTS).join(", ")}.`);
    if (typeof DEFAULTS[key] === "number") {
      const number = Number(rest);
      const most = key === "stories" ? 50 : 24 * 14;
      if (!Number.isInteger(number) || number < 1 || number > most) return problems.push(`${where} should be a whole number from 1 to ${most}.`);
      config[key] = number;
    } else if (typeof DEFAULTS[key] === "boolean") {
      config[key] = /^(yes|on|true|1)$/i.test(rest);
    } else {
      config[key] = rest.trim();
    }
  });
  try {
    new Intl.DateTimeFormat("en", { timeZone: config.timezone });
  } catch {
    problems.push(`I don't know the timezone "${config.timezone}". It should look like Asia/Kolkata.`);
    config.timezone = "UTC";
  }
  try {
    Intl.getCanonicalLocales(config.language);
  } catch {
    problems.push(`I don't know the language "${config.language}". It should be a short code such as en, hi or es.`);
    config.language = "en";
  }
  if (!config.sources.length) problems.push('There is nothing under "Read from:". Add a feed address, or a line such as country: India.');
  return { config, problems };
}
