/** The five icons in the menu, drawn on a 32 by 32 grid, as in the iPhone app's Barakah/TabJewels.swift. pages.css moves them. */
const HOUSE = "M14 4.3a3.2 3.2 0 0 1 4 0L27.4 12a3.4 3.4 0 0 1 1.2 2.6V24a4 4 0 0 1-4 4H7.4a4 4 0 0 1-4-4v-9.4A3.4 3.4 0 0 1 4.6 12Z";
const HEART = "M16 24.4C12 21.6 10.4 19.7 10.4 17.5A2.9 2.9 0 0 1 16 16.3A2.9 2.9 0 0 1 21.6 17.5C21.6 19.7 20 21.6 16 24.4Z";
const MOON = "M18.2 3.8A12.4 12.4 0 1 0 28.3 20.2 10.3 10.3 0 1 1 18.2 3.8Z";
const STAR = "M22.8 7.7l1.3 3 3.2.3-2.4 2.1.7 3.2-2.8-1.7-2.8 1.7.7-3.2L18.3 11l3.2-.3Z";
const bar = (x, y, height) => `<rect class="j-bar" x="${x}" y="${y}" width="6.6" height="${height}" rx="2.8" fill="url(#j-Daily)"/>`;
const circle = (more) => `<circle cx="16" cy="16" r="11" fill="none" stroke-width="5.5" ${more}/>`;

/** Each page's light and deep colour, then its shapes. */
const JEWELS = {
  Daily: ["#FFB25E", "#F0683C", bar(3.5, 15, 13) + bar(12.7, 4, 24) + bar(21.9, 10, 18)],
  Budget: ["#63DDB6", "#14A085", circle('stroke="#14A085" stroke-opacity=".22"') + circle('class="j-ring" stroke="url(#j-Budget)" stroke-linecap="round" pathLength="100" stroke-dasharray="68 100" transform="rotate(-90 16 16)"')],
  Wallets: ["#74C2FF", "#2F7FE0", '<rect class="j-card" x="7" y="4" width="18" height="13" rx="3" fill="#74C2FF"/><rect x="3" y="9.5" width="26" height="18.5" rx="5" fill="url(#j-Wallets)"/><rect x="19.5" y="15.3" width="9.5" height="7" rx="3.5" fill="#fff"/><circle cx="23.3" cy="18.8" r="1.4" fill="#2F7FE0"/>'],
  Family: ["#FF97BE", "#D9468B", `<path d="${HOUSE}" fill="url(#j-Family)"/><path class="j-heart" d="${HEART}" fill="#fff"/>`],
  Zakat: ["#A79BFF", "#6250D6", `<path class="j-moon" d="${MOON}" fill="url(#j-Zakat)"/><path class="j-star" d="${STAR}" fill="#F7B82E"/>`],
};

/** Each name stands once on a page, in the menu: the colours are found by it. Nothing for a page without one. */
export const jewel = (name) => {
  if (!JEWELS[name]) return "";
  const [light, deep, shapes] = JEWELS[name];
  return `<svg class="b-jewel" viewBox="0 0 32 32" aria-hidden="true" focusable="false"><linearGradient id="j-${name}" x2=".7" y2="1"><stop stop-color="${light}"/><stop offset="1" stop-color="${deep}"/></linearGradient>${shapes}</svg>`;
};
/** Once, for the page someone just chose. */
export const playJewel = () => document.querySelector(".tabs .active > .b-jewel")?.classList.add("is-chosen");
