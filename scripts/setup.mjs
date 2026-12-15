// Connects this app to a hosted Supabase project (for local work, use `npm run db:start`).
//   npm run setup          – asks for the values, writes .env.local, tests them
//   npm run setup -- --check – only tests the values already in .env.local
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";

const FILE = ".env.local";
const green = (s) => `\x1b[32m${s}\x1b[0m`;
const red = (s) => `\x1b[31m${s}\x1b[0m`;
const bold = (s) => `\x1b[1m${s}\x1b[0m`;

function readEnv() {
  if (!existsSync(FILE)) return {};
  return Object.fromEntries(
    readFileSync(FILE, "utf8")
      .split(/\r?\n/)
      .map((l) => l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/))
      .filter(Boolean)
      .map((m) => [m[1], m[2].replace(/^["']|["']$/g, "")]),
  );
}

function cleanUrl(raw) {
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== "https:" && u.hostname !== "localhost" && u.hostname !== "127.0.0.1") return null;
    return u.origin;
  } catch {
    return null;
  }
}

const looksLikeKey = (k) => /^eyJ[\w-]+\.[\w-]+\.[\w-]+$/.test(k) || /^sb_publishable_[\w-]+$/.test(k);

async function check(url, key) {
  const headers = { apikey: key, "content-type": "application/json" };
  if (key.startsWith("eyJ")) headers.authorization = "Bearer " + key;
  let res;
  try {
    res = await fetch(url + "/rest/v1/rpc/dashboard_snapshot", { method: "POST", headers, body: "{}" });
  } catch {
    return { ok: false, why: `Could not reach ${url}. Check the Project URL and your internet connection.` };
  }
  const body = await res.text();
  if (res.ok) {
    const tour = JSON.parse(body)?.tour?.name;
    return { ok: true, why: `Database is set up${tour ? ` (tour: “${tour}”)` : ""}.` };
  }
  if (res.status === 401 || /invalid api key|jwt/i.test(body))
    return { ok: false, why: "Supabase rejected the key. Copy the anon / publishable key again (not the service_role / secret key)." };
  if (res.status === 404 || /PGRST202|could not find the function/i.test(body))
    return { ok: false, schema: true, why: "Connected, but the database tables are missing. Run `npm run db:push -- <project-ref>` (or paste supabase/setup.sql into the Supabase SQL Editor)." };
  return { ok: false, why: `Unexpected reply from Supabase (${res.status}): ${body.slice(0, 200)}` };
}

const env = readEnv();
const onlyCheck = process.argv.includes("--check");
let url = env.NEXT_PUBLIC_SUPABASE_URL ?? "";
let key = env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
const appUrl = env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

if (!onlyCheck) {
  console.log(bold("\nTour Fund Manager — connect Supabase\n"));
  console.log("Find both values in Supabase → Project Settings → API (or the “Connect” button).\n");
  // A buffered line reader: pasted or piped lines are never dropped.
  const rl = createInterface({ input: stdin, terminal: stdin.isTTY });
  const lines = rl[Symbol.asyncIterator]();
  const ask = async (prompt) => {
    stdout.write(prompt);
    const { value, done } = await lines.next();
    if (done) {
      console.log(red("\nSetup cancelled."));
      process.exit(1);
    }
    return value.trim();
  };
  for (;;) {
    const answer = (await ask(`Project URL${url ? ` [${url}]` : ""}: `)) || url;
    const cleaned = cleanUrl(answer);
    if (cleaned && !cleaned.includes("your-project")) { url = cleaned; break; }
    console.log(red("  That doesn’t look like a project URL, e.g. https://abcdxyz.supabase.co"));
  }
  for (;;) {
    const shown = key ? ` [${key.slice(0, 12)}…]` : "";
    const answer = (await ask(`anon / publishable key${shown}: `)) || key;
    if (/service_role|^sb_secret_/.test(answer) || (answer.startsWith("eyJ") && /service_role/.test(Buffer.from(answer.split(".")[1] ?? "", "base64").toString()))) {
      console.log(red("  That is the secret service_role key. Never put it in this app — use the anon / publishable key."));
      continue;
    }
    if (looksLikeKey(answer)) { key = answer; break; }
    console.log(red("  That doesn’t look like an anon key (starts with eyJ…) or publishable key (sb_publishable_…)."));
  }
  rl.close();
  writeFileSync(
    FILE,
    `NEXT_PUBLIC_SUPABASE_URL=${url}\nNEXT_PUBLIC_SUPABASE_ANON_KEY=${key}\nNEXT_PUBLIC_APP_URL=${appUrl}\n`,
  );
  console.log(green(`\n✓ Saved ${FILE}`));
}

if (!url || !key) {
  console.log(red(`No Supabase values in ${FILE}. Run: npm run setup`));
  process.exit(1);
}
const result = await check(url, key);
console.log((result.ok ? green("✓ ") : red("✗ ")) + result.why);
if (result.ok) {
  console.log(`
Next:
  1. Restart the app (stop “npm run dev” with Ctrl+C, then run it again).
  2. Open ${appUrl}/admin/login and sign in with an admin account: one copied
     with "npm run admins:push", or one created in Supabase → Authentication → Users
     and registered in public.admin_users (see README → Deploy to Vercel).
  3. For password-reset emails, add ${appUrl}/auth/recovery under
     Supabase → Authentication → URL Configuration → Redirect URLs.`);
}
process.exit(result.ok ? 0 : 1);
