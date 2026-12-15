# Tour Fund Manager

A mobile-first, single-tour expense and contribution tracker built with Next.js App Router, TypeScript, and Supabase. The public dashboard shows the trip, funding progress, category totals, current members’ balances, and the eight most recent expenses and activity events. The administrator manages the tour, roster, ledgers, receipts, reports, and audit history.

## Run locally (for collaborators)

You need Node.js 24 LTS, npm, and Docker (Docker Desktop on Windows/macOS, or Docker Engine on Linux). Each collaborator runs a private database on their own machine. Nothing is shared and there are no keys to pass around.

```bash
npm ci
npm run db:start   # starts Supabase in Docker, applies every migration, writes .env.local
npm run dev
```

Then:

1. Open [http://localhost:3000/admin/signup](http://localhost:3000/admin/signup) and create your admin account (any email and a password of 8+ characters).
2. Sign in at [http://localhost:3000/admin/login](http://localhost:3000/admin/login).
3. The public dashboard is at [http://localhost:3000](http://localhost:3000).

You can create as many admin accounts as you like on your local database.

| Command | What it does |
| --- | --- |
| `npm run db:start` | Start the local database and (re)write `.env.local`. The first run downloads the Docker images. |
| `npm run db:stop` | Stop it. Your data is kept for next time. |
| `npm run db:reset` | Wipe local data (including admin accounts) and re-apply all migrations. |
| `npm run db:status` | Show local URLs and keys. |

Useful local tools while the database is running:

- **Supabase Studio** (browse tables, users, files): http://127.0.0.1:54323
- **Mailpit** (catches password-reset emails): http://127.0.0.1:54324

Schema changes go in a new file in `supabase/migrations/`. Run `npm run db:reset` to apply it. Collaborators get it when they pull and run `npm run db:reset` (or `npx supabase migration up` to keep their data).

### How local admin sign-up stays safe

- `/admin/signup` works only when all of these are true: `ADMIN_SIGNUP=open`, a server-side `SUPABASE_SERVICE_ROLE_KEY` is set, and the Supabase URL is `localhost`/`127.0.0.1`. `npm run db:start` sets these in `.env.local`, which is git-ignored.
- Supabase's own public sign-up is disabled in `supabase/config.jsonc`. The service key is used only on the server and is never sent to the browser.
- A deployed site never offers sign-up. Don't set `ADMIN_SIGNUP` or the service key in production.

Without any database configured, the dashboard shows a read-only **Demo workspace** with sample data. The sample is never imported into a database.

## Deploy to Vercel

The deployed site needs one shared, hosted Supabase database. Your local Docker database is never deployed, and `/admin/signup` is switched off on a deployed site, so admins are added by the project owner.

### 1. Create the hosted database

1. Create a free project at [supabase.com](https://supabase.com). Note its **database password** and its **project ref**, the 20-letter ID in the dashboard URL `supabase.com/dashboard/project/<project-ref>`.
2. Create the tables using **one** of these options:
   - **Command line (recommended):**

     ```bash
     npx supabase login                  # once per computer
     npm run db:push -- <project-ref>    # first time: links this folder, then applies migrations
     npm run db:push                     # later: applies any new migrations
     ```

     Add `--dry-run` to see what would change without applying it.
   - **SQL Editor:** paste `supabase/setup.sql` into Supabase → **SQL Editor** and run it. It also registers the admin whose email you put at the top of the file. Do the first step under "3. Add administrators" before running it. If you later switch to `npm run db:push`, first mark these migrations as applied:

     ```bash
     npx supabase migration repair --status applied 20261211000000 20261211010000 20261215000000
     ```

### 2. Configure Supabase Auth

The settings in `supabase/config.jsonc` only apply to the local database. Set these in the Supabase dashboard:

- **Authentication → Sign In / Providers:** keep Email enabled and turn **off** "Allow new users to sign up".
- **Authentication → URL Configuration:** set **Site URL** to your Vercel address, for example `https://your-app.vercel.app`, and add `https://your-app.vercel.app/auth/recovery` to **Redirect URLs**.
- **Authentication → Emails (SMTP):** connect an email provider if you want password-reset emails to work reliably. Supabase's built-in sender is heavily rate-limited.

### 3. Add administrators

Admin accounts created locally at `/admin/signup` can be copied to the hosted project. Each one keeps the **same email and password** on the deployed site. Only the one-way password hash is copied, never the password.

**Your own local admins.** Run this after `npm run db:push`, with your local database running:

```bash
npm run admins:push               # asks for the hosted URL and service_role key; neither is saved
npm run admins:push -- --dry-run  # preview only
```

The service_role (secret) key is in Supabase → **Project Settings → API**. To skip the prompts, set `HOSTED_SUPABASE_URL` and `HOSTED_SUPABASE_SERVICE_ROLE_KEY` in your shell. Never put them in `.env.local` or Vercel.

**Collaborators' local admins.** A collaborator doesn't need the service key. They run:

```bash
npm run admins:export    # writes admin-accounts.json (git-ignored)
```

They send that file to you privately, and you push it along with your own accounts:

```bash
npm run admins:push -- admin-accounts.json other-person.json
```

Run `admins:push` again whenever someone new signs up locally. It is safe to repeat. An account that **already exists** on the hosted project keeps its hosted password, because Supabase accepts a password hash only when creating a user. The command lists those accounts; their owners can use **Forgot password?** on the deployed site.

**Without a local account.** Add someone directly in Supabase → **Authentication → Users → Add user** (tick **Auto Confirm User**), then register them in **SQL Editor**:

```sql
insert into public.admin_users (id)
select id from auth.users where email = 'teammate@example.com';
```

To remove an admin, delete the user under Authentication → Users.

### 4. Deploy on Vercel

1. Import the repository into Vercel. Choose the **Next.js** preset. `package.json` pins Node.js 24.
2. Under **Settings → Environment Variables**, add the following, from Supabase → **Project Settings → API**:

   | Variable | Value |
   | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | Project URL |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Publishable (anon) key. **Never** the service_role or secret key. |
   | `NEXT_PUBLIC_APP_URL` | Your site's address, for example `https://your-app.vercel.app` |

   Do **not** add `SUPABASE_SERVICE_ROLE_KEY` or `ADMIN_SIGNUP`. They are for the local database only, and sign-up stays off on a deployed site even if they are set.
3. Deploy. Redeploy whenever you change these variables, because they are built into the site.
4. Check it: open the public page in a private window, sign in at `/admin/login` in another window, add a member, and confirm the public page shows the new member.

If the site is deployed without these variables, it shows the read-only demo and its sign-in page says access is managed by the site owner.

**Free plan note:** Supabase pauses a free project after about a week without activity. Restore it from the Supabase dashboard.

### Testing against the hosted database locally

To run the app on your machine against the hosted database instead of Docker, run `npm run setup`. Paste the hosted project URL and anon key. This overwrites `.env.local`; run `npm run db:start` to switch back to local.

## Financial and privacy rules

- Ledgers are separate. Recording who paid an expense never creates a contribution. Payments from archived members remain in total collections.
- Positive amounts have two decimal places in PostgreSQL. The application calculates balances in minor units and rounds per-person amounts to the nearest minor unit. Equal rounded shares may differ from the total by a few minor units when multiplied back by the headcount.
- Current member count determines the cost per head. With zero members, per-head amounts are unavailable. With zero expenses, funding coverage has no percentage.
- Public data refreshes every 15 seconds while the page is visible and on return to the tab. Visitors see aggregate member totals and a limited recent expense list. Payment references, notes, account identifiers, audit snapshots, and full histories are admin-only.
- Uploads go into the private `tour-files` bucket. Images may be JPEG, PNG or WebP. Expense receipts may also be PDF. The app checks the file signature, declared type, and 4 MiB size limit. Current cover photos and recent receipts use expiring signed URLs.
- Payment timestamps are stored with timezone information. Entry fields, date filters, and payment reports use Asia/Dhaka. Tour and expense dates are calendar dates.
- Admin ledger searches are paginated. Updates use the last-read record timestamp to detect conflicting edits. Archiving a member and deleting a financial record preserve their history.

## Reports

`/admin/reports` includes the on-screen final settlement, downloadable PDF reports for expenses, member payments, individual statements, financial summary, and settlement, separate expense and payment XLSX files, and a combined CSV. Reports read one database snapshot. Downloads include currency, totals, tour name, and generation time.

## Verification

```bash
npm run lint
npm test            # finance and validation unit tests
npm run test:db     # database rules and permissions, against the running local database
npm run build
```

`npm run test:db` runs `tests/database.sql` inside a single transaction that is always rolled back, so your local data is untouched. It covers totals after edits and deletes, archived-member history, audit snapshots, notifications, anonymous permissions, and access by signed-in non-admins.

## Cover image

The default banner (`public/coastal-cover.svg`) is an original illustration bundled with the project. Upload your own tour photo in Tour settings to replace it.
