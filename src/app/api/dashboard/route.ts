import { publicDashboard } from "@/lib/server-db";
export async function GET() {
  try {
    return Response.json(await publicDashboard(), {
      headers: { "cache-control": "no-store" },
    });
  } catch {
    return Response.json(
      { error: "Tour information is temporarily unavailable." },
      { status: 503 },
    );
  }
}
