/**
 * Entries that an earlier version of Daily copied in from the yearly pages, once.
 * Each kept an id made from the entry it came from, so sending that year back to
 * Barakah replaces the typed entry instead of counting the same money twice.
 * The website and the iPhone app both use this file.
 */
import { listFor } from "../homes.js";
import { fromDaily, short } from "./send.js";

const TYPES = ["expense", "income", "invest"];

/** The id a copied entry was given. */
export const copyId = (year, country, type, id) => `barakah-${year}${country}${type.slice(0, 3)}-${short(id)}`;

/** Typed entries that were copied into this Daily, so bringing the year back replaces them and counts nothing twice. */
export function copiedBefore(state, ids, country, year) {
  const had = new Set(ids);
  const from = state.years?.[String(year)];
  return !from ? [] : TYPES.flatMap((type) => listFor(from, country, type).filter((x) => !fromDaily(x) && had.has(copyId(year, country, type, x.id))).map((x) => x.id));
}
