#!/usr/bin/env node
/**
 * Apply db/schema.sql (idempotent) to DATABASE_URL.
 * Run: pnpm db:migrate        (reads .env.local)
 */
import { readFileSync } from "node:fs";
import postgres from "postgres";

process.loadEnvFile?.(".env.local");
const url = process.env.DATABASE_URL?.trim();
if (!url) {
  console.error("DATABASE_URL is not set (add it to .env.local).");
  process.exit(1);
}
const local = /localhost|127\.0\.0\.1|\/tmp/.test(url);
const sql = postgres(url, { ssl: local ? false : "require", max: 1, onnotice: () => {} });
try {
  await sql.unsafe(readFileSync(new URL("../db/schema.sql", import.meta.url), "utf8"));
  console.log("Schema applied.");
} finally {
  await sql.end();
}
