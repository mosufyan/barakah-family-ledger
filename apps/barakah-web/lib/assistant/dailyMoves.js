/**
 * Money going from one of their wallets to another, however it is said: "shift 10k from hdfc to cash india",
 * "put 200 towards hajj", "invested 1000 in the index fund", "paid 450 to the car loan". None of it is spending.
 * A wallet that is not certain is asked for. Pure text work on their own book.
 */
import { cents, countryOf, GROWS, moneyText, openWallets, usualCategory, usualWallet } from "../../src/daily/book.js";
import { MONEY } from "../../src/countries.js";
import { bareCountry, moneyNamed, namesSpending, takeChangeDay, takeCountry, takeDay, takeMoney } from "./dailyWords.js";
import { isLoan, walletAfter, walletsNamed } from "./walletSaid.js";
import { cleanLabel, digitsFromSpokenNumbers, parseWriteRequest, withoutCourtesies } from "./writeParse.js";

const VERB = /^(?:(?:i|we)(?:'ve| have)?\s+)?(?:just\s+)?(?:(mov(?:e|ed)|transfer(?:red)?|shift(?:ed)?)|(put|stash(?:ed)?|contributed?|set aside|chuck(?:ed)?)|(deposit(?:ed)?|top(?:ped)? up)|(add(?:ed)?)|(invest(?:ed)?)|(saved?)|(pa(?:y|id)|repa(?:y|id)|sen[dt])|(bought(?=\s+(?:\S*\d\S*\s+)?(?:(?:some|more|a|an|few|grams?|tolas?|units?|of|worth|dollars?|rupees?|in)\s+)*(?:(?:gold|silver)(?:\s+(?:coins?|bars?|biscuits?|etfs?))?|(?:\p{L}+\s+){0,2}(?:shares?|stocks?|etfs?|(?:mutual|index)\s+funds?)|crypto|bitcoin|ethereum|bonds?|sukuk)(?:\s*$|\s+(?:for|with|from|in|on|at|worth|today|yesterday)\b|\s*\W?\d)))|(lent|loaned))(?!\p{L})\s*/iu;
const KINDS = ["move", "put", "deposit", "add", "invest", "save", "pay", "buy", "lend"];
const EVERY = /\b(?:a|per|each|every) (?:day|week|fortnight|month|quarter|year)\b|\b(?:daily|weekly|monthly|yearly|annually)\b/i;
const NOT_MONEY = /\b(?:famil(?:y|y's)|ledger|household|barakah|fixed|budgets?|goals?|targets?|category|zakat assets?)\b/i;
const LOAN = /\b(?:loans?|debts?|mortgage|emi)\b/i;
const BACK = /\b(?:back|off|towards?|instal?ments?|emi|repa(?:y|id))\b/i;
const NOTHING = /\b(?:me|us|myself|ourselves|now|it|some|money|cash|extra|more|payments?|instal?ments?|back|off|over|aside|away|and|then)\b/gi;

const listed = (names) => (names.length > 1 ? `${names.slice(0, -1).join(", ")} or ${names.at(-1)}` : names[0] || "");
const ask = (message, more = {}) => ({ kind: "ask", message, spoken: "Which wallet? The names are on the screen.", ...more });
const say = (message, spoken) => ({ kind: "answer", message, spoken });

/** Money that came in and has to go back: never income, and never an expense. */
const BORROWED = /^(?:(?:i|we)(?:'ve| have)?\s+)?(?:just\s+)?borrowed\b/i;

/** What sort of move the words start like, or "". */
export function startsMove(text) {
  const said = withoutCourtesies(text), m = /\d/.test(digitsFromSpokenNumbers(said)) && !/\?\s*$/.test(said) && said.match(VERB);
  // "Save $10,000 in six years" is a goal: the time to do it in is not a wallet.
  if (/^\W*(?:i (?:want|need|would like) to |we (?:want|need) to )?save\b/i.test(said) && /\b(?:in|within|over|by)\s+(?:the next\s+)?(?:\d+|an?|a couple of|half an?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty)\s*(?:weeks?|months?|years?|yrs?)\b/i.test(digitsFromSpokenNumbers(said))) return "";
  if (BORROWED.test(said) && /\d/.test(digitsFromSpokenNumbers(said)) && !/\?\s*$/.test(said)) return "borrow";
  return m ? KINDS[m.slice(1).findIndex(Boolean)] : "";
}

/**
 * "Bought gold for 500" and "lent Bilal 200": the money may still be theirs, or it may be spent. One wallet that
 * plainly fits takes it; otherwise they are asked, with the choices that exist.
 */
function readKept(verb, spoken, { book, today, country }) {
  const money = String.raw`(?:(?:\p{Sc}|rs\.?)\s?)?\d[\d,.]*(?:\s?(?:k|lakhs?)\b)?(?:\s?(?:rupees?|rs|inr|dollars?|bucks|usd)\b)?`;
  const when = takeDay(spoken, today), text = when.rest.replace(/\s+/g, " ").trim(), day = when.day && when.day !== today ? ` on ${when.day}` : "";
  // "2 gold coins for 900": the price is what follows "for".
  const paid = text.match(new RegExp(String.raw`\b(?:for|at|worth)\s+(${money})`, "iu")) || (text.match(/\d[\d,.]*/g)?.length === 1 && !/\b\d+\s+(?:\p{L}+\s+)*(?:shares?|stocks?|coins?|bars?|biscuits?|units?|grams?|tolas?|etfs?|bonds?)\b/iu.test(text) ? text.match(new RegExp(`(${money})`, "iu")) : null);
  if (!paid) return null;
  const amount = paid[1].trim(), open = openWallets(book), source = walletAfter(text.replace(paid[0], " "), book, "from|out of|using|via", { list: open, country });
  const from = source.wallet ? ` from ${source.wallet.name}` : "", move = (name) => `Move ${amount}${from} to ${name}${day} in Daily`;
  const thing = cleanLabel(source.rest.replace(VERB, " ").replace(/\b(?:to|for|with|worth of|some)\b/gi, " ").replace(/\s+/g, " ").trim());
  if (!thing) return null;
  const name = thing.replace(/^\p{Ll}/u, (c) => c.toUpperCase()), spent = `Add ${amount} expense for ${verb === "lend" ? "money lent, " : ""}${name}${source.wallet ? ` from ${source.wallet.name}` : ""}${day} to Daily`;
  const kept = open.filter((w) => (verb === "buy" ? GROWS.includes(w.kind) : w.kind !== "debt" && /\b(?:lent|owe[sd]?|loans? to|receivable)\b/i.test(w.name)));
  if (verb === "buy") {
    if (!kept.length) return null;
    const fits = walletsNamed(thing.replace(/\b(?:coins?|bars?|biscuits?|shares?|stocks?)\b/gi, " ").trim() || thing, kept);
    if (fits.length === 1) return readMove(move(fits[0].name).replace(/ in Daily$/, ""), { book, today, country });
  }
  const pick = [[/\b(?:spen[dt]\w*|expense|paid|bought it)\b/i, spent]], choices = [...kept.slice(0, 5).map((w) => move(w.name)), spent];
  if (verb === "buy") return ask(`Is that money you put into an investment wallet, or is it spending? You can move it into ${listed(kept.map((w) => w.name))}, or add it as an expense.`, { spoken: "Was it an investment or spending? The choices are on the screen.", choices, fill: move, pick });
  return ask(`How should I record it? ${kept.length ? `You can move it into ${listed(kept.map((w) => w.name))}, so it still counts as yours, or add it as an expense.` : `Daily has no place of its own for money you lent. You can add it as an expense now, and as income when it comes back.\n\nTo keep counting it as yours, open Daily, go to Wallets, add one named “Lent to ${name}”, then ask me to move the money there.`}`, { spoken: "How should it be recorded? The choices are on the screen.", choices, fill: move, pick });
}

/** "Borrowed 300 from Uncle Tariq": what is owed to him grows, and the money lands in a wallet. */
function readBorrowed(spoken, { book, today, country }) {
  const open = openWallets(book), usual = open.find((w) => w.id === book.settings.wallet), when = takeDay(spoken, today);
  const lender = walletAfter(when.rest, book, "from|off", { list: open.filter((w) => w.kind === "debt"), country }), into = walletAfter(lender.rest, book, "into|to|in", { list: open.filter((w) => w.kind !== "debt"), country });
  const amount = lender.rest.match(/(?:\p{Sc}\s?)?\d[\d,.]*(?:\s?(?:rupees?|rs|inr|dollars?|bucks|usd|pounds?|quid)\b)?/iu)?.[0], to = into.wallet || usual;
  if (amount && lender.wallet && to) return readMove(`Move ${amount} from ${lender.wallet.name} to ${to.name}${when.day && when.day !== today ? ` on ${when.day}` : ""}`, { book, today, country });
  const who = cleanLabel(when.rest.match(/\b(?:from|off)\s+(?:my |our |the )?([\p{L}][\p{L}' ]{0,30})/iu)?.[1] || "").replace(/^\p{Ll}|(?<= )\p{Ll}/gu, (c) => c.toUpperCase());
  return say(`Money you borrowed is not income, because it has to go back. Daily keeps it as a debt:\n1. Open Daily, go to **Wallets**, and add one of the kind **Debt**${who ? `, named “${who}”` : ""}.\n2. Then tell me “move ${amount || "the amount"} from ${who || "that wallet"} to ${to?.name || "your bank"}”.\n\nWhat you owe then shows in your net worth, and goes down as you pay it back.`, "Borrowed money is kept as a debt. The steps are on the screen.");
}

/**
 * @param {string} text
 * @param {{ book: object, today: string, country?: string }} known
 * @returns {null | object} null when it is something else, such as money spent
 */
export function readMove(text, { book, today, country: shown = "" }) {
  const verb = startsMove(text);
  if (!verb || (verb !== "move" && NOT_MONEY.test(text))) return null;
  const spoken = digitsFromSpokenNumbers(withoutCourtesies(text)).replace(/[\s.!]+$/, "");
  if (verb === "borrow") return readBorrowed(spoken, { book, today, country: shown });
  if (verb === "buy" || verb === "lend") return readKept(verb, spoken, { book, today, country: shown });
  const { money: other, rest: plain } = takeMoney(spoken, book);
  const when = takeChangeDay(plain, today);
  const body = when.rest.replace(VERB, " ");
  const place = takeCountry(body, book, "in");
  const open = openWallets(book), debts = open.filter((w) => w.kind === "debt"), aside = open.filter((w) => !["spending", "cash"].includes(w.kind));

  const target = (words, country) => {
    const look = (leads, list, only) => walletAfter(words, book, leads, { list, country, only });
    if (verb === "move") return look("to|into|in|towards?", open);
    if (verb === "put") return look("in|into|to|towards?|for", open);
    if (verb === "deposit") { const one = look("in|into|to|towards?|for", open); return one.phrase ? one : walletAfter(`~ ${words}`, book, "~", { list: open, country }); }
    if (verb === "add") return look("to|into|towards?", aside);
    if (verb === "invest") return look("in|into|to|towards?|with", open.filter((w) => GROWS.includes(w.kind)));
    if (verb === "save") return look("in|into|to|towards?|for", open.filter((w) => w.kind === "savings" || GROWS.includes(w.kind)));
    const list = /^\W*(?:(?:i|we)\s+)?(?:just\s+)?sen/i.test(spoken) ? aside : debts;
    const straight = look("to|towards?|off|into", list);
    if (straight.phrase) return straight;
    const kept = look("into", aside);
    if (kept.phrase) return kept;
    const loan = look("on|for", list, (phrase) => LOAN.test(phrase));
    if (loan.phrase) return loan;
    // "Paid the car loan 450", "paid back Uncle Tariq 200".
    const first = walletAfter(`~ ${words}`, book, "~\\s+back|~\\s+off|~", { list, country, only: (phrase, after) => /^\s*(?:loan|debt|back|off|payment|instal?ment)?\s*(?:\p{Sc}|rs\.?)?\s*\d/iu.test(after) && (LOAN.test(phrase) || !namesSpending(book, phrase)) });
    return { ...first, rest: first.rest.replace(/~/g, " ") };
  };
  const source = (words, country) => walletAfter(words, book, "from|out of|using|via", { list: open, country });
  let to = target(place.country ? place.rest : body, place.country), from = source(to.rest, place.country), left = from.rest;
  // "To savings india": a country at the end says which one.
  const bare = place.country ? { country: "" } : bareCountry(left, book);
  if (bare.country) { to = target(body.replace(bare.said, " "), bare.country); from = source(to.rest, bare.country); left = from.rest; }

  // "Put 100 a month in the Hajj fund": one transfer that repeats is set up in Daily itself.
  if (EVERY.test(text)) {
    if (!to.wallet || /\b(?:for|over|in|after) (?:the next )?\d+ (?:years?|yrs?|months?)\b|%|\bpercent\b|\bby 20\d\d\b/i.test(spoken)) return null;
    return say(`I can add one transfer at a time, not one that repeats. To make it repeat, open Daily, choose **+**, then Transfer, pick **${to.wallet.name}** as the wallet it goes to, and choose how often it repeats. It is then added by itself each time.`, "A repeating transfer is set up in Daily itself: plus, Transfer, then how often it repeats.");
  }
  const parsed = parseWriteRequest(`add ${left}`);
  const amount = Number(parsed?.amount), rest = cleanLabel(String(parsed?.description || "")).replace(NOTHING, " ").replace(/\s+/g, " ").trim();
  const words = cleanLabel(rest);
  if (verb === "move" && !(amount > 0)) return { known: false, ...ask("How much should I move, and to which wallet? For example: “move 200 from Bank to Savings in Daily”."), spoken: "How much, and to which wallet?" };
  if (!(amount > 0)) return null;
  const day = when.day && when.day !== today ? ` on ${when.day}` : "";
  const unit = other ? ` ${other}` : /₹|\b(?:rupees?|rs|inr)\b/i.test(spoken) ? " rupees" : /\$|\b(?:dollars?|usd|bucks)\b/i.test(spoken) ? " dollars" : "";
  /** The whole request in plain words, for a button and for the answer to a question. */
  const again = (into, out) => `Move ${amount}${unit}${out ? ` from ${out}` : ""}${into ? ` to ${into}` : ""}${day}${words && verb !== "move" ? ` for ${words}` : ""}`;
  const choices = (names) => names.slice(0, 6).map((n) => `${n} in Daily`);

  // "Move" with neither wallet known could be something else, so it is not claimed as Daily's from another page.
  const known = Boolean(to.wallet || to.several.length || from.wallet || from.several.length);
  if (!to.wallet && !to.several.length) {
    if (["add", "pay"].includes(verb)) return null;
    const thing = cleanLabel(left.replace(/^.*?\b(?:in|into|to|towards?|for)\b/i, " ").replace(/(?:\p{Sc}\s*)?\d[\d.,]*/gu, " "));
    const kept = open.filter((w) => (verb === "invest" ? GROWS.includes(w.kind) : w.kind === "savings" || GROWS.includes(w.kind)));
    if (verb === "invest") {
      if (!kept.length) return null;
      if (kept.length === 1 && !words) to = { ...to, wallet: kept[0] };
      else return ask(words ? `Which wallet did it go into? I don't see one called “${words}”. You have ${listed(kept.map((w) => w.name)).replace(/ or (?=[^,]*$)/, " and ")}.` : `Which wallet did it go into: ${listed(kept.map((w) => w.name))}?`, { choices: choices(kept.map((w) => again(w.name, from.wallet?.name))), fill: (n) => again(n, from.wallet?.name) });
    } else if (verb !== "move") {
      const aims = /\b(?:in|into|to|towards?)\b/i.test(left);
      if (!aims || !thing || namesSpending(book, thing) || !["put", "save"].includes(verb)) return null;
      const spent = `Add ${amount}${unit} for ${thing}${day} to Daily`;
      return ask(`Is that money you moved into a wallet, or something you paid for? I don't see a wallet called “${thing}”.${kept.length ? ` You can move it into ${listed(kept.map((w) => w.name))}.` : " To keep money apart for it, open Daily, go to Wallets and add one of the kind Savings."}`, { choices: [...choices(kept.slice(0, 5).map((w) => again(w.name, from.wallet?.name))), spent], fill: (n) => again(n, from.wallet?.name), pick: [[/\b(?:paid|bought|spent|spending|expense|something i)\b/i, spent]] });
    } else return ask(`Which wallet should it go to? You have ${open.map((w) => w.name).join(", ")}.`, { known, spoken: "Which wallet should it go to? The names are on the screen.", choices: choices(open.filter((w) => w.id !== from.wallet?.id).map((w) => again(w.name, from.wallet?.name))), fill: (n) => again(n, from.wallet?.name) });
  }
  if (!to.wallet) return ask(`Which wallet should it go to: ${listed(to.several.map((w) => w.name))}?`, { choices: choices(to.several.map((w) => again(w.name, from.wallet?.name))), fill: (n) => again(n, from.wallet?.name), among: to.several.map((w) => w.id) });
  const into = to.wallet;
  // "Add 40 for lunch to savings" says what it was for, so it is no move.
  if (verb === "add" && words) return null;
  if (verb === "pay") {
    const loan = LOAN.test(to.phrase) || BACK.test(spoken) || (into.kind !== "debt") || !isLoan(into);
    if (words && !LOAN.test(to.phrase) && !BACK.test(spoken)) return null;
    if (!loan) return ask(`Is that a payment on ${into.name}, or something else you paid for?`, { choices: [`${again(into.name, from.wallet?.name)} in Daily`, `Add ${amount}${unit} for ${to.phrase}${day} to Daily`], pick: [[/\b(?:payment|loan|debt|repay\w*|pay(?:ing)? back|yes|yeah|first)\b/i, `${again(into.name, from.wallet?.name)} in Daily`], [/\b(?:something|else|paid|bought|spent|spending|no|second)\b/i, `Add ${amount}${unit} for ${to.phrase}${day} to Daily`]] });
  }
  if (["put", "deposit"].includes(verb) && ["spending", "cash"].includes(into.kind) && !from.wallet) {
    const others = open.filter((w) => w.id !== into.id && ["spending", "cash", "savings"].includes(w.kind) && countryOf(w) === countryOf(into));
    return ask(`Did that come from another of your wallets, or is it income into ${into.name}?`, { choices: [`Add income of ${amount}${unit} in ${into.name}${day} to Daily`, ...choices(others.slice(0, 4).map((w) => again(into.name, w.name)))], fill: (n) => again(into.name, n), pick: [[/\b(?:income|earned|salary|gift|new money)\b/i, `Add income of ${amount}${unit} in ${into.name}${day} to Daily`]] });
  }

  if (from.several.length) return ask(`Which wallet should it come from: ${listed(from.several.map((w) => w.name))}?`, { choices: choices(from.several.map((w) => again(into.name, w.name))), fill: (n) => again(into.name, n), among: from.several.map((w) => w.id) });
  const lost = !from.wallet && left.match(/\bfrom\s+(?:(?:my|the|our)\s+)?(\p{L}[\p{L}\p{N} '’]*)/iu)?.[1].trim();
  if (lost && !takeDay(`from ${lost}`, today).day) return ask(`Which wallet should it come from? I don't see one called “${lost.slice(0, 40)}”. You have ${open.filter((w) => w.id !== into.id).map((w) => w.name).join(", ")}.`, { choices: choices(open.filter((w) => w.id !== into.id && w.kind !== "debt").map((w) => again(into.name, w.name))), fill: (n) => again(into.name, n) });

  // With no wallet said, it leaves the usual one that keeps the same money.
  const usual = usualWallet(book, shown) ?? usualWallet(book), money = moneyNamed(spoken, { other, usual, open });
  const wanted = money || into.currency, spends = (w) => w.id !== into.id && w.currency === wanted;
  const out = from.wallet || [usual, usualWallet(book, countryOf(into))].find((w) => w && spends(w)) || open.find((w) => spends(w) && w.kind === "spending") || open.find((w) => spends(w) && w.kind === "cash") || (usual?.id === into.id ? null : money ? null : usual);
  const keeps = { INR: "rupees", USD: "dollars" }[money] ?? `${MONEY.get(money)?.name}s`;
  if (!out && money) return say(`None of your other wallets keeps ${keeps}. Say which wallet it leaves, and the amount in that wallet's money.`, "None of the other wallets keeps that money.");
  if (!out || out.id === into.id) return ask("Which wallet should it come from?", { choices: choices(open.filter((w) => w.id !== into.id && w.kind !== "debt").map((w) => again(into.name, w.name))), fill: (n) => again(into.name, n) });
  if (money && out.currency !== money) return say(`${out.name} does not keep ${keeps}. Name another wallet, or say the amount in its own money: ${moneyText(out.currency, amount)}?`.replace(/: [^:]*$/, "."), `${keeps} are not kept in that wallet.`);
  const note = words && !walletsNamed(words, [into, out]).length ? `${words[0].toUpperCase()}${words.slice(1)}`.slice(0, 200) : "";
  return { kind: "change", action: "add", entry: { type: "transfer", amount: cents(amount), wallet: out.id, to: into.id, category: usualCategory(book, "transfer"), date: when.day || today, note } };
}
