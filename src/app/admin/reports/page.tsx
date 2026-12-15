import { workspaceData } from "@/lib/admin-data";
import { finances, money } from "@/lib/dashboard";
import { FileDown } from "lucide-react";
export default async function Reports() {
  const { snapshot, roster } = await workspaceData(true),
    f = finances(snapshot),
    cash = (n: number | null) => money(n, snapshot.tour.currency);
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Reports & exports</h1>
          <p>{snapshot.tour.name} · All recorded dates</p>
        </div>
      </div>
      <section className="panel">
        <h2>Final settlement</h2>
        <p className="footnote">
          Current expenses are divided equally among {f.members.length} current{" "}
          {f.members.length === 1 ? "member" : "members"}. Member dues reflect individual contributions. The cash
          balance includes every recorded contribution, including archived
          members’ payments.
        </p>
        <div className="report-metrics">
          <p>
            Total expenses <b>{cash(f.expenses)}</b>
          </p>
          <p>
            Total collected <b>{cash(f.collected)}</b>
          </p>
          <p>
            Fund balance <b>{cash(f.balance)}</b>
          </p>
          <p>
            Funding gap <b>{cash(f.gap)}</b>
          </p>
        </div>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                {["Member", "Equal share", "Paid", "Due", "Excess"].map((x) => (
                  <th key={x}>{x}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {f.members.map((m) => (
                <tr key={m.id}>
                  <td>{m.name}</td>
                  <td>{cash(f.share)}</td>
                  <td>{cash(m.paid)}</td>
                  <td>{cash(m.due)}</td>
                  <td>{cash(m.excess)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <div className="section-head">
        <h2>Downloads</h2>
      </div>
      <div className="admin-cards">
        {[
          ["summary", "Financial summary", "PDF"],
          ["settlement", "Final settlement", "PDF"],
          ["expenses", "Expense report", "PDF"],
          ["payments", "Member-wise payments", "PDF"],
          ["expense-xlsx", "Expense list", "XLSX"],
          ["payment-xlsx", "Payment list", "XLSX"],
          ["csv", "Financial data", "CSV"],
        ].map(([id, title, type]) => (
          <a
            className="panel shortcut"
            key={id}
            href={"/api/admin/export?kind=" + id}
          >
            <FileDown size={19} />
            {title}
            <small>{type}</small>
          </a>
        ))}
      </div>
      <form action="/api/admin/export" className="panel statement">
        <input type="hidden" name="kind" value="statement" />
        <label>
          Individual member statement
          <select className="field" required name="member">
            <option value="">Select member</option>
            {roster.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
                {m.archived ? " (archived)" : ""}
              </option>
            ))}
          </select>
        </label>
        <button className="primary">Download PDF</button>
      </form>
    </>
  );
}
