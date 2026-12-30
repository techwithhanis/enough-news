// Turns text into words that can be compared, in any language.

const COMMON = new Set("a an the and or but if then than of to in on at by for from with without into over under after before about as is are was were be been being it its this that these those he she they we you i his her their our your my not no yes do does did done has have had can could will would should may might must just also more most very new now how what why when who where which while all any some one two first last says said say get gets got make makes made use uses using used up out off via per vs s t re ll ve d m amp show hn ask tell video watch live".split(" "));
const segment = new Intl.Segmenter(undefined, { granularity: "word" });

/** Lower case with accents removed, so İzmir, izmir and Izmir are one word and İstanbul is another. */
export const fold = (text) => text.normalize("NFKD").replace(/\p{Script=Latin}\p{M}+/gu, (m) => m[0]).toLowerCase().replace(/ı/g, "i").replace(/[’']s\b/g, "");

const stem = (word) => {
  if (word.length < 5 || !/^[a-z]+$/.test(word)) return word.length === 4 && /^[a-z]{3}s$/.test(word) && !/(ss|us|is|os)$/.test(word) ? word.slice(0, -1) : word;
  return word
    .replace(/(?:ss|us|is)$/, (end) => end + "\0")
    .replace(/ies$/, "y")
    .replace(/(x|ch|sh|ss)es$/, "$1")
    .replace(/s$/, "")
    .replace("\0", "")
    .replace(/(?:ing|ed)$/, (end, at, all) => (at >= 4 ? "" : end));
};

export function words(text) {
  const found = [];
  for (const part of segment.segment(fold(text))) if (part.isWordLike) for (const word of part.segment.split(/[._:]+/)) if (word) found.push(stem(word));
  return found;
}

export const meaningful = (list) => list.filter((word) => !COMMON.has(word) && (word.length > 1 || /[^a-z]/.test(word)));

/** Is `phrase` in `list`, word for word and in order? */
export function contains(list, phrase) {
  if (!phrase.length) return false;
  for (let i = list.indexOf(phrase[0]); i >= 0; i = list.indexOf(phrase[0], i + 1)) {
    if (phrase.every((word, j) => list[i + j] === word)) return true;
  }
  return false;
}
