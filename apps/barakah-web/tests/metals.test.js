import { describe, expect, it } from "vitest";
import {
  TROY_OZ_GRAMS,
  adjustedRateFromPercent,
  fetchMetalRatePerGram,
  isMetalZakatCategory,
  metalCalculatedAmount,
  metalFinalAmount,
  normalizeGoldKarat,
  percentOfLiveRate,
  rateForKarat,
} from "../src/metals.js";

describe("metal zakat helpers", () => {
  it("recognizes only gold and silver", () => {
    expect(isMetalZakatCategory("gold")).toBe(true);
    expect(isMetalZakatCategory("silver")).toBe(true);
    expect(isMetalZakatCategory("cash")).toBe(false);
    expect(isMetalZakatCategory("stocks")).toBe(false);
  });

  it("scales 24K rate to 22K and 18K", () => {
    expect(normalizeGoldKarat("22k")).toBe("22");
    expect(rateForKarat(240, "24")).toBe(240);
    expect(rateForKarat(240, "22")).toBe(220);
    expect(rateForKarat(240, "18")).toBe(180);
  });

  it("calculates amount from grams × live rate", () => {
    expect(metalCalculatedAmount({ grams: 120, liveRatePerGram: 78.42 })).toBe(9410.4);
  });

  it("uses adjusted rate for final value when provided", () => {
    expect(
      metalFinalAmount({
        grams: 120,
        liveRatePerGram: 78.42,
        adjustedRatePerGram: 75,
      })
    ).toBe(9000);
  });

  it("falls back to live rate when adjust is empty", () => {
    expect(
      metalFinalAmount({
        grams: 10,
        liveRatePerGram: 100,
        adjustedRatePerGram: "",
      })
    ).toBe(1000);
    expect(
      metalFinalAmount({
        grams: 10,
        liveRatePerGram: 100,
        adjustedRatePerGram: null,
      })
    ).toBe(1000);
  });

  it("derives adjusted rate from a percent of live", () => {
    expect(adjustedRateFromPercent(100, 80)).toBe(80);
    expect(adjustedRateFromPercent(117.35, 90)).toBe(105.615);
    expect(adjustedRateFromPercent(100, null)).toBe(null);
    expect(percentOfLiveRate(100, 80)).toBe(80);
  });
});

describe("fetchMetalRatePerGram", () => {
  it("reads gold per gram and applies karat", async () => {
    const fetchImpl = async () => ({
      ok: true,
      json: async () => ({
        xau: { price: 240, currency: "USD", unit: "gram" },
        silver_usd_oz: 43.23,
        fx_rate: 1,
      }),
    });
    const r24 = await fetchMetalRatePerGram({
      metal: "gold",
      currency: "USD",
      karat: "24",
      fetchImpl,
    });
    expect(r24.ratePerGram).toBe(240);
    const r22 = await fetchMetalRatePerGram({
      metal: "gold",
      currency: "USD",
      karat: "22",
      fetchImpl,
    });
    expect(r22.ratePerGram).toBe(220);
    expect(r22.karat).toBe("22");
  });

  it("refuses rupee silver without an exchange rate, instead of counting dollars as rupees", async () => {
    const fetchImpl = async () => ({ ok: true, json: async () => ({ silver_usd_oz: 31.1034768 }) });
    await expect(fetchMetalRatePerGram({ metal: "silver", currency: "INR", fetchImpl })).rejects.toThrow("exchange rate");
    expect((await fetchMetalRatePerGram({ metal: "silver", currency: "USD", fetchImpl })).ratePerGram).toBe(1);
  });

  it("converts silver oz to per-gram INR via fx", async () => {
    const fetchImpl = async () => ({
      ok: true,
      json: async () => ({
        xau: { price: 10000, currency: "INR", unit: "gram" },
        silver_usd_oz: 31.1034768,
        fx_rate: 80,
      }),
    });
    const r = await fetchMetalRatePerGram({
      metal: "silver",
      currency: "INR",
      fetchImpl,
    });
    // 1 oz = 31.1034768g → $1/g × 80 = ₹80/g
    expect(r.ratePerGram).toBe(80);
    expect(TROY_OZ_GRAMS).toBeCloseTo(31.1034768);
  });
});
