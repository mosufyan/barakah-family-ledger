/**
 * The rate of a transfer between two currencies. Nothing new is stored: the rate is what arrived against what was sent.
 * The iPhone app has the same rules in TransferRate.swift, tested with the same examples: change both together.
 */
import { digitsOf, MONEY } from "../countries.js";
import { coins, exchange, MOST_TYPED, moneyText, symbolOf, typedNumber, typedValue } from "./book.js";

const about = (money) => MONEY.get(money)?.about ?? 1;
/** The way round a rate reads well, "1 USD = 93.50 INR", whichever way the money goes. */
export const pairOf = (from, to) => (about(from) <= about(to) ? { one: from, more: to, ahead: true } : { one: to, more: from, ahead: false });
const arrives = (amount, rate, from, to) => coins(to, pairOf(from, to).ahead ? amount * rate : amount / rate);
const rateOf = (amount, arrived, from, to) => (pairOf(from, to).ahead ? arrived / amount : amount / arrived);

/** Today's rate for a pair, or null while either currency's own is not known. */
export function todaysRate(live, from, to) {
  const { one, more } = pairOf(from, to);
  return [one, more].every((x) => x === "USD" || live?.[x] > 0) ? exchange(live ?? {}, 1, one, more) : null;
}

/** The rate of the newest transfer between two currencies, either way. */
export function lastRate(book, from, to) {
  const money = new Map(book.wallets.map((w) => [w.id, w.currency]));
  let newest = null;
  for (const x of book.entries) {
    if (x.type !== "transfer" || !(x.amount > 0) || !(x.toAmount > 0)) continue;
    const [a, b] = [money.get(x.wallet), money.get(x.to)];
    if (!((a === from && b === to) || (a === to && b === from))) continue;
    if (!newest || x.date > newest.date || (x.date === newest.date && (x.at ?? 0) >= (newest.at ?? 0))) newest = { date: x.date, at: x.at, rate: rateOf(x.amount, x.toAmount, a, b) };
  }
  return newest?.rate ?? null;
}

const plainText = (value, digits) => value.toFixed(digits).replace(/\.?0+$/, "");
const rateText = (rate) => (rate > 0 && rate <= MOST_TYPED ? plainText(rate, rate < 1 ? 6 : 4) : "");
const sumText = (money, amount) => (Number.isInteger(amount) ? String(amount) : amount.toFixed(digitsOf(money)));
const placesOf = (rate) => (rate < 10 ? 4 : rate < 1000 ? 2 : 0);
function rateMoney(money, rate, places) {
  const lakhs = ["INR", "PKR", "BDT", "NPR"].includes(money);
  return symbolOf(money) + new Intl.NumberFormat(lakhs ? "en-IN" : "en-US", { minimumFractionDigits: Math.min(2, places), maximumFractionDigits: places }).format(rate);
}
/** "1 USD = ₹93.50" */
export const rateWords = (rate, from, to) => {
  const { one, more } = pairOf(from, to);
  return `1 ${one} = ${rateMoney(more, rate, placesOf(rate))}`;
};
/** "dollar", or the whole code when both currencies have the same word. */
function unitOf(one, more) {
  const [a, b] = [one, more].map((x) => (MONEY.get(x)?.name ?? x).split(" ").at(-1).toLowerCase());
  return a === b ? one : a;
}
/** "₹0.40 less per dollar than today's ₹93.50" */
export function compareWords(rate, today, from, to) {
  const { one, more } = pairOf(from, to);
  const places = placesOf(today);
  const round = (x) => Math.round(x * 10 ** places);
  const gap = (round(rate) - round(today)) / 10 ** places;
  return gap ? `${rateMoney(more, Math.abs(gap), places)} ${gap < 0 ? "less" : "more"} per ${unitOf(one, more)} than today's ${rateMoney(more, today, places)}` : "Same as today's rate";
}

/** What the form holds while a transfer between currencies is made or changed. */
export class TransferRate {
  mode = "today";
  /** Exact, where `rateText` is what its box shows. */
  rate = null;
  rateText = "";
  arrivedText = "";
  from = "";
  to = "";
  amount = null;
  /** What arrived was typed before any amount, so the amount decides the rate. */
  waits = false;
  first = null;

  /** @param {{ mine?: boolean, first?: { amount: number, toAmount?: number, arrived: number, from: string, to: string } }} o `first` is the saved transfer being changed */
  constructor({ mine = false, first } = {}) {
    this.mode = mine || first ? "mine" : "today";
    if (first?.amount > 0 && first.arrived > 0) this.first = { ...first, rate: rateOf(first.amount, first.arrived, first.from, first.to) };
  }

  /** Follows the two currencies and the amount sent. `start` gives the rate for a pair not seen yet. */
  follow(from, to, amount, start) {
    const samePair = (a, b) => (a === from && b === to) || (a === to && b === from);
    const fresh = !samePair(this.from, this.to);
    if (!fresh && from === this.from && amount === this.amount) return;
    // What was typed is in the other currency once the wallets are swapped.
    if (this.waits && from !== this.from) Object.assign(this, { waits: false, arrivedText: "" });
    Object.assign(this, { from, to, amount });
    if (fresh) {
      this.waits = false;
      this.#use(this.first && samePair(this.first.from, this.first.to) ? this.first.rate : start());
    } else if (this.waits && amount > 0) {
      this.rate = rateOf(amount, typedValue(this.arrivedText, to), from, to);
      this.rateText = rateText(this.rate);
    } else if (!this.waits) this.#fill();
  }
  #use(rate) {
    this.rate = rate > 0 ? rate : null;
    this.rateText = rateText(this.rate);
    this.#fill();
  }
  #fill() {
    const sum = this.amount > 0 && this.rate > 0 ? (this.#untouched() ? this.first.arrived : arrives(this.amount, this.rate, this.from, this.to)) : 0;
    this.arrivedText = sum > 0 && sum <= MOST_TYPED ? sumText(this.to, sum) : "";
  }
  #untouched() {
    const { first } = this;
    return Boolean(first) && first.from === this.from && first.to === this.to && first.amount === this.amount && first.rate === this.rate;
  }

  choose(mode, today) {
    this.mode = mode;
    if (mode === "mine" && !this.rate && !this.arrivedText) this.#use(today);
  }
  typeRate(text) {
    if (text === this.rateText) return;
    const rate = typedNumber(text);
    Object.assign(this, { rateText: text, rate: rate > 0 ? rate : null, waits: false });
    this.#fill();
  }
  typeArrived(text) {
    if (text === this.arrivedText) return;
    this.arrivedText = text;
    const arrived = typedValue(text, this.to);
    this.waits = arrived > 0 && !(this.amount > 0);
    this.rate = arrived > 0 && this.amount > 0 ? rateOf(this.amount, arrived, this.from, this.to) : null;
    this.rateText = rateText(this.rate);
  }

  /** What arrives, or null when it is not known yet. */
  arrived(today) {
    if (this.mode === "mine") return typedValue(this.arrivedText, this.to);
    return today > 0 && this.amount > 0 ? arrives(this.amount, today, this.from, this.to) : null;
  }
  /** What to keep with the transfer. One that nobody changed stays as it was, to the last digit. */
  toSave(today) {
    return this.mode === "mine" && this.#untouched() ? this.first.toAmount : this.arrived(today);
  }
  /** Why it cannot be saved yet, or nothing. */
  problem(today) {
    if (this.mode === "mine" && this.#untouched()) return "";
    if (this.mode === "today" && !(today > 0)) return "Today's rate is not available right now. Choose My rate and type it.";
    const typed = this.rateText.trim() || this.arrivedText.trim();
    if (this.mode === "mine" && !typed) return "Type the rate, or the amount that arrives.";
    if (this.mode === "mine" && !(this.rate > 0) && !this.waits) return "Use a number above 0.";
    if (!(this.amount > 0)) return "";
    const exact = this.mode === "mine" ? this.rate : today;
    const sum = arrives(this.amount, exact, this.from, this.to);
    if (!(exact <= MOST_TYPED) || sum > MOST_TYPED) return "That is more than Barakah can keep.";
    if (!(sum > 0)) return `Less than ${moneyText(this.to, 1 / 10 ** digitsOf(this.to))} would arrive. Check the amount and the rate.`;
    if (this.mode === "mine" && today > 0 && (exact > today * 100 || exact < today / 100)) return `That is very far from today's rate, ${rateWords(today, this.from, this.to)}. Check it.`;
    return "";
  }
  /** The line under the boxes: what is wrong, or how the rate compares. */
  words(today) {
    return this.problem(today) || (this.mode === "today" ? `${rateWords(today, this.from, this.to)} today` : today > 0 && this.rate > 0 ? compareWords(this.rate, today, this.from, this.to) : this.rate > 0 ? "Today's rate is not available to compare with." : "");
  }
}

/** The fee of a transfer, as an expense of its own on the same day and in the wallet it was sent from. */
export function feeEntry(book, transfer, amount, id, usual) {
  const fees = book.categories.find((c) => c.id === "fees" && !c.removed);
  return { id, type: "expense", amount, wallet: transfer.wallet, category: fees?.id ?? usual, note: "Transfer fee", date: transfer.date, ...(transfer.now ? { now: true } : {}) };
}

const KEY = "barakah-transfer-rate";
/** Whether someone used their own rate last time. Kept on this device only. */
export const usedMyRate = () => {
  try {
    return localStorage.getItem(KEY) === "mine";
  } catch {
    return false;
  }
};
export const rememberRate = (mode) => {
  try {
    localStorage.setItem(KEY, mode);
  } catch {
    // A browser that keeps nothing opens on today's rate.
  }
};
