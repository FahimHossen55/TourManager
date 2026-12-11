import { sameOrigin } from "@/lib/origin";
import { configured, sessionDatabase } from "@/lib/server-db";
export async function POST(req: Request) {
  if (!sameOrigin(req))
    return Response.json({ error: "Request denied." }, { status: 403 });
  if (!configured)
    return Response.json(
      {
        error:
          "Administrator access requires a connected Supabase project. This sample tour is read-only.",
      },
      { status: 503 },
    );
  try {
    const { action, email, password } = await req.json();
    const db = await sessionDatabase();
    if (action === "logout") {
      const { error } = await db.auth.signOut();
      if (error) throw error;
    } else if (action === "reset") {
      if (typeof email !== "string" || !email.includes("@"))
        return Response.json(
          { error: "Enter a valid email address." },
          { status: 400 },
        );
      const { error } = await db.auth.resetPasswordForEmail(email, {
        redirectTo: new URL(
          "/auth/recovery",
          process.env.NEXT_PUBLIC_APP_URL || req.url,
        ).href,
      });
      if (error) throw error;
    } else if (action === "password") {
      if (typeof password !== "string" || password.length < 8)
        return Response.json(
          { error: "Use at least eight characters." },
          { status: 400 },
        );
      if ((await db.rpc("is_admin")).data !== true) throw Error();
      const { error } = await db.auth.updateUser({ password });
      if (error) throw error;
    } else if (action === "login") {
      if (typeof email !== "string" || typeof password !== "string")
        throw Error();
      const { error } = await db.auth.signInWithPassword({ email, password });
      if (error || (await db.rpc("is_admin")).data !== true) {
        await db.auth.signOut();
        throw Error();
      }
    } else return Response.json({ error: "Unknown action." }, { status: 400 });
    return Response.json({ ok: true });
  } catch {
    return Response.json(
      {
        error:
          "Unable to complete this request. Check your credentials or request a fresh recovery link.",
      },
      { status: 401 },
    );
  }
}
