import type { Expense, Payment, Member } from "./types";
import { finances, type Snapshot } from "./dashboard";
export type ExportData = {
  dashboard: Snapshot;
  members: Member[];
  expenses: Expense[];
  payments: Payment[];
};
const csvCell = (v: string | number) => {
  const s = String(v);
  return (
    '"' +
    (
      (typeof v === "string" && /^[\s]*[=+@-]/.test(s) ? "'" : "") + s
    ).replaceAll('"', '""') +
    '"'
  );
};
export async function createReport(
  data: ExportData,
  kind: string,
  member: string | null,
) {
  const s = data.dashboard,
    f = finances(s),
    currency = s.tour.currency === "৳" ? "BDT" : s.tour.currency;
  const names = new Map(data.members.map((m) => [m.id, m.name]));
  const num = (v: number | null) =>
    v === null ? "Not available" : v.toFixed(2);
  const generated = new Date().toLocaleString("en-GB", {
    timeZone: "Asia/Dhaka",
  });
  const expHead = [
    "Title",
    "Category",
    "Date",
    "Payer",
    "Amount",
    "Description",
    "Receipt",
  ];
  const expRows = data.expenses.map((x) => [
    x.title,
    x.category,
    x.expense_date,
    x.payer,
    Number(x.amount),
    x.description,
    x.receipt_path ? "Yes" : "",
  ]);
  const payHead = [
    "Member",
    "Date (Dhaka)",
    "Method",
    "Reference",
    "Amount",
    "Note",
  ];
  const payRows = data.payments
    .filter((p) => kind !== "statement" || p.member_id === member)
    .sort(
      (a, b) =>
        (names.get(a.member_id) ?? "").localeCompare(names.get(b.member_id) ?? "") ||
        a.member_id.localeCompare(b.member_id) ||
        a.payment_at.localeCompare(b.payment_at),
    )
    .map((p) => [
      names.get(p.member_id) ?? "",
      new Date(p.payment_at).toLocaleString("en-GB", {
        timeZone: "Asia/Dhaka",
      }),
      p.method,
      p.reference,
      Number(p.amount),
      p.note,
    ]);
  const balanceHead = ["Member", "Equal share", "Paid", "Due", "Excess"];
  const balanceRows = f.members.map((m) => [
    m.name,
    num(f.share),
    num(m.paid),
    num(m.due),
    num(m.excess),
  ]);
  const summary = [
    ["Total expenses", num(f.expenses)],
    ["Total collected", num(f.collected)],
    ["Fund balance", num(f.balance)],
    ["Funding gap", num(f.gap)],
    ["Cost per head", num(f.share)],
    ["Average collected per head", num(f.average)],
    ["Current members", String(f.members.length)],
  ];
  const titles: Record<string, string> = {
    expenses: "Tour expense report",
    payments: "Member-wise payments",
    statement: "Individual member statement",
    summary: "Financial summary",
    settlement: "Final settlement",
    "expense-xlsx": "Expense list",
    "payment-xlsx": "Payment list",
    csv: "Financial data",
  };
  const meta = [
    [titles[kind]],
    [s.tour.name],
    ["Currency", currency],
    ["Date range", "All records"],
    ["Generated (Dhaka)", generated],
  ];
  const headers = (ext: string, mime: string) => ({
    "content-type": mime,
    "content-disposition":
      'attachment; filename="tour-' + kind + "." + ext + '"',
    "cache-control": "private, no-store",
  });
  if (kind === "csv") {
    const rows = [
      ...meta,
      [],
      ["Summary"],
      ...summary,
      [],
      ["Roster"],
      ["Member", "Archived"],
      ...data.members.map((m) => [m.name, String(m.archived)]),
      [],
      ["Settlement"],
      balanceHead,
      ...balanceRows,
      [],
      ["Expenses"],
      expHead,
      ...expRows,
      [],
      ["Payments"],
      payHead,
      ...payRows,
    ];
    return new Response(
      "\uFEFF" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n"),
      { headers: headers("csv", "text/csv; charset=utf-8") },
    );
  }
  if (kind.endsWith("xlsx")) {
    const x = await import("xlsx"),
      expenses = kind === "expense-xlsx",
      wb = x.utils.book_new();
    const rows = [
      ...meta,
      [],
      expenses ? expHead : payHead,
      ...(expenses ? expRows : payRows),
      [],
      ["Total", expenses ? f.expenses : f.collected],
    ];
    x.utils.book_append_sheet(
      wb,
      x.utils.aoa_to_sheet(rows),
      expenses ? "Expenses" : "Payments",
    );
    return new Response(
      new Uint8Array(x.write(wb, { type: "buffer", bookType: "xlsx" })),
      {
        headers: headers(
          "xlsx",
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        ),
      },
    );
  }
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const doc = new jsPDF({ orientation: "landscape" });
  doc.setTextColor(31, 42, 32);
  doc.setFontSize(19);
  doc.text(titles[kind], 14, 18);
  doc.setFontSize(11);
  doc.text(s.tour.name + " | " + currency + " | All records", 14, 26);
  doc.text("Generated " + generated + " (Dhaka)", 14, 33);
  let start = 40;
  if (kind === "settlement") {
    doc.text(
      "Equal share = total expenses / current members. Cash balance includes archived members' contributions.",
      14,
      40,
    );
    start = 47;
  }
  if (kind === "statement") {
    const m = data.members.find((m) => m.id === member);
    if (!m) return new Response("Member not found.", { status: 404 });
    const balance = f.members.find((x) => x.id === member);
    doc.text(
      m.name +
        " | " +
        (m.archived
          ? "Archived member"
          : "Expected " +
            num(f.share) +
            " | Due " +
            num(balance?.due ?? 0) +
            " | Excess " +
            num(balance?.excess ?? 0)),
      14,
      40,
    );
    start = 47;
  }
  const table = (head: string[], body: (string | number)[][], y?: number) =>
    autoTable(doc, {
      startY: y,
      head: [head],
      // Spreadsheets keep numeric cells; the PDF shows them with two decimals.
      body: body.map((r) => r.map((c) => (typeof c === "number" ? c.toFixed(2) : c))),
      styles: { fontSize: 9, overflow: "linebreak" },
      headStyles: { fillColor: [47, 107, 58] },
    });
  if (kind === "summary" || kind === "settlement") {
    table(["Metric", "Value"], summary, start);
    if (kind === "settlement") table(balanceHead, balanceRows);
  } else if (kind === "expenses") {
    table(expHead, expRows, start);
    table(["Total expenses", currency], [["All expenses", num(f.expenses)]]);
  } else {
    table(payHead, payRows, start);
    const total =
      payRows.reduce((a, r) => a + Math.round(Number(r[4]) * 100), 0) / 100;
    table(["Contributions", currency], [["Total paid", num(total)]]);
  }
  return new Response(doc.output("arraybuffer"), {
    headers: headers("pdf", "application/pdf"),
  });
}
