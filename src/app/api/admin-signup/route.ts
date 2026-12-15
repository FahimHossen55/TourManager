import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { sameOrigin } from "@/lib/origin";
import { url, sessionDatabase, signupOpen } from "@/lib/server-db";

const body = z.object({
  email: z.email("Enter a valid email address.").max(254),
  password: z.string().min(8, "Use at least eight characters.").max(72),
});
const fail = (error: string, status = 400) => Response.json({ error }, { status });

/**
 * Creates an administrator on the developer's local database.
 * Only available when ADMIN_SIGNUP=open, a server-side service key is set,
 * and Supabase runs on this machine (see `npm run db:start`).
 */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail("Request denied.", 403);
  if (!signupOpen) return fail("Admin sign-up is not available here.", 404);

  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  const { email, password } = parsed.data;

  const service = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const created = await service.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (created.error || !created.data.user) {
    const taken = /already|exists|registered/i.test(created.error?.message ?? "");
    return fail(
      taken
        ? "An account with this email already exists. Sign in instead."
        : "Could not create the account. Try again.",
      taken ? 409 : 400,
    );
  }
  const admin = await service.from("admin_users").insert({ id: created.data.user.id });
  if (admin.error) {
    await service.auth.admin.deleteUser(created.data.user.id);
    return fail("Could not register the administrator. Try again.", 500);
  }

  // Sign the new admin in straight away.
  const db = await sessionDatabase();
  await db.auth.signInWithPassword({ email, password });
  return Response.json({ ok: true });
}
