#!/usr/bin/env node
// Brings the remote D1 up to date before a deploy, so a merge to main deploys itself (.github/workflows/deploy.yml):
// 1. schema.sql, which only creates what is missing (IF NOT EXISTS), so it is safe on every deploy;
// 2. on the first run, it adopts the migrations that were run by hand before wrangler tracked them: a file whose
//    ALTER TABLE ... ADD COLUMN columns are all there already is recorded as applied, one whose columns are all
//    missing is left for step 3, and one half applied stops the deploy;
// 3. `wrangler d1 migrations apply`, which runs each new file in migrations/ once and records it in d1_migrations.
// A new migration must apply to the live D1 as it is: schema.sql already holds the full shape for a new database.
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const DB = "analytics";
const DIR = "migrations";

/** Pure: the columns each ALTER TABLE ... ADD COLUMN in a migration adds, as [table, column] pairs. */
export function addedColumns(sql) {
  // one statement at a time, with its comments, quotes and runs of whitespace taken out, so the match cannot backtrack
  return sql.split("\n").map((l) => (l.includes("--") ? l.slice(0, l.indexOf("--")) : l)).join(" ").split(";")
    .map((s) => s.replace(/["`]/g, "").split(/\s/).filter(Boolean))
    .filter((w) => w[0]?.toUpperCase() === "ALTER" && w[1]?.toUpperCase() === "TABLE" && w[3]?.toUpperCase() === "ADD")
    .map((w) => [w[2], w[4]?.toUpperCase() === "COLUMN" ? w[5] : w[4]]);
}

/**
 * Pure: what to do with a migration run by hand before tracking began, given the columns each table has now.
 * "record" (everything it adds is there), "apply" (nothing it adds is there, or it adds no columns), or an Error.
 */
export function adopt(name, sql, columnsOf) {
  const added = addedColumns(sql);
  if (!added.length) return "apply";
  const present = added.filter(([t, c]) => columnsOf(t).includes(c));
  if (present.length === added.length) return "record";
  if (!present.length) return "apply";
  return new Error(`${name} is half applied: ${present.map(([t, c]) => `${t}.${c}`).join(", ")} exist but ${added.filter((p) => !present.includes(p)).map(([t, c]) => `${t}.${c}`).join(", ")} do not. Fix the D1 by hand, then deploy again.`);
}

// Bun runs this script (deploy.yml): `bun x` from Bun's own path, so no program is looked up on PATH
const wrangler = (...args) => execFileSync(process.execPath, ["x", "wrangler@4", ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] });
const query = (sql) => JSON.parse(wrangler("d1", "execute", DB, "--remote", "--json", "--command", sql))[0]?.results ?? [];
const quoteName = (s) => `'${String(s).replace(/'/g, "''")}'`;

function main() {
  wrangler("d1", "execute", DB, "--remote", "--file", "schema.sql");
  console.log("schema.sql: applied (it only creates what is missing)");
  const tracked = query("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'd1_migrations'").length > 0;
  if (!tracked) {
    const files = readdirSync(DIR).filter((f) => /^\d{4}_.+\.sql$/.test(f)).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    const cache = new Map();
    const columnsOf = (t) => {
      if (!cache.has(t)) cache.set(t, query(`PRAGMA table_info(${quoteName(t)})`).map((r) => r.name));
      return cache.get(t);
    };
    const decisions = files.map((f) => [f, adopt(f, readFileSync(`${DIR}/${f}`, "utf8"), columnsOf)]);
    const failed = decisions.find(([, d]) => d instanceof Error);
    if (failed) throw failed[1];
    // the table wrangler itself makes, so `migrations apply` reads what we record here
    const record = decisions.filter(([, d]) => d === "record").map(([f]) => f);
    query(`CREATE TABLE IF NOT EXISTS d1_migrations (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE, applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL)${record.length ? `; INSERT OR IGNORE INTO d1_migrations (name) VALUES ${record.map((f) => `(${quoteName(f)})`).join(", ")}` : ""}`);
    console.log(`d1_migrations: tracking started; recorded as already applied by hand: ${record.join(", ") || "none"}`);
  }
  process.stdout.write(wrangler("d1", "migrations", "apply", DB, "--remote"));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
