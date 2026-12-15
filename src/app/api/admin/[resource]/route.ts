import { sameOrigin } from "@/lib/origin";
import { adminDatabase } from "@/lib/server-db";
import { schemas, fileType } from "@/lib/validation";
import { z } from "zod";
import { listRecords, ListError } from "@/lib/records";
type Ctx = { params: Promise<{ resource: string }> };
const fail = (error: string, status = 400) =>
  Response.json({ error }, { status });
const ok = (value: unknown) =>
  Response.json(value, { headers: { "Cache-Control": "private, no-store" } });
export async function GET(req: Request, ctx: Ctx) {
  const db = await adminDatabase();
  if (!db) return fail("Administrator sign-in required.", 401);
  const { resource } = await ctx.params;
  try {
    return ok(await listRecords(db, resource, new URL(req.url).searchParams));
  } catch (e) {
    return e instanceof ListError ? fail(e.message, e.status) : fail("Could not load these records.", 503);
  }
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
  let replacedCover: string | null = null;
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
      return fail([...new Set(parsed.error.issues.map((i) => i.message))].join(" "));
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
      if (cover && id) {
        const { data: current } = await db
          .from("tour_settings")
          .select("cover_image_path")
          .eq("id", id)
          .maybeSingle();
        replacedCover = current?.cover_image_path ?? null;
      }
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
  // The old cover photo is no longer used anywhere. Old receipts are kept for the audit history.
  if (replacedCover) await db.storage.from("tour-files").remove([replacedCover]);
  return ok({ ok: true });
}
