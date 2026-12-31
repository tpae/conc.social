// What a diver can wear. A look is a list of positions in these lists: [suit, trim, helmet, hat, eyes, pattern]. Only ever add to the ends.
export const DYES = [['Canvas', 0xe6d3a8], ['Tomato', 0xf4503e], ['Tangerine', 0xff932b], ['Sunshine', 0xffd02e], ['Lime', 0x9bd63a], ['Kelp', 0x2c9a5a], ['Lagoon', 0x1fc0ae], ['Sky', 0x4fb4ff], ['Cobalt', 0x2f5fe6], ['Grape', 0x8c55e8], ['Bubblegum', 0xff78c0], ['Ink', 0x323b49]];
export const METALS = [['Brass', 0xcf9d45], ['Copper', 0xcf6a3e], ['Silver', 0xbcc7d0], ['Rose gold', 0xec97a4], ['Mint', 0x7fd8b4], ['Gunmetal', 0x55606e]];
export const HATS = ['Bare dome', 'Fin', 'Propeller', 'Mohawk', 'Bobbles', 'Crown', 'Duck', 'Horns', 'Party hat', 'Snorkel'], EYES = ['Round', 'Happy', 'Sleepy', 'Fierce', 'Stars', 'Hearts', 'Cyclops'], CUTS = ['Plain', 'Striped', 'Two-tone', 'Spotted'];
const SIZES = [DYES.length, DYES.length, METALS.length, HATS.length, EYES.length, CUTS.length];
export const readLook = a => SIZES.map((n, i) => Number.isInteger(a?.[i]) && a[i] >= 0 && a[i] < n ? a[i] : 0);
export function anyLook() { const r = SIZES.map(n => Math.random() * n | 0); while (r[1] === r[0]) r[1] = Math.random() * DYES.length | 0; if (!r[3]) r[3] = 1 + (Math.random() * (HATS.length - 1) | 0); return r; }
export const css = c => '#' + c.toString(16).padStart(6, '0');
// The trim colour, lightened until it reads as text.
export const tagColor = look => { const c = DYES[look[1]][1], up = x => Math.round(x + (255 - x) * .55); return `rgb(${up(c >> 16)} ${up(c >> 8 & 255)} ${up(c & 255)})`; };
