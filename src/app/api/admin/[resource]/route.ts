import { sameOrigin } from "@/lib/origin";
import { adminDatabase } from "@/lib/server-db";
import { schemas, fileType } from "@/lib/validation";
import { z } from "zod";
type Ctx = { params: Promise<{ resource: string }> };
const fail = (error: string, status = 400) =>
  Response.json({ error }, { status });
const ok = (value: unknown) =>
  Response.json(value, { headers: { "Cache-Control": "private, no-store" } });
const ledgerTables = [
  "expenses",
  "payments",
  "members",
  "tour_settings",
  "activity_events",
  "notifications",
];
export async function GET(req: Request, ctx: Ctx) {
  const db = await adminDatabase();
  if (!db) return fail("Administrator sign-in required.", 401);
  const { resource } = await ctx.params;
  if (!ledgerTables.includes(resource)) return fail("Unknown section.", 404);
  const p = new URL(req.url).searchParams;
  const page = Math.min(100000, Math.max(1, Number(p.get("page")) || 1));
  const q = db.from(resource).select("*", { count: "exact" });
  if (resource === "expenses" || resource === "payments")
    q.eq("deleted", false);
  for (const [param, column] of Object.entries(
    resource === "expenses"
      ? { search: "title", category: "category", payer: "payer" }
      : resource === "payments"
        ? { search: "reference" }
        : ({ search: "name" } as Record<string, string>),
  )) {
    const value = p.get(param)?.trim();
    if (
      value &&
      column &&
      ["expenses", "payments", "members"].includes(resource)
    )
      q.ilike(column, "%" + value.replace(/[\\%_]/g, "\\$&") + "%");
  }
  if (resource === "payments") {
    if (p.get("member")) q.eq("member_id", p.get("member")!);
    if (p.get("method")) q.eq("method", p.get("method")!);
  }
  const column =
    resource === "expenses"
      ? "expense_date"
      : resource === "payments"
        ? "payment_at"
        : "created_at";
  for (const param of ["from", "to"]) {
    const value = p.get(param);
    if (value && ["expenses", "payments"].includes(resource)) {
      if (!z.iso.date().safeParse(value).success)
        return fail("Choose a valid date.");
      const end = new Date(
        Date.parse(value + "T00:00:00+06:00") + 86400000,
      ).toISOString();
      if (param === "from")
        q.gte(
          column,
          resource === "payments" ? value + "T00:00:00+06:00" : value,
        );
      else if (resource === "payments") q.lt(column, end);
      else q.lte(column, value);
    }
  }
  const { data, error, count } = await q
    .order(resource === "members" ? "name" : column, {
      ascending: resource === "members",
    })
    .order("id")
    .range((page - 1) * 20, page * 20 - 1);
  if (error) return fail("Could not load these records.", 503);
  return ok({ rows: data, total: count });
}
export async function POST(req: Request, ctx: Ctx) {
  if (!sameOrigin(req)) return fail("Request denied.", 403);
  const db = await adminDatabase();
  if (!db) return fail("Administrator sign-in required.", 401);
  const { resource } = await ctx.params;
  if (resource === "notifications") {
    const { error } = await db
      .from(resource)
      .update({ read: true })
      .eq("read", false);
    return error ? fail("Could not update notifications.") : ok({ ok: true });
  }
  if (!Object.hasOwn(schemas, resource)) return fail("Unknown section.", 404);
  if (Number(req.headers.get("content-length")) > 4 * 1024 * 1024 + 65536)
    return fail("Maximum upload size is 4 MB.", 413);
  const form = await req.formData();
  const id = form.get("id");
  const action = form.get("action");
  if (id && !z.uuid().safeParse(id).success) return fail("Invalid record.");
  let values: Record<string, unknown>;
  let uploaded = "";
  if (action === "delete" && id && ["expenses", "payments"].includes(resource))
    values = { deleted: true };
  else if (
    (action === "archive" || action === "restore") &&
    id &&
    resource === "members"
  )
    values = { archived: action === "archive" };
  else if (action === "save") {
    const parsed = schemas[resource as keyof typeof schemas].safeParse(
      Object.fromEntries(form),
    );
    if (!parsed.success)
      return fail(
        parsed.error.issues
          .map((i) => (i.path.join(" ") + " " + i.message).trim())
          .join(". "),
      );
    values = parsed.data;
    const file = form.get("file");
    if (file instanceof File && file.size) {
      const cover = resource === "tour_settings";
      if (!cover && resource !== "expenses")
        return fail("This record cannot have attachments.");
      let extension: string;
      try {
        extension = await fileType(file, cover);
      } catch (e) {
        return fail((e as Error).message);
      }
      uploaded =
        (cover ? "covers/" : "receipts/") +
        crypto.randomUUID() +
        "." +
        extension;
      const upload = await db.storage
        .from("tour-files")
        .upload(uploaded, file, { contentType: file.type });
      if (upload.error) return fail("Upload failed. Try again.", 503);
      values[cover ? "cover_image_path" : "receipt_path"] = uploaded;
    }
  } else return fail("Invalid action.");
  const table = db.from(resource);
  const query = id ? table.update(values).eq("id", id) : table.insert(values);
  if (id && ["expenses", "payments"].includes(resource))
    query.eq("deleted", false);
  if (id && form.get("version"))
    query.eq("updated_at", String(form.get("version")));
  const saved = await query.select("id").maybeSingle();
  if (saved.error || !saved.data) {
    if (uploaded) await db.storage.from("tour-files").remove([uploaded]);
    return fail("Save failed. Refresh the record and check your entries.", 409);
  }
  return ok({ ok: true });
}
