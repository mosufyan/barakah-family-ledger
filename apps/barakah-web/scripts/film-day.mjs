// The day the website's clips and pictures are made on. With --import and FILM_SHIFT (in milliseconds),
// the made-up family's server lives on it too: the last days of a year, so that every month has something in it.
export const DAY = new Date("2026-12-28T10:30:00").getTime();
/** The Zakat guides are filmed a month later: from 2027 on, Zakat counts what people have in Daily. */
export const ZAKAT_DAY = new Date("2027-01-28T10:30:00").getTime();
/** Moves a page's or a program's clock by this much. Also run inside the browser, so it uses nothing from outside. */
export function clockTo(shift) {
  const Real = Date;
  globalThis.Date = class Date extends Real {
    constructor(...at) { if (at.length) super(...at); else super(Real.now() + shift); }
    static now() { return Real.now() + shift; }
  };
}
if (globalThis.process?.env.FILM_SHIFT) clockTo(Number(process.env.FILM_SHIFT));
