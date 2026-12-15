import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
export async function proxy(req: NextRequest) {
  if (["/admin/login", "/admin/signup"].includes(req.nextUrl.pathname))
    return NextResponse.next();
  const login = NextResponse.redirect(new URL("/admin/login", req.url));
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key || url.includes("your-project")) return login;
  let res = NextResponse.next({ request: req });
  const db = createServerClient(url, key, {
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (items) => {
        for (const i of items) req.cookies.set(i.name, i.value);
        res = NextResponse.next({ request: req });
        for (const i of items)
          res.cookies.set(i.name, i.value, { ...i.options, httpOnly: true });
      },
    },
  });
  // Refresh the session cookie and turn away visitors who aren't signed in.
  // Each admin page and API route then checks the administrator role itself.
  const { data } = await db.auth.getClaims();
  if (!data?.claims?.sub) return login;
  res.headers.set("Cache-Control", "private, no-store");
  return res;
}
export const config = { matcher: ["/admin/:path*"] };
