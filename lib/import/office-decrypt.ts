import { cbc, ecb } from "@noble/ciphers/aes.js";
import { sha1 } from "@noble/hashes/legacy.js";
import { sha256, sha384, sha512 } from "@noble/hashes/sha2.js";
import { ImportError, PasswordNeeded } from "./types";

/**
 * Membuka berkas Excel berkata sandi (ECMA-376, "Agile" dan "Standard") langsung di browser,
 * sehingga kata sandinya tidak perlu dikirim ke mana pun.
 */

type Hash = (data: Uint8Array) => Uint8Array;
const HASHES: Record<string, Hash> = { SHA1: sha1, SHA256: sha256, SHA384: sha384, SHA512: sha512 };

const concat = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let offset = 0;
  for (const p of parts) { out.set(p, offset); offset += p.length; }
  return out;
};
const le32 = (n: number) => new Uint8Array([n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255]);
const hex = (s: string) => Uint8Array.from(s.match(/../g)!, (b) => parseInt(b, 16));
const base64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const same = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((v, i) => v === b[i]);
const utf16 = (s: string) => Uint8Array.from([...Array(s.length).keys()].flatMap((i) => [s.charCodeAt(i) & 255, s.charCodeAt(i) >> 8]));
/** Dipotong, atau diisi byte tertentu sampai panjangnya pas. */
const fit = (data: Uint8Array, size: number, fill = 0x36) => {
  if (data.length >= size) return data.slice(0, size);
  const out = new Uint8Array(size).fill(fill);
  out.set(data);
  return out;
};

const decryptCbc = (key: Uint8Array, iv: Uint8Array, data: Uint8Array) => cbc(key, iv, { disablePadding: true }).decrypt(data);
const decryptEcb = (key: Uint8Array, data: Uint8Array) => ecb(key, { disablePadding: true }).decrypt(data);
const wholeBlocks = (data: Uint8Array) => data.slice(0, data.length - (data.length % 16));

function spinHash(hash: Hash, salt: Uint8Array, password: string, spins: number): Uint8Array {
  let h = hash(concat(salt, utf16(password)));
  const buffer = new Uint8Array(4 + h.length);
  for (let i = 0; i < spins; i++) {
    buffer.set(le32(i));
    buffer.set(h, 4);
    h = hash(buffer);
  }
  return h;
}

function packageParts(data: Uint8Array) {
  const size = Number(new DataView(data.buffer, data.byteOffset).getBigUint64(0, true));
  const body = wholeBlocks(data.slice(8));
  if (size > body.length) throw new ImportError("Berkas Excel ini rusak atau tidak lengkap.");
  return { size, body };
}

function decryptAgile(xml: string, encrypted: Uint8Array, password: string): Uint8Array {
  const attributes = (tag: string) => {
    const match = new RegExp(`<(?:\\w+:)?${tag}\\b([^>]*)>`).exec(xml);
    if (!match) throw new ImportError("Enkripsi Excel ini belum didukung.");
    return Object.fromEntries([...match[1].matchAll(/(\w+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
  };
  const read = (a: Record<string, string>) => {
    const hash = HASHES[a.hashAlgorithm?.replace("-", "")];
    const spins = Number(a.spinCount ?? 0);
    if (!hash || a.cipherAlgorithm !== "AES" || a.cipherChaining !== "ChainingModeCBC" || !(spins <= 10_000_000)) {
      throw new ImportError("Enkripsi Excel ini belum didukung.");
    }
    return { hash, salt: base64(a.saltValue), keyBytes: Number(a.keyBits) / 8, blockSize: Number(a.blockSize), hashSize: Number(a.hashSize), spins };
  };
  const data = read(attributes("keyData"));
  const keyAttributes = attributes("encryptedKey");
  const key = read(keyAttributes);

  const base = spinHash(key.hash, key.salt, password, key.spins);
  const open = (blockKey: string, value: string) =>
    decryptCbc(fit(key.hash(concat(base, hex(blockKey))), key.keyBytes), fit(key.salt, key.blockSize), base64(value));

  const input = open("fea7d2763b4b9e79", keyAttributes.encryptedVerifierHashInput).slice(0, key.salt.length);
  const expected = open("d7aa0f6d3061344e", keyAttributes.encryptedVerifierHashValue).slice(0, key.hashSize);
  if (!same(key.hash(input), expected)) throw new PasswordNeeded(true);

  const secret = open("146e0be7abacd0d6", keyAttributes.encryptedKeyValue).slice(0, data.keyBytes);
  const { size, body } = packageParts(encrypted);
  const out = new Uint8Array(body.length);
  for (let i = 0, offset = 0; offset < body.length; i++, offset += 4096) {
    const iv = fit(data.hash(concat(data.salt, le32(i))), data.blockSize);
    out.set(decryptCbc(secret, iv, body.slice(offset, offset + 4096)), offset);
  }
  return out.slice(0, size);
}

function decryptStandard(info: Uint8Array, encrypted: Uint8Array, password: string): Uint8Array {
  const view = new DataView(info.buffer, info.byteOffset, info.byteLength);
  const headerSize = view.getUint32(8, true);
  const algorithm = view.getUint32(12 + 8, true);
  const keyBytes = view.getUint32(12 + 16, true) / 8;
  if (![0x660e, 0x660f, 0x6610].includes(algorithm)) throw new ImportError("Enkripsi Excel ini belum didukung.");
  const verifier = info.slice(12 + headerSize);
  const salt = verifier.slice(4, 20);

  const h = sha1(concat(spinHash(sha1, salt, password, 50_000), le32(0)));
  const pad = (byte: number) => sha1(new Uint8Array(64).map((_, i) => byte ^ (h[i] ?? 0)));
  const key = concat(pad(0x36), pad(0x5c)).slice(0, keyBytes);

  const input = decryptEcb(key, verifier.slice(20, 36));
  const expected = decryptEcb(key, verifier.slice(40, 72)).slice(0, 20);
  if (!same(sha1(input), expected)) throw new PasswordNeeded(true);
  const { size, body } = packageParts(encrypted);
  return decryptEcb(key, body).slice(0, size);
}

type Cfb = { read: (data: Uint8Array, options: { type: "array" }) => unknown; find: (file: unknown, name: string) => { content: ArrayLike<number> } | null };

/** Mengembalikan isi berkas yang sudah terbuka, atau null bila berkasnya memang tidak terenkripsi. */
export function decryptOffice(data: Uint8Array, cfb: Cfb, password: string | undefined): Uint8Array | null {
  const isCfb = same(data.slice(0, 8), hex("d0cf11e0a1b11ae1"));
  if (!isCfb) return null;
  const file = cfb.read(data, { type: "array" });
  const infoEntry = cfb.find(file, "EncryptionInfo");
  const packageEntry = cfb.find(file, "EncryptedPackage");
  if (!infoEntry || !packageEntry) return null;
  if (!password) throw new PasswordNeeded(false);

  const info = Uint8Array.from(infoEntry.content);
  const encrypted = Uint8Array.from(packageEntry.content);
  const minor = info[2] | (info[3] << 8);
  if (minor === 4) return decryptAgile(new TextDecoder().decode(info.slice(8)), encrypted, password);
  if (minor === 2) return decryptStandard(info, encrypted, password);
  throw new ImportError("Enkripsi Excel ini belum didukung.");
}
