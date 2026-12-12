/** Sel yang diawali =, +, -, @ bisa dijalankan sebagai rumus oleh Excel; diberi apostrof. */
export function csvCell(value: string | null, { numeric = false } = {}): string {
  let text = value ?? "";
  if (!numeric && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r;]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}
