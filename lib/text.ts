/** Deskripsi dirapikan untuk pencocokan; deskripsi asli tidak pernah diubah. */
export function normalizeDescription(text: string): string {
  return text.normalize("NFKC").toUpperCase().replace(/\s+/g, " ").trim();
}

/** Usulan kata kunci aturan: buang kata yang memuat angka atau terlalu pendek. */
export function suggestPattern(description: string): string {
  const noise = new Set(["TRSF", "E-BANKING", "DB", "CR", "KR", "DEBIT", "KARTU", "TGL", "QR", "QRIS", "TRANSAKSI", "BI-FAST", "SWITCHING"]);
  const words = normalizeDescription(description)
    .split(/[\s/:]+/)
    .filter((w) => w.length >= 3 && !/\d/.test(w) && !noise.has(w));
  // Kata yang dipakai harus berurutan di deskripsi asli supaya polanya benar-benar cocok.
  const normalized = normalizeDescription(description);
  for (const size of [3, 2]) {
    for (let i = 0; i + size <= words.length; i++) {
      const phrase = words.slice(i, i + size).join(" ");
      if (normalized.includes(phrase)) return phrase;
    }
  }
  return words.sort((a, b) => b.length - a.length)[0] ?? "";
}
