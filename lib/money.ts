/**
 * Uang disimpan sebagai bilangan bulat dalam sen (1 Rupiah = 100 sen),
 * sehingga penjumlahan selalu tepat. Di database kolomnya numeric(20,2).
 */

/** "1234.50" (format database) -> 123450 */
export function toSen(value: string | number | null | undefined): number {
  if (value === null || value === undefined || value === "") return 0;
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(String(value));
  if (!match) throw new Error("Nominal tidak valid");
  const [, sign, whole, fraction = ""] = match;
  if (/[1-9]/.test(fraction.slice(2))) throw new Error("Nominal lebih kecil dari 1 sen");
  const sen = Number(whole) * 100 + Number(fraction.slice(0, 2).padEnd(2, "0"));
  if (!Number.isSafeInteger(sen)) throw new Error("Nominal terlalu besar");
  return sign && sen !== 0 ? -sen : sen;
}

/** 123450 -> "1234.50" */
export function senToDb(sen: number): string {
  if (!Number.isSafeInteger(sen)) throw new Error("Nominal tidak valid");
  const abs = Math.abs(sen);
  return `${sen < 0 ? "-" : ""}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

/**
 * Angka bergaya Indonesia tanpa "Rp", dibulatkan ke Rupiah terdekat supaya ringkas.
 * `exact` menulis sen bila ada (dipakai kotak isian agar nilai tidak berubah saat disunting).
 */
export function formatNumber(sen: number, { exact = false } = {}): string {
  const abs = Math.abs(sen);
  const rupiah = exact ? Math.floor(abs / 100) : Math.round(abs / 100);
  const whole = String(rupiah).replace(/\B(?=(\d{3})+$)/g, ".");
  const cents = exact ? abs % 100 : 0;
  return cents ? `${whole},${String(cents).padStart(2, "0")}` : whole;
}

/** 125000000 -> "Rp 1.250.000"; minus memakai tanda minus sejati. */
export function formatRp(sen: number, { plus = false } = {}): string {
  const shown = Math.round(Math.abs(sen) / 100);
  const sign = !shown ? "" : sen < 0 ? "−" : plus && sen > 0 ? "+" : "";
  return `${sign}Rp ${formatNumber(sen)}`;
}

/** Ringkas untuk sumbu grafik: "15 jt", "750 rb". */
export function formatCompact(sen: number): string {
  const rp = Math.abs(sen) / 100;
  const sign = sen < 0 ? "−" : "";
  const n = (v: number) => v.toLocaleString("id-ID", { maximumFractionDigits: 1 });
  if (rp >= 1e9) return `${sign}${n(rp / 1e9)} M`;
  if (rp >= 1e6) return `${sign}${n(rp / 1e6)} jt`;
  if (rp >= 1e3) return `${sign}${n(rp / 1e3)} rb`;
  return `${sign}${n(rp)}`;
}

/** Masukan pengguna: "1.250.000", "1250000,50", "Rp 5.000". null bila tidak valid. */
export function parseRpInput(text: string): number | null {
  const cleaned = text.replace(/rp/i, "").replace(/\s/g, "").replace("−", "-");
  if (!/^-?(\d+|\d{1,3}(\.\d{3})+)(,\d{1,2})?$/.test(cleaned)) return null;
  try {
    return toSen(cleaned.replace(/\./g, "").replace(",", "."));
  } catch {
    return null;
  }
}
