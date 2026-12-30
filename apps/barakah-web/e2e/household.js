/** Made-up household for the in-memory test server. Never real data. */
export const OWNER = {
  name: "Test Owner",
  email: "owner@example.test",
  password: "e2e-only-not-a-secret-1",
};

// Named by port, so two runs at once keep their own sign-in.
export const AUTH_STATE = `e2e/.auth/owner-${process.env.E2E_PORT || 3019}.json`;

const row = (id, label, amount, category, date = "") => ({ id, label, amount, category, date });

function year(id, scale) {
  const n = (v) => Math.round(v * scale * 100) / 100;
  return {
    id,
    label: id,
    items: [
      row(`${id}-i1`, "Flights home for the whole family with a very long description", n(412345.5), "travel", `${id}-02-11`),
      row(`${id}-i2`, "School fees", n(186000), "education", `${id}-04-02`),
      row(`${id}-i3`, "Zakat paid", n(95000), "zakat", `${id}-03-20`),
      row(`${id}-i4`, "Wedding shopping", n(72000), "shopping", `${id}-06-14`),
      row(`${id}-i5`, "Support for parents", n(60000), "family", `${id}-07-01`),
    ],
    income: [row(`${id}-n1`, "Rent received", n(318400), "income", `${id}-01-05`)],
    usaItems: [
      row(`${id}-u1`, "Rent", n(31200), "housing", `${id}-01-01`),
      row(`${id}-u2`, "Groceries", n(9840.37), "food", `${id}-05-01`),
      row(`${id}-u3`, "Car insurance and repairs", n(4120), "transport", `${id}-08-09`),
    ],
    usaIncome: [row(`${id}-s1`, "Salary", n(104250), "income", `${id}-01-31`)],
    indiaInvestItems: [row(`${id}-v1`, "Mutual fund SIP", n(652800), "other", `${id}-02-01`)],
    usaInvestItems: [row(`${id}-w1`, "401k", n(14653), "other", `${id}-02-01`)],
    indiaFixed: [row(`${id}-f1`, "House maintenance", n(2850), "fixed")],
    usaFixed: [row(`${id}-g1`, "Internet", n(70), "fixed")],
    monthlyInvestInr: 50000,
    monthlyInvestUsd: 1200,
    zakatAssets: [
      { id: `${id}-z1`, category: "gold", label: "Gold jewellery", grams: 120, karat: "22", liveRatePerGram: 85, amount: 9350, currency: "USD", country: "US" },
      { id: `${id}-z2`, category: "cash", label: "Savings account", amount: 24500, currency: "USD", country: "US" },
    ],
    summary: { fxRate: 92.42 },
  };
}

export const LEDGER = {
  activeYear: "2026",
  onboardingDone: true,
  years: { 2024: year("2024", 0.7), 2025: year("2025", 0.85), 2026: year("2026", 1) },
  audit: [
    { at: "2026-12-13T16:17:55.000Z", message: "Switched active year to 2026" },
    { at: "2026-12-13T07:11:54.000Z", message: "FX 2026 (latest): ₹92.42/$ via Frankfurter" },
  ],
};
