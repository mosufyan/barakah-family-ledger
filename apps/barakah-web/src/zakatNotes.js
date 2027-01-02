/**
 * How a year from 2027 on is worked out, for the person reading it: short notes for each page and the numbers behind the
 * diagrams. The website and the iPhone both take their words from here, so they always say the same.
 */
const part = (amount, most) => (most > 0 ? Math.min(1, Math.max(0, amount / most)) : 0);

/** @param {{ said: object, sheet: object, usd: object, money: (n: number) => string }} given `usd`: the same lines as numbers, in the money shown */
export function zakatNotes({ said, sheet, usd, money }) {
  const rate = sheet.rules?.solar ? "2.577%" : "2.5%";
  const put = said.by === "invested", counting = said.newMoney === "count";
  return {
    main: [
      "We add what you have: banks and cash, investments, and gold and silver.",
      counting ? "We take off the debts you have to pay. This year’s new money counts too, because you chose that." : "We take off the new money of this Zakat year, because you have not had it for a full year, and the debts you have to pay.",
      `Zakat is ${rate} of what is left: ${money(sheet.total)} makes ${money(sheet.due)}.`,
      "Scholars differ on some of this. You can change it under Your rules, and ask a scholar you trust.",
    ],
    cash: ["The balance of every bank, savings and cash wallet in Daily, in every country.", "Each country is added in its own money, then changed at the year’s exchange rate.", "Cash at home that is not in Daily can be added as something else you own."],
    invest: [
      put ? "What you put in counts: money you moved into an investment, less what you took out. It does not go up and down with the market." : "What each investment is worth now counts, with the cash waiting in it. It moves with the market.",
      ...(said.invest?.counts ? [`Of shares kept for years, ${sheet.rules.longTerm}% counts, as you chose under Your rules. So ${said.invest.counts} of ${said.invest.total} counts.`] : []),
      "You can choose the other way at any time, and see what Zakat would be.",
      "An investment without a “put in” figure counts at what it is worth.",
    ],
    fresh: [
      `From ${said.from} to ${said.to} we add all the money that came in and take off all you spent. What is left is what you saved.`,
      "Money that went to accounts that are not counted, such as retirement, comes off too, because it is not in the total.",
      "Moving money between your own banks, or to your bank in another country, is never new money.",
      counting ? "The rest is new money you still have. It counts now, because you chose to count everything you have on your Zakat day." : "The rest is new money you still have. It counts next year.",
      "Some scholars leave new money out until it has been yours for a year. Many count all you have on the day. You can choose under Your rules.",
    ],
    metals: ["Weight × price of a gram × the share you count.", `Gold and silver are copied from last year, so you type a weight once. What you bought since last Ramadan ${counting ? "counts too" : "waits until next year"}.`, "The live price comes from xaus.com. Nothing about your household is sent. You can type your own price instead."],
    debts: ["Loans and credit cards come from your debt wallets in Daily.", "A credit card comes off in full. Of a long loan, only the next 12 months of payments come off.", "You can change this for each debt, and add one that is not in Daily."],
    notCounted: ["Retirement, children’s accounts, insurance and gift cards are left out unless you turn them on.", counting ? "An account you turn on counts in full, with the money you put in this year." : "An account you turn on follows the same rule: new money you put in this year waits until next year.", "Your choice stays for the years after."],
    private: "Your household sees only your totals for each country, kept apart from other people’s. The names of your accounts and your transactions stay with you.",
    diagrams: {
      // Each bar as a share of the longest, so both apps draw the same picture.
      counts: (() => {
        const have = [["cash", "Banks and cash", usd.cash, "#3D8A5F"], ["invest", "Investments", usd.invest, "#5B63A8"], ["metals", "Gold and silver", usd.metals, "#C99A2E"], ["included", "Accounts you included", usd.included, "#8C6BB8"], ["more", "Other things you added", usd.more, "#2F8C9A"]].filter(([id, , n]) => n > 0 || (id !== "more" && id !== "included"));
        const off = [...(counting ? [] : [["fresh", "New this year", usd.fresh, "#E07A3F"]]), ["debts", "Debts", usd.debts, "#C2475A"]];
        const most = have.reduce((s, [, , n]) => s + n, 0);
        let at = 0;
        const row = ([id, name, n, color], less) => { const from = less ? at - n : at; at = less ? at - n : at + n; return { id, name, text: `${less && n > 0 ? "−" : ""}${money(n)}`, color, from: part(from, most), size: part(n, most), less }; };
        return [...have.map((x) => row(x, false)), ...off.map((x) => row(x, true)), { id: "total", name: "Counts for Zakat", text: money(sheet.total), color: "#145C5F", from: 0, size: part(sheet.total, most), less: false }];
      })(),
      fresh: (() => {
        const most = Math.max(usd.in, usd.out + usd.away + usd.left);
        return [["in", "Money that came in", usd.in, "#3D8A5F"], ["out", "Spent", usd.out, "#C2475A"], ["away", "Went to accounts not counted", usd.away, "#8C6BB8"], ["left", "New money you still have", usd.left, "#E07A3F"]].map(([id, name, n, color]) => ({ id, name, text: money(n), color, size: part(n, most) }));
      })(),
      year: [
        { id: "before", name: `Before ${said.from}`, text: "You have had it for a full year. It counts.", color: "#3D8A5F" },
        { id: "during", name: `${said.from} to ${said.to}`, text: counting ? "New money. It counts too." : "New money. It waits until next year.", color: "#E07A3F" },
        { id: "day", name: said.day, text: "Your Zakat day.", color: "#C99A2E" },
      ],
    },
  };
}
