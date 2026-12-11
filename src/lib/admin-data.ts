import { redirect } from "next/navigation";
import { adminDatabase } from "./server-db";
import type { Snapshot } from "./dashboard";
export async function workspaceData(withRoster = false) {
  const db = await adminDatabase();
  if (!db) redirect("/admin/login");
  const { data, error } = await db.rpc("dashboard_snapshot");
  if (error) throw Error("Could not load the tour.");
  const roster: { id: string; name: string; archived: boolean }[] = [];
  if (withRoster) {
    for (let start = 0; ; start += 500) {
      const { data: batch, error } = await db
        .from("members")
        .select("id,name,archived")
        .order("name")
        .order("id")
        .range(start, start + 499);
      if (error) throw Error("Could not load the roster.");
      roster.push(...batch);
      if (batch.length < 500) break;
    }
  }
  return { snapshot: data as Snapshot, roster };
}
