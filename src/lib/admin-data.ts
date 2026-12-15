import { redirect } from "next/navigation";
import { adminDatabase } from "./server-db";
import { listRecords } from "./records";
import type { Snapshot } from "./dashboard";

export type Roster = { id: string; name: string; archived: boolean };
export type Initial = { rows: Record<string, unknown>[]; total: number };

/** Everything an admin page needs, fetched in parallel in a single server render. */
export async function workspaceData(withRoster = false, list?: string) {
  const db = await adminDatabase();
  if (!db) redirect("/admin/login");
  const roster = async () => {
    const all: Roster[] = [];
    for (let start = 0; ; start += 500) {
      const { data: batch, error } = await db
        .from("members")
        .select("id,name,archived")
        .order("name")
        .order("id")
        .range(start, start + 499);
      if (error) throw Error("Could not load the roster.");
      all.push(...batch);
      if (batch.length < 500) return all;
    }
  };
  const [snapshot, members, initial] = await Promise.all([
    db.rpc("dashboard_snapshot").then(({ data, error }) => {
      if (error) throw Error("Could not load the tour.");
      return data as Snapshot;
    }),
    withRoster ? roster() : Promise.resolve([] as Roster[]),
    list ? listRecords(db, list, new URLSearchParams()) : Promise.resolve(undefined),
  ]);
  return { snapshot, roster: members, initial };
}
