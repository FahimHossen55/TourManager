import Link from "next/link";
import { workspaceData } from "@/lib/admin-data";
import { finances, money } from "@/lib/dashboard";
import { ReceiptText, Wallet, Users, FileText, ArrowRight } from "lucide-react";
export default async function AdminPage() {
  const { snapshot } = await workspaceData(),
    f = finances(snapshot),
    cash = (n: number | null) => money(n, snapshot.tour.currency);
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Admin overview</h1>
          <p>{snapshot.tour.name}</p>
        </div>
      </div>
      <div className="metric-grid">
        {[
          ["Expenses", cash(f.expenses)],
          ["Collected", cash(f.collected)],
          ["Fund balance", cash(f.balance)],
          ["Cost per head", cash(f.share)],
          ["Average collected per head", cash(f.average)],
          [f.gap > 0 ? "Funding gap" : "Fund surplus", cash(f.gap > 0 ? f.gap : Math.max(f.balance, 0))],
          ["Current members", String(snapshot.members.length)],
          ["Funding progress", f.progress === null ? "No expenses yet" : Math.round(f.progress) + "%"],
        ].map(([name, value]) => (
          <div className="metric" key={name}>
            <small>{name}</small>
            <strong>{value}</strong>
          </div>
        ))}
      </div>
      {!snapshot.members.length && (
        <p className="notice">Add current members to calculate equal shares.</p>
      )}
      <div className="section-head">
        <h2>Manage the tour</h2>
      </div>
      <div className="admin-cards">
        {[
          ["expenses", "Manage expenses", ReceiptText],
          ["payments", "Record contributions", Wallet],
          ["members", "Manage members", Users],
          ["reports", "Settlement & exports", FileText],
        ].map(([slug, title, Icon]) => {
          const Symbol = Icon as typeof Users;
          return (
            <Link
              className="panel shortcut"
              key={String(slug)}
              href={"/admin/" + slug}
            >
              <Symbol size={19} />
              {String(title)}
              <ArrowRight size={16} />
            </Link>
          );
        })}
      </div>
    </>
  );
}
