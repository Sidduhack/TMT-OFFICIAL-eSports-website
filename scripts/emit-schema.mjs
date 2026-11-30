#!/usr/bin/env node
// Regenerates src/lib/schema-statements.ts from src/db/migrations/0001_init.sql.
// A deployed Worker cannot read files from disk, so the schema it applies through
// /api/bootstrap has to be bundled as code. Run this after editing the migration.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const source = join(root, "src/db/migrations/0001_init.sql");
const target = join(root, "src/lib/schema-statements.ts");

const body = readFileSync(source, "utf8")
  .split("\n")
  .filter((line) => !line.trim().startsWith("--"))
  .join("\n");

const statements = body
  .split(";")
  .map((statement) => statement.trim())
  .filter(Boolean)
  // D1 rejects PRAGMA statements; foreign keys are enforced by the schema itself.
  .filter((statement) => !/^PRAGMA\b/i.test(statement));

const file = `// GENERATED FILE — do not edit by hand.
// Mirrors src/db/migrations/0001_init.sql as one statement per array entry so a
// deployed Worker can initialise an empty D1 database through /api/bootstrap.
// Regenerate after changing the migration (see docs/deployment.md):
//   node scripts/emit-schema.mjs

export const SCHEMA_STATEMENTS: string[] = ${JSON.stringify(statements, null, 2)};
`;

writeFileSync(target, file);
console.log(`wrote ${statements.length} statements to src/lib/schema-statements.ts`);
