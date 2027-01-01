/** What a form can ask that needs no sums from Daily: zakat, dates, exchange rates, people and how the app works. */
import { MONEY, currencyOf } from "../../src/countries.js";
import { moneyText } from "../../src/daily/book.js";
import { homesOf } from "../../src/homes.js";
import { normalizeState } from "../../src/model.js";
import { ROLES } from "../../src/roles.js";
import { islamicName, nextZakatDue } from "../../src/zakat.js";
import { guidesFor } from "../../src/guides.js";
import { aiAnswer } from "./dataAnswers.js";
import { answerForm } from "./formAnswer.js";
import { familyFigures, inside, sumOf } from "./formFigures.js";
import { daysOf, dayName, islamicDays, nextRamadan } from "./formTime.js";
import { ledgerZakatDue, meantYearId } from "./ledgerTools.js";
import { amountNumber } from "./llmPrivacy.js";
import { moneySaid } from "./moneySaid.js";

const lines = (...list) => list.flat().filter((x) => x !== null && x !== undefined && x !== false).join("\n");
const A_MONTH = { day: 365 / 12, week: 52 / 12, month: 1, year: 1 / 12, "": 1, time: 1 };
const about = (day, today) => { const n = Math.round((Date.parse(day) - Date.parse(today)) / 864e5); return n > 0 ? `, ${n} ${n === 1 ? "day" : "days"} from now` : n < 0 ? `, ${-n} ${n === -1 ? "day" : "days"} ago` : ", today"; };
/** The household's own money: what the person's Daily adds up in, when the household uses it, or its first country's. */
const homeMoney = (ledger, book) => { const monies = homesOf(ledger).map(currencyOf), own = book?.settings?.currency; return monies.includes(own) ? own : monies[0] || "USD"; };

function zakat(form, { ledger: raw, book, today, restore }) {
  const ledger = normalizeState(raw), family = familyFigures(raw, today, book?.settings?.currency), thing = form.things[0], word = thing ? thing.english || restore(thing.said) : "";
  // Fitrah and the like have their own name in the records. All of zakat would be another answer.
  if (thing && !/zaka/i.test(word) || thing && /fit[rt]a?h?|fitr/i.test(word)) { if (form.topic === "paid") return { form: { ...form, ask: "total", topic: "", measure: "spending" } }; if (!["rule", "counts"].includes(form.topic)) return { read: `is zakat due on ${word}?` }; }
  if (["rule", "counts"].includes(form.topic)) return { read: word && form.topic === "rule" ? `is zakat due on ${word}?` : "how is our zakat worked out?" };
  const year = meantYearId(ledger, form.when.period === "last_year" ? String(Number(today.slice(0, 4)) - 1) : form.when.period === "range" ? (form.when.from || form.when.to).slice(0, 4) : "", today) || today.slice(0, 4);
  const unit = form.currency || homeMoney(ledger, book), z = ledgerZakatDue(raw, year), money = (usd) => moneyText(unit, family.convert(usd, "USD", unit)).replace(/[.]0+$/, "");
  const rule = Object.values(ledger.years || {}).map((y) => y?.zakatRules?.due).filter(Boolean).at(-1), next = nextZakatDue(ledger.years?.[year]?.zakatRules?.due || rule, today), date = next ? `Your next zakat date is **${dayName(next.on)}**${next.islamic ? `, ${islamicName(next.islamic)}` : ""}${about(next.on, today)}.` : "No zakat date is set. Choose it on the **Zakat** page.";
  const head = `Zakat, our household, ${year}`, wealth = z.totalUsd > 0;
  if (form.topic === "date") return lines("Zakat date, our household", "", date);
  if (form.topic === "paid") {
    const period = daysOf(form.when, today) || daysOf({ period: "this_year" }, today), rows = inside(family.rows("expense", unit), period).rows.filter((r) => r.ids.includes("zakat") || /\bzakat/i.test(r.names.join(" ")));
    return lines(`Zakat paid, our family, ${period.name}`, "", `**${moneyText(unit, sumOf(rows)).replace(/[.]0+$/, "")}**${rows.length ? "" : ". Nothing is written down as zakat for that time."}`, `This is what Family has under Zakat.`);
  }
  if (!wealth) return lines(head, "", "Nothing is on the **Zakat** page yet, so I can't work it out. Add what you own there, such as cash, savings and gold.");
  if (form.topic === "nisab") return lines(`Nisab, our household, ${year}`, "", z.nisabUsd > 0 ? `Nisab is about **${money(z.nisabUsd)}** today${z.nisabGrams ? `, the price of ${z.nisabGrams} grams` : ""}. What counts for zakat is **${money(z.totalUsd)}**, so you are **${z.belowNisab ? "below it: no zakat is due" : "above it: zakat is due"}**.` : `Set the price of gold or silver on the **Zakat** page, and I can say what nisab is. What counts is ${money(z.totalUsd)}.`);
  if (form.topic === "enough") {
    const a = form.amounts[0], text = a ? restore(a.n) : "", n = a ? amountNumber(text) : null, code = n === null ? "" : moneySaid(text, unit).code || unit;
    if (n === null || !Number.isFinite(n)) return null;
    const year12 = family.convert(n, code, unit) * A_MONTH[a.per || "month"] * 12, due = family.convert(z.dueUsd, "USD", unit), say = (x) => moneyText(unit, x).replace(/[.]0+$/, "");
    return lines(head, "", `${say(year12)} in a year ${year12 >= due ? `**covers it**: ${say(due)} is due` : `is **${say(due - year12)} short** of the ${say(due)} due`}. That takes ${say(due / 12)} a month.`);
  }
  return lines(head, "", z.belowNisab ? `**Nothing is due**: what counts is ${money(z.totalUsd)}, below nisab.` : `**${money(z.dueUsd)}** is due: ${z.rate ? `${Math.round(z.rate * (z.rate < 1 ? 1e4 : 100)) / 100}%` : "2.5%"} of ${money(z.totalUsd)}.`, !z.belowNisab && `- **Paid:** ${money(z.paidUsd || 0)}\n- **Left to pay:** ${!z.frozen?.settled && z.dueUsd - (z.paidUsd || 0) > 0.004 ? money(z.dueUsd - (z.paidUsd || 0)) : "nothing"}${!z.frozen?.settled && (z.paidUsd || 0) - z.dueUsd > 0.004 ? `. Your family paid **${money(z.paidUsd - z.dueUsd)}** more than is due for ${year}` : ""}`, "", date);
}

const DAYS = { ramadan: ["Ramadan", "starts"], ramadan_end: ["Ramadan", "ends"], eid_fitr: ["Eid al-Fitr", "is"], eid_adha: ["Eid al-Adha", "is"], hajj: ["Hajj", "starts"] };
function islamicDate(form, { today }) {
  const from = form.when.period === "range" ? (form.when.from || form.when.to).slice(0, 4) : form.when.period === "next_year" ? String(Number(today.slice(0, 4)) + 1) : form.when.n > 1900 ? String(form.when.n) : form.when.period === "last_year" ? String(Number(today.slice(0, 4)) - 1) : "", now = Number(today.slice(0, 4));
  const on = (topic) => {
    const day = (y) => { const kind = topic.startsWith("ramadan") ? "ramadan" : topic === "hajj" ? "eid_adha" : topic, d = islamicDays(kind, y, today); return !d ? "" : topic === "ramadan_end" ? d[1] : topic === "hajj" ? new Date(Date.parse(d[0]) - 2 * 864e5).toISOString().slice(0, 10) : d[0]; };
    if (from) return day(Number(from));
    if (topic === "ramadan") return nextRamadan(today)?.[0];
    return [now, now + 1].map(day).find((d) => d && d >= today) || day(now + 1);
  };
  const topic = form.topic === "eid" || !form.topic ? (on("eid_fitr") < on("eid_adha") ? "eid_fitr" : "eid_adha") : form.topic, day = on(topic), [name, does] = DAYS[topic];
  return day ? lines(`${name}${from ? ` in ${from}` : ""}`, "", `${name} ${does} on about **${dayName(day)}**${about(day, today)}. It can be a day either way: this is the Umm al-Qura calendar, and many places wait for the moon to be seen.`) : null;
}

function convert(form, { ledger: raw, book, rates, today, restore }) {
  const ledger = normalizeState(raw), monies = [...new Set([homeMoney(ledger, book), ...homesOf(ledger).map(currencyOf)])], a = form.amounts.find((x) => x.unit === "money"), text = a ? restore(a.n) : "", n = a ? amountNumber(text) : 1;
  const perDollar = (code) => (code === "USD" ? 1 : Number(rates?.[code]) || MONEY.get(code)?.about), swap = (x, x1, x2) => (x / perDollar(x1)) * perDollar(x2);
  if (n === null) return null;
  const from = (a && [...monies.map((own) => moneySaid(text, own).code)].find(Boolean)) || form.countries.map(currencyOf).find((c) => c !== form.currency) || (a ? monies[0] : monies.find((c) => c !== form.currency && c !== monies[0]) || "USD");
  const to = form.currency && form.currency !== from ? [form.currency] : [...new Set([...form.countries.map(currencyOf), ...monies])].filter((c) => c !== from);
  if (!to.length) return null;
  return lines(`${moneyText(from, n)} in other money, ${dayName(today)}`, "", to.map((c) => `**${moneyText(from, n)}** is about **${moneyText(c, swap(n, from, c))}**.`), a ? null : `And ${moneyText(to[0], 1)} is about ${moneyText(from, swap(1, to[0], from))}.`, "", "This is today's usual rate. A bank or an exchange shop gives a little less.");
}

function people({ members = [], member }) {
  if (!members.length) return null;
  return lines(`Your household, ${members.length} ${members.length === 1 ? "person" : "people"}`, "", members.map((m) => `- **${m.name}**${m.id === member?.id ? " (you)" : ""}, ${ROLES[m.role]?.name || "Viewer"}`));
}

/** Buying gold or bitcoin, and what is halal: a careful answer that takes no side. What they hold is shown, for they asked about their money. */
function advice(form, { book, rates, ledger, member, members, today, restore, app, smart }) {
  const words = form.things.map((t) => `“${restore(t.said)}”`).join(" and "), known = { book, rates, ledger, member, members, today, restore, app, smart };
  const held = book?.wallets?.some((w) => ["investing", "retirement"].includes(w.kind)) ? answerForm({ ...form, ask: "balance", topic: "", whose: "me", person: "", things: [], than_things: [], except: [], measure: "investments", of: "", countries: [], amounts: [], by: "", order: "", also: [], when: { period: "", n: 0, from: "", to: "" }, than_when: { period: "", n: 0, from: "", to: "" } }, known) : "";
  return lines(`Investing${words ? `, ${words}` : ""}`, "", "**I can't tell you what to buy, sell or keep**, and I don't rule on what is halal.", "", "- **Halal or not:** scholars differ on some investments, bitcoin and other crypto among them. Ask a scholar you trust, and look for one with a Shariah board's ruling you can read.", "- **Wise or not:** prices can fall as well as rise. A licensed adviser can look at your whole position. Money you may need soon, and an emergency fund, are usually kept out of it.", typeof held === "string" && held ? `\nWhat you have now:\n\n${held}` : null, "", "I can work out the figures: ask what an amount a month comes to at a rate you name, or whether you can afford it.");
}

/** The questions the Guide and Barakah's usual steps already answer, in the words they know. */
const READ = {
  admin_privacy: "can the Barakah admin see my data?", security: "is my data safe?", see_mine: "who can see my Daily?", abilities: "what can you do?", devices_used: "can I use Barakah on my phone and computer?", leave: "how do I leave the household?", photo_bill: "can you read a receipt from a photo?",
  add_expense: "how do I add an expense?", add_wallet: "how do I add a wallet?", password: "I forgot my password", daily_family: "what is the difference between Daily and Family?", contributor: "what can a Contributor do?", viewer: "what can a Viewer do?", editor: "what can an Editor do?", owner: "what can the owner do?",
  my_role: "what am I allowed to do here?", countries: "how do I add a country?", wrong_balance: "my balance is wrong, how do I fix it?",
};
const TOLD = {
  bank_link: "**No. Barakah does not connect to your bank**, and it reads no bank messages or emails. What is in Daily is what you type, tell me, or bring in yourself: open **Daily tools › Import** and choose a CSV or Excel file from your bank.",
  other: "I don't have an answer for that part of Barakah. The **Guide** shows how each part works, step by step. Ask me again with the name of the page or button, and I will look once more.",
  offline: "**You need the internet.** Barakah saves to your household's own place on the server, and I work out answers there, so nothing can be added, changed or asked without a connection. Write it down, and add it when you are back online: you can give it the right day.",
  languages: "Write to me in **English** for the best answers. I also understand many questions in Hindi, Urdu and Arabic, in their own letters or in Latin ones. My answers are mostly in English.",
  see_part: "**Not by country.** What someone sees goes by the page:\n- **Family and Zakat:** everyone in the household sees all countries. Their role decides whether they can also change them.\n- **Your Daily:** only you, until you share it. Under **Daily tools › Sharing** you can choose who sees it, and keep wallets out of it under **Private wallets**. To hide a country there, make its wallets private.",
  household_owner: "Only the Barakah admin can hand a household to someone else, when the household asks for it. The new owner has to be in the household already. **Nothing changes for 7 days**, so today's owner can see it coming and stop it.\n\nIf someone only needs to add and change things, make them an **Editor** under **Manage household › People** instead.",
  refund: "Add it as **income** in Daily, on the day it came back, with the category **Refund** and the wallet it went into. Or tell me, for example “got a refund of 40 from the shoe shop”. If the purchase was a mistake and never went out, delete the purchase instead.",
  goal: "A goal belongs to a savings wallet:\n1. Open **Daily**, then **Wallets**.\n2. Open the wallet you save in, or add one, and choose **Edit**.\n3. Type the amount under **Goal** and save.\n\nThen ask me how far it is, or how much to put in each month.",
  bill_reminder: "**On an iPhone you can set your own reminders**: tap your profile button at the top, then Notifications. On the website you can be told about changes in Family, not about bills.\n\nTo have a bill add itself on its day, set it to repeat: open the transaction in Daily and choose how often under **Repeat**. Ask me “what bills are coming up?” at any time.",
  undo: "A transaction that was deleted can't be brought back, so I always ask before I delete one. Add it again with its own day, amount and category. If you exported a backup before, an Owner or Editor can bring it back under **Reports and backup**.",
};
function help(form, { app = "", member, smart }) {
  const { topic } = form;
  if (topic === "ai_privacy") return `Your words and AI\n\n${aiAnswer(smart)}`;
  if (TOLD[topic]) return TOLD[topic];
  if (READ[topic]) return { read: READ[topic] };
  const guide = topic && [...guidesFor(app === "ios" ? "ios" : "web", member?.role), ...guidesFor("ios", member?.role), ...guidesFor("web", "owner")].find((g) => g.id === topic);
  return guide ? { read: `How do I ${guide.title}?` } : null;
}

/** What such an answer took no notice of is said, as formAnswer.js does. */
const whole = (work, uses) => (form, known) => {
  const found = work(form, known);
  if (found?.form) return answerForm(found.form, known);
  if (typeof found !== "string") return found;
  const amounts = form.amounts.slice(uses(form)), over = [...amounts.map((a) => a.n), ...form.except.map((t) => t.said)].map((t) => `“${known.restore(t)}”`);
  return over.length ? `${found}\n\n_I have not used ${over.join(" and ")} in this._` : found;
};
export const MORE = { zakat: whole(zakat, (f) => (f.topic === "enough" ? 1 : 0)), islamic_date: whole(islamicDate, () => 9), convert: whole(convert, () => 1), people: (_, known) => people(known), help, advice: whole(advice, () => 0) };
