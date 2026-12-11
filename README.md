# Tour Fund Manager

A mobile-first, single-tour expense and contribution tracker built with Next.js App Router, TypeScript, and Supabase. The public dashboard shows the trip, funding progress, category totals, current members’ balances, and the eight most recent expenses and activity events. The administrator manages the tour, roster, ledgers, receipts, reports, and audit history.

## Run locally

Use Node.js 24 LTS and npm. From the project directory, run:

```powershell
npm ci
npm run dev
```

Open [the dashboard](http://localhost:3000) or [administrator sign-in](http://localhost:3000/admin/login). Without Supabase configuration, the dashboard displays a read-only **Demo workspace**. Connecting a project removes the sample from the dashboard. The sample is never imported into your database. Previous browser-local prototype records are not imported.

## Connect the database and administrator

There is no built-in admin login. The administrator is a user in **your own** Supabase project, with an email and password you choose.

### Quick setup (about 10 minutes)

1. Create a free project at [supabase.com](https://supabase.com).
2. In Supabase → **Authentication → Users → Add user → Create new user**, enter the admin email and password you want, and tick **Auto Confirm User**. Under **Authentication → Sign In / Providers**, turn off **Allow new users to sign up**.
3. Open `supabase/setup.sql`, replace `admin@example.com` near the top with that email, then paste the whole file into Supabase → **SQL Editor** → **Run**. It creates every table, rule, and storage bucket, and registers your admin. If the email doesn't match a user, it stops before changing anything.
4. In this folder, run `npm run setup`. Paste the **Project URL** and the **anon / publishable key** from Supabase → **Project Settings → API**. Never use the service_role or secret key. The command writes `.env.local` and tests the connection. `npm run setup -- --check` re-tests it later.
5. Restart `npm run dev`, open `/admin/login`, and sign in with the email and password from step 2.
6. For password-reset emails, add `http://localhost:3000/auth/recovery` (and your deployed URL's `/auth/recovery`) under **Authentication → URL Configuration → Redirect URLs**.

### Manual setup

1. Create a Supabase project. In its SQL Editor, apply both files in order: `supabase/migrations/20261211000000_initial.sql`, then `supabase/migrations/20261211010000_workspace.sql`. If the initial migration has already run, apply only the second. Apply the full migration set before making the project public. The second migration restricts raw table access and creates the public summary, atomic audit triggers, storage rules, singleton constraints, and report function.
2. In Authentication settings, enable email/password and disable new user signups. Under Authentication → Users, create and confirm the single administrator with their own email and password. Copy their user UUID.
3. Register that UUID in SQL Editor. Replace the placeholder before running this statement.

   ```sql
   insert into public.admin_users (id) values ('<administrator-user-uuid>');
   ```

4. Under Authentication → URL Configuration, set Site URL to your actual app origin and allow the exact recovery URL, for example `http://localhost:3000/auth/recovery`. Configure your email sender for production. Password recovery uses a browser-bound PKCE code. Open the email link in the same browser that requested it.
5. Copy `.env.example` to `.env.local` and set all three values.

   | Variable | Value |
   | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Project publishable key or legacy anonymous key |
   | `NEXT_PUBLIC_APP_URL` | Canonical app origin, such as `http://localhost:3000` |

   The app uses the administrator’s session and row-level security. A service-role key is unnecessary.
6. Restart the development server. Sign in at `/admin/login`, open **Tour settings**, then add current members, expenses, and payments.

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

## Deploy to Vercel

1. Import the repository into Vercel and select the Next.js preset with Node.js 24.
2. Configure the three environment variables above. Set `NEXT_PUBLIC_APP_URL` to the final HTTPS origin.
3. Apply both migrations to the chosen Supabase project, create the administrator, and configure that origin and its `/auth/recovery` callback in Supabase.
4. Deploy. Rebuild after changing public environment variables. Open the public dashboard in a private window, then sign in separately to create a record and confirm it appears in the dashboard summary.

## Verification

```powershell
npm run lint
node --test tests/finance.test.mjs tests/validation.test.mjs
npm run build
npm start
```

Run `tests/database.sql` as the database owner against a fresh, migrated **test** project before adding its administrator. It creates fixtures inside a transaction and rolls them back. The assertions cover aggregation after edits/deletes, archived-member history, audit snapshots, notifications, anonymous permissions, and authenticated non-admin access.

## Cover photograph

The bundled banner is cropped, color-adjusted, and compressed from Khondoker Zobaed’s [aerial panorama of Saint Martin’s Island](https://commons.wikimedia.org/wiki/File:Aerial_panoramic_view_of_Saint_Martin%E2%80%99s_Island_at_sunrise,_Bangladesh.jpg), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Replace it in Tour settings.
