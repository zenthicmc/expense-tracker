import { normalizeDescription } from "../text";

/**
 * Transfer yang menyebut nomor rekening sendiri, misalnya "Transfer ke BANK MANDIRI ... 1380027863112".
 * Hanya 4 digit terakhir yang tersimpan, jadi dibatasi pada deskripsi transfer dan angka sepanjang nomor rekening.
 */
export function mentionsOwnAccount(description: string, otherLast4: string[]): boolean {
  const norm = normalizeDescription(description);
  if (!/\b(TRANSFER|TRSF)\b/.test(norm) || /\bBIAYA\b/.test(norm)) return false;
  const numbers = norm.match(/\b\d{9,16}\b/g) ?? [];
  return numbers.some((n) => otherLast4.some((last4) => n.endsWith(last4)));
}
