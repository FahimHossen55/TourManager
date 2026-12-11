"use client";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import {
  LayoutDashboard,
  Users,
  ReceiptText,
  Activity,
  ArrowUpRight,
  LogIn,
  MapPin,
  CalendarDays,
  Wallet,
  Coins,
  UserRound,
  Share2,
  Check,
  Compass,
  Ticket,
  Globe2,
  ChevronRight,
  Search,
  Hotel,
  Bus,
  Utensils,
  Bike,
  ArrowRight,
  Clock3,
  X,
} from "lucide-react";
import ThemeToggle from "./theme-toggle";
import Brand from "./brand";
import TourCharts, {
  ActivityCharts,
  CategoryBars,
  CountMoney,
  MemberChart,
  activityColor,
  categoryColor,
  categorySlices,
  statusOf,
} from "./tour-charts";
import {
  finances,
  money,
  dateLabel,
  departure,
  type Snapshot,
} from "@/lib/dashboard";
const nav = [
  { id: "overview", name: "Overview", icon: LayoutDashboard },
  { id: "members", name: "Members", icon: Users },
  { id: "expenses", name: "Expenses", icon: ReceiptText },
  { id: "activity", name: "Activity", icon: Activity },
];
function expIcon(category: string) {
  const s = category.toLowerCase();
  return /stay|hotel|accomm/.test(s)
    ? Hotel
    : /trans|travel/.test(s)
      ? Bus
      : /food|meal/.test(s)
        ? Utensils
        : /activ/.test(s)
          ? Bike
          : ReceiptText;
}
function eventText(a: Snapshot["activity"][number]) {
  return (
    a.entity_type[0].toUpperCase() +
    a.entity_type.slice(1) +
    " " +
    ({
      create: "added",
      update: "updated",
      archive: "archived",
      delete: "deleted",
    }[a.action] ?? "updated")
  );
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
  const [data, setData] = useState(initial),
    [error, setError] = useState(failed),
    [tab, setTab] = useState("overview"),
    [copied, setCopied] = useState(false),
    [shareFallback, setShareFallback] = useState("");
  const [search, setSearch] = useState(""),
    [category, setCategory] = useState(""),
    [detail, setDetail] = useState<Snapshot["recent"][number] | null>(null);
  useEffect(() => {
    const navigate = () => {
      const [target, arg] = location.hash.slice(1).split("/");
      setTab(nav.some((n) => n.id === target) ? target : "overview");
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
  useEffect(() => {
    if (demo) return;
    const abort = new AbortController();
    let busy = false;
    async function refresh() {
      if (document.hidden || busy) return;
      busy = true;
      try {
        const r = await fetch("/api/dashboard", {
          cache: "no-store",
          signal: abort.signal,
        });
        if (!r.ok) throw Error();
        const v = await r.json();
        setData(v.data);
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
        setShareFallback("");
      }
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, []);
  const f = finances(data),
    t = data.tour,
    cash = (n: number | null) => money(n, t.currency),
    slices = categorySlices(data.categories);
  function openCategory(name: string) {
    location.hash = "expenses/" + encodeURIComponent(name);
  }
  function pickCategory(name: string) {
    setCategory(name);
    history.replaceState(
      null,
      "",
      "#expenses" + (name ? "/" + encodeURIComponent(name) : ""),
    );
  }
  const paidIn = f.members.filter((m) => m.paid > 0).length;
  const expenses = data.recent.filter(
    (e) =>
      (!category || category === e.category) &&
      [e.title, e.payer, e.category]
        .join(" ")
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  const members = f.members.filter((m) =>
    m.name.toLowerCase().includes(search.toLowerCase()),
  );
  const metrics: {
    name: string;
    value: string;
    amount: number | null;
    icon: typeof Wallet;
    style: string;
    hint: string;
    target: string;
    extra: ReactNode;
  }[] = [
    {
      name: "Total expenses",
      value: cash(f.expenses),
      amount: f.expenses,
      extra: (
        <span className="metric-mix" aria-hidden="true">
          {slices.map((c) => (
            <i key={c.key} style={{ flexGrow: c.amount, background: c.color }} />
          ))}
        </span>
      ),
      icon: ReceiptText,
      style: "amber",
      hint: "Across all categories",
      target: "expense-breakdown",
    },
    {
      name: "Total collected",
      value: cash(f.collected),
      amount: f.collected,
      extra: (
        <span className="metric-meter" aria-hidden="true">
          <i style={{ width: Math.min(f.progress ?? 0, 100) + "%" }} />
        </span>
      ),
      icon: Wallet,
      style: "teal",
      hint: f.members.length
        ? paidIn + " of " + f.members.length + " members paid in"
        : "Member contributions",
      target: "member-comparison",
    },
    {
      name: "Fund balance",
      value: cash(f.balance),
      amount: f.balance,
      extra: (
        <span
          className={"metric-flag tone-" + (f.balance < 0 ? "critical" : "good")}
          aria-hidden="true"
        >
          {f.balance < 0 ? "▼ deficit" : f.balance > 0 ? "▲ surplus" : "● even"}
        </span>
      ),
      icon: Coins,
      style: "blue",
      target: "funding-progress",
      hint:
        f.balance < 0
          ? "Current deficit"
          : f.balance > 0
            ? "Current surplus"
            : "Balanced fund",
    },
    {
      name: "Cost per head",
      value: cash(f.share),
      amount: f.share,
      extra: (
        <span className="metric-dots" aria-hidden="true">
          {f.members.slice(0, 24).map((m) => (
            <i key={m.id} className={"tone-" + statusOf(m.status).tone} />
          ))}
        </span>
      ),
      icon: UserRound,
      style: "violet",
      hint: f.members.length
        ? "Split across " + f.members.length + " members"
        : "Equal share per member",
      target: "member-comparison",
    },
  ];
  async function share() {
    const url = location.origin + location.pathname;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      setShareFallback(url);
    }
  }
  function expenseRows(all = false) {
    const rows = all ? expenses : data.recent.slice(0, 4);
    return rows.length ? (
      rows.map((e) => {
        const Icon = expIcon(e.category);
        return (
          <button
            className="expense-row"
            key={e.id}
            onClick={() => setDetail(e)}
            style={
              { "--series": categoryColor(slices, e.category) } as CSSProperties
            }
          >
            <span className="list-icon">
              <Icon size={18} />
            </span>
            <span className="row-info">
              <b>{e.title}</b>
              <small>
                {e.category} · {dateLabel(e.expense_date)}
              </small>
            </span>
            <strong>{cash(e.amount)}</strong>
            <ChevronRight size={15} />
          </button>
        );
      })
    ) : (
      <p className="empty">No matching recent expenses.</p>
    );
  }
  function memberTable(all = false) {
    return (
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Member</th>
              <th>Paid</th>
              <th>Equal share</th>
              <th>Due / excess</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {(all ? members : f.members.slice(0, 5)).map((m) => {
              const st = statusOf(m.status);
              return (
              <tr key={m.id}>
                <td>
                  <span className={"avatar av" + (f.members.indexOf(m) % 4)}>
                    {m.name
                      .split(" ")
                      .map((w) => w[0])
                      .slice(0, 2)
                      .join("")}
                  </span>
                  {m.name}
                </td>
                <td>{cash(m.paid)}</td>
                <td>{cash(f.share)}</td>
                <td>
                  {cash(m.excess || m.due)}
                  {m.excess > 0 ? " excess" : ""}
                </td>
                <td>
                  <span className={"state-chip tone-" + st.tone}>
                    <st.icon size={13} />
                    {m.status}
                  </span>
                </td>
              </tr>
              );
            })}
          </tbody>
        </table>
        {!members.length && <p className="empty">No members to show.</p>}
      </div>
    );
  }
  function explore(target: string) {
    const chart = document.getElementById(target);
    chart?.focus({ preventScroll: true });
    chart?.scrollIntoView({
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
      block: "center",
    });
  }
  const countdown = departure(t, today);
  const daysLeft = /^(\d+) days? to go$/.exec(countdown);
  return (
    <div className="tour-site">
      <header className="tour-header">
        <div className="tour-header-inner">
          <a href="#overview" aria-label="TourFund overview">
            <Brand />
          </a>
          <nav aria-label="Tour workspace">
            {nav.map((n) => (
              <a
                key={n.id}
                href={"#" + n.id}
                aria-current={tab === n.id ? "page" : undefined}
              >
                <n.icon size={16} />
                {n.name}
              </a>
            ))}
          </nav>
          <div className="tour-tools">
            <ThemeToggle />
            <a className="admin-entry" href="/admin/login">
              <LogIn size={16} />
              <span>Admin sign in</span>
            </a>
          </div>
        </div>
      </header>
      <div className="tour-body">
        <main className="tour-canvas">
          <div className="page-heading">
            <div>
              <h1>
                {tab === "overview"
                  ? "Tour overview"
                  : tab === "members"
                    ? "Member contributions"
                    : tab === "expenses"
                      ? "Recent expenses"
                      : "Recent activity"}
              </h1>
            </div>
            <div className="heading-actions">
              <span className="public-label">
                <span />
                {demo ? "Demo workspace" : "Public workspace"}
              </span>
              <button className="share-tour" onClick={share}>
                {copied ? <Check size={15} /> : <Share2 size={15} />}{" "}
                {copied ? "Link copied" : "Share tour"}
              </button>
            </div>
          </div>
          {error && (
            <p className="notice" role="alert">
              Tour data is temporarily unavailable. Reconnecting automatically.
            </p>
          )}
          {tab === "overview" ? (
            <>
              <section className="trip-cover">
                <div
                  className="cover-photo"
                  style={{
                    backgroundImage:
                      "url(" +
                      JSON.stringify(
                        t.cover_image_path || "/saint-martin.webp",
                      ) +
                      ")",
                  }}
                />
                <div className="cover-veil" />
                <div className="cover-copy">
                  <div className="cover-location">
                    <MapPin size={15} />
                    {t.destination || "Destination pending"}
                  </div>
                  <h2>{t.name}</h2>
                  {t.description && <p>{t.description}</p>}
                  <div className="cover-facts">
                    <span>
                      <CalendarDays size={15} />
                      {t.start_date
                        ? dateLabel(t.start_date) +
                          (t.end_date
                            ? " – " + dateLabel(t.end_date, true)
                            : "")
                        : "Dates pending"}
                    </span>
                    <i />
                    <span>
                      <Users size={15} />
                      {data.members.length} members
                    </span>
                  </div>
                </div>
                <div className="cover-stamp" aria-hidden="true">
                  <Compass size={70} strokeWidth={0.9} />
                </div>
                <div className="departure-ticket">
                  <span className="ticket-nub">
                    <Ticket size={20} />
                  </span>
                  <span>
                    <small>Departure</small>
                    <b>
                      {daysLeft
                        ? daysLeft[1] +
                          " " +
                          (daysLeft[1] === "1" ? "day" : "days") +
                          " to go"
                        : countdown}
                    </b>
                  </span>
                </div>
              </section>
              <div className="section-head finance-heading">
                <h2>Financial overview</h2>
                <span className="currency-label">
                  <Globe2 size={13} /> {t.currency === "৳" ? "BDT" : t.currency}
                </span>
              </div>
              <section className="metric-grid">
                {metrics.map((m, i) => (
                  <button
                    className={"metric metric-" + m.style}
                    key={m.name}
                    style={{ "--i": i } as CSSProperties}
                    onClick={() => explore(m.target)}
                    aria-label={
                      m.name +
                      ", " +
                      m.value +
                      ". Explore " +
                      m.target.replaceAll("-", " ")
                    }
                  >
                    <div className="metric-label">
                      <span className={"metric-icon " + m.style}>
                        <m.icon size={17} />
                      </span>
                      {m.name}
                      <ArrowUpRight className="metric-jump" size={14} />
                    </div>
                    <strong>
                      <CountMoney value={m.amount} currency={t.currency} />
                    </strong>
                    {m.extra}
                    <small>{m.hint}</small>
                  </button>
                ))}
              </section>
              <TourCharts
                data={data}
                finance={f}
                onExpense={setDetail}
                onCategory={openCategory}
              />
              <section className="panel lower">
                <div className="panel-heading">
                  <span className="heading-icon">
                    <ReceiptText size={18} />
                  </span>
                  <h2>Recent expenses</h2>
                  <a className="more" href="#expenses">
                    View expenses <ArrowRight size={14} />
                  </a>
                </div>
                {expenseRows()}
              </section>
              <section className="panel lower">
                <div className="panel-heading">
                  <span className="heading-icon">
                    <Users size={18} />
                  </span>
                  <h2>Member contributions</h2>
                  <a className="more" href="#members">
                    View all <ArrowRight size={14} />
                  </a>
                </div>
                {memberTable()}
                <p className="footnote">
                  Average collected per head · {cash(f.average)}
                </p>
              </section>
              <section className="panel lower">
                <div className="panel-heading">
                  <Activity size={18} />
                  <h2>Recent activity</h2>
                  <a className="more" href="#activity">
                    View all <ArrowRight size={14} />
                  </a>
                </div>
                {data.activity.slice(0, 3).map((a) => (
                  <p
                    className="activity-row"
                    key={a.id}
                    style={
                      { "--series": activityColor(a.entity_type) } as CSSProperties
                    }
                  >
                    <Clock3 size={15} />
                    {eventText(a)}{" "}
                    <small>{dateLabel(a.created_at, true)}</small>
                  </p>
                ))}
                {!data.activity.length && (
                  <p className="empty">No activity yet.</p>
                )}
              </section>
              <footer>
                {!t.cover_image_path && (
                  <small>
                    Cover photo by{" "}
                    <a href="https://commons.wikimedia.org/wiki/File:Aerial_panoramic_view_of_Saint_Martin%E2%80%99s_Island_at_sunrise,_Bangladesh.jpg">
                      Khondoker Zobaed
                    </a>{" "}
                    · cropped ·{" "}
                    <a href="https://creativecommons.org/licenses/by/4.0/">
                      CC BY 4.0
                    </a>
                  </small>
                )}
              </footer>
            </>
          ) : tab === "activity" ? (
            <>
            <ActivityCharts activity={data.activity} />
            <section className="panel timeline">
              {data.activity.map((a) => (
                <div
                  key={a.id}
                  className="activity-row"
                  style={
                    { "--series": activityColor(a.entity_type) } as CSSProperties
                  }
                >
                  <span className="timeline-dot" />
                  <Activity size={18} />
                  <b>{eventText(a)}</b>
                  <small>
                    {new Date(a.created_at).toLocaleString("en-GB", {
                      timeZone: "Asia/Dhaka",
                    })}{" "}
                    (Dhaka)
                  </small>
                </div>
              ))}
              {!data.activity.length && (
                <p className="empty">No activity yet.</p>
              )}
            </section>
            </>
          ) : (
            <>
            {tab === "members" ? (
              <div className="analytics-grid tab-chart">
                <MemberChart finance={f} currency={t.currency} />
              </div>
            ) : (
              <div className="analytics-grid tab-chart one">
                <CategoryBars
                  data={data}
                  finance={f}
                  active={category}
                  onPick={pickCategory}
                />
              </div>
            )}
            <section className="panel">
              <div className="filters">
                <label>
                  <Search size={16} />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={
                      tab === "members"
                        ? "Search members"
                        : "Search recent expenses"
                    }
                    aria-label="Search"
                  />
                </label>
                {tab === "expenses" && (
                  <select
                    aria-label="Category"
                    value={category}
                    onChange={(e) => pickCategory(e.target.value)}
                  >
                    <option value="">All categories</option>
                    {data.categories.map((c) => (
                      <option key={c.name}>{c.name}</option>
                    ))}
                  </select>
                )}
                <button
                  onClick={() => {
                    setSearch("");
                    if (tab === "expenses") pickCategory("");
                  }}
                >
                  Reset
                </button>
              </div>
              {tab === "members" ? memberTable(true) : expenseRows(true)}
            </section>
            </>
          )}
        </main>
      </div>
      {(detail || shareFallback) && (
        <div
          className="modal-back"
          onClick={() => {
            setDetail(null);
            setShareFallback("");
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-label={detail ? "Expense details" : "Share tour"}
            className="modal-box"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              autoFocus
              className="icon-button close"
              aria-label="Close"
              onClick={() => {
                setDetail(null);
                setShareFallback("");
              }}
            >
              <X size={18} />
            </button>
            {detail ? (
              <>
                <h2>{detail.title}</h2>
                <p>{detail.category}</p>
                <h3>{cash(detail.amount)}</h3>
                <p>
                  {dateLabel(detail.expense_date, true)}
                  {detail.payer ? " · Paid by " + detail.payer : ""}
                </p>
                {detail.receipt_path && (
                  <a
                    className="btn"
                    href={detail.receipt_path}
                    target="_blank"
                    rel="noreferrer"
                  >
                    View receipt
                  </a>
                )}
              </>
            ) : (
              <>
                <h2>Share tour</h2>
                <input
                  readOnly
                  value={shareFallback}
                  onFocus={(e) => e.target.select()}
                />
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
