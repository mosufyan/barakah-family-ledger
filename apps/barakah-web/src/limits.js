/**
 * What one household and one person can keep. The server holds to these numbers, and every place that tells
 * people about them reads them from here, so the words and the rules cannot differ.
 */
export const LIMITS = {
  /** People in one household, with open invites. */
  people: 100,
  /** Countries one household's Family can have. */
  countries: 12,
  /** In one person's Daily. */
  transactions: 20_000,
  wallets: 200,
  categories: 500,
  repeats: 300,
  /** Receipt photos and PDFs. */
  receiptsEach: 5,
  receiptsPerson: 300,
  receiptsHousehold: 3_000,
  receiptBytes: 1_400_000,
  /** Lines in one of Family's lists for one year: one for each person, month and category. */
  familyLines: 60_000,
  /** The size of a save, as text. A full Daily of 20,000 transactions is under 4 MB. */
  dailyBytes: 6_000_000,
  familyBytes: 24_000_000,
};
const many = (n) => n.toLocaleString("en-US");

/** The limits in words, for people joining or asking for a household. */
export const LIMIT_LINES = [
  { icon: "🧑‍🤝‍🧑", symbol: "person.2.fill", color: "#3D7A9A", title: `${many(LIMITS.people)} people`, detail: "in one household" },
  { icon: "🌍", symbol: "globe", color: "#2FB79A", title: `${LIMITS.countries} countries`, detail: "in one household" },
  { icon: "🧾", symbol: "list.bullet.rectangle.fill", color: "#DDA033", title: `${many(LIMITS.transactions)} transactions`, detail: "in each person's Daily" },
  { icon: "👛", symbol: "creditcard.fill", color: "#8C6BB8", title: `${LIMITS.wallets} wallets`, detail: "in each person's Daily" },
  { icon: "📸", symbol: "paperclip", color: "#E0664C", title: `${LIMITS.receiptsPerson} receipts`, detail: `for each person, ${LIMITS.receiptsEach} on one transaction` },
];

/** The household's rules, in words. `symbol` is the iPhone's picture for each. */
export const RULE_LINES = [
  { icon: "🔒", symbol: "lock.fill", color: "#5B63A8", title: "Your Daily is yours", detail: "Nobody else sees it until you share it." },
  { icon: "👑", symbol: "crown.fill", color: "#A97418", title: "One household owner", detail: "Only they invite people, change roles and set exchange rates." },
  { icon: "📤", symbol: "square.and.arrow.up", color: "#E0664C", title: "If you are taken out", detail: "Your own Daily and its receipts are deleted for good, so export them first." },
];
