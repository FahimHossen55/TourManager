// Local Supabase (Postgres + Auth + Storage) in Docker, one per developer.
//   npm run db:start   – start it, apply migrations, write .env.local
//   npm run db:stop    – stop it (data is kept)
//   npm run db:reset   – wipe local data and re-apply every migration
//   npm run db:status  – show local URLs and keys
//   npm run db:push -- <project-ref>  – apply migrations to a hosted Supabase project
//                                       (the ref is needed only the first time)
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const FILE = ".env.local";
const bold = (s) => `\x1b[1m${s}\x1b[0m`;
const green = (s) => `\x1b[32m${s}\x1b[0m`;
const red = (s) => `\x1b[31m${s}\x1b[0m`;

function supabase(args, capture = false) {
  const r = spawnSync("npx", ["--no-install", "supabase", ...args], {
    stdio: capture ? ["ignore", "pipe", "inherit"] : "inherit",
    encoding: "utf8",
  });
  if (r.status !== 0) {
    console.error(red(`\nsupabase ${args.join(" ")} failed.`));
    if (args[0] === "start")
      console.error("Make sure Docker is installed and running, then try again.");
    process.exit(r.status ?? 1);
  }
  return r.stdout ?? "";
}

function writeEnv() {
  const status = Object.fromEntries(
    supabase(["status", "-o", "env"], true)
      .split(/\r?\n/)
      .map((l) => l.match(/^([A-Z0-9_]+)="?(.*?)"?$/))
      .filter(Boolean)
      .map((m) => [m[1], m[2]]),
  );
  const values = {
    NEXT_PUBLIC_SUPABASE_URL: status.API_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: status.ANON_KEY,
    NEXT_PUBLIC_APP_URL: "http://localhost:3000",
    // Server-only. Lets /admin/signup create admin accounts on this local database.
    SUPABASE_SERVICE_ROLE_KEY: status.SERVICE_ROLE_KEY,
    ADMIN_SIGNUP: "open",
  };
  if (!values.NEXT_PUBLIC_SUPABASE_URL || !values.NEXT_PUBLIC_SUPABASE_ANON_KEY || !values.SUPABASE_SERVICE_ROLE_KEY) {
    console.error(red("Could not read the local Supabase keys from `supabase status`."));
    process.exit(1);
  }
  // Keep any other lines the developer added; replace only ours.
  const kept = existsSync(FILE)
    ? readFileSync(FILE, "utf8")
        .split(/\r?\n/)
        .filter((l) => l.trim() && !Object.keys(values).some((k) => l.startsWith(k + "=")))
    : [];
  writeFileSync(
    FILE,
    [
      "# Written by `npm run db:start` for the local Supabase database.",
      ...Object.entries(values).map(([k, v]) => `${k}=${v}`),
      ...kept.filter((l) => !l.startsWith("# Written by")),
      "",
    ].join("\n"),
  );
  return status;
}

const command = process.argv[2];
if (command === "start") {
  supabase(["start"]);
  const status = writeEnv();
  console.log(`
${green("Local database is ready.")} ${FILE} has been written.

  1. Start (or restart) the app:  ${bold("npm run dev")}
  2. Create your admin account:   ${bold("http://localhost:3000/admin/signup")}
  3. Sign in:                     ${bold("http://localhost:3000/admin/login")}

  Database dashboard (Studio):    ${status.STUDIO_URL ?? "http://127.0.0.1:54323"}
  Password-reset emails (Mailpit): ${status.MAILPIT_URL ?? status.INBUCKET_URL ?? "http://127.0.0.1:54324"}
`);
} else if (command === "stop") {
  supabase(["stop"]);
} else if (command === "reset") {
  supabase(["db", "reset"]);
  console.log(green("\nLocal data wiped and migrations re-applied. Create your admin again at /admin/signup."));
} else if (command === "status") {
  supabase(["status"]);
} else if (command === "push") {
  const args = process.argv.slice(3);
  const ref = args.find((a) => /^[a-z]{20}$/.test(a));
  const extra = args.filter((a) => a !== ref);
  const linked = existsSync("supabase/.temp/project-ref");
  if (ref) {
    console.log(bold(`Linking this folder to Supabase project ${ref}…`));
    console.log("(If asked, enter the database password you chose when creating the project.)\n");
    const r = spawnSync("npx", ["--no-install", "supabase", "link", "--project-ref", ref], { stdio: "inherit" });
    if (r.status !== 0) {
      console.error(red("\nLinking failed.") + " Sign in to the Supabase CLI first with " + bold("npx supabase login") + ", then try again.");
      process.exit(r.status ?? 1);
    }
  } else if (!linked) {
    console.error(`No hosted project is linked yet. Run it once with your project ref:

  ${bold("npx supabase login")}
  ${bold("npm run db:push -- <project-ref>")}

The project ref is the 20-letter ID in your Supabase dashboard URL
(https://supabase.com/dashboard/project/<project-ref>) and in Project Settings → General.`);
    process.exit(1);
  }
  supabase(["db", "push", "--remote", ...extra]);
  console.log(green("\nHosted database is up to date.") + " Register admins in the Supabase SQL Editor (see README → Deploy to Vercel).");
} else {
  console.log("Usage: node scripts/local-db.mjs start|stop|reset|status|push [project-ref]");
  process.exit(1);
}
