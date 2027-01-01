/** Drawn for Barakah on a 24 by 24 grid. Books store the iPhone's icon names, so those are the keys. */
const o = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
const box = (x, y, w, h, r = 2) => `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - w}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - h}a${r} ${r} 0 0 1 ${r} ${-r}`;
const CARD = box(3, 5, 18, 14, 3);
const CAR = `M4 16v-4l2-5a2 2 0 0 1 2-1h8a2 2 0 0 1 2 1l2 5v4M3 12h18M3 16h18v2h-3v-2M6 16v2H3v-2M7 14h.01M17 14h.01`;
const PLANE = "M10 14 3 11l1-1 7 1 5-5c1-1 3-2 4-1s0 3-1 4l-5 5 1 7-1 1-3-7-3 3v2l-1 1-1-3-3-1 1-1h2z";
const PATHS = {
  "creditcard.fill": `${CARD}M3 10h18M7 15h3`,
  "banknote.fill": `${box(2, 6, 20, 12)}${o(12, 12, 2.5)}M6 12h.01M18 12h.01`,
  "building.columns.fill": "M3 9l9-5 9 5zM3 20h18M6 9v8M10 9v8M14 9v8M18 9v8M4 17h16",
  "wallet.pass.fill": "M19 8V6a2 2 0 0 0-2-2H5a2 2 0 0 0 0 4h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6M17 14h.01",
  "chart.line.uptrend.xyaxis": "M4 4v16h16M7 15l4-4 3 3 6-7M16 7h4v4",
  "chart.pie.fill": "M12 3a9 9 0 1 0 9 9h-9zM16 3.5A9 9 0 0 1 20.5 8H16z",
  "chart.bar.fill": "M5 20v-7M12 20V4M19 20v-10M3 20h18",
  percent: `M19 5 5 19${o(7, 7, 2.5)}${o(17, 17, 2.5)}`,
  "house.fill": "M3 11l9-8 9 8M5 9.500V20h14V9.500M10 20v-6h4v6",
  "bolt.fill": "M13 2 4 14h7l-1 8 9-12h-7z",
  "drop.fill": "M12 3s7 7 7 12a7 7 0 0 1-14 0c0-5 7-12 7-12z",
  "flame.fill": "M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-2 1-4 2-5 0 2 1 3 2 3 1-3 0-6 2-9z",
  wifi: "M2 9a15 15 0 0 1 20 0M5 13a10 10 0 0 1 14 0M8.500 16.500a5 5 0 0 1 7 0M12 20h.01",
  iphone: `${box(7, 2, 10, 20)}M11 18h2`,
  "tv.fill": `${box(3, 5, 18, 12)}M8 21h8`,
  "wrench.adjustable.fill": "M14 7a5 5 0 0 1 6-4l-3 3 1 2 2 1 3-3a5 5 0 0 1-7 6l-8 8a2 2 0 0 1-3-3l8-8a5 5 0 0 1 1-2z",
  "hammer.fill": "M14 6l-9 9a2 2 0 0 0 3 3l9-9M12 4c3-2 6-1 8 1l1 3-3 3-6-6z",
  "shippingbox.fill": "M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10M7.500 5l9 4",
  "umbrella.fill": "M12 3a9 9 0 0 1 9 9H3a9 9 0 0 1 9-9zM12 12v7a2 2 0 0 1-4 0",
  "bed.double.fill": "M3 19v-6h18v6M3 17h18M5 13V7a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v6M8 13v-2h8v2",
  "basket.fill": "M3 10h18l-2 10H5zM8 10l3-6M16 10l-3-6M9 14v3M12 14v3M15 14v3",
  "cart.fill": `M2 4h3l3 11h10l3-8H6${o(9, 19, 1.5)}${o(17, 19, 1.5)}`,
  "bag.fill": "M5 8h14l1 13H4zM9 8V6a3 3 0 0 1 6 0v2",
  "fork.knife": "M7 3v18M4 3v5a3 3 0 0 0 6 0V3M17 21v-7h-3c0-6 1-10 3-11z",
  "cup.and.saucer.fill": "M4 8h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM17 9h1a2.500 2.500 0 0 1 0 5h-1M4 21h13M8 3v2M12 3v2",
  "birthday.cake.fill": "M4 20v-7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v7M3 20h18M4 15c2 2 3 2 4 0 1 2 3 2 4 0 1 2 3 2 4 0 1 2 2 2 4 0M8 11V8M12 11V8M16 11V8M8 5h.01M12 5h.01M16 5h.01",
  "carrot.fill": "M14 10c2 3-2 8-10 11C7 13 11 9 14 10zM14 10l2-6M14 10l6-2M14 10l5-5M9 14l2 2",
  "takeoutbag.and.cup.and.straw.fill": "M3 8h9l1 13H2zM5 8V5h5v3M15 11h7l-1 10h-5zM18 11l1-7h2",
  "car.fill": CAR,
  "car.side.fill": `M3 16v-3l3-1 3-5h6l3 5 3 1v3h-2M5 16H3M9 16h6M12 7v5M6 12h12${o(7, 16, 2)}${o(17, 16, 2)}`,
  "fuelpump.fill": "M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M3 21h12M4 10h10M14 13h2a1 1 0 0 1 1 1v3a2 2 0 0 0 4 0V9l-3-3",
  "tram.fill": `${box(5, 5, 14, 13, 3)}M9 2h6M12 2v3M5 12h14M8 15h.01M16 15h.01M8 18l-2 4M16 18l2 4`,
  "bus.fill": `${box(4, 3, 16, 15, 3)}M4 11h16M7 18v3M17 18v3M8 15h.01M16 15h.01`,
  bicycle: `${o(6, 16, 4)}${o(18, 16, 4)}M6 16l4-8h5l3 8M10 8l3 8h-7M9 8h2M15 8l1-3h2`,
  airplane: PLANE,
  parkingsign: `${box(4, 3, 16, 18, 4)}M10 17V7h3a3 3 0 0 1 0 6h-3`,
  "suitcase.fill": `${box(3, 7, 18, 13)}M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M8 7v13M16 7v13`,
  "beach.umbrella.fill": "M4 12a9 9 0 0 1 14-6zM11 9l5 9M3 21c3-3 14-3 18 0",
  "map.fill": "M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15M15 6v15",
  "tshirt.fill": "M8 3l-6 4 2 4 3-1v11h10V10l3 1 2-4-6-4a4 4 0 0 1-8 0z",
  scissors: `${o(6, 6, 3)}${o(6, 18, 3)}M8 8l12 12M8 16 20 4`,
  "cross.case.fill": `${box(3, 7, 18, 13)}M9 7V4h6v3M12 10v7M8.500 13.500h7`,
  "pills.fill": "M4 13l7-7a4 4 0 0 1 6 6l-7 7a4 4 0 0 1-6-6zM8 9l6 6",
  stethoscope: `M5 3H4v6a5 5 0 0 0 10 0V3h-1M9 14v2a5 5 0 0 0 10 0v-3${o(19, 11, 2)}`,
  "figure.run": `${o(15, 4, 2)}M6 11l3-3 5 1-2 5 4 3-1 5M12 14l-2 3-5 1M14 9l2 3h4`,
  "dumbbell.fill": "M7 7v10M4 9v6M17 7v10M20 9v6M7 12h10",
  "figure.and.child.holdinghands": `${o(8, 5, 2)}${o(17, 10, 1.500)}M8 9v6M5 14l1-5h4l3 5 4 0M6 21l2-6 2 6M17 13v4M15.500 21l1.500-4 1.500 4M17 14l3 3`,
  "pawprint.fill": `${o(6, 11, 1.800)}${o(9.500, 6, 1.800)}${o(14.500, 6, 1.800)}${o(18, 11, 1.800)}M12 12c-3 0-5 3-5 5s2 3 5 2c3 1 5 0 5-2s-2-5-5-5z`,
  "leaf.fill": "M5 19C3 9 10 4 20 4c1 10-4 17-13 15M4 21c2-6 6-9 11-11",
  "book.fill": "M12 6C9 4 6 4 3 5v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1zM12 6v14",
  "graduationcap.fill": "M2 9l10-5 10 5-10 5zM6 11v5c3 3 9 3 12 0v-5M22 9v6",
  "briefcase.fill": `${box(3, 7, 18, 13)}M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 12c6 3 12 3 18 0M12 13v2`,
  laptopcomputer: `${box(4, 5, 16, 11)}M2 19h20`,
  "gamecontroller.fill": "M7 7h10a5 5 0 0 1 5 5c0 4-1 6-3 6s-2-3-4-3H9c-2 0-2 3-4 3s-3-2-3-6a5 5 0 0 1 5-5zM8 10v3M6.500 11.500h3M15 11h.01M17.500 12.500h.01",
  "popcorn.fill": "M5 10l2 11h10l2-11zM10 10l1 11M14 10l-1 11M5 10a3 3 0 0 1 2-5 4 4 0 0 1 7-1 3 3 0 0 1 4 2 3 3 0 0 1 1 4",
  "music.note": `${o(7, 18, 3)}${o(18, 16, 3)}M10 18V6l11-2v12`,
  "camera.fill": `${box(2, 7, 20, 13, 3)}M8 7l1-3h6l1 3${o(12, 13, 4)}`,
  "paintpalette.fill": "M12 3a9 9 0 1 0 0 18c2 0 2-2 1-3s0-3 2-3h3a3 3 0 0 0 3-3c0-5-4-9-9-9zM7.500 11h.01M10 7h.01M15 7h.01M17.500 11h.01",
  "play.rectangle.fill": `${box(3, 5, 18, 14, 3)}M10 9l5 3-5 3z`,
  "gift.fill": "M4 11h16v10H4zM3 7h18v4H3zM12 7v14M12 7C8 7 7 3 9 3s3 4 3 4 1-4 3-4 1 4-3 4z",
  "heart.fill": "M12 20C5 15 3 12 3 9a4.500 4.500 0 0 1 9-1.500A4.500 4.500 0 0 1 21 9c0 3-2 6-9 11z",
  "moon.stars.fill": "M20 14A8 8 0 1 1 10 4a7 7 0 0 0 10 10zM17 4v4M15 6h4",
  "hands.sparkles.fill": "M10 21l-5-4-2-6 2-1 3 4V6a1.500 1.500 0 0 1 3 0v6M14 21l5-4 2-6-2-1-3 4V6a1.500 1.500 0 0 0-3 0v6",
  "star.fill": "M12 3l2.700 5.800 6.300.7-4.700 4.300 1.300 6.200L12 17l-5.600 3 1.300-6.200L3 9.500l6.300-.7z",
  "tag.fill": "M3 4v7l9 10 9-9L11 3H4a1 1 0 0 0-1 1zM7.500 7.500h.01",
  "arrow.left.arrow.right": "M4 8h16M16 4l4 4-4 4M20 16H4M8 12l-4 4 4 4",
  "arrow.down.circle.fill": `${o(12, 12, 9)}M12 7v10M8 13l4 4 4-4`,
  "arrow.uturn.backward": "M8 5 3 10l5 5M3 10h11a6 6 0 0 1 0 11h-3",
  snowflake: "M12 2v20M3.300 7l17.400 10M20.700 7 3.300 17M9 3.500l3 3 3-3M9 20.500l3-3 3 3M3.500 11l4-1.500-.700-4M20.500 11l-4-1.500.700-4M3.500 13l4 1.500-.700 4M20.500 13l-4 1.500.700 4",
  "lock.fill": `${box(5, 11, 14, 10)}M8 11V7a4 4 0 0 1 8 0v4`,
  "doc.text.fill": "M6 2h8l5 5v15H6zM14 2v5h5M9 13h7M9 17h7",
  "phone.fill": "M5 3h4l2 5-3 2a12 12 0 0 0 6 6l2-3 5 2v4a2 2 0 0 1-2 2C11 21 3 13 3 5a2 2 0 0 1 2-2z",
  "envelope.fill": `${box(3, 5, 18, 14)}M3 7l9 7 9-7`,
  "person.2.fill": `${o(9, 8, 3.500)}M2 21a7 7 0 0 1 14 0M16 4.500a3.500 3.500 0 0 1 0 7M18 14a7 7 0 0 1 4 7`,
  // The rest are the page's own.
  dots: "M5 12h.01M12 12h.01M19 12h.01", clock: `${o(12, 12, 9)}M12 7v5l4 2`, equal: "M5 9h14M5 15h14", pencil: "M4 20l1-5L16 4l4 4L9 19z", rise: "M6 18 18 6M9 6h9v9", fall: "M6 6l12 12M18 9v9H9",
  doc: "M6 3h8l5 5v13H6zM14 3v5h5M9 13h7M9 17h7", mic: `${box(9, 3, 6, 11, 3)}M5 11a7 7 0 0 0 14 0M12 18v3M9 21h6`,
  list: `${box(3, 4, 18, 16, 3)}M7 9h10M7 15h10`,
  "person.badge.key": `${o(9, 7, 4)}M2 21a7 7 0 0 1 11-5.700${o(18, 13, 3)}M18 16v6M18 19.500h2.500`,
  person: `${o(12, 8, 4)}M4 21a8 8 0 0 1 16 0`, key: `${o(7.500, 15.500, 4.500)}M11 12l9-9M16 7l3 3`, bell: "M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4",
  chat: "M4 4h16v12h-9l-5 4v-4H4zM8 9h8M8 12h5", shield: "M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6zM9 12l2 2 4-4", pulse: "M3 12h4l3-8 4 16 3-8h4",
  arrowUp: "M12 20V4M5 11l7-7 7 7", arrowDown: "M12 4v16M5 13l7 7 7-7",
  plus: "M12 5v14M5 12h14", minus: "M5 12h14", close: "M6 6l12 12M18 6 6 18", check: "M4 12l5 5L20 6",
  left: "M15 5l-7 7 7 7", right: "M9 5l7 7-7 7", down: "M5 9l7 7 7-7", up: "M5 15l7-7 7 7",
  search: `${o(11, 11, 7)}M16 16l5 5`, gear: `${o(12, 12, 3)}M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2`,
  repeat: "M4 11V9a3 3 0 0 1 3-3h13M17 3l3 3-3 3M20 13v2a3 3 0 0 1-3 3H4M7 21l-3-3 3-3", grid: `${box(3, 3, 7, 7)}${box(14, 3, 7, 7)}${box(3, 14, 7, 7)}${box(14, 14, 7, 7)}`,
  import: "M12 3v12M7 10l5 5 5-5M4 17v4h16v-4", export: "M12 15V3M7 8l5-5 5 5M4 17v4h16v-4", send: "M21 3 10 14M21 3l-7 18-4-7-7-4z",
  photo: `${box(3, 5, 18, 14, 3)}${o(8.5, 10, 1.5)}M4 18l5-4 3 2 4-4 5 4`, photos: `${box(2, 7, 16, 13, 3)}${o(7, 12, 1.5)}M3 19l4-3 3 1 3-3 4 3M7 3h12a3 3 0 0 1 3 3v10`, table: `${box(3, 4, 18, 16, 3)}M3 10h18M3 15h18M10 4v16`,
  sparkles: "M10 4l2 6 6 2-6 2-2 6-2-6-6-2 6-2zM19 3v4M17 5h4", calendar: `${box(3, 5, 18, 16, 3)}M3 10h18M8 3v4M16 3v4`, alert: "M12 8v5M12 16.500h.01M12 3 2 20h20z",
};

/** The icons people can choose, in the iPhone's order. */
export const ICONS = Object.keys(PATHS).slice(0, Object.keys(PATHS).indexOf("person.2.fill"));
export const icon = (name) => `<svg class="d-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${PATHS[name] || PATHS["tag.fill"]}"/></svg>`;
export const iconPath = (name) => PATHS[name] || PATHS["tag.fill"];
export const iconName = (name) => (ICONS.includes(name) ? name.replace(/\.fill\b/g, "").replaceAll(".", " ") : name);

export const COLORS = {
  "#3D7A9A": "Sea blue", "#4F8FBF": "Sky blue", "#2FB79A": "Mint", "#5F9A46": "Leaf green", "#DDA033": "Gold", "#C27A2C": "Amber",
  "#E0664C": "Coral", "#C75F93": "Rose", "#8C6BB8": "Violet", "#5B63A8": "Indigo", "#6B7FA8": "Slate blue", "#8A6A4F": "Brown",
};
/** Dark enough for white words on top. */
export const PAGE_COLORS = {
  "#145C5F": "Teal", "#2C5C78": "Harbour blue", "#3B4A8A": "Navy", "#6B3F7A": "Plum", "#8F3A56": "Berry", "#9A3F22": "Rust",
  "#8A5A12": "Bronze", "#2F6B3F": "Forest green", "#2B3A4A": "Slate", "#1E6E8C": "Lagoon", "#5A4FA3": "Iris", "#7A2E4A": "Wine",
};

/** Greys saved before every badge had a colour are drawn in slate blue instead. */
// Only a plain hex colour reaches the page, and the old greys come out in colour.
export const colourful = (hex) => {
  const value = String(hex || "");
  if (!/^#[0-9a-f]{3,8}$/i.test(value) || ["#7A868C", "#5B6B6C", "#8A959B", "#8A949A", "#808080"].includes(value.toUpperCase())) return "#6B7FA8";
  // Dark enough for a white symbol on top (3:1 or more).
  return { "#DDA033": "#A97418", "#2FB79A": "#1F8F78" }[value.toUpperCase()] || value;
};
