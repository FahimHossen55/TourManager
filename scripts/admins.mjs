// Copy local admin accounts to the hosted (deployed) Supabase project, keeping
// each person's email and password. Passwords are copied only as one-way bcrypt hashes.
//
//   npm run admins:export                       – write this machine's local admins to admin-accounts.json
//   npm run admins:push                         – push this machine's local admins to the hosted project
//   npm run admins:push -- a.json b.json        – also push admins exported by collaborators
//   npm run admins:push -- --dry-run            – show what would change, change nothing
//
// The hosted project's URL and service_role (secret) key are read from
// HOSTED_SUPABASE_URL / HOSTED_SUPABASE_SERVICE_ROLE_KEY, or asked for. They are never saved.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { createClient } from "@supabase/supabase-js";

const bold = (s) => `\x1b[1m${s}\x1b[0m`;
const green = (s) => `\x1b[32m${s}\x1b[0m`;
const red = (s) => `\x1b[31m${s}\x1b[0m`;
const EXPORT_FILE = "admin-accounts.json";
const die = (msg) => {
  console.error(red(msg));
  process.exit(1);
};

/** Admin accounts in this machine's local Docker database. */
function localAdmins() {
  const config = readFileSync("supabase/config.jsonc", "utf8");
  const projectId = config.match(/"project_id"\s*:\s*"([^"]+)"/)?.[1] ?? "TourManager";
  const sql =
    "select coalesce(json_agg(json_build_object('email',lower(u.email),'password_hash',u.encrypted_password) order by u.email),'[]') " +
    "from public.admin_users a join auth.users u on u.id=a.id where u.email is not null and u.encrypted_password like '$2%'";
  const r = spawnSync("docker", ["exec", `supabase_db_${projectId}`, "psql", "-U", "postgres", "-At", "-c", sql], {
    encoding: "utf8",
  });
  if (r.status !== 0)
    die("Could not read the local database. Start it with `npm run db:start` and try again.\n" + (r.stderr ?? ""));
  return JSON.parse(r.stdout.trim());
}

function readExport(file) {
  if (!existsSync(file)) die(`File not found: ${file}`);
  const data = JSON.parse(readFileSync(file, "utf8"));
  const list = Array.isArray(data) ? data : data.admins;
  if (!Array.isArray(list)) die(`${file} is not an admin export.`);
  for (const a of list)
    if (typeof a.email !== "string" || !/^\$2[aby]\$\d\d\$/.test(a.password_hash ?? ""))
      die(`${file} contains an invalid entry.`);
  return list;
}

async function ask(question, hidden = false) {
  const rl = createInterface({ input: stdin, output: stdout, terminal: true });
  if (hidden) {
    const write = rl._writeToOutput.bind(rl);
    rl._writeToOutput = (s) => write(s.startsWith(question) ? s : "");
  }
  const answer = (await rl.question(question)).trim();
  rl.close();
  if (hidden) stdout.write("\n");
  return answer;
}

const [command, ...rest] = process.argv.slice(2);

if (command === "export") {
  const admins = localAdmins();
  if (!admins.length) die("No admin accounts in the local database. Create one at /admin/signup first.");
  writeFileSync(EXPORT_FILE, JSON.stringify({ admins }, null, 2) + "\n", { mode: 0o600 });
  console.log(`${green("Exported")} ${admins.length} admin account(s) to ${bold(EXPORT_FILE)}:`);
  for (const a of admins) console.log("  " + a.email);
  console.log(`
Send this file privately to whoever deploys the site; they run
  ${bold(`npm run admins:push -- ${EXPORT_FILE}`)}
It holds password hashes, not passwords, but treat it as private. It is git-ignored.`);
} else if (command === "push") {
  const dryRun = rest.includes("--dry-run");
  const files = rest.filter((a) => !a.startsWith("--"));
  const byEmail = new Map();
  for (const a of [...localAdmins(), ...files.flatMap(readExport)]) byEmail.set(a.email.toLowerCase(), a);
  if (!byEmail.size) die("No admin accounts to push.");

  const url = (process.env.HOSTED_SUPABASE_URL || (await ask("Hosted project URL (https://….supabase.co): "))).replace(/\/+$/, "");
  let host;
  try {
    host = new URL(url);
  } catch {
    die("That is not a valid URL.");
  }
  if (host.protocol !== "https:" || ["localhost", "127.0.0.1"].includes(host.hostname))
    die("Use the hosted project's https URL, not the local database.");
  const key =
    process.env.HOSTED_SUPABASE_SERVICE_ROLE_KEY ||
    (await ask("Hosted service_role / secret key (Project Settings → API; not saved): ", true));
  if (!key) die("A service_role or secret key is required.");

  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const existing = new Map();
  for (let page = 1; ; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) die("Could not reach the hosted project: " + error.message + "\nCheck the URL and that the key is the service_role (secret) key.");
    for (const u of data.users) if (u.email) existing.set(u.email.toLowerCase(), u.id);
    if (data.users.length < 1000) break;
  }

  let failed = 0;
  const kept = [];
  for (const [email, admin] of byEmail) {
    const known = existing.get(email);
    const action = known ? "keep existing account, ensure it is an admin" : "create admin with local password";
    if (dryRun) {
      console.log(`  would ${action}: ${email}`);
      continue;
    }
    // Supabase accepts a password hash only when creating a user, so an account that
    // already exists on the hosted project keeps its hosted password.
    let id = known;
    if (!known) {
      const result = await db.auth.admin.createUser({ email, password_hash: admin.password_hash, email_confirm: true });
      if (result.error) {
        failed++;
        console.error(red(`  ✗ ${email}: ${result.error.message}`));
        continue;
      }
      id = result.data.user.id;
    } else kept.push(email);
    const reg = await db.from("admin_users").upsert({ id }, { onConflict: "id", ignoreDuplicates: true });
    if (reg.error) {
      failed++;
      console.error(red(`  ✗ ${email}: could not register as admin (${reg.error.message}). Have you run npm run db:push?`));
      continue;
    }
    console.log(green("  ✓ ") + `${email} (${known ? "already existed; admin confirmed" : "created with local password"})`);
  }
  if (kept.length && !dryRun)
    console.log(`
${bold("Note:")} ${kept.length} account(s) already existed on the hosted project and keep their hosted password:
${kept.map((e) => "  " + e).join("\n")}
To use the local password there instead, use "Forgot password?" on the deployed sign-in page,
or delete the user in Supabase → Authentication → Users (only if they haven't recorded anything yet) and run this again.`);
  if (dryRun) console.log("\nDry run: nothing was changed.");
  else if (failed) die(`\n${failed} account(s) failed.`);
  else console.log(green(`\nDone.`) + " These admins can now sign in on the deployed site with their local passwords.");
} else {
  console.log("Usage: npm run admins:export | npm run admins:push [-- export.json …] [--dry-run]");
  process.exit(1);
}
