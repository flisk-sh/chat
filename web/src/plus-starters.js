// The sentences the + menu chips put in the composer. Each one ends where the person types the last word, and the finished
// sentence is understood as is: Website by the build router (asksToBuild), Search by parseSearchCommand and Maps by
// parseMapsCommand, Weather by parseWeatherCommand (test/menu-starters.test.js). Maps starts "Find place " because "Directions from here to " sent the
// word "here" to the map service as a place name, and a route needs two places, so one more word could not finish it.
export const STARTERS = {
  website: 'Make me a website about ',
  search: 'Search the web for ',
  maps: 'Find place ',
  weather: "What's the weather in ",
};

// The sentences of the counters above the chips.
export const COUNTER_ASKS = {image: 'Draw a picture of ', video: 'Make a short video about '};

// The unfinished sentences of the home page (web/src/home/data.js).
export const HOME_ASKS = {app: 'Build me a small app for ', shop: 'Build me a small shop for ', house: 'Draw a one-storey house with '};

// What the box holds after a chip is pressed: the starter, then the words the person had already typed. Another chip changes the
// starter and keeps the words.
export const withStarter = (starter, typed = '') => {
  const words = typed.trimStart();
  const had = [...Object.values(STARTERS), ...Object.values(COUNTER_ASKS), ...Object.values(HOME_ASKS)].find((s) => (words + ' ').startsWith(s));
  return starter + (had ? words.slice(had.length) : words);
};
