// Everything the page says, in each language. To add one, copy a block.
export const LABELS = {
  en: { enough: "That's enough.", after: "You have the news. The rest can wait until tomorrow.", picked: "{n} stories, picked from {m}.", quiet: "A quiet day. Nothing here was worth your time.", asked: "You asked for {x}", outlets: "{n} places have it", points: "{n} points on {x}", talk: "Discussion", also: "Also in", left: "{n} left", done: "All read", earlier: "Earlier days", failed: "Could not read today", why: "Why it matters" },
  hi: { enough: "बस, इतना काफ़ी है।", after: "ख़बरें आपको मिल गईं। बाक़ी कल देखेंगे।", picked: "{m} में से चुनी गईं {n} ख़बरें।", quiet: "आज शांत दिन है। आपके समय लायक कुछ नहीं मिला।", asked: "आपने माँगा था: {x}", outlets: "{n} जगह छपी", points: "{x} पर {n} पॉइंट", talk: "चर्चा", also: "यहाँ भी", left: "{n} बाक़ी", done: "सब पढ़ लिया", earlier: "पिछले दिन", failed: "आज यहाँ से नहीं पढ़ पाए", why: "क्यों ज़रूरी है" },
  pa: { enough: "ਬੱਸ, ਇੰਨਾ ਕਾਫ਼ੀ ਹੈ।", after: "ਖ਼ਬਰਾਂ ਤੁਹਾਨੂੰ ਮਿਲ ਗਈਆਂ। ਬਾਕੀ ਕੱਲ੍ਹ ਦੇਖਾਂਗੇ।", picked: "{m} ਵਿੱਚੋਂ ਚੁਣੀਆਂ {n} ਖ਼ਬਰਾਂ।", quiet: "ਅੱਜ ਸ਼ਾਂਤ ਦਿਨ ਹੈ। ਤੁਹਾਡੇ ਸਮੇਂ ਜੋਗਾ ਕੁਝ ਨਹੀਂ ਮਿਲਿਆ।", asked: "ਤੁਸੀਂ ਮੰਗਿਆ ਸੀ: {x}", outlets: "{n} ਥਾਂ ਛਪੀ", points: "{x} ਉੱਤੇ {n} ਪੁਆਇੰਟ", talk: "ਚਰਚਾ", also: "ਇੱਥੇ ਵੀ", left: "{n} ਬਾਕੀ", done: "ਸਭ ਪੜ੍ਹ ਲਿਆ", earlier: "ਪਿਛਲੇ ਦਿਨ", failed: "ਅੱਜ ਇੱਥੋਂ ਨਹੀਂ ਪੜ੍ਹ ਸਕੇ", why: "ਕਿਉਂ ਜ਼ਰੂਰੀ ਹੈ" },
  ur: { enough: "بس، اتنا کافی ہے۔", after: "خبریں آپ کو مل گئیں۔ باقی کل دیکھیں گے۔", picked: "{m} میں سے چنی گئی {n} خبریں۔", quiet: "آج پرسکون دن ہے۔ آپ کے وقت کے لائق کچھ نہیں ملا۔", asked: "آپ نے مانگا تھا: {x}", outlets: "{n} جگہ چھپی", points: "{x} پر {n} پوائنٹس", talk: "گفتگو", also: "یہاں بھی", left: "{n} باقی", done: "سب پڑھ لیا", earlier: "پچھلے دن", failed: "آج یہاں سے نہیں پڑھ سکے", why: "کیوں اہم ہے" },
  es: { enough: "Ya es suficiente.", after: "Ya tienes las noticias. El resto puede esperar a mañana.", picked: "{n} noticias, elegidas entre {m}.", quiet: "Un día tranquilo. Nada merecía tu tiempo.", asked: "Pediste {x}", outlets: "Está en {n} medios", points: "{n} puntos en {x}", talk: "Debate", also: "También en", left: "Quedan {n}", done: "Todo leído", earlier: "Días anteriores", failed: "Hoy no se pudo leer", why: "Por qué importa" },
  zh: { enough: "够了。", after: "今天的新闻你都看过了，其余的明天再说。", picked: "从 {m} 条中选出 {n} 条。", quiet: "今天很平静，没有值得你花时间的新闻。", asked: "你关注的：{x}", outlets: "{n} 家媒体报道", points: "{x} 上 {n} 分", talk: "讨论", also: "另见", left: "还剩 {n} 条", done: "全部读完", earlier: "往日", failed: "今天未能读取", why: "为什么重要" },
  ko: { enough: "이만하면 충분해요.", after: "오늘 소식은 다 보셨어요. 나머지는 내일 봐도 돼요.", picked: "{m}개 중에서 고른 {n}개의 소식.", quiet: "조용한 하루예요. 시간을 들일 만한 소식이 없었어요.", asked: "관심사: {x}", outlets: "{n}곳에서 보도", points: "{x}에서 {n}점", talk: "토론", also: "다른 곳", left: "{n}개 남음", done: "모두 읽음", earlier: "지난 날들", failed: "오늘 읽지 못한 곳", why: "왜 중요한가" },
};

export const RTL = new Set(["ur", "ar", "fa", "he"]);
export const labels = (language) => LABELS[language.toLowerCase().split("-")[0]] ?? LABELS.en;
export const fill = (text, values) => text.replace(/\{(\w)\}/g, (whole, name) => values[name] ?? whole);

/** The reasons a story was picked, as short sentences. */
export function reasons(story, language) {
  const say = labels(language);
  const number = (n) => n.toLocaleString(language);
  const out = [];
  if (story.topic) out.push(fill(say.asked, { x: story.topic }));
  if (story.outlets.length > 1) out.push(fill(say.outlets, { n: number(story.outlets.length) }));
  if (story.points >= 10) out.push(fill(say.points, { n: number(story.points), x: story.pointsFrom.replace(/ on Mastodon$/, "") }));
  return out;
}
