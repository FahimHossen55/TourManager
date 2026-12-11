import { adminDatabase } from "@/lib/server-db";
export async function GET(req: Request) {
  const db = await adminDatabase();
  if (!db) return new Response(null, { status: 401 });
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return new Response(null, { status: 400 });
  const { data } = await db
    .from("expenses")
    .select("receipt_path")
    .eq("id", id)
    .eq("deleted", false)
    .maybeSingle();
  if (!data?.receipt_path) return new Response(null, { status: 404 });
  const link = await db.storage
    .from("tour-files")
    .createSignedUrl(data.receipt_path, 300);
  return link.data
    ? new Response(null, {
        status: 302,
        headers: { Location: link.data.signedUrl, "cache-control": "no-store" },
      })
    : new Response(null, { status: 404 });
}
