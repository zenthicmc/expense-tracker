import { createCipheriv, createHash, randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { readTable } from "../lib/import/read-file";
import { PasswordNeeded } from "../lib/import/types";

const le32 = (n: number) => { const b = Buffer.alloc(4); b.writeUInt32LE(n); return b; };
const pad = (b: Buffer, to: number) => Buffer.concat([b, Buffer.alloc((to - (b.length % to)) % to)]);
const fit = (b: Buffer, size: number) => Buffer.concat([b, Buffer.alloc(Math.max(0, size - b.length), 0x36)]).subarray(0, size);

/** Mengenkripsi seperti Excel (Agile), ditulis terpisah dari kode yang diuji dan memakai kripto Node. */
function encryptAgile(content: Buffer, password: string, hash: "sha1" | "sha512", keyBits: 128 | 256): ArrayBuffer {
  const H = (...parts: Buffer[]) => createHash(hash).update(Buffer.concat(parts)).digest();
  const enc = (key: Buffer, iv: Buffer, data: Buffer) => {
    const c = createCipheriv(`aes-${keyBits}-cbc`, key, iv).setAutoPadding(false);
    return Buffer.concat([c.update(data), c.final()]);
  };
  const spins = 1000;
  const [salt, dataSalt, secret, verifier] = [randomBytes(16), randomBytes(16), randomBytes(keyBits / 8), randomBytes(16)];
  let h = H(salt, Buffer.from(password, "utf16le"));
  for (let i = 0; i < spins; i++) h = H(le32(i), h);
  const wrap = (block: string, data: Buffer) => enc(fit(H(h, Buffer.from(block, "hex")), keyBits / 8), salt, pad(data, 16)).toString("base64");
  const body = pad(content, 16);
  const segments: Buffer[] = [];
  for (let i = 0; i * 4096 < body.length; i++) segments.push(enc(secret, fit(H(dataSalt, le32(i)), 16), body.subarray(i * 4096, (i + 1) * 4096)));
  const size = Buffer.alloc(8);
  size.writeBigUInt64LE(BigInt(content.length));
  const common = (s: Buffer) => `saltSize="16" blockSize="16" keyBits="${keyBits}" hashSize="${H().length}" cipherAlgorithm="AES" cipherChaining="ChainingModeCBC" hashAlgorithm="${hash.toUpperCase()}" saltValue="${s.toString("base64")}"`;
  const xml = `<?xml version="1.0"?><encryption xmlns:p="x"><keyData ${common(dataSalt)}/><keyEncryptors><keyEncryptor><p:encryptedKey spinCount="${spins}" ${common(salt)} encryptedVerifierHashInput="${wrap("fea7d2763b4b9e79", verifier)}" encryptedVerifierHashValue="${wrap("d7aa0f6d3061344e", H(verifier))}" encryptedKeyValue="${wrap("146e0be7abacd0d6", secret)}"/></keyEncryptor></keyEncryptors></encryption>`;
  const cfb = XLSX.CFB.utils.cfb_new();
  XLSX.CFB.utils.cfb_add(cfb, "/EncryptionInfo", Buffer.concat([Buffer.from([4, 0, 4, 0, 0x40, 0, 0, 0]), Buffer.from(xml)]));
  XLSX.CFB.utils.cfb_add(cfb, "/EncryptedPackage", Buffer.concat([size, ...segments]));
  return Uint8Array.from(XLSX.CFB.write(cfb, { type: "buffer" }) as Buffer).buffer;
}

function workbook(rows: number): Buffer {
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([["Tanggal", "Keterangan"], ...Array.from({ length: rows }, (_, i) => [`2026-01-${i}`, `Transaksi ${i} ${randomBytes(40).toString("hex")}`])]), "S");
  return XLSX.write(book, { type: "buffer", bookType: "xlsx" }) as Buffer;
}
const file = { name: "a.xlsx" } as File;

describe("Excel berkata sandi", () => {
  // SHA1/128 dipakai e-statement Mandiri; SHA512/256 dipakai Excel versi baru.
  for (const [hash, bits] of [["sha1", 128], ["sha512", 256]] as const) {
    it(`terbuka dengan kata sandi benar (${hash}/${bits})`, async () => {
      // Lebih dari 4096 byte supaya melewati beberapa segmen.
      const data = encryptAgile(workbook(300), "Rahasia-é1", hash, bits);
      const table = await readTable(file, data, "Rahasia-é1");
      expect(table).toHaveLength(301);
      expect(table[300][1]).toMatch(/^Transaksi 299 /);
    });
  }

  it("meminta kata sandi bila kosong, dan menandai bila salah", async () => {
    const data = encryptAgile(workbook(2), "benar", "sha1", 128);
    const attempt = (password?: string) => readTable(file, data, password).then(() => "terbuka", (e) => (e instanceof PasswordNeeded ? e.wrong : e));
    expect(await attempt()).toBe(false);
    expect(await attempt("salah")).toBe(true);
    expect(await attempt("Benar")).toBe(true);
    expect(await attempt("benar")).toBe("terbuka");
  });

  it("berkas biasa tetap terbuka walau kata sandi terisi", async () => {
    expect(await readTable(file, Uint8Array.from(workbook(2)).buffer, "apa saja")).toHaveLength(3);
  });
});
