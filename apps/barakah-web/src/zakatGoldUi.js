/** One weight of gold or silver for Zakat from 2027 on: today's price or one's own, how much of it to count, and what was bought since. */
import { MONEY, flagOf } from "./countries.js";
import { moneyText, typedNumber } from "./daily/book.js";
import { sheet } from "./daily/forms.js";
import { icon } from "./daily/icons.js";
import { escapeAttr as a, escapeHtml as e } from "./escapeHtml.js";
import { homeName } from "./homes.js";
import { adjustedRateFromPercent, GOLD_KARATS, LIVE_RATE_PERCENT_PRESETS, metalFinalAmount, normalizeGoldKarat, percentOfLiveRate, rateForKarat, zakatMetal } from "./metals.js";

const MOST_GRAMS = 1e7, MOST_PRICE = 1e9;
const plain = (n) => (n > 0 ? String(Number(n.toFixed(4))) : "");

/** What the typed fields come to, and what is wrong with them. `amount` is what is saved: it leaves new grams out, and the sheet adds them where new money counts. */
export function metalSum({ grams, fresh, price, percent, metal = "gold", kept = 0, newCounts = false }) {
  const read = (text) => (String(text ?? "").trim() === "" ? 0 : typedNumber(text));
  const [g, f, p, share] = [read(grams), read(fresh), read(price), typedNumber(percent ?? "")];
  const problem = g === null || g < 0 || g > MOST_GRAMS ? "Type the weight in grams, such as 12.5."
    : !g && !kept ? "Type the weight in grams."
      : f === null || f < 0 ? "Type the grams you bought since, or leave it empty."
        : f > (g || 0) ? "You can’t have bought more than the whole weight."
          : g && (p === null || p <= 0 || p > MOST_PRICE) ? `Look up today’s price of ${metal}, or type your own.`
            : share === null || share < 1 || share > 100 ? "How much to count is a number from 1 to 100." : "";
  const rate = share === 100 ? null : adjustedRateFromPercent(p || 0, share ?? 0);
  const of = (percentage, all = newCounts) => metalFinalAmount({ grams: Math.max(0, (g || 0) - (all ? 0 : f || 0)), liveRatePerGram: p || 0, adjustedRatePerGram: percentage === 100 ? null : adjustedRateFromPercent(p || 0, percentage) });
  return { problem, grams: g || 0, fresh: f || 0, price: p || 0, share, rate, full: g ? of(100) : kept, counts: !g ? kept : share === null ? 0 : of(share), amount: !g ? kept : share === null ? 0 : of(share, false), of };
}

/**
 * @param {{ category: string, label: string, item?: object | null, country: string, currency: string, homes: string[], currencies: string[], year: string,
 *   zakatRate: number, newCounts: boolean, price: (metal: string, currency: string) => Promise<number>, save: (row: object) => void | Promise<void>, drop?: () => void | Promise<void> }} o
 *   `price`: a gram of the pure metal in that currency
 */
export function openMetal(o) {
  const was = o.item, metal = zakatMetal(o.category), gold = metal === "gold";
  const own = was?.ownPrice === true;
  const share = Number(was && was.adjustedRatePerGram != null ? was.adjustPercent ?? percentOfLiveRate(was.liveRatePerGram, was.adjustedRatePerGram) ?? 100 : 100);
  const usual = LIVE_RATE_PERCENT_PRESETS.includes(share);
  const now = {
    grams: plain(Number(was?.grams) || 0), fresh: plain(Number(was?.newGrams) || 0), karat: normalizeGoldKarat(was?.karat || "24"), by: own ? "own" : "live",
    own: own ? plain(Number(was.liveRatePerGram)) : "", percent: usual ? String(share) : "other", other: usual ? "" : plain(share),
    country: was?.country || o.country, currency: was?.currency || o.currency, notes: was?.notes || "",
  };
  const purity = () => (gold ? GOLD_KARATS.find((k) => k.id === now.karat).purity : 1);
  // A gram of the pure metal, in the money chosen. What was saved is used until a new price is looked up.
  let pure = was && !own ? (Number(was.liveRatePerGram) || 0) / purity() : 0, fromToday = false, asked = 0, looking = false, problem = "";
  const kept = was && !(Number(was.grams) > 0) ? Number(was.amount) || 0 : 0;
  const live = () => (gold ? rateForKarat(pure, now.karat) : Number(pure.toFixed(4)));
  const say = (n) => moneyText(now.currency, n);
  const sum = () => metalSum({ grams: now.grams, fresh: now.fresh, price: now.by === "own" ? now.own : live(), percent: now.percent === "other" ? now.other : now.percent, metal, kept, newCounts: o.newCounts });
  let redraw = () => {};
  const look = async () => {
    const mine = ++asked;
    [looking, problem] = [true, ""];
    redraw();
    try {
      const got = await o.price(metal, now.currency);
      if (mine !== asked) return;
      [pure, fromToday] = [got, true];
    } catch {
      if (mine !== asked) return;
      problem = "Today’s price could not be looked up. Try again, or type your own.";
    }
    looking = false;
    redraw();
  };
  const select = (name, label, options, chosen) => `<label class="d-field"><span>${label}</span><select name="${name}">${options.map(([id, text]) => `<option value="${a(id)}" ${id === chosen ? "selected" : ""}>${e(text)}</option>`).join("")}</select></label>`;
  const typed = (name, label, value, hint, unit, first = "") => `<label class="d-field"><span>${label}</span><span class="zk-unit"><input name="${name}" inputmode="decimal" autocomplete="off" maxlength="16" value="${a(value)}" placeholder="0" ${first} /><span aria-hidden="true">${e(unit)}</span></span>${hint ? `<small>${hint}</small>` : ""}</label>`;
  const body = () => {
    const x = sum(), symbol = MONEY.get(now.currency).symbol.trim();
    const shares = LIVE_RATE_PERCENT_PRESETS.map((n) => `<label><input type="radio" name="percent" value="${n}" ${now.percent === String(n) ? "checked" : ""} /><span><b>${n}%</b>${n === 100 ? "<small>The full price</small>" : ""}</span><strong>${e(say(x.of(n)))}</strong></label>`).join("");
    return `<div class="d-big zk-metal-sum"><strong>${e(say(x.counts))}</strong><p>Zakat on it: ${e(say(x.counts * o.zakatRate))}</p></div>
      <h3 class="zk-head">How much you have</h3>
      ${typed("grams", "Weight", now.grams, kept && !x.grams ? "Saved as an amount without a weight. Type the weight to follow the price." : "", "grams", "data-first")}
      ${gold ? select("karat", "Purity", GOLD_KARATS.map((k) => [k.id, k.label]), now.karat) : ""}
      ${typed("fresh", "Bought since last Zakat day", now.fresh, o.newCounts ? "Counted too, because you chose to count new money" : "Not counted until next year", "grams")}
      <h3 class="zk-head">Price per gram</h3>
      <div class="d-segments is-plain" role="radiogroup" aria-label="Price per gram">${[["live", "Live price"], ["own", "My own price"]].map(([id, text]) => `<label><input type="radio" name="by" value="${id}" ${now.by === id ? "checked" : ""} /><span>${text}</span></label>`).join("")}</div>
      ${now.by === "own" ? typed("own", "Your price", now.own, `For 1 gram of your ${gold ? `${now.karat} karat gold` : "silver"}. It stays until you change it.`, symbol) : ""}
      <div class="d-pair"><span>${now.by === "own" ? "Live price, to compare" : gold ? `Gold, ${now.karat} karat` : "Silver"}</span><strong>${pure ? e(say(live())) : "Not known yet"}</strong></div>
      <button type="button" class="d-link zk-link" data-go="price" ${looking ? "disabled" : ""}>${icon("repeat")}${looking ? "Looking it up…" : pure ? "Update the price" : "Look up today’s price"}</button>
      ${problem ? `<p class="zk-small is-bad" role="alert">${e(problem)}</p>` : ""}
      <p class="zk-small">From xaus.com${fromToday ? ", looked up just now" : ""}. Nothing about your household is sent.</p>
      <fieldset class="zk-shares"><legend class="zk-head">How much to count</legend>${shares}
        <label><input type="radio" name="percent" value="other" ${now.percent === "other" ? "checked" : ""} /><span><b>Your own percentage</b><small>Any number from 1 to 100</small></span>${now.percent === "other" ? `<strong>${e(say(x.counts))}</strong>` : ""}</label></fieldset>
      ${now.percent === "other" ? typed("other", "Count", now.other, "", "%") : ""}
      <p class="zk-small">Many people count less than the full price, because a jeweller pays less when you sell. Ask a scholar you trust.</p>
      <div class="d-pair"><span>Full value</span><strong>${e(say(x.full))}</strong></div><div class="d-pair is-strong"><span>Counts for Zakat</span><strong>${e(say(x.counts))}</strong></div>
      ${select("country", "Where it is", [...new Set([...o.homes, now.country])].filter(Boolean).map((id) => [id, `${flagOf(id)} ${homeName(id)}`]), now.country)}
      ${select("currency", "Currency", [...new Set([...o.currencies, now.currency])].map((id) => [id, MONEY.get(id).name]), now.currency)}
      <label class="d-field"><span>Note</span><input name="notes" maxlength="200" autocomplete="off" value="${a(now.notes)}" placeholder="Optional" /></label>`;
  };
  return sheet({
    title: o.label, save: "Save", body,
    read: (form) => {
      for (const name of ["grams", "fresh", "own", "other", "karat", "country", "currency", "notes"]) if (form.elements[name]) now[name] = form.elements[name].value;
      for (const name of ["by", "percent"]) now[name] = form.querySelector(`[name="${name}"]:checked`)?.value ?? now[name];
    },
    on: (event, draw) => {
      redraw = draw;
      if (event.type === "click") return void (event.target.closest('[data-go="price"]') && !looking && look());
      const { name } = event.target;
      if (name === "notes") return;
      // Each money has a price of its own.
      if (name === "currency") { [pure, fromToday, now.own] = [0, false, ""]; return void look(); }
      draw();
      if (name === "by" && now.by === "live" && !pure && !looking) void look();
    },
    start: (draw) => {
      redraw = draw;
      if (!pure) void look();
    },
    submit: async () => {
      const x = sum();
      if (x.problem) throw new Error(looking && now.by === "live" && !pure ? "Today’s price is still being looked up." : x.problem);
      await o.save({
        category: o.category, label: was?.label || o.label, amount: x.amount, currency: now.currency, country: now.country, notes: now.notes,
        grams: x.grams, newGrams: x.fresh, ownPrice: now.by === "own", liveRatePerGram: x.price, adjustedRatePerGram: x.rate, adjustPercent: x.rate === null ? null : x.share, karat: gold ? now.karat : "", counts: was?.counts ?? null,
      });
    },
    ...(o.drop ? { remove: { name: `Delete this ${metal}`, title: `Delete this ${metal}?`, words: `It no longer counts in Zakat for ${o.year}. Earlier years stay as they are.`, yes: "Delete", run: o.drop } } : {}),
  });
}
