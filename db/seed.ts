import { categories, categoryRules } from "./schema";
import type { Db } from "./types";

const EXPENSE: Record<string, string[]> = {
  "Makan": ["Bahan makanan", "Makan di luar", "Pesan antar", "Kopi & jajan"],
  "Transportasi": ["Bensin", "Ojek & taksi online", "Transportasi umum", "Parkir & tol", "Servis kendaraan"],
  "Rumah": ["Sewa/KPR", "Listrik", "Air", "Internet & pulsa", "Perabot"],
  "Belanja": ["Pakaian", "Elektronik", "Kebutuhan harian"],
  "Kesehatan": ["Dokter & obat", "Asuransi", "Olahraga"],
  "Hiburan": ["Langganan", "Liburan", "Hobi"],
  "Keluarga & sosial": ["Keluarga", "Hadiah", "Donasi & zakat"],
  "Pendidikan": ["Kursus", "Buku"],
  "Keuangan": ["Biaya admin", "Bunga & denda", "Pajak"],
  "Investasi": [],
};
const INCOME = ["Gaji", "Bonus & THR", "Pekerjaan lepas", "Bunga", "Dividen & kupon", "Hadiah", "Lain-lain", "Reimburse"];

type Seed = { pattern: string; kind: "income" | "expense" | "transfer"; category?: string; direction?: "in" | "out" };
/** Urutan menentukan prioritas: yang lebih khusus lebih dulu. */
const RULES: Seed[] = [
  { pattern: "PAJAK BUNGA", kind: "expense", category: "Pajak", direction: "out" },
  { pattern: "BUNGA", kind: "income", category: "Bunga", direction: "in" },
  { pattern: "BIAYA ADM", kind: "expense", category: "Biaya admin", direction: "out" },
  { pattern: "BIAYA TRANSFER", kind: "expense", category: "Biaya admin", direction: "out" },
  { pattern: "BIAYA TRANSAKSI", kind: "expense", category: "Biaya admin", direction: "out" },
  { pattern: "BIAYA TXN", kind: "expense", category: "Biaya admin", direction: "out" },
  { pattern: "TARIKAN ATM", kind: "transfer", direction: "out" },
  { pattern: "GOFOOD", kind: "expense", category: "Pesan antar" },
  { pattern: "GRABFOOD", kind: "expense", category: "Pesan antar" },
  { pattern: "SHOPEEFOOD", kind: "expense", category: "Pesan antar" },
  { pattern: "INDOMARET", kind: "expense", category: "Bahan makanan" },
  { pattern: "ALFAMART", kind: "expense", category: "Bahan makanan" },
  { pattern: "PERTAMINA", kind: "expense", category: "Bensin" },
  { pattern: "NETFLIX", kind: "expense", category: "Langganan" },
  { pattern: "SPOTIFY", kind: "expense", category: "Langganan" },
  { pattern: "PLN", kind: "expense", category: "Listrik" },
];

/** Mengisi kategori dan aturan bawaan sekali saja, saat database masih kosong. */
export async function seed(db: Db): Promise<boolean> {
  return db.transaction(async (tx) => {
    if ((await tx.select({ id: categories.id }).from(categories).limit(1)).length) return false;
    const ids = new Map<string, string>();
    let sort = 0;
    for (const [parent, children] of Object.entries(EXPENSE)) {
      const [row] = await tx.insert(categories).values({ name: parent, kind: "expense", sort: sort++ }).returning({ id: categories.id });
      if (children.length === 0) continue;
      const inserted = await tx.insert(categories)
        .values(children.map((name) => ({ name, kind: "expense" as const, parentId: row.id, sort: sort++ })))
        .returning({ id: categories.id, name: categories.name });
      for (const c of inserted) ids.set(`expense:${c.name}`, c.id);
    }
    const income = await tx.insert(categories)
      .values(INCOME.map((name) => ({ name, kind: "income" as const, sort: sort++ })))
      .returning({ id: categories.id, name: categories.name });
    for (const c of income) ids.set(`income:${c.name}`, c.id);

    await tx.insert(categoryRules).values(RULES.map((r, i) => ({
      priority: (i + 1) * 10, pattern: r.pattern, direction: r.direction ?? null, setKind: r.kind,
      categoryId: r.category ? ids.get(`${r.kind}:${r.category}`)! : null,
    })));
    return true;
  });
}
