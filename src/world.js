// News from every country. The GDELT Project reads news sites all over the
// world and publishes what it read every fifteen minutes, as one file. A dozen
// or two of those files hold a day of the whole world, so this never has to ask
// anyone about 200 countries one by one.
import { inflateRawSync } from "node:zlib";
import { decode, plain } from "./feeds.js";
import { fold } from "./words.js";
import { group } from "./pick.js";

const HOME = "https://data.gdeltproject.org/gdeltv2/";
const FILES = 24;
const EVERY = 3_600_000;

// GDELT's two letters, then everyone else's.
const CODES = {
  africa: "AG DZ,AO AO,BN BJ,BC BW,UV BF,BY BI,CM CM,CV CV,CT CF,CD TD,CN KM,CF CG,CG CD,IV CI,DJ DJ,EG EG,EK GQ,ER ER,WZ SZ,ET ET,GB GA,GA GM,GH GH,GV GN,PU GW,KE KE,LT LS,LI LR,LY LY,MA MG,MI MW,ML ML,MR MR,MP MU,MO MA,MZ MZ,WA NA,NG NE,NI NG,RW RW,TP ST,SG SN,SE SC,SL SL,SO SO,SF ZA,OD SS,SU SD,TZ TZ,TO TG,TS TN,UG UG,WI EH,ZA ZM,ZI ZW",
  americas: "AV AI,AC AG,AR AR,AA AW,BF BS,BB BB,BH BZ,BD BM,BL BO,BR BR,VI VG,CA CA,CJ KY,CI CL,CO CO,CS CR,CU CU,UC CW,DO DM,DR DO,EC EC,ES SV,FK FK,FG GF,GL GL,GJ GD,GP GP,GT GT,GY GY,HA HT,HO HN,JM JM,MB MQ,MX MX,MH MS,NU NI,PM PA,PA PY,PE PE,RQ PR,SC KN,ST LC,VC VC,NS SR,TD TT,TK TC,US US,UY UY,VE VE,VQ VI",
  asia: "AF AF,AM AM,AJ AZ,BA BH,BG BD,BT BT,BX BN,CB KH,CH CN,CY CY,GG GE,HK HK,IN IN,ID ID,IR IR,IZ IQ,IS IL,JA JP,JO JO,KZ KZ,KU KW,KG KG,LA LA,LE LB,MC MO,MY MY,MV MV,MG MN,BM MM,NP NP,KN KP,MU OM,PK PK,GZ PS,WE PS,RP PH,QA QA,SA SA,SN SG,KS KR,CE LK,SY SY,TW TW,TI TJ,TH TH,TT TL,TU TR,TX TM,AE AE,UZ UZ,VM VN,YM YE",
  europe: "AL AL,AN AD,AU AT,BO BY,BE BE,BK BA,BU BG,HR HR,EZ CZ,DA DK,EN EE,FO FO,FI FI,FR FR,GM DE,GI GI,GR GR,GK GG,HU HU,IC IS,EI IE,IM IM,IT IT,JE JE,KV XK,LG LV,LS LI,LH LT,LU LU,MT MT,MD MD,MN MC,MJ ME,NL NL,MK MK,NO NO,PL PL,PO PT,RO RO,RS RU,SM SM,RI RS,RB RS,LO SK,SI SI,SP ES,SW SE,SZ CH,UP UA,UK GB,VT VA",
  oceania: "AQ AS,AS AU,CW CK,FJ FJ,FP PF,GQ GU,KR KI,RM MH,FM FM,NR NR,NC NC,NZ NZ,PS PW,PP PG,WS WS,BP SB,TN TO,TV TV,NH VU",
};
const FROM_GDELT = new Map();
/** Every country and territory we follow: its code and its part of the world. */
export const COUNTRIES = new Map();
for (const [region, list] of Object.entries(CODES)) {
  for (const pair of list.split(",")) {
    const [theirs, code] = pair.split(" ");
    FROM_GDELT.set(theirs, code);
    COUNTRIES.set(code, region);
  }
}

export const countryName = (code, language = "en") => new Intl.DisplayNames([language, "en"], { type: "region" }).of(code).replace(/ SAR China$/, "");
export const flag = (code) => String.fromCodePoint(...[...code].map((letter) => 0x1f1a5 + letter.charCodeAt(0)));

const ALIASES = { usa: "US", america: "US", uk: "GB", britain: "GB", england: "GB", uae: "AE", korea: "KR", burma: "MM", turkey: "TR", "ivory coast": "CI", holland: "NL", palestine: "PS", congo: "CD", "dr congo": "CD", "czech republic": "CZ", macedonia: "MK", swaziland: "SZ", "east timor": "TL", vatican: "VA", bosnia: "BA", trinidad: "TT", bharat: "IN", hindustan: "IN" };

/** "India", "भारत", "IN" and "in" are all the same place. */
export function findCountry(text, language = "en") {
  const asked = fold(text.trim());
  if (ALIASES[asked]) return ALIASES[asked];
  if (/^[a-z]{2}$/.test(asked) && COUNTRIES.has(asked.toUpperCase())) return asked.toUpperCase();
  for (const spoken of new Set([language, "en"])) for (const code of COUNTRIES.keys()) if (fold(countryName(code, spoken)) === asked) return code;
  return null;
}

/** The first file inside a zip. */
export function unzip(zip) {
  const end = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
  if (end < 0) throw new Error("sent a damaged file");
  const entry = zip.readUInt32LE(end + 16);
  const start = zip.readUInt32LE(entry + 42);
  const from = start + 30 + zip.readUInt16LE(start + 26) + zip.readUInt16LE(start + 28);
  const data = zip.subarray(from, from + zip.readUInt32LE(entry + 20));
  return zip.readUInt16LE(entry + 10) === 0 ? data : inflateRawSync(data, { maxOutputLength: 150_000_000 });
}

const JUNK = /\b(horoscopes?|zodiac|crossword|wordle|sudoku|lottery|lotto|powerball|jackpot|promo codes?|coupons?|obituar(?:y|ies)|death notices?|casinos?|betting|odds|prediction|best bets|stocks? to|share price|price target|shares (?:sold|bought|acquired)|nasdaq|nyse|market size|market report|cagr|webcast|photos?|gallery|live updates|weather forecast|tv listings|press releases?|reinvested distributions)\b|^\W*$|^M\d\.\d earthquake/i;
// Fit to print only when a country has nothing better today.
const SOFT = /^(how to|why you|best|top \d+|\d+ (?:best|things|ways|reasons)|introducing|meet|discover|watch|my turn|opinion)\b|\b(luxury|resorts?|hotels?|spa|getaway|vacation|celebrity|newlyweds?|album|film|movie|puppy|dog|weight loss|world cup|premier league|league|innings|wickets?|t20|coach|striker|playoffs?|boyfriend|girlfriend|christmas|goes viral|netflix)\b/i;
const SALES = /\b(unveils|launches|appoints|partnership|web3|crypto|tokeni[sz]ation|startup|rebrands|chief \w+ officer)\b/i;
// Names of people, too. An article has to name a town there before we believe it is about the country.
const DOUBTFUL = new Set(["TD", "JO", "GE", "GG", "JE", "GN", "NE", "ML", "KY", "MO", "CU", "DM", "LC", "GP"]);

/** Takes the paper's own name off a headline: "Storm hits coast | The Daily Star". */
function headline(text, site) {
  const name = site.replace(/^www\./, "").split(".")[0].replace(/[^a-z0-9]/gi, "").toLowerCase();
  const parts = text.split(/\s+(?:[|–—»•-]|::|&#124;)\s+/);
  const own = (part) => {
    const word = part.replace(/^the\s+/i, "").replace(/[^a-z0-9]/gi, "").toLowerCase();
    return word.length > 1 && (name.includes(word) || word.includes(name) || /^(news|home|world|local|breaking news|business|sports?|politics|opinion|national|international)$/i.test(part.trim()));
  };
  while (parts.length > 1 && (own(parts.at(-1)) || parts.at(-1).split(" ").length <= 3)) parts.pop();
  while (parts.length > 1 && own(parts[0])) parts.shift();
  return parts.join(" - ").trim();
}

/** Turns one GDELT file into stories, each with the country it is about. */
export function readWorld(text, date) {
  const items = [];
  for (const row of text.split("\n")) {
    const cells = row.split("\t");
    if (cells.length < 27 || cells[2] !== "1" || !/^https?:\/\//.test(cells[4])) continue;
    const raw = cells[26].match(/<PAGE_TITLE>([\s\S]*?)<\/PAGE_TITLE>/)?.[1];
    if (!raw) continue;
    const title = headline(plain(decode(raw)), cells[3]);
    const length = title.split(" ").length;
    if (length < 5 || length > 28 || JUNK.test(title) || (title === title.toUpperCase() && /[A-Z]/.test(title) && length < 6)) continue;

    const folded = ` ${fold(title).replace(/[^\p{L}\p{N}]+/gu, " ")} `;
    const places = new Map();
    let total = 0;
    for (const found of cells[10].split(";")) {
      const [type, name, theirs] = found.split("#");
      const code = FROM_GDELT.get(theirs);
      if (!code) continue;
      total++;
      const place = places.get(code) ?? { count: 0, titled: false, town: false };
      place.count++;
      if (type === "4" || type === "3") place.town = true;
      const short = fold(name.split(",")[0]).replace(/[^\p{L}\p{N}]+/gu, " ").trim();
      if (short.length > 2 && folded.includes(` ${short} `)) place.titled = true;
      places.set(code, place);
    }
    let about = null;
    for (const [code, place] of places) {
      const share = place.count / total;
      if (DOUBTFUL.has(code) && !(place.town && place.count >= 3)) continue;
      if (!(place.titled ? share >= 0.25 : share >= 0.6 && place.count >= 3)) continue;
      const sure = share + (place.titled ? 1 : 0);
      if (!about || sure > about.sure) about = { code, sure };
    }
    if (about) items.push({ title, url: cells[4], source: cells[3].replace(/^www\./, ""), date, text: "", points: null, comments: null, discussion: null, country: about.code, sure: about.sure });
  }
  return items;
}

/** A day of news from the whole world. `get` fetches; missing files are skipped. */
export async function loadWorld(get, now = Date.now()) {
  const quarter = 15 * 60_000;
  const newest = Math.floor((now - 20 * 60_000) / quarter) * quarter;
  const lists = await Promise.all(
    [...Array(FILES).keys()].map(async (i) => {
      const time = newest - i * EVERY;
      const stamp = new Date(time).toISOString().replace(/\D/g, "").slice(0, 14);
      try {
        const { bytes } = await get(`${HOME}${stamp}.gkg.csv.zip`, { bytes: true });
        return readWorld(unzip(bytes).toString("utf8"), time);
      } catch {
        return [];
      }
    }),
  );
  const items = lists.flat();
  if (!items.length) throw new Error("GDELT, where world news comes from, did not answer");
  return items;
}

/** The biggest story in each country: the one most papers carry. */
export function tour(items) {
  const byCountry = new Map();
  for (const item of items) byCountry.set(item.country, [...(byCountry.get(item.country) ?? []), item]);
  const found = [];
  for (const [code, list] of byCountry) {
    let best = null;
    for (const story of group(list)) {
      const outlets = new Set(story.reports.map((r) => r.source)).size;
      const lead = story.reports.reduce((a, b) => (b.sure > a.sure ? b : a));
      const score = 2 * Math.log2(outlets) + lead.sure - (SOFT.test(lead.title) ? 6 : SALES.test(lead.title) ? 3 : 0);
      if (!best || score > best.score) best = { score, outlets, lead };
    }
    found.push({ code, region: COUNTRIES.get(code), title: best.lead.title, url: best.lead.url, source: best.lead.source, outlets: best.outlets, date: best.lead.date });
  }
  return found;
}

/** Small countries are not in the news every day. Until they are again, keep their last story, for a week. */
export function remember(today, before = [], now = Date.now()) {
  const have = new Set(today.map((c) => c.code));
  return [...today, ...before.filter((c) => !have.has(c.code) && COUNTRIES.has(c.code) && now - c.date < 7 * 86_400_000)];
}
