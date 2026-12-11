import { z } from "zod";
const text = (max: number) => z.string().trim().min(1).max(max);
const optional = (max: number) => z.string().trim().max(max).default("");
const amount = z
  .string()
  .regex(
    /^\d{1,10}(\.\d{1,2})?$/,
    "Enter a positive amount with up to two decimal places.",
  )
  .transform(Number)
  .refine((n) => n > 0, "Amount must be positive.");
const day = z.iso.date();
export const methods = ["Cash", "bKash", "Nagad", "Bank", "Other"] as const;
export const schemas = {
  tour_settings: z
    .object({
      name: text(160),
      destination: text(160),
      description: optional(1600),
      currency: z.string().regex(/^[A-Z]{3}$/),
      start_date: day,
      end_date: day,
    })
    .refine(
      (v) => v.start_date <= v.end_date,
      "End date must be on or after the start date.",
    ),
  members: z.object({ name: text(120) }),
  expenses: z.object({
    title: text(160),
    amount,
    category: text(80),
    expense_date: day,
    payer: optional(120),
    description: optional(1600),
  }),
  payments: z.object({
    member_id: z.uuid(),
    amount,
    payment_at: z.iso.datetime({ offset: true }),
    method: z.enum(methods),
    reference: optional(150),
    note: optional(1600),
  }),
};
export async function fileType(file: File, cover: boolean) {
  if (file.size > 4 * 1024 * 1024 || file.size === 0)
    throw Error("Choose a file between 1 byte and 4 MB.");
  const bytes = Buffer.from(await file.slice(0, 12).arrayBuffer());
  if (
    file.type === "image/jpeg" &&
    bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255]))
  )
    return "jpg";
  if (
    file.type === "image/png" &&
    bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  )
    return "png";
  if (
    file.type === "image/webp" &&
    bytes.toString("ascii", 0, 4) === "RIFF" &&
    bytes.toString("ascii", 8, 12) === "WEBP"
  )
    return "webp";
  if (
    !cover &&
    file.type === "application/pdf" &&
    bytes.toString("ascii", 0, 5) === "%PDF-"
  )
    return "pdf";
  throw Error(
    cover
      ? "Select a JPEG, PNG or WebP image."
      : "Select a JPEG, PNG, WebP or PDF receipt.",
  );
}
