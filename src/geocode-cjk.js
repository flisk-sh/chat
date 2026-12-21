// Open-Meteo matches a Japanese or Chinese name only under some language hints, and some cities only with their suffix
// (measured 2026-12-21: 東京 under zh only, 大阪 under none, 大阪市 under ja and zh). So ask every form at once (#686).
export const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;

// `get(query string)` answers the geocoder's JSON, or null. Resolves to the places found, biggest first, or null when the
// geocoder answered nothing at all.
export async function cjkPlaces(name, get) {
  const names = /[市都府県縣區区]$/u.test(name) ? [name] : [name, `${name}市`];
  const answers = await Promise.all(names.flatMap((n) => ['ja', 'zh'].map((lang) => get(`name=${encodeURIComponent(n)}&count=10&language=${lang}`))));
  if (answers.every((a) => !a)) return null;
  // The region name comes back in the hint's language (东京都 for 東京), so it is left out.
  return answers.flatMap((a) => a?.results || []).filter((r) => r.latitude != null).sort((a, b) => (b.population || 0) - (a.population || 0))
    .map(({ admin1, ...place }) => place);
}
