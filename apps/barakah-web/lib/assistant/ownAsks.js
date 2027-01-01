/**
 * Questions a plain total or a wallet's balance would answer wrongly: "how much a month to reach the deposit by December
 * 2029", "what share of the food budget is used", "what moved from the bank to savings". Each is worked out from the
 * asker's own Daily, and says what was worked out. Pure sums on one book: nothing is sent anywhere.
 */
import { categoryOf, dailySums, openWallets } from "../../src/daily/book.js";
import { countryName, currencyOf } from "../../src/countries.js";
import { amountsSaid } from "./amountSaid.js";
import { takeSpan } from "./dailyWords.js";
import { MONTH_NAMES, naming } from "./insights.js";
import { walletsIn } from "./walletSaid.js";

const clean = (name) => String(name || "").replace(/[*_`\n[\]<>]/g, " ").trim().slice(0, 60);
const sum = (list, of) => list.reduce((n, x) => n + of(x), 0);
const back = (month, n) => { const at = Number(month.slice(0, 4)) * 12 + Number(month.slice(5)) - 1 - n; return `${Math.floor(at / 12)}-${String((at % 12) + 1).padStart(2, "0")}`; };
const lastOf = (month) => new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).toISOString().slice(0, 10);
const dayBefore = (iso) => new Date(Date.parse(`${iso}T00:00:00Z`) - 86400000).toISOString().slice(0, 10);
const day = (iso) => `${MONTH_NAMES[Number(iso.slice(5, 7)) - 1]} ${Number(iso.slice(8))}, ${iso.slice(0, 4)}`;
const monthName = (m) => `${MONTH_NAMES[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}`;
const MONTHS = MONTH_NAMES.map((m) => m.toLowerCase());
const A_MONTH = `(${MONTHS.map((m) => (m === "may" ? m : `${m}|${m.slice(0, 3)}`)).join("|")}|sept)`;

/** The month a question wants something by: "by dec 2029", "by the end of 2028", "in 3 years". */
export function monthBy(text, today) {
  const now = today.slice(0, 7);
  const named = text.match(new RegExp(`\\b(?:by|before|until|till) (?:the )?(?:(?:end|start|beginning|middle) of )?(?:\\d{1,2}(?:st|nd|rd|th)? (?:of )?)?${A_MONTH}\\b(?: \\d{1,2}(?:st|nd|rd|th)?(?!\\d))?(?:,? (?:of )?(20\\d\\d|next year))?`));
  if (named) {
    const at = String(MONTHS.findIndex((m) => m.startsWith(named[1].slice(0, 3))) + 1).padStart(2, "0"), year = named[2] === "next year" ? String(Number(now.slice(0, 4)) + 1) : named[2] || (`${now.slice(0, 4)}-${at}` > now ? now.slice(0, 4) : String(Number(now.slice(0, 4)) + 1));
    return `${year}-${at}`;
  }
  const year = text.match(/\bby (?:the )?(end of )?(20\d\d)\b/);
  if (year) return `${year[2]}-${year[1] ? "12" : "01"}`;
  if (/\bby (?:the )?end of (?:the |this )?year\b/.test(text)) return `${now.slice(0, 4)}-12`;
  if (/\bby (?:the end of )?next year\b/.test(text)) return `${Number(now.slice(0, 4)) + 1}-12`;
  const long = text.match(/\b(?:in|within) (\d{1,2}) (months?|years?)\b/);
  return long ? back(now, -Number(long[1]) * (long[2].startsWith("y") ? 12 : 1)) : "";
}

/**
 * @param {string} asked
 * @param {{ book: object, sums: object, rates: object, today: string, money: (currency: string, n: number) => string, categories: (text: string, book: object) => object[] }} own
 * @returns {null | { answer: string, choices?: string[] } | { ask: string }}
 */
export function readOwnAsk(asked, { book, sums, rates, today, money, categories }) {
  const text = String(asked || "").toLowerCase().replace(/[’]/g, "'").replace(/\s+/g, " ").trim(), unit = sums.currency, month = today.slice(0, 7);
  const show = (n) => money(unit, n), line = (name, words) => `- **${clean(name)}:** ${words}`, span = takeSpan(text, book, today);
  const open = openWallets(book), held = sums.balances(), has = (w) => held.get(w.id) || 0, worth = (w) => sums.convert(has(w), w.currency, unit);
  const counted = book.entries.filter((e) => sums.hasCounted(e)), first = counted.reduce((a, e) => (e.date < a ? e.date : a), today).slice(0, 7);
  const usual = [6, 5, 4, 3, 2, 1].map((n) => back(month, n)).filter((m) => m >= first), rounded = (n) => show(Math.round(n));

  // "What's sitting in QNB": what the wallet holds now.
  const inside = text.match(/^\W*what(?:'s| is| do (?:i|we) have) (?:now |currently |still )?(?:sitting |left |kept |lying )?(?:in|on) (?:the |my |our )?([^?]+?)(?: (?:now|today|right now|at the moment))?\W*$/);
  if (inside && walletsIn(inside[1], open).length === 1 && walletsIn(inside[1], open)[0].name.toLowerCase().includes(inside[1])) return { ask: `what is the balance of my ${walletsIn(inside[1], open)[0].name}?` };

  // "Cut the restaurant budget by a third": a budget is set to an amount, and it is theirs to say.
  const resize = text.match(/^\W*(?:please |can you )?(?:raise|cut|lower|increase|reduce|double|halve|trim|bump(?: up)?) (?:the |my |our )?(.+?) (?:budget|limit)\b(?!.* (?:to|by) \D{0,3}\d[\d,.]*(?! ?(?:%|percent|per cent|\d)))/);
  if (resize && !/\?\W*$/.test(text)) return { answer: `Tell me the new amount and I'll make a card, such as “set the ${clean(resize[1])} budget to” and the amount for a month.` };

  // ---- Who owes them ----
  if (/\bwho\b.*\bowes?\b.*\b(?:me|us)\b|\b(?:owed|owing) to (?:me|us)\b|\b(?:anyone|anybody|someone|people|they|does \w+) (?:still )?owes? (?:me|us)\b|\b(?:am i|are we) owed\b|\b(?:i|we) (?:have )?lent\b.*\b(?:who|how much|total|out)\b|\bhow much\b.*\b(?:i|we) lent\b/.test(text) && !/\bzakat\b/.test(text)) {
    const names = /\b(?:lent|owes?|owed to|loan to|receivable)\b/i, lent = (w) => names.test(w.name) || counted.some((e) => e.type === "transfer" && e.to === w.id && /\b(?:lent|lend|loan(?:ed)? to|gave .* loan)\b/i.test(e.note || ""));
    const theirs = open.filter((w) => w.kind !== "debt" && (w.kind === "other" || names.test(w.name)) && has(w) > 0.004), sure = theirs.filter(lent), list = sure.length ? sure : theirs;
    if (list.length) return { answer: `${sure.length ? "By your wallets, this is still owed to you" : "These wallets of the kind **Other** may be money owed to you"}: **${show(sum(list, worth))}**.\n${list.map((w) => line(w.name, money(w.currency, has(w)))).join("\n")}` };
  }

  // ---- One wallet to another ----
  if (/\b(?:mov(?:e|ed|ing)|transfer\w*|shift\w*|sent|put|went|gone)\b.*\bfrom\b.*\b(?:to|into)\b/.test(text) && !/^\W*(?:please |can you |just )*(?:move|transfer|shift|send|put|add|make)\b|\b(?:if|will|should|can i|could)\b/.test(text)) {
    const [, a, b] = text.match(/\bfrom (?:the |my |our )?(.+?) (?:in)?to (?:the |my |our )?(.+)$/) || [], [from] = a ? walletsIn(a, open) : [], to = b ? walletsIn(b, open) : [];
    // "Savings" is the wallet of that name before any other of the kind.
    const into = to.length > 1 ? to.filter((w) => ` ${b} `.includes(` ${clean(w.name).toLowerCase()} `)) : to;
    if (from && walletsIn(a, open).length === 1 && into.length === 1 && into[0] !== from) {
      const whole = span.assumed ? { start: `${today.slice(0, 4)}-01-01`, end: today, name: "this year" } : { ...span.span, name: span.name };
      const rows = counted.filter((e) => e.type === "transfer" && e.wallet === from.id && e.to === into[0].id && e.date >= whole.start && e.date <= whole.end), out = money(from.currency, sum(rows, (e) => e.amount));
      return { answer: rows.length ? `**${out}** moved from **${clean(from.name)}** to **${clean(into[0].name)}** ${whole.name}, in ${rows.length} ${rows.length === 1 ? "transfer" : "transfers"}${into[0].currency !== from.currency && rows.every((e) => e.toAmount) ? `. ${money(into[0].currency, sum(rows, (e) => e.toAmount))} arrived` : ""}.` : `Nothing moved from **${clean(from.name)}** to **${clean(into[0].name)}** ${whole.name}.` };
    }
  }

  // From one country to another: "sent from Qatar to Bangladesh in 2026".
  const placesSaid = [...new Set(open.map((w) => w.country))].filter(Boolean).map((c) => ({ c, at: text.search(new RegExp(`\\b(?:${[countryName(c).toLowerCase(), ...({ US: ["usa", "america"], GB: ["uk", "britain", "england"], AE: ["uae", "dubai"] }[c] || [])].join("|")})\\b`)) })).filter((x) => x.at >= 0).sort((a, b) => a.at - b.at);
  if (placesSaid.length === 2 && /\b(?:sent|send|sending|transfer\w*|moved?|remit\w*)\b/.test(text) && /\bto\b/.test(text.slice(placesSaid[0].at, placesSaid[1].at)) && !/^\W*(?:please |can you |just )*(?:move|transfer|send|add)\b|\b(?:if|will|should|can i|could)\b/.test(text)) {
    const [a, b] = placesSaid, home = (id) => book.wallets.find((w) => w.id === id)?.country, whole = span.assumed ? { start: `${today.slice(0, 4)}-01-01`, end: today, name: "this year" } : { ...span.span, name: span.name };
    const rows = counted.filter((e) => e.type === "transfer" && home(e.wallet) === a.c && home(e.to) === b.c && e.date >= whole.start && e.date <= whole.end), code = currencyOf(a.c), n = sum(rows, (e) => sums.convert(e.amount, book.wallets.find((w) => w.id === e.wallet).currency, code));
    return { answer: rows.length ? `**${money(code, n)}** was sent from **${countryName(a.c)}** to **${countryName(b.c)}** ${whole.name}, in ${rows.length} ${rows.length === 1 ? "transfer" : "transfers"} between your wallets.` : `No transfer from **${countryName(a.c)}** to **${countryName(b.c)}** is in your Daily ${whole.name}.` };
  }

  // ---- Budgets, each for a month ----
  // "The food budget" is the budgets of everything under Food and drinks.
  const named = categories(text, book), group = named.length ? null : book.groups.find((g) => g.type === "expense" && naming(g.name).some((w) => w.length > 3 && naming(text).includes(w)));
  const cats = group && /\bbudgets?\b/.test(text) ? book.categories.filter((c) => c.group === group.id && !c.archived) : named;
  const lines = /\bbudgets?\b|\blimit\b|\bgone over\b|\bover\b.*\bon\b/.test(text) ? book.budget.sections.flatMap((s) => { const own = s.country ? dailySums(book, rates, today, s.country) : sums; return s.lines.map((l) => ({ ...l, own, country: s.country || "", unit: (s.country && own.currency) || unit, name: categoryOf(book, l.category)?.name || "Other" })); }) : [];
  const many = new Set(lines.map((l) => l.country)).size > 1, title = (l) => `${l.name}${many && l.country ? `, ${countryName(l.country)}` : ""}`;
  const spentOn = (l, from, to) => sum(l.own.entriesIn({ start: `${from}-01`, end: lastOf(to) }).filter((e) => e.type === "expense" && !e.off && e.category === l.category && l.own.hasCounted(e)), (e) => l.own.worth(e));
  const about = lines.filter((l) => cats.some((c) => c.id === l.category));
  if (lines.length && /\bbudgets?\b/.test(text) && /\b(?:percent\w*|proportion|fraction|what share|how much of)\b|%/.test(text) && /\b(?:used|spent|gone|left|remaining|through|finished)\b/.test(text) && !/\d ?(?:%|percent)/.test(text)) {
    const past = !span.assumed && /^\d{4}-\d\d-01$/.test(span.span.start) && span.span.end.slice(0, 7) === span.span.start.slice(0, 7), at = past ? span.span.start.slice(0, 7) : month, when = past ? `in ${monthName(at)}` : "this month";
    const rows = (cats.length ? about : lines).map((l) => ({ l, spent: spentOn(l, at, at) })), part = (a, b) => `${b > 0 ? Math.round((a / b) * 100) : 0}%`;
    if (cats.length && !rows.length) return { answer: `You have no budget for ${cats.map((c) => clean(c.name)).join(" or ")}, so there is no share of it to show. Your budgets are for ${[...new Set(lines.map((l) => clean(l.name)))].join(", ")}.`, choices: [`Suggest a budget for ${clean(cats[0].name)}`] };
    const all = (of) => sum(rows, (x) => sums.convert(of(x), x.l.unit, unit)), said = (x) => `${part(x.spent, x.l.amount)}, ${money(x.l.unit, x.spent)} of ${money(x.l.unit, x.l.amount)}`;
    if (rows.length === 1) return { answer: `**${part(rows[0].spent, rows[0].l.amount)}** of your ${clean(title(rows[0].l))} budget is used ${when}: ${money(rows[0].l.unit, rows[0].spent)} of ${money(rows[0].l.unit, rows[0].l.amount)}.` };
    return { answer: `**${part(all((x) => x.spent), all((x) => x.l.amount))}** of your ${cats.length ? `budget for ${clean(group?.name || cats.map((c) => c.name).join(" and "))}` : "whole budget"} is used ${when}: ${show(all((x) => x.spent))} of ${show(all((x) => x.l.amount))}.\n${rows.map((x) => line(title(x.l), said(x))).join("\n")}` };
  }
  if (about.length && /\bhow (?:often|many (?:times|months))\b|\b(?:which|what) months\b/.test(text) && /\bover\b|\bbust\b|\bexceed\w*|\bwithin\b/.test(text)) {
    const start = span.assumed ? `${today.slice(0, 4)}-01` : span.span.start.slice(0, 7), stop = !span.assumed && span.span.end.slice(0, 7) < month ? span.span.end.slice(0, 7) : month, when = span.assumed ? "this year" : span.name;
    const all = Array.from({ length: 36 }, (_, n) => back(stop, 35 - n)).filter((m) => m >= start && m >= first);
    const parts = about.map((l) => { const over = all.map((m) => ({ m, more: spentOn(l, m, m) - l.amount })).filter((x) => x.more > 0.004); return `**${clean(title(l))}** went over its budget of ${money(l.unit, l.amount)} in **${over.length} of ${all.length} months** ${when}${over.length ? `:\n${over.map((x) => line(monthName(x.m), `${money(l.unit, x.more)} over`)).join("\n")}` : "."}`; });
    return { answer: `${parts.join("\n\n")}\n\n_Measured against the budget you have now, since Barakah keeps no older ones._` };
  }

  // "Can I spend 200 more on clothes before the limit": beside this month's budget for it.
  const more = /^\W*(?:can|could|may|am|are|is it (?:ok|okay|fine|safe)|would)\b.*\b(?:spend|buy|use|put)\b.*\d/.test(text) && cats.length && /\bbudget\b|\blimit\b|\bover\b|\bthis month\b/.test(text) && !/\b(?:year|week|a month|per month|every month)\b/.test(text) ? amountsSaid(text, unit, sums.convert).filter((x) => x.amount > 0) : [];
  if (more.length === 1) {
    const all = book.budget.sections.flatMap((s) => { const own = s.country ? dailySums(book, rates, today, s.country) : sums; return s.lines.filter((l) => cats.some((c) => c.id === l.category)).map((l) => ({ ...l, own, country: s.country || "", unit: (s.country && own.currency) || unit, name: categoryOf(book, l.category)?.name || "Other" })); });
    // With one budget for it in each country, the one in their own money is meant.
    const [l] = [...all].sort((a, b) => Number(b.unit === unit) - Number(a.unit === unit));
    if (l) {
      const ask = sums.convert(more[0].amount, unit, l.unit), spent = spentOn(l, month, month), left = l.amount - spent - ask, place = all.length > 1 && l.country ? `, ${countryName(l.country)}` : "";
      return { answer: `${left >= -0.004 ? "Yes" : "No"}. ${money(l.unit, ask)} more on **${clean(l.name)}${place}** this month would ${left >= -0.004 ? `leave **${money(l.unit, Math.max(0, left))}** of its budget` : `put you **${money(l.unit, -left)} over** its budget`}: ${money(l.unit, spent)} of ${money(l.unit, l.amount)} is spent.` };
    }
  }

  // ---- "What if groceries go down to 1500" ----
  const goes = text.match(/\b(?:if|suppose|say)\b.*\b(?:go(?:es)?|went|come|comes|came|drops?|dropped|falls?|fell|rises?|rose|(?:is|are|was|were) (?:cut|reduced|down|up)|cut|reduce[ds]?|bring|brought|get|got|keep|kept|spen[dt]|cost)\b.*?\b(?:to|at|only|just) (?=\D{0,4}\d)/);
  if (goes && cats.length && usual.length && !/%|\bpercent|\bby \D{0,4}\d/.test(text) && !/\bbudget\b/.test(text)) {
    const said = amountsSaid(text, unit, sums.convert).filter((x) => x.amount > 0 && x.at >= goes.index + goes[0].length - 1);
    if (said.length === 1) {
      const now = sum(counted.filter((e) => e.type === "expense" && cats.some((c) => c.id === e.category) && usual.includes(e.date.slice(0, 7))), (e) => sums.worth(e)) / usual.length, gap = now - said[0].monthly, what = cats.map((c) => clean(c.name)).join(" and ");
      return { answer: `If **${what}** came to **${show(said[0].monthly)}** a month, you would spend **${rounded(Math.abs(gap))} ${gap >= 0 ? "less" : "more"}** a month, **${rounded(Math.abs(gap) * 12)}** a year.\nYou spend about ${rounded(now)} a month on ${what} now, by your last ${usual.length} whole months.` };
    }
  }

  // ---- Goals ----
  const goals = open.filter((w) => w.goal > 0), reached = (w) => `${money(w.currency, has(w))} of ${money(w.currency, w.goal)}, ${Math.floor((has(w) / w.goal) * 100)}%`;
  if (/\bwhat (?:are|am|were) (?:we|i) (?:all )?(?:saving|putting (?:money )?(?:aside|away))(?: up)?(?: money)? (?:for|towards?)\b|\b(?:what|which|list|show)\b.*\b(?:my|our) (?:savings? )?(?:goals|targets)\W*$|\bwhat(?:'s| is| are)? (?:my|our) (?:savings? )?goals?\W*$/.test(text)) {
    return goals.length ? { answer: `You are saving for **${goals.length}** ${goals.length === 1 ? "goal" : "goals"} in your Daily:\n${goals.map((w) => line(w.name, reached(w))).join("\n")}` }
      : { answer: "No wallet in your Daily has a goal yet. To set one, open **Wallets**, choose a wallet, then **Edit wallet**, and type the amount in **Goal**." };
  }
  if (goals.length && /\b(?:which|what) (?:savings? )?(?:goal|pot|fund)\b.*\b(?:should|get|gets|first|put|give|goes?)\b|\b(?:bonus|extra|spare|windfall)\b.*\bgoals?\b/.test(text)) {
    const put = amountsSaid(text, unit, sums.convert).filter((x) => x.amount > 0), n = put.length === 1 ? put[0].amount : 0, left = goals.map((w) => ({ w, more: sums.convert(w.goal - has(w), w.currency, unit) })).filter((x) => x.more > 0.004).sort((a, b) => a.more - b.more);
    if (!left.length) return { answer: `Every goal in your Daily is reached:\n${goals.map((w) => line(w.name, reached(w))).join("\n")}` };
    return { answer: `**${clean(left[0].w.name)}** is the goal closest to done, with ${show(left[0].more)} to go${n ? `. ${n >= left[0].more ? `${show(n)} would finish it` : `${show(n)} would leave ${show(left[0].more - n)}`}` : ""}. If another has a date you must meet, that one comes first.\n${left.map(({ w, more }) => line(w.name, `${reached(w)}, ${show(more)} to go${n ? `, ${n >= more ? "done" : `${show(more - n)} left after ${show(n)}`}` : ""}`)).join("\n")}` };
  }
  const by = monthBy(text, today), bare = text.replace(new RegExp(`\\b${A_MONTH}\\b|\\b20\\d\\d\\b|\\b(?:in|within) \\d+ (?:months?|years?)\\b`, "g"), " ").replace(/\b(what|that|it|let|there|how)'s\b/g, "$1");
  // An amount of their own makes it another question.
  const forGoal = by && !/\d/.test(bare) && walletsIn(bare, goals);
  if (forGoal?.length === 1 && /\b(?:how much|what)\b/.test(text) && /\b(?:month|monthly|week|weekly|save|put|need|have to|aside)\b/.test(text) && !/\bwill\b/.test(text) && by > month) {
    const [w] = forGoal, more = w.goal - has(w), n = (Number(by.slice(0, 4)) - Number(month.slice(0, 4))) * 12 + Number(by.slice(5)) - Number(month.slice(5));
    const put = sum(counted.filter((e) => usual.includes(e.date.slice(0, 7)) && e.type === "transfer" && e.to === w.id), (e) => e.toAmount ?? sums.convert(e.amount, book.wallets.find((x) => x.id === e.wallet)?.currency || w.currency, w.currency)) / (usual.length || 1);
    if (more <= 0) return { answer: `**${clean(w.name)}** has already reached its goal of ${money(w.currency, w.goal)}.` };
    return { answer: `To have **${clean(w.name)}** ready by **${monthName(by)}**, put in **${money(w.currency, Math.ceil(more / n))}** a month for ${n} ${n === 1 ? "month" : "months"}.\nIt has ${money(w.currency, has(w))} of ${money(w.currency, w.goal)}, so ${money(w.currency, more)} is to go. ${put > 0 ? `You usually put in about ${money(w.currency, Math.round(put))} a month.` : "Nothing was put in during the last months."}` };
  }

  // ---- What they hold and owe ----
  if (/\bhow much (?:physical |actual )?cash\b.*\b(?:in the (?:house|home)|at home|on hand|in hand)\b|\bcash (?:at home|in the house|on hand|in hand)\b/.test(text) && !/\b(?:spen[dt]|bank|zakat|need|should|save|will|if|flow|from|month|year)\b/.test(text)) {
    const cash = open.filter((w) => w.kind === "cash");
    if (cash.length) return { answer: `Your cash today, by your ${cash.length === 1 ? "cash wallet" : "cash wallets"}: **${cash.length === 1 ? money(cash[0].currency, has(cash[0])) : show(sum(cash, worth))}**.\n${cash.map((w) => line(w.name, money(w.currency, has(w)))).join("\n")}` };
  }
  // "How much of our wealth is in the plot": its share of what is owned.
  if (/\b(?:how much|what (?:part|share)|percent\w*) of (?:my|our|the) (?:total |whole )?(?:wealth|net worth|money|assets)\b.*\bin\b/.test(text) && !/\b(?:spen[dt]|went|should|if|will)\b/.test(text)) {
    const inside = text.match(/\bin (?:the |my |our )?(.+)$/)?.[1] || "", kinds = { savings: ["savings"], cash: ["cash"], investments: ["investing", "retirement"], stocks: ["investing"] }[inside.replace(/\W+$/, "")], list = kinds ? open.filter((w) => kinds.includes(w.kind)) : walletsIn(inside, open), all = sums.netWorth(), part = sum(list, worth);
    if (list.length && all > 0) return { answer: `**${Math.round((part / all) * 100)}%** of your net worth is in **${kinds ? inside.replace(/\W+$/, "") : list.map((w) => clean(w.name)).join(" and ")}** today: ${show(part)} of ${show(all)}.` };
  }
  const debts = book.wallets.filter((w) => w.kind === "debt");
  if (/\b(?:debts?|loans?|what (?:i|we) owe)\b/.test(text) && /\b(?:going|gone|go|went|coming|getting|come|came) (?:down|up|smaller|bigger|lower|higher)\b|\b(?:shrinking|growing|falling|rising|increas\w+|decreas\w+|reduc\w+|less|more) (?:than|over|this|since)?\b/.test(text) && /^\W*(?:is|are|has|have|did|was|how much)\b/.test(text) && !walletsIn(text, debts).length && !/\b(?:spend|savings?|worth|if|should|zakat)\b/.test(text)) {
    const start = !span.assumed ? span.span.start : `${today.slice(0, 4)}-01-01`, from = `${first}-01` > start ? `${first}-01` : start, end = !span.assumed && span.span.end < today ? span.span.end : today;
    const on = (date) => { const b = dailySums(book, rates, date, "").balances(); return new Map(debts.map((w) => [w.id, -sums.convert(b.get(w.id) || 0, w.currency, unit)])); }, then = on(dayBefore(from)), now = on(end), all = (m) => sum([...m.values()], (n) => n), gap = all(now) - all(then);
    if (!debts.length) return { answer: "Your Daily has no loan or debt." };
    return { answer: `${gap < -0.004 ? "Yes, what you owe went **down**" : gap > 0.004 ? "What you owe went **up**" : "What you owe is the **same**"}${Math.abs(gap) > 0.004 ? ` by **${show(Math.abs(gap))}**` : ""} from ${day(dayBefore(from))} to ${end === today ? "today" : day(end)}: from ${show(all(then))} to ${show(all(now))}.\n${debts.filter((w) => then.get(w.id) > 0.004 || now.get(w.id) > 0.004).map((w) => line(w.name, `${show(then.get(w.id))} then, ${show(now.get(w.id))} ${end === today ? "now" : "after"}`)).join("\n")}`.replace(/^Yes, w/, /\b(?:down|smaller|lower|shrinking|falling|decreas|reduc)/.test(text) ? "Yes, w" : "W") };
  }

  // ---- A share of what comes in: "give 2.5% of my salary every month" ----
  const share = text.match(/\b(\d{1,2}(?:\.\d+)?) ?(?:%|percent|per cent)(?: of)? (?:my |our |the )?(?:monthly )?(salary|income|pay|wages?|earnings)\b/);
  if (share && usual.length && /\b(?:give|giving|donate|save|put|set|invest|aside|how much (?:is|would|would that be)|what(?:'s| is|\sis)?|every month|each month|a month)\b/.test(text) && !/\b(?:did|have|has|was|were|gave|given|saved|spent|went|budgets?)\b/.test(text)) {
    const pay = /salary|wage|pay/.test(share[2]), rows = counted.filter((e) => e.type === "income" && usual.includes(e.date.slice(0, 7)) && (!pay || /\b(?:salary|wages?|pay(?:roll|check)?)\b/i.test(`${e.note || ""} ${categoryOf(book, e.category)?.name || ""}`))), each = sum(rows, (e) => sums.worth(e)) / usual.length;
    if (each > 0) return { answer: `**${share[1]}%** of your ${pay ? "salary" : "income"} is about **${show((each * Number(share[1])) / 100)}** a month.\nYour ${pay ? "salary" : "income"} was about ${show(each)} a month over your last ${usual.length} whole months.` };
  }

  // ---- What came in, by the names on it: "rent we collected from the Dhaka flat" ----
  if (/\b(?:collected|received|came in|come in|coming in|tenants?|rental income|got in|brought in)\b/.test(text) && !/\b(?:salary|refund|zakat|parcel|if|will|should|into|did (?:i|we) get)\b|^\W*(?:received|collected|got) \D{0,4}\d/.test(text) && !/\d{3,}(?!\d)(?<!20\d\d)/.test(text)) {
    const words = naming(text.replace(/\b(?:collected|received|came|come|coming|in|got|brought|so far|total|how much|what|did|have|has|we|i|from|our|my|the|this|last|year|month|was|is|of|money|income|tenants?|rental)\b|\b20\d\d\b/g, " ").replace(new RegExp(`\\b${A_MONTH}\\b`, "g"), " ")), all = [...words, .../\brental|tenant/.test(text) ? ["rent"] : []];
    const fits = all.length ? counted.filter((e) => e.type === "income" && naming(all.join(" ")).every((w) => naming(`${e.note || ""} ${categoryOf(book, e.category)?.name || ""}`).includes(w))) : [], when = span.assumed ? { start: `${today.slice(0, 4)}-01-01`, end: today, name: "this year" } : { ...span.span, name: /so far/.test(span.name) ? `since ${day([span.span.start, `${first}-01`].sort().at(-1))}` : span.name };
    const rows = fits.filter((e) => e.date >= when.start && e.date <= when.end), names = [...new Set(fits.map((e) => clean(e.note || categoryOf(book, e.category)?.name)))].slice(0, 3).join(", "), code = (e) => book.wallets.find((w) => w.id === e.wallet)?.currency || unit, codes = new Set(rows.map(code));
    const yes = /^\W*(?:did|has|have|was|is)\b/.test(text);
    if (fits.length) return { answer: rows.length ? `${yes ? "Yes. " : ""}**${codes.size === 1 ? money([...codes][0], sum(rows, (e) => e.amount)) : show(sum(rows, (e) => sums.worth(e)))}** came in from **${names}** ${when.name}, ${rows.length === 1 ? `on ${day(rows[0].date)}` : `${rows.length} times`}${codes.size === 1 && ![...codes].includes(unit) ? `. That is about ${show(sum(rows, (e) => sums.worth(e)))}` : ""}.` : `${yes ? "No. " : ""}Nothing came in from **${names}** ${when.name}.` };
  }

  // ---- Which country the money went out in ----
  if (/\b(?:split|by|per|each|every|which)\b.*\bcountr(?:y|ies)\b/.test(text) && /\b(?:spen[dt]\w*|expenses?|costs?)\b/.test(text) && !span.assumed && !(/\b(?:our|we|family)\b/.test(text) && span.span.start.endsWith("-01-01") && span.span.end.endsWith("-12-31")) && !/\b(?:average|budget|compare|than|percent\w*)\b/.test(text)) {
    const rows = counted.filter((e) => e.type === "expense" && e.date >= span.span.start && e.date <= span.span.end && (!cats.length || cats.some((c) => c.id === e.category))), per = new Map();
    for (const e of rows) { const c = book.wallets.find((w) => w.id === e.wallet)?.country || ""; per.set(c, (per.get(c) || 0) + sums.worth(e)); }
    const all = sum(rows, (e) => sums.worth(e)), list = [...per].sort((a, b) => b[1] - a[1]);
    if (list.length) return { ...(/\b(?:our|we|family)\b/.test(text) ? { familys: true } : {}), answer: `Your spending${cats.length ? ` on ${cats.map((c) => clean(c.name)).join(" and ")}` : ""} by country, ${span.name}: **${show(all)}** in all.\n${list.map(([c, n]) => line(c ? countryName(c) : "No country", `${show(n)}${c && currencyOf(c) !== unit ? ` (${money(currencyOf(c), sums.convert(n, unit, currencyOf(c)))})` : ""}, ${Math.round((n / all) * 100)}%`)).join("\n")}` };
  }
  return null;
}
