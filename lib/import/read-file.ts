import type { Line, TextItem } from "./bca";
import { decryptOffice } from "./office-decrypt";
import { ImportError, PasswordNeeded } from "./types";

/** Seluruh berkas ini berjalan di browser: berkas asli dan kata sandinya tidak pernah dikirim. */

export async function hashFile(data: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Mengelompokkan potongan teks PDF menjadi baris menurut posisi vertikalnya. */
export function groupLines(items: (TextItem & { y: number })[]): Line[] {
  const lines: { y: number; items: TextItem[] }[] = [];
  for (const item of [...items].sort((a, b) => b.y - a.y)) {
    const last = lines.at(-1);
    const entry = { x: item.x, w: item.w, text: item.text };
    if (last && Math.abs(last.y - item.y) <= 3) last.items.push(entry);
    else lines.push({ y: item.y, items: [entry] });
  }
  return lines.map((l) => l.items.sort((a, b) => a.x - b.x));
}

export async function readPdf(data: ArrayBuffer, password?: string): Promise<Line[][]> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
  // pdf.js mengambil alih buffer, jadi beri salinannya agar bisa dicoba ulang dengan kata sandi.
  const task = pdfjs.getDocument({ data: new Uint8Array(data.slice(0)), password });
  try {
    const doc = await task.promise;
    const pages: Line[][] = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const content = await (await doc.getPage(n)).getTextContent();
      pages.push(groupLines(content.items.flatMap((i) =>
        "str" in i && i.str.trim() ? [{ x: i.transform[4] as number, y: i.transform[5] as number, w: i.width, text: i.str }] : [])));
    }
    if (pages.every((p) => p.length === 0)) throw new ImportError("PDF ini tidak memuat teks, kemungkinan hasil pindai atau foto.");
    return pages;
  } catch (error) {
    if (error instanceof ImportError) throw error;
    if (error instanceof Error && error.name === "PasswordException") throw new PasswordNeeded((error as Error & { code?: number }).code === 2);
    throw new ImportError("PDF tidak bisa dibuka. Pastikan berkasnya tidak rusak.");
  } finally {
    await task.destroy();
  }
}

export async function readTable(file: File, data: ArrayBuffer, password?: string): Promise<string[][]> {
  if (/\.(csv|txt)$/i.test(file.name)) {
    const { default: Papa } = await import("papaparse");
    const text = new TextDecoder().decode(data).replace(/^﻿/, "");
    return Papa.parse<string[]>(text).data.map((r) => r.map((c) => String(c ?? "")));
  }
  const XLSX = await import("xlsx");
  let book;
  try {
    const opened = decryptOffice(new Uint8Array(data), XLSX.CFB, password);
    book = XLSX.read(opened ?? data, { cellNF: true, password, ...(opened ? { type: "array" as const } : {}) });
  } catch (error) {
    if (error instanceof ImportError || error instanceof PasswordNeeded) throw error;
    // Format .xls lama dibuka oleh SheetJS sendiri.
    if (error instanceof Error && /password/i.test(error.message)) throw new PasswordNeeded(!!password);
    throw new ImportError("Berkas Excel tidak bisa dibuka.");
  }
  const sheet = book.Sheets[book.SheetNames[0]];
  const ref = sheet?.["!ref"];
  if (!ref) throw new ImportError("Berkas Excel ini kosong.");
  const range = XLSX.utils.decode_range(ref);
  const rows: string[][] = [];
  for (let r = range.s.r; r <= range.e.r; r++) {
    const row: string[] = [];
    for (let c = range.s.c; c <= range.e.c; c++) {
      const cell = sheet[XLSX.utils.encode_cell({ r, c })] as { t: string; v: unknown; z?: string } | undefined;
      if (!cell || cell.v === undefined || cell.v === null) row.push("");
      else if (cell.t === "n" && cell.z && XLSX.SSF.is_date(cell.z)) {
        const d = XLSX.SSF.parse_date_code(cell.v as number);
        row.push(`${d.y}-${String(d.m).padStart(2, "0")}-${String(d.d).padStart(2, "0")}`);
      } else if (cell.t === "n") row.push((cell.v as number).toFixed(2));
      else row.push(String(cell.v));
    }
    rows.push(row);
  }
  return rows;
}
