#!/usr/bin/env node
// Decrypt a downloaded TMT backup archive. Never commit the encryption key.
import { readFile, writeFile } from "node:fs/promises";
import { createDecipheriv } from "node:crypto";
import { gunzip } from "node:zlib";
import { promisify } from "node:util";

const gunzipAsync = promisify(gunzip);
const [, , inputPath, outputPath] = process.argv;
if (!inputPath || !outputPath) {
  console.error("Usage: BACKUP_ARCHIVE_ENCRYPTION_KEY=<64-char-hex-or-base64> node scripts/decrypt-backup.mjs <download.tmtenc> <backup.sql>");
  process.exit(2);
}
const rawKey = process.env.BACKUP_ARCHIVE_ENCRYPTION_KEY ?? "";
const key = /^[a-f0-9]{64}$/i.test(rawKey)
  ? Buffer.from(rawKey, "hex")
  : Buffer.from(rawKey, "base64");
if (key.length !== 32) throw new Error("BACKUP_ARCHIVE_ENCRYPTION_KEY must decode to exactly 32 bytes.");

const archive = await readFile(inputPath);
const magic = Buffer.from("TMTBKUP1");
if (archive.length < 8 + 12 + 16 || !archive.subarray(0, 8).equals(magic)) {
  throw new Error("Invalid TMT backup archive header.");
}
const iv = archive.subarray(8, 20);
const encrypted = archive.subarray(20);
const tag = encrypted.subarray(encrypted.length - 16);
const ciphertext = encrypted.subarray(0, encrypted.length - 16);
const decipher = createDecipheriv("aes-256-gcm", key, iv);
decipher.setAuthTag(tag);
const compressed = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
const sql = await gunzipAsync(compressed);
await writeFile(outputPath, sql, { mode: 0o600 });
console.log(`Decrypted SQL backup written to ${outputPath} (${sql.length} bytes).`);
