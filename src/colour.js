// Any colour a person names, made readable (docs/adr/0006): the colour is never refused, the text colours follow it.
const rgb = (hex) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
const luminance = (hex) => rgb(hex)
  .map((v) => v / 255)
  .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
export const contrast = (a, b) => {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
};
const mix = (a, b, share) => {
  const to = rgb(b);
  return `#${rgb(a).map((v, i) => Math.round(v + (to[i] - v) * share).toString(16).padStart(2, '0')).join('')}`;
};

// "#abc" or "#aabbcc" as "#aabbcc", anything else as ''.
export const hexColour = (v) => {
  const k = String(v || '').toLowerCase().trim();
  if (/^#[0-9a-f]{3}$/.test(k)) return `#${[...k.slice(1)].map((c) => c + c).join('')}`;
  return /^#[0-9a-f]{6}$/.test(k) ? k : '';
};

// The colour, moved toward white or black only as far as text on that background needs.
export const readableOn = (hex, bg) => {
  const toward = contrast('#ffffff', bg) > contrast('#000000', bg) ? '#ffffff' : '#000000';
  for (let share = 0; share < 1; share += 0.05) {
    const colour = mix(hex, toward, share);
    if (contrast(colour, bg) >= 4.5) return colour;
  }
  return toward;
};

// The same five values as a named accent in sites.js.
export const coloursFrom = (hex) => {
  const dark = mix('#0a0a0a', hex, 0.04);
  const onAccent = contrast('#ffffff', hex) > contrast('#000000', hex) ? '#ffffff' : '#000000';
  return [hex, readableOn(hex, dark), readableOn(hex, '#EEECE5'), onAccent, dark];
};
