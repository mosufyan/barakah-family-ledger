import { ZAKAT_CATEGORIES } from "./zakat.js";

/** Shared expense categories for India/USA line items. */
export const CATEGORIES = [
  { id: "fixed", label: "Fixed / recurring", color: "#165456", icon: "🔁" },
  { id: "family", label: "Family support", color: "#b8893d", icon: "👨‍👩‍👧" },
  { id: "travel", label: "Travel & visa", color: "#2a5f78", icon: "✈️" },
  { id: "health", label: "Health & insurance", color: "#1f6b4f", icon: "🩺" },
  { id: "gold", label: "Gold & jewellery", color: "#c4a35a", icon: "🪙" },
  { id: "shopping", label: "Shopping", color: "#8a5a44", icon: "🛒" },
  { id: "restaurants", label: "Restaurants", color: "#a45c3a", icon: "🍽️" },
  { id: "subscriptions", label: "Subscriptions", color: "#3d7a9a", icon: "📺" },
  { id: "bank-fees", label: "Bank fees", color: "#4F7CA8", icon: "🏦" },
  { id: "cc-annual-fees", label: "Credit card annual fees", color: "#8a5a44", icon: "💳" },
  { id: "itr-filing", label: "ITR returns filing", color: "#4a6fa5", icon: "🧾" },
  { id: "home", label: "Home & utilities", color: "#4F7CA8", icon: "🏠" },
  { id: "education", label: "Education", color: "#4a6fa5", icon: "📚" },
  { id: "zakat", label: "Zakat", color: "#6b4f8a", icon: "🌙" },
  { id: "sadaqah", label: "Sadaqah", color: "#7a5a9a", icon: "🤲" },
  { id: "mosque", label: "Mosque", color: "#8a6ab0", icon: "🕌" },
  { id: "fitrah", label: "Fitrah", color: "#9b7ac4", icon: "🌾" },
  { id: "donations", label: "Donations", color: "#a88bcf", icon: "💝" },
  { id: "income", label: "Income", color: "#2f6b4f", icon: "💵" },
  // The same everyday categories that Daily starts with.
  { id: "rent", label: "Rent", color: "#b9812a", icon: "🏡" },
  { id: "electricity", label: "Electricity", color: "#b9812a", icon: "⚡" },
  { id: "water", label: "Water", color: "#b9812a", icon: "💧" },
  { id: "internet", label: "Internet", color: "#b9812a", icon: "🌐" },
  { id: "phone", label: "Phone", color: "#b9812a", icon: "📱" },
  { id: "utilities", label: "Utilities", color: "#b9812a", icon: "🔧" },
  { id: "insurance", label: "Insurance", color: "#b9812a", icon: "☂️" },
  { id: "repairs", label: "Repairs", color: "#b9812a", icon: "🔨" },
  { id: "supplies", label: "Home supplies", color: "#b9812a", icon: "🧺" },
  { id: "tax", label: "Taxes", color: "#b9812a", icon: "🏛️" },
  { id: "groceries", label: "Groceries", color: "#3f79a6", icon: "🥦" },
  { id: "coffee", label: "Coffee", color: "#3f79a6", icon: "☕" },
  { id: "snacks", label: "Snacks", color: "#3f79a6", icon: "🍪" },
  { id: "fuel", label: "Fuel", color: "#7b5ba6", icon: "⛽" },
  { id: "taxi", label: "Taxi", color: "#7b5ba6", icon: "🚕" },
  { id: "transit", label: "Public transport", color: "#7b5ba6", icon: "🚆" },
  { id: "parking", label: "Parking", color: "#7b5ba6", icon: "🅿️" },
  { id: "flight", label: "Flights", color: "#7b5ba6", icon: "🛫" },
  { id: "car", label: "Car costs", color: "#7b5ba6", icon: "🚗" },
  { id: "clothes", label: "Clothes", color: "#c4553d", icon: "👕" },
  { id: "baby", label: "Baby", color: "#c4553d", icon: "🍼" },
  { id: "haircut", label: "Haircut", color: "#c4553d", icon: "💈" },
  { id: "gifts", label: "Gifts given", color: "#c4553d", icon: "🎁" },
  { id: "cinema", label: "Cinema", color: "#ad4c7d", icon: "🍿" },
  { id: "sports", label: "Sports", color: "#ad4c7d", icon: "🏃" },
  { id: "holidays", label: "Holidays", color: "#ad4c7d", icon: "🏖️" },
  { id: "hobby", label: "Hobbies", color: "#ad4c7d", icon: "🎨" },
  { id: "other", label: "Other", color: "#6B7FA8", icon: "📦" },
];

/** Investment holding / contribution categories. */
export const INVEST_CATEGORIES = [
  { id: "stocks", label: "Stocks / shares", color: "#1f5f78", icon: "📈" },
  { id: "mutual-funds", label: "Mutual funds", color: "#2f6b4f", icon: "📊" },
  { id: "etf", label: "ETFs", color: "#3d7a9a", icon: "📉" },
  { id: "bonds", label: "Bonds", color: "#4a6fa5", icon: "🏛️" },
  { id: "gold", label: "Gold", color: "#c4a35a", icon: "🪙" },
  { id: "silver", label: "Silver", color: "#6B7FA8", icon: "⚪" },
  { id: "nps", label: "NPS", color: "#165456", icon: "🧓" },
  { id: "ppf", label: "PPF", color: "#1a5f78", icon: "🐷" },
  { id: "pf", label: "PF / EPF", color: "#3d7a9a", icon: "💼" },
  { id: "crypto", label: "Crypto", color: "#8a5a44", icon: "₿" },
  { id: "401k", label: "401(k)", color: "#165456", icon: "🏢" },
  { id: "ira", label: "IRA", color: "#4a6fa5", icon: "🏦" },
  { id: "roth-ira", label: "Roth IRA", color: "#6b4f8a", icon: "💚" },
  { id: "hsa", label: "HSA", color: "#1f6b4f", icon: "🏥" },
  { id: "529-plan", label: "529 plan", color: "#C75F93", icon: "🎓" },
  { id: "health-insurance", label: "Health insurance", color: "#2a7a6a", icon: "🩺" },
  { id: "term-insurance", label: "Term insurance", color: "#3d6b8a", icon: "🛡️" },
  { id: "critical-illness", label: "Critical illness insurance", color: "#8a4f6b", icon: "🩹" },
  {
    id: "hdfc-sanchay-plus",
    label: "HDFC Life Sanchay Plus",
    color: "#1a5f78",
    icon: "📜",
  },
  { id: "other", label: "Other", color: "#4F7CA8", icon: "📦" },
];

/** Income line categories (India / USA income). */
export const INCOME_CATEGORIES = [
  { id: "salary", label: "Salary", color: "#2f6b4f", icon: "💼" },
  { id: "cashback", label: "Credit card cashback", color: "#3d7a9a", icon: "💳" },
  { id: "gifts", label: "Gifts", color: "#b8893d", icon: "🎁" },
  { id: "bonus", label: "Bonus", color: "#1a6b6e", icon: "⭐" },
  { id: "crypto-profit", label: "Crypto profit", color: "#8a5a44", icon: "₿" },
  { id: "dividends", label: "Dividends", color: "#4a6fa5", icon: "💹" },
  { id: "tax-refund", label: "Income tax refund", color: "#4F7CA8", icon: "🧾" },
  { id: "interest", label: "Interest", color: "#2a7a6a", icon: "🪙" },
  { id: "refund", label: "Refund", color: "#6b7a6a", icon: "↩️" },
  { id: "stocks-profit", label: "Stocks profit", color: "#1f5f78", icon: "📈" },
  { id: "medical-claim", label: "Medical claim refund", color: "#1f6b4f", icon: "🏥" },
  { id: "income", label: "Other income", color: "#2f6b4f", icon: "💵" },
];

export const categoryMap = Object.fromEntries(CATEGORIES.map((c) => [c.id, c]));
export const investCategoryMap = Object.fromEntries(INVEST_CATEGORIES.map((c) => [c.id, c]));
export const incomeCategoryMap = Object.fromEntries(INCOME_CATEGORIES.map((c) => [c.id, c]));

/** Buckets for owner-defined custom categories on Transactions / Zakat. */
export const CUSTOM_CATEGORY_BUCKETS = ["expense", "income", "invest", "fixed", "zakat"];
/** The ones someone can add to. A category saved for the old fixed costs stays saved. */
export const OFFERED_BUCKETS = ["expense", "income", "invest", "zakat"];

const CUSTOM_PALETTE = [
  "#165456",
  "#b8893d",
  "#2a5f78",
  "#1f6b4f",
  "#c4a35a",
  "#8a5a44",
  "#3d7a9a",
  "#6b4f8a",
  "#a45c3a",
  "#4a6fa5",
];

/** Default glyph for owner-created custom categories. */
export const CUSTOM_CATEGORY_ICON = "✨";

export function isInvestKind(kind = "") {
  return /^(india|usa|[a-z]{2})-invest$/.test(kind);
}

export function isIncomeKind(kind = "") {
  return /^((usa|[a-z]{2})-)?income$/.test(kind);
}

/** Map ledger kind → custom-category bucket. */
export function kindToCategoryBucket(kind = "expense") {
  if (kind === "zakat") return "zakat";
  if (isInvestKind(kind) || kind === "invest") return "invest";
  if (isIncomeKind(kind) || kind === "income") return "income";
  if (/^((india|usa|[a-z]{2})-)?fixed$/.test(kind)) return "fixed";
  return "expense";
}

export function builtinCategoriesForKind(kind = "expense") {
  if (kind === "zakat") {
    // Lazy import avoided — zakat defaults live in zakat.js; mirror ids here for form validation.
    return [
      { id: "gold", label: "Gold" },
      { id: "silver", label: "Silver" },
      { id: "cash", label: "Cash (savings account)" },
      { id: "stocks", label: "Stocks" },
      { id: "mutual-funds", label: "Mutual funds" },
      { id: "bonds", label: "Bonds" },
      { id: "nps", label: "NPS" },
      { id: "ppf", label: "PPF" },
      { id: "pf", label: "PF" },
      { id: "investments", label: "Investments" },
    ];
  }
  if (isInvestKind(kind) || kind === "invest") return INVEST_CATEGORIES;
  if (isIncomeKind(kind) || kind === "income") return INCOME_CATEGORIES;
  // Expense + fixed costs: never offer the legacy Income spend category.
  return CATEGORIES.filter((c) => c.id !== "income");
}

export function emptyCustomCategories() {
  return { expense: [], income: [], invest: [], fixed: [], zakat: [] };
}

export function slugifyCategoryId(label = "") {
  const base = String(label)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return base || "custom";
}

/** Keep custom glyphs short and free of HTML so ledger rows cannot inject markup. */
export function sanitizeCategoryIcon(raw) {
  const icon = String(raw || "")
    .trim()
    .replace(/[<>&"'`]/g, "")
    .slice(0, 8);
  return icon || CUSTOM_CATEGORY_ICON;
}

export function normalizeCustomCategory(raw = {}, index = 0) {
  const label = String(raw.label || "").trim().slice(0, 80);
  if (!label) return null;
  let id = String(raw.id || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "")
    .slice(0, 48);
  if (!id) id = `custom-${slugifyCategoryId(label)}`;
  if (!id.startsWith("custom-")) id = `custom-${id}`;
  const color = CUSTOM_PALETTE[index % CUSTOM_PALETTE.length];
  const icon = sanitizeCategoryIcon(raw.icon);
  return {
    id,
    label,
    color: /^#[0-9a-fA-F]{3,8}$/.test(String(raw.color || "")) ? raw.color : color,
    icon,
    custom: true,
  };
}

export function normalizeCustomCategories(raw) {
  const out = emptyCustomCategories();
  const src = raw && typeof raw === "object" ? raw : {};
  for (const bucket of CUSTOM_CATEGORY_BUCKETS) {
    const list = Array.isArray(src[bucket]) ? src[bucket] : [];
    const seen = new Set();
    out[bucket] = list
      .map((item, i) => normalizeCustomCategory(item, i))
      .filter(Boolean)
      .filter((c) => {
        if (seen.has(c.id)) return false;
        seen.add(c.id);
        return true;
      })
      .slice(0, 50);
  }
  return out;
}

/** One sorter for every list: making a new one for each comparison took most of the time of a big save. */
const byName = new Intl.Collator(undefined, { sensitivity: "base" });
function sortCategoriesByLabel(list) {
  return [...list].sort((a, b) => byName.compare(String(a.label || ""), String(b.label || "")));
}

/** Categories allowed in add/edit popups for a given ledger kind (+ owner customs). */
export function categoriesForKind(kind = "expense", customCategories = null) {
  const bucket = kindToCategoryBucket(kind);
  const extras = normalizeCustomCategories(customCategories)[bucket];
  // A household that already made its own "Groceries" keeps using that one.
  const own = new Set(extras.map((c) => c.label.toLowerCase()));
  const builtins = builtinCategoriesForKind(kind).filter((c) => !own.has(c.label.toLowerCase()));
  if (!extras.length) return sortCategoriesByLabel(builtins);
  const seen = new Set(builtins.map((c) => c.id));
  const merged = [...builtins];
  for (const c of extras) {
    if (seen.has(c.id)) continue;
    seen.add(c.id);
    merged.push(c);
  }
  return sortCategoriesByLabel(merged);
}

export function categoryMeta(kind, categoryId, fallback = "other", customCategories = null) {
  const list = categoriesForKind(kind, customCategories);
  const found =
    list.find((c) => c.id === categoryId) ||
    builtinCategoriesForKind(kind).find((c) => c.id === categoryId);
  if (found) return found;
  if (isInvestKind(kind) || kind === "invest") {
    return investCategoryMap[fallback] || investCategoryMap.other;
  }
  if (isIncomeKind(kind) || kind === "income") {
    return incomeCategoryMap.income || incomeCategoryMap[fallback];
  }
  return categoryMap[fallback] || categoryMap.other;
}

/** Validate owner “add category” modal fields. */
export function parseCustomCategoryForm({ type, label, customCategories = null } = {}) {
  const bucket = CUSTOM_CATEGORY_BUCKETS.includes(type) ? type : "";
  if (!bucket) return { ok: false, error: "Choose a transaction type" };
  const trimmed = String(label || "").trim();
  if (!trimmed) return { ok: false, error: "Enter a category name" };
  if (trimmed.length > 80) return { ok: false, error: "Category name is too long" };
  const builtins = builtinCategoriesForKind(bucket);
  const existing = normalizeCustomCategories(customCategories)[bucket];
  // Zakat has a longer list of its own, with what is owed too: a second "Credit cards" would count as wealth.
  if (bucket === "zakat") builtins.push(...ZAKAT_CATEGORIES);
  const lower = trimmed.toLowerCase();
  if (builtins.some((c) => c.label.toLowerCase() === lower || c.id === lower)) {
    return { ok: false, error: "That category already exists" };
  }
  if (existing.some((c) => c.label.toLowerCase() === lower)) {
    return { ok: false, error: "That category already exists" };
  }
  let id = `custom-${slugifyCategoryId(trimmed)}`;
  const used = new Set([
    ...builtins.map((c) => c.id),
    ...existing.map((c) => c.id),
  ]);
  if (used.has(id)) {
    let n = 2;
    while (used.has(`${id}-${n}`)) n += 1;
    id = `${id}-${n}`;
  }
  const cat = normalizeCustomCategory(
    { id, label: trimmed },
    existing.length
  );
  return { ok: true, error: null, bucket, category: cat };
}

const EVERYDAY = [
  [/\bgrocer(y|ies)\b|supermarket|vegetables/, "groceries"],
  [/\brent\b/, "rent"],
  [/electric|power bill/, "electricity"],
  [/water bill/, "water"],
  [/internet|broadband/, "internet"],
  [/phone bill|recharge/, "phone"],
  [/petrol|diesel|\bfuel\b|gas station/, "fuel"],
  [/\btaxi\b|\bcab\b/, "taxi"],
  [/\bmetro\b|\bbus\b|\btrain\b/, "transit"],
  [/\bparking\b/, "parking"],
  [/haircut|\bbarber\b|\bsalon\b/, "haircut"],
  [/\bcinema\b|\bmovies?\b/, "cinema"],
  [/\bclothes\b|\bclothing\b/, "clothes"],
];

export function guessCategory(label = "") {
  const t = label.toLowerCase();
  if (/zaka+[th]/.test(t)) return "zakat";
  if (/fitrah|fitra|fithra/.test(t)) return "fitrah";
  if (/mosque|masjid|maask/.test(t)) return "mosque";
  if (/\bsada?[qk]h?ah?|milap|khurbani|kurbani|eidi/.test(t)) return "sadaqah";
  if (/donation|donate|charity|nonprofit|ngo\b/.test(t)) return "donations";
  if (/flight|visa|vfs|roaming|passport|blr|sjc|umra|airtel roaming/.test(t))
    return "travel";
  if (/insurance|health|pureit|hospital|medical/.test(t)) return "health";
  if (/gold|tanishq|jewellery|jewelry/.test(t)) return "gold";
  if (/itr|income\s*tax\s*return|tax\s*filing|returns?\s*filing/.test(t))
    return "itr-filing";
  if (/credit\s*card\s*(annual|yearly)\s*fee|annual\s*(membership|fee)|amex\s*annual|card\s*renewal/.test(t))
    return "cc-annual-fees";
  if (/bank\s*fee|service\s*charge|atm\s*fee|wire\s*fee|neft|imps\s*charge|account\s*fee/.test(t))
    return "bank-fees";
  if (/subscription|netflix|spotify|prime|icloud|youtube\s*premium|disney|hotstar|chatgpt|openai|xai|cursor\s*pro/.test(t))
    return "subscriptions";
  if (/restaurant|dining|cafe|coffee|swiggy|zomato|doordash|uber\s*eats|meal/.test(t))
    return "restaurants";
  if (/amazon|myntra|shopping|lenskart|hobtop|refrigerator|panasonic/.test(t))
    return "shopping";
  if (/fixed|wifi|wi-fi|zerodha|credit card|hdfc|xfinity|costco|robinhood|instacart|uber|amex|rental|mobile/.test(t))
    return "fixed";
  if (/parents|family|baby|mom\b|dad\b|mother|father|grand(ma|pa|mother|father)/.test(t))
    return "family";
  if (/ac service|stabilizer|home|innercircle|sib|stb/.test(t)) return "home";
  if (/ai program|webinar|education/.test(t)) return "education";
  if (/refund|settlement|fnf|income/.test(t)) return "income";
  return EVERYDAY.find(([words]) => words.test(t))?.[1] || "other";
}

export function guessInvestCategory(label = "") {
  const t = label.toLowerCase();
  if (/roth/.test(t)) return "roth-ira";
  if (/401\s*\(?\s*k\)?|401k/.test(t)) return "401k";
  if (/\bira\b/.test(t)) return "ira";
  if (/\bhsa\b/.test(t)) return "hsa";
  if (/\b529\b|college sav/.test(t)) return "529-plan";
  if (/sanchay|hdfc\s*life/.test(t)) return "hdfc-sanchay-plus";
  if (/critical\s*illness|ci\s*insurance/.test(t)) return "critical-illness";
  if (/term\s*(life|insurance|plan)|life\s*term/.test(t)) return "term-insurance";
  if (/health\s*insurance|mediclaim|medical\s*insurance/.test(t)) return "health-insurance";
  if (/bitcoin|btc|eth|crypto|solana|coinbase/.test(t)) return "crypto";
  if (/etf|voo|qqq|spy|index fund/.test(t)) return "etf";
  if (/mutual|sip|elss|nifty|sensex/.test(t)) return "mutual-funds";
  if (/\bbonds?\b|debt\s*fund|gilt/.test(t)) return "bonds";
  if (/\bnps\b|national\s*pension/.test(t)) return "nps";
  if (/\bppf\b|public\s*provident/.test(t)) return "ppf";
  if (/\bepf\b|\bpf\b|provident\s*fund/.test(t)) return "pf";
  if (/silver/.test(t)) return "silver";
  if (/gold|sgb|tanishq/.test(t)) return "gold";
  if (/stock|share|equity|broker|zerodha|robinhood|fidelity/.test(t)) return "stocks";
  return "other";
}

export function guessIncomeCategory(label = "") {
  const t = label.toLowerCase();
  if (/salary|paycheck|payroll|wages|ctc/.test(t)) return "salary";
  if (/cash\s*back|cashback|amex|reward\s*point/.test(t)) return "cashback";
  if (/gift|eidi|present/.test(t)) return "gifts";
  if (/bonus|incentive|rsu\s*vest|joining\s*bonus/.test(t)) return "bonus";
  if (/crypto|bitcoin|btc|eth|coinbase/.test(t)) return "crypto-profit";
  if (/dividend/.test(t)) return "dividends";
  if (/\binterest\b/.test(t)) return "interest";
  if (/income\s*tax|tax\s*refund|itr\s*refund|tax\s*return/.test(t)) return "tax-refund";
  if (/medical\s*claim|insurance\s*claim|hospital\s*claim|claim\s*refund/.test(t))
    return "medical-claim";
  if (/stock|equity|capital\s*gain|share\s*profit|trading\s*profit/.test(t))
    return "stocks-profit";
  if (/refund|settlement|fnf|reimbursement/.test(t)) return "refund";
  return "income";
}

/** Guess a category constrained to the options for this ledger kind. */
export function guessCategoryForKind(label = "", kind = "expense") {
  if (isInvestKind(kind)) return guessInvestCategory(label);
  if (isIncomeKind(kind)) return guessIncomeCategory(label);
  const guessed = guessCategory(label);
  return guessed === "income" ? "other" : guessed;
}
