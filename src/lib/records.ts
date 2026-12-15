import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";

export const listResources = [
  "expenses",
  "payments",
  "members",
  "tour_settings",
  "activity_events",
  "notifications",
] as const;
export type ListResource = (typeof listResources)[number];
export const PAGE_SIZE = 20;

export class ListError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

/** One page of admin records with filters. Shared by the API and server-rendered pages. */
export async function listRecords(db: SupabaseClient, resource: string, p: URLSearchParams) {
  if (!listResources.includes(resource as ListResource)) throw new ListError("Unknown section.", 404);
  const page = Math.min(100000, Math.max(1, Number(p.get("page")) || 1));
  const q = db.from(resource).select("*", { count: "exact" });
  if (resource === "expenses" || resource === "payments") q.eq("deleted", false);
  const searchable: Record<string, string> =
    resource === "expenses"
      ? { search: "title", category: "category", payer: "payer" }
      : resource === "payments"
        ? { search: "reference" }
        : resource === "members"
          ? { search: "name" }
          : {};
  for (const [param, column] of Object.entries(searchable)) {
    const value = p.get(param)?.trim();
    if (value) q.ilike(column, "%" + value.replace(/[\\%_]/g, "\\$&") + "%");
  }
  if (resource === "payments") {
    if (p.get("member")) q.eq("member_id", p.get("member")!);
    if (p.get("method")) q.eq("method", p.get("method")!);
  }
  const column =
    resource === "expenses" ? "expense_date" : resource === "payments" ? "payment_at" : "created_at";
  if (resource === "expenses" || resource === "payments") {
    for (const param of ["from", "to"]) {
      const value = p.get(param);
      if (!value) continue;
      if (!z.iso.date().safeParse(value).success) throw new ListError("Choose a valid date.");
      if (param === "from") q.gte(column, resource === "payments" ? value + "T00:00:00+06:00" : value);
      else if (resource === "payments")
        q.lt(column, new Date(Date.parse(value + "T00:00:00+06:00") + 86400000).toISOString());
      else q.lte(column, value);
    }
  }
  const { data, error, count } = await q
    .order(resource === "members" ? "name" : column, { ascending: resource === "members" })
    .order("id")
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (error) throw new ListError("Could not load these records.", 503);
  return { rows: (data ?? []) as Record<string, unknown>[], total: count ?? 0 };
}
