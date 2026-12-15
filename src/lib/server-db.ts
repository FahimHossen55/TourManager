import { createServerClient } from "@supabase/ssr";
import { createClient as publicClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { cache } from "react";
import { sample, emptySnapshot, type Snapshot } from "./dashboard";

export const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
export const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
export const configured = Boolean(url && key && !url.includes("your-project"));

/** Self-service admin sign-up: only for a local database started with `npm run db:start`. */
const localDatabase = (() => {
  try {
    return ["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname);
  } catch {
    return false;
  }
})();
/** True on Vercel or any production build: hide local-development instructions there. */
export const deployed =
  Boolean(process.env.VERCEL) || process.env.NODE_ENV === "production";
export const signupOpen =
  configured &&
  localDatabase &&
  process.env.ADMIN_SIGNUP === "open" &&
  Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY);

export async function sessionDatabase() {
  const store = await cookies();
  return createServerClient(url, key, {
    cookieOptions: {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NEXT_PUBLIC_APP_URL
        ? new URL(process.env.NEXT_PUBLIC_APP_URL).protocol === "https:"
        : process.env.NODE_ENV === "production",
    },
    cookies: {
      getAll: () => store.getAll(),
      setAll: (values) => {
        for (const { name, value, options } of values)
          store.set(name, value, options);
      },
    },
  });
}
/**
 * The signed-in administrator's database client, or null.
 * Cached per request, so a page and its helpers check the session only once.
 * getClaims() verifies the token locally when the project uses asymmetric JWT keys.
 */
export const adminDatabase = cache(async () => {
  if (!configured) return null;
  const db = await sessionDatabase();
  const { data } = await db.auth.getClaims();
  if (!data?.claims?.sub) return null;
  return (await db.rpc("is_admin")).data === true ? db : null;
});
export async function publicDashboard() {
  if (!configured) return { data: sample, demo: true };
  const db = publicClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const result = await db.rpc("dashboard_snapshot");
  if (result.error) throw Error("Tour information is temporarily unavailable.");
  const data = result.data as Snapshot;
  data.tour ??= emptySnapshot.tour;
  async function signed(path: string | null) {
    if (!path) return null;
    const { data: link } = await db.storage
      .from("tour-files")
      .createSignedUrl(path, 3600);
    return link?.signedUrl ?? null;
  }
  await Promise.all([
    signed(data.tour.cover_image_path).then((url) => {
      data.tour.cover_image_path = url;
    }),
    ...data.recent.map(async (e) => {
      e.receipt_path = await signed(e.receipt_path);
    }),
  ]);
  return { data, demo: false };
}
