"use client";
import { useEffect, useState } from "react";
import {
  CalendarDays,
  Check,
  Clock3,
  LogIn,
  MapPin,
  Search,
  Share2,
  Users,
  X,
} from "lucide-react";
import ThemeToggle from "./theme-toggle";
import Brand from "./brand";
import { CategoryDonut, Progress, StatusTag, categorySlices } from "./charts";
import { finances, money, dateLabel, departure, type Snapshot } from "@/lib/dashboard";

type Expense = Snapshot["recent"][number];
const tabs = [
  { id: "overview", name: "Overview" },
  { id: "members", name: "Members" },
  { id: "expenses", name: "Expenses" },
  { id: "activity", name: "Activity" },
];

function eventText(a: Snapshot["activity"][number]) {
  const verb =
    { create: "added", update: "updated", archive: "archived", delete: "deleted" }[a.action] ??
    "updated";
  return a.entity_type[0].toUpperCase() + a.entity_type.slice(1) + " " + verb;
}
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
function dateTime(iso: string) {
  return new Date(iso).toLocaleString("en-GB", {
    timeZone: "Asia/Dhaka",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function Dashboard({
  initial,
  demo,
  failed,
  today,
}: {
  initial: Snapshot;
  demo: boolean;
  failed: boolean;
  today: string;
}) {
  const [data, setData] = useState(initial);
  const [error, setError] = useState(failed);
  const [tab, setTab] = useState("overview");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [detail, setDetail] = useState<Expense | null>(null);
  const [copied, setCopied] = useState(false);
  const [shareUrl, setShareUrl] = useState("");

  // Tabs live in the URL hash so links like /#expenses/Transport work.
  useEffect(() => {
    const navigate = () => {
      const [target, arg] = location.hash.slice(1).split("/");
      setTab(tabs.some((t) => t.id === target) ? target : "overview");
      setSearch("");
      let picked = "";
      try {
        picked = target === "expenses" && arg ? decodeURIComponent(arg) : "";
      } catch {}
      setCategory(picked);
      setDetail(null);
      window.scrollTo(0, 0);
    };
    navigate();
    window.addEventListener("hashchange", navigate);
    return () => window.removeEventListener("hashchange", navigate);
  }, []);

  // Refresh public figures while the page is visible.
  useEffect(() => {
    if (demo) return;
    const abort = new AbortController();
    let busy = false;
    async function refresh() {
      if (document.hidden || busy) return;
      busy = true;
      try {
        const r = await fetch("/api/dashboard", { cache: "no-store", signal: abort.signal });
        if (!r.ok) throw Error();
        setData((await r.json()).data);
        setError(false);
      } catch {
        if (!abort.signal.aborted) setError(true);
      } finally {
        busy = false;
      }
    }
    const timer = setInterval(refresh, 15000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      abort.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [demo]);

  useEffect(() => {
    const close = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setDetail(null);
        setShareUrl("");
      }
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, []);

  const f = finances(data);
  const t = data.tour;
  const cash = (n: number | null) => money(n, t.currency);
  const slices = categorySlices(data.categories);
  const q = search.trim().toLowerCase();
  const expenses = data.recent.filter(
    (e) =>
      (!category || e.category === category) &&
      [e.title, e.payer, e.category].join(" ").toLowerCase().includes(q),
  );
  const members = f.members.filter((m) => m.name.toLowerCase().includes(q));
  const paidIn = f.members.filter((m) => m.paid > 0).length;

  function pickCategory(name: string) {
    setCategory(name);
    history.replaceState(null, "", "#expenses" + (name ? "/" + encodeURIComponent(name) : ""));
  }
  async function share() {
    const url = location.origin + location.pathname;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setShareUrl(url);
    }
  }

  const stats: { label: string; value: string; note: string; tone?: string }[] = [
    { label: "Total expenses", value: cash(f.expenses), note: plural(data.categories.length, "category", "categories") },
    {
      label: "Total collected",
      value: cash(f.collected),
      note: f.members.length
        ? `${paidIn} of ${plural(f.members.length, "member", "members")} ${paidIn === 1 ? "has" : "have"} paid`
        : "Member contributions",
    },
    {
      label: "Fund balance",
      value: cash(f.balance),
      note: f.balance < 0 ? "Deficit" : f.balance > 0 ? "Surplus" : "Even",
      tone: f.balance < 0 ? "bad" : f.balance > 0 ? "good" : undefined,
    },
    {
      label: "Cost per head",
      value: cash(f.share),
      note: f.members.length ? `Expenses ÷ ${plural(f.members.length, "member", "members")}` : "Add members to calculate",
    },
    {
      label: "Average collected per head",
      value: cash(f.average),
      note: f.members.length ? `Collected ÷ ${plural(f.members.length, "member", "members")}` : "Add members to calculate",
    },
    {
      label: "Funding gap",
      value: cash(f.gap),
      note: f.gap > 0 ? "Still to collect" : f.balance > 0 ? "Covered, with surplus" : "Covered",
      tone: f.gap > 0 ? "bad" : "good",
    },
  ];

  function expenseList(rows: Expense[]) {
    if (!rows.length) return <p className="empty">No matching expenses.</p>;
    return (
      <ul className="rows">
        {rows.map((e) => (
          <li key={e.id}>
            <button type="button" onClick={() => setDetail(e)}>
              <span>
                <b>{e.title}</b>
                <small>
                  {e.category} · {dateLabel(e.expense_date, true)}
                </small>
              </span>
              <strong>{cash(e.amount)}</strong>
            </button>
          </li>
        ))}
      </ul>
    );
  }

  function memberTable(rows: typeof f.members) {
    if (!rows.length)
      return <p className="empty">{f.members.length ? "No matching members." : "No members added yet."}</p>;
    return (
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Member</th>
              <th className="num">Paid</th>
              <th className="num">Share</th>
              <th className="num">Due / excess</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((m) => (
              <tr key={m.id}>
                <td>{m.name}</td>
                <td className="num">{cash(m.paid)}</td>
                <td className="num">{cash(f.share)}</td>
                <td className="num">
                  {m.excess > 0 ? "+" + cash(m.excess) : m.due > 0 ? cash(m.due) : "—"}
                </td>
                <td>
                  <StatusTag status={m.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  function activityList(rows: Snapshot["activity"]) {
    if (!rows.length) return <p className="empty">No activity yet.</p>;
    return (
      <ul className="rows activity">
        {rows.map((a) => (
          <li key={a.id}>
            <span>{eventText(a)}</span>
            <small>{dateTime(a.created_at)}</small>
          </li>
        ))}
      </ul>
    );
  }

  const cover = t.cover_image_path || "/coastal-cover.svg";

  return (
    <div className="site">
      <header className="site-header">
        <div className="wrap header-row">
          <a href="#overview" className="brand-link" aria-label="Tour overview">
            <Brand />
          </a>
          <nav aria-label="Sections">
            {tabs.map((n) => (
              <a key={n.id} href={"#" + n.id} aria-current={tab === n.id ? "page" : undefined}>
                {n.name}
              </a>
            ))}
          </nav>
          <div className="header-tools">
            <ThemeToggle />
            <a className="btn ghost" href="/admin/login">
              <LogIn size={15} aria-hidden="true" />
              <span>Admin</span>
            </a>
          </div>
        </div>
      </header>

      <main className="wrap page">
        {demo && (
          <p className="note">
            You are looking at sample data. Connect a database and sign in as admin to manage a real tour.
          </p>
        )}
        {error && (
          <p className="note bad" role="alert">
            Couldn’t refresh tour data. Trying again shortly.
          </p>
        )}

        {tab === "overview" && (
          <>
            <section className="intro">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="cover" src={cover} alt="" />
              <div className="intro-text">
                <p className="place">
                  <MapPin size={15} aria-hidden="true" />
                  {t.destination || "Destination not set"}
                </p>
                <h1>{t.name}</h1>
                {t.description && <p>{t.description}</p>}
                <ul className="facts">
                  <li>
                    <CalendarDays size={15} aria-hidden="true" />
                    {t.start_date
                      ? dateLabel(t.start_date) + (t.end_date ? " – " + dateLabel(t.end_date, true) : "")
                      : "Dates not set"}
                  </li>
                  <li>
                    <Users size={15} aria-hidden="true" />
                    {plural(data.members.length, "member", "members")}
                  </li>
                  <li>
                    <Clock3 size={15} aria-hidden="true" />
                    {departure(t, today)}
                  </li>
                </ul>
                <button type="button" className="btn" onClick={share}>
                  {copied ? <Check size={15} /> : <Share2 size={15} />}
                  {copied ? "Link copied" : "Share this page"}
                </button>
              </div>
            </section>

            <section className="block">
              <h2>Money</h2>
              <dl className="stats">
                {stats.map((s) => (
                  <div key={s.label}>
                    <dt>{s.label}</dt>
                    <dd className={s.tone}>{s.value}</dd>
                    <dd className="small">{s.note}</dd>
                  </div>
                ))}
              </dl>
              <Progress value={f.progress} label="Expenses covered by collections" />
            </section>

            <div className="columns">
              <section className="block">
                <h2>Spending by category</h2>
                <CategoryDonut
                  slices={slices}
                  currency={t.currency}
                  onPick={(name) => (location.hash = "expenses" + (name ? "/" + encodeURIComponent(name) : ""))}
                />
              </section>
              <section className="block">
                <div className="block-head">
                  <h2>Recent expenses</h2>
                  <a href="#expenses">See all</a>
                </div>
                {expenseList(data.recent.slice(0, 5))}
              </section>
            </div>

            <section className="block">
              <div className="block-head">
                <h2>Members</h2>
                <a href="#members">See all</a>
              </div>
              {memberTable(f.members.slice(0, 6))}
            </section>

            <section className="block">
              <div className="block-head">
                <h2>Recent activity</h2>
                <a href="#activity">See all</a>
              </div>
              {activityList(data.activity.slice(0, 5))}
            </section>
          </>
        )}

        {tab === "members" && (
          <section className="block">
            <h1>Member contributions</h1>
            <p className="muted">
              Everyone pays an equal share of {cash(f.share)}. Average collected so far: {cash(f.average)} per
              head.
            </p>
            <div className="filters">
              <label className="search">
                <Search size={15} aria-hidden="true" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search members"
                  aria-label="Search members"
                />
              </label>
              {search && (
                <button type="button" className="btn ghost" onClick={() => setSearch("")}>
                  Clear
                </button>
              )}
            </div>
            {memberTable(members)}
          </section>
        )}

        {tab === "expenses" && (
          <section className="block">
            <h1>Recent expenses</h1>
            <p className="muted">The latest {data.recent.length} expenses. Select one to see details.</p>
            <div className="filters">
              <label className="search">
                <Search size={15} aria-hidden="true" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search expenses"
                  aria-label="Search expenses"
                />
              </label>
              <select aria-label="Category" value={category} onChange={(e) => pickCategory(e.target.value)}>
                <option value="">All categories</option>
                {data.categories.map((c) => (
                  <option key={c.name}>{c.name}</option>
                ))}
              </select>
              {(search || category) && (
                <button
                  type="button"
                  className="btn ghost"
                  onClick={() => {
                    setSearch("");
                    pickCategory("");
                  }}
                >
                  Reset
                </button>
              )}
            </div>
            {expenseList(expenses)}
          </section>
        )}

        {tab === "activity" && (
          <section className="block">
            <h1>Recent activity</h1>
            <p className="muted">Times are shown in Dhaka time.</p>
            {activityList(data.activity)}
          </section>
        )}
      </main>

      <footer className="wrap site-footer">Read-only public page · Amounts in {t.currency}</footer>

      {(detail || shareUrl) && (
        <div
          className="overlay"
          onClick={() => {
            setDetail(null);
            setShareUrl("");
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-label={detail ? "Expense details" : "Share link"}
            className="dialog"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              autoFocus
              className="icon-button close"
              aria-label="Close"
              onClick={() => {
                setDetail(null);
                setShareUrl("");
              }}
            >
              <X size={18} />
            </button>
            {detail ? (
              <>
                <h2>{detail.title}</h2>
                <p className="dialog-amount">{cash(detail.amount)}</p>
                <dl className="details">
                  <dt>Category</dt>
                  <dd>{detail.category}</dd>
                  <dt>Date</dt>
                  <dd>{dateLabel(detail.expense_date, true)}</dd>
                  {detail.payer && (
                    <>
                      <dt>Paid by</dt>
                      <dd>{detail.payer}</dd>
                    </>
                  )}
                </dl>
                {detail.receipt_path && (
                  <a className="btn" href={detail.receipt_path} target="_blank" rel="noreferrer">
                    View receipt
                  </a>
                )}
              </>
            ) : (
              <>
                <h2>Share this page</h2>
                <p className="muted">Copy this link:</p>
                <input readOnly value={shareUrl} onFocus={(e) => e.target.select()} />
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
