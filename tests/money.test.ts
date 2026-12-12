import { describe, expect, it } from "vitest";
import { addDays, addMonths, isValidDate, monthRange, periodOf, periodRange, todayJakarta } from "../lib/dates";
import { formatNumber, formatRp, parseRpInput, senToDb, toSen } from "../lib/money";

describe("uang", () => {
  it("bolak-balik tanpa kehilangan sen", () => {
    for (const s of ["0.00", "0.01", "-0.05", "1234.50", "-9999999999.99"]) expect(senToDb(toSen(s))).toBe(s);
    expect(toSen("0.1") + toSen("0.2")).toBe(toSen("0.3"));
  });
  it("format Rupiah", () => {
    expect(formatRp(125000000)).toBe("Rp 1.250.000");
    expect(formatRp(-123456)).toBe("−Rp 1.235");
    expect(formatRp(-123449)).toBe("−Rp 1.234");
    expect(formatRp(-40)).toBe("Rp 0");
    expect(formatNumber(123456, { exact: true })).toBe("1.234,56");
    expect(formatRp(100, { plus: true })).toBe("+Rp 1");
  });
  it("membaca masukan pengguna", () => {
    expect(parseRpInput("Rp 1.250.000")).toBe(125000000);
    expect(parseRpInput("1250000,5")).toBe(125000050);
    expect(parseRpInput("12.50")).toBeNull();
    expect(parseRpInput("abc")).toBeNull();
  });
});

describe("tanggal", () => {
  it("zona waktu Jakarta", () => expect(todayJakarta(new Date("2026-12-31T18:00:00Z"))).toBe("2027-01-01"));
  it("bulan", () => {
    expect(addMonths("2026-01", -1)).toBe("2025-12");
    expect(addMonths("2026-12", 1)).toBe("2027-01");
    expect(monthRange("2028-02")).toEqual({ from: "2028-02-01", to: "2028-02-29" });
    expect(isValidDate("2026-02-30")).toBe(false);
  });
  it("bulan yang dimulai di tanggal gajian", () => {
    expect(periodRange("2026-12", 25)).toEqual({ from: "2026-11-25", to: "2026-12-24" });
    expect(periodRange("2026-12", 5)).toEqual({ from: "2026-12-05", to: "2027-01-04" });
    expect(periodRange("2026-12", 1)).toEqual(monthRange("2026-12"));
    // Setiap hari selama dua tahun masuk tepat satu bulan, untuk semua tanggal awal.
    for (let day = 1; day <= 28; day++) {
      for (let d = "2027-01-01"; d < "2029-01-01"; d = addDays(d, 1)) {
        const { from, to } = periodRange(periodOf(d, day), day);
        if (d < from || d > to) throw new Error(`${d} di luar ${from}..${to} (awal ${day})`);
      }
    }
  });
});
