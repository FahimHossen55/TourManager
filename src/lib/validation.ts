import { z } from "zod";
const text = (label: string, max: number) =>
  z
    .string({ error: `${label} is required.` })
    .trim()
    .min(1, `${label} is required.`)
    .max(max, `${label} must be ${max} characters or fewer.`);
const optional = (label: string, max: number) =>
  z
    .string()
    .trim()
    .max(max, `${label} must be ${max} characters or fewer.`)
    .default("");
const amount = z
  .string({ error: "Amount is required." })
  .regex(
    /^\d{1,10}(\.\d{1,2})?$/,
    "Enter a positive amount with up to two decimal places.",
  )
  .transform(Number)
  .refine((n) => n > 0, "Amount must be more than zero.");
const day = (label: string) => z.iso.date({ error: `Choose a valid ${label}.` });
export const methods = ["Cash", "bKash", "Nagad", "Bank", "Other"] as const;
export const schemas = {
  tour_settings: z
    .object({
      name: text("Tour name", 160),
      destination: text("Destination", 160),
      description: optional("Description", 1600),
      currency: z
        .string({ error: "Currency is required." })
        .trim()
        .toUpperCase()
        .regex(/^[A-Z]{3}$/, "Currency must be a 3-letter code, such as BDT."),
      start_date: day("start date"),
      end_date: day("end date"),
    })
    .refine(
      (v) => v.start_date <= v.end_date,
      "End date must be on or after the start date.",
    ),
  members: z.object({ name: text("Member name", 120) }),
  expenses: z.object({
    title: text("Expense title", 160),
    amount,
    category: text("Category", 80),
    expense_date: day("expense date"),
    payer: optional("Paid by", 120),
    description: optional("Description", 1600),
  }),
  payments: z.object({
    member_id: z.uuid({ error: "Select a member." }),
    amount,
    payment_at: z.iso.datetime({
      offset: true,
      error: "Choose a valid payment date and time.",
    }),
    method: z.enum(methods, { error: "Choose a payment method." }),
    reference: optional("Reference ID", 150),
    note: optional("Note", 1600),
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
