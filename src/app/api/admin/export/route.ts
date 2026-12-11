import { adminDatabase } from "@/lib/server-db";
import { createReport } from "@/lib/reports";
export async function GET(req: Request) {
  const db = await adminDatabase();
  if (!db)
    return new Response("Administrator sign-in required.", { status: 401 });
  const p = new URL(req.url).searchParams,
    k = p.get("kind") ?? "";
  if (
    ![
      "summary",
      "expenses",
      "payments",
      "settlement",
      "statement",
      "expense-xlsx",
      "payment-xlsx",
      "csv",
    ].includes(k)
  )
    return new Response("Unknown report.", { status: 400 });
  const { data, error } = await db.rpc("export_snapshot");
  if (error)
    return new Response("Report unavailable. Try again.", { status: 503 });
  return createReport(data, k, p.get("member"));
}
