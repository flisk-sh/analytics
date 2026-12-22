#!/usr/bin/env bun
// The Worker's secrets, set by the deploy so nobody runs `wrangler secret put` (.github/workflows/deploy.yml):
// - SESSION_SECRET and HASH_SECRET: random, made only when the Worker has none. An existing one is never replaced
//   (that would sign everyone out, or count today's visitors twice).
// - CF_ACCOUNT_ID: copied from CLOUDFLARE_ACCOUNT_ID when missing.
// - CF_API_TOKEN (Account Analytics: Read): CLOUDFLARE_ANALYTICS_TOKEN, made and renewed by flisk-sh/secrets, put on
//   every deploy once Cloudflare accepts it for a query. A new one starts a deploy by itself (ADR-0028).
// GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET belong to a GitHub OAuth app, which has no API to create one.
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";

/** Pure: the secrets to put, given the names the Worker has and the environment. */
export function plan(existing, env, random = () => randomBytes(32).toString("hex")) {
  const have = new Set(existing);
  const put = [];
  for (const name of ["SESSION_SECRET", "HASH_SECRET"]) if (!have.has(name)) put.push([name, random()]);
  if (!have.has("CF_ACCOUNT_ID") && env.CLOUDFLARE_ACCOUNT_ID) put.push(["CF_ACCOUNT_ID", env.CLOUDFLARE_ACCOUNT_ID]);
  if (env.CLOUDFLARE_ANALYTICS_TOKEN) put.push(["CF_API_TOKEN", env.CLOUDFLARE_ANALYTICS_TOKEN]);
  return put;
}

/** Does Cloudflare let this token read Analytics Engine? A token it refuses never replaces the working one. */
export async function canRead(account, token, fetchFn = fetch) {
  const res = await fetchFn(`https://api.cloudflare.com/client/v4/accounts/${account}/analytics_engine/sql`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}` },
    body: "SHOW TABLES",
  });
  return res.ok;
}

if (import.meta.main) {
  // values go to wrangler on stdin, never as arguments or log lines
  const wrangler = (args, input) => execFileSync(process.execPath, ["x", "wrangler@4", ...args], { encoding: "utf8", input, stdio: ["pipe", "pipe", "inherit"] });
  const names = JSON.parse(wrangler(["secret", "list", "--format", "json"])).map((s) => s.name);
  const env = { ...process.env };
  if (env.CLOUDFLARE_ANALYTICS_TOKEN && !(await canRead(env.CLOUDFLARE_ACCOUNT_ID, env.CLOUDFLARE_ANALYTICS_TOKEN))) {
    process.stdout.write("::warning::Cloudflare refused CLOUDFLARE_ANALYTICS_TOKEN for a query; the Worker keeps its current CF_API_TOKEN\n");
    delete env.CLOUDFLARE_ANALYTICS_TOKEN;
  }
  for (const [name, value] of plan(names, env)) {
    wrangler(["secret", "put", name], value);
    process.stdout.write(`set ${name}\n`);
  }
  for (const name of ["GITHUB_CLIENT_ID", "GITHUB_CLIENT_SECRET"]) {
    if (!names.includes(name)) process.stdout.write(`::warning::The Worker has no ${name}: optional, it raises GitHub's limit when old logins are looked up\n`);
  }
}
