#!/usr/bin/env node
// Encrypt a gzip-compressed SQL export using AES-256-GCM.
// Input is SQL.gz; output format: "TMTBKUP1" + 12-byte IV + ciphertext + 16-byte tag.
import { readFile, writeFile } from "node:fs/promises";
import { createCipheriv, randomBytes } from "node:crypto";

const [, , inputPath, outputPath] = process.argv;
if (!inputPath || !outputPath) {
  console.error("Usage: BACKUP_ARCHIVE_ENCRYPTION_KEY=<64-char-hex-or-base64> node scripts/encrypt-backup.mjs <backup.sql.gz> <backup.tmtenc>");
  process.exit(2);
}
const rawKey = process.env.BACKUP_ARCHIVE_ENCRYPTION_KEY ?? "";
const key = /^[a-f0-9]{64}$/i.test(rawKey)
  ? Buffer.from(rawKey, "hex")
  : Buffer.from(rawKey, "base64");
if (key.length !== 32) throw new Error("BACKUP_ARCHIVE_ENCRYPTION_KEY must decode to exactly 32 bytes.");

const compressed = await readFile(inputPath);
const iv = randomBytes(12);
const cipher = createCipheriv("aes-256-gcm", key, iv);
const ciphertext = Buffer.concat([cipher.update(compressed), cipher.final()]);
const tag = cipher.getAuthTag();
const archive = Buffer.concat([Buffer.from("TMTBKUP1"), iv, ciphertext, tag]);
await writeFile(outputPath, archive, { mode: 0o600 });
console.log(`Encrypted backup archive created (${archive.length} bytes).`);
