import { NextResponse } from "next/server";
import { configured, sessionDatabase } from "@/lib/server-db";
export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  if (configured && code) {
    const db = await sessionDatabase();
    const { error } = await db.auth.exchangeCodeForSession(code);
    if (!error && (await db.rpc("is_admin")).data === true)
      return NextResponse.redirect(new URL("/admin/login?recovery=ready", url));
  }
  return NextResponse.redirect(new URL("/admin/login?recovery=expired", url));
}
