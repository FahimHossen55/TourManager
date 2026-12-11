"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
} from "react";
import {
  Activity,
  ArrowDownRight,
  ArrowRight,
  ChartColumn,
  ChartPie,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  CircleArrowUp,
  CircleCheck,
  CircleDashed,
  Gauge,
  TrendingUp,
  Users,
  Waves,
  type LucideIcon,
} from "lucide-react";
import { dateLabel, finances, money, type Snapshot } from "@/lib/dashboard";

export type Finance = ReturnType<typeof finances>;
type RecentExpense = Snapshot["recent"][number];
type Member = Finance["members"][number];

/* ------------------------------------------------------------------ */
/* Shared helpers                                                      */
/* ------------------------------------------------------------------ */

const SLOTS = 8;
const compact = (v: number) =>
  new Intl.NumberFormat("en", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(v);
const pctLabel = (v: number) =>
  (v > 0 && v < 0.1 ? "<0.1" : Number(v.toFixed(1))) + "%";
const cents = (v: number) => Math.round(v * 100);
/** Running totals: element i is the sum of values[0..i]. */
function cumulative(values: number[]) {
  const out: number[] = [];
  values.forEach((v, i) => out.push((out[i - 1] ?? 0) + v));
  return out;
}

export type Slice = {
  key: string;
  name: string;
  amount: number;
  color: string;
  names: string[];
};

/**
 * Category → colour. A colour follows the category (its position in the
 * full list), never its rank after filtering. A ninth category never gets a
 * generated hue: past eight, the tail folds into "Other".
 */
export function categorySlices(categories: Snapshot["categories"]): Slice[] {
  const fold = categories.length > SLOTS;
  const head = fold ? categories.slice(0, SLOTS - 1) : categories;
  const tail = fold ? categories.slice(SLOTS - 1) : [];
  const slices: Slice[] = head.map((c, i) => ({
    key: c.name,
    name: c.name,
    amount: c.amount,
    color: `var(--s${i + 1})`,
    names: [c.name],
  }));
  if (tail.length)
    slices.push({
      key: "\u0000other",
      name: `Other (${tail.length})`,
      amount: tail.reduce((s, c) => s + cents(c.amount), 0) / 100,
      color: "var(--s-other)",
      names: tail.map((c) => c.name),
    });
  return slices.filter((s) => s.amount > 0);
}

export function categoryColor(slices: Slice[], category: string) {
  return slices.find((s) => s.names.includes(category))?.color ?? "var(--s-other)";
}

/** Member payment states. Status colours always travel with an icon and a label. */
export const STATUSES: {
  name: string;
  tone: string;
  icon: LucideIcon;
}[] = [
  { name: "Paid", tone: "good", icon: CircleCheck },
  { name: "Excess paid", tone: "info", icon: CircleArrowUp },
  { name: "Partially paid", tone: "warning", icon: CircleDashed },
  { name: "Due", tone: "critical", icon: CircleAlert },
];
export const statusOf = (name: string) =>
  STATUSES.find((s) => s.name === name) ?? STATUSES[3];

const ACTIVITY_TYPES = ["expense", "payment", "member", "tour"] as const;
export const activityColor = (type: string) =>
  `var(--s${Math.max(0, ACTIVITY_TYPES.indexOf(type as never)) + 1})`;

function reducedMotion() {
  return matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Animates a number toward `target` (eased), starting from 0 on mount. */
export function useCountUp(target: number, ms = 950) {
  const [frame, setFrame] = useState<number | null>(null);
  const shown = useRef(0);
  useEffect(() => {
    const from = shown.current;
    if (from === target || reducedMotion()) {
      shown.current = target;
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const step = (t: number) => {
      const p = Math.min(1, (t - t0) / ms);
      const v = p < 1 ? from + (target - from) * (1 - (1 - p) ** 3) : target;
      shown.current = v;
      setFrame(p < 1 ? v : null);
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return frame ?? target;
}

/** Money that counts up; whole units while moving, exact once settled. */
export function CountMoney({
  value,
  currency,
}: {
  value: number | null;
  currency: string;
}) {
  const v = useCountUp(value ?? 0);
  if (value === null) return <>{money(null, currency)}</>;
  return <>{money(v === value ? value : Math.round(v), currency)}</>;
}

function Tip({ x, y, children }: { x: number; y: number; children: ReactNode }) {
  const edge = x < 16 ? " tip-start" : x > 84 ? " tip-end" : "";
  return (
    <div
      className={"viz-tip" + edge}
      style={{ left: x + "%", top: y + "%" }}
      aria-hidden="true"
    >
      {children}
    </div>
  );
}

function CardHead({
  icon: Icon,
  tone,
  title,
  children,
}: {
  icon: LucideIcon;
  tone: string;
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="analytics-head">
      <div className="chart-title">
        <span className={"chart-symbol " + tone}>
          <Icon size={19} />
        </span>
        <h2>{title}</h2>
      </div>
      {children}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Spending over time                                                  */
/* ------------------------------------------------------------------ */

function SpendingTrend({
  data,
  onExpense,
}: {
  data: Snapshot;
  onExpense: (expense: RecentExpense) => void;
}) {
  const [mode, setMode] = useState<"Daily" | "Running total">("Daily");
  const [selected, setSelected] = useState("");
  const [hover, setHover] = useState<number | null>(null);
  const gradient = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const groups = new Map<string, { cents: number; expenses: RecentExpense[] }>();
  for (const expense of data.recent) {
    const group = groups.get(expense.expense_date) ?? { cents: 0, expenses: [] };
    group.cents += cents(expense.amount);
    group.expenses.push(expense);
    groups.set(expense.expense_date, group);
  }
  const sorted = Array.from(groups.entries()).sort(([a], [b]) =>
    a.localeCompare(b),
  );
  const running = cumulative(sorted.map(([, g]) => g.cents));
  const days = sorted.map(([date, group], i) => ({
    date,
    expenses: group.expenses,
    daily: group.cents / 100,
    value: (mode === "Daily" ? group.cents : running[i]) / 100,
  }));
  const active = days.find((d) => d.date === selected) ?? days.at(-1);
  const index = active ? days.indexOf(active) : 0;
  const fmt = (v: number) => money(v, data.tour.currency);
  const maxValue = Math.max(0, ...days.map((d) => d.value));
  const magnitude = 10 ** Math.floor(Math.log10(maxValue || 1));
  const ceiling = Math.ceil(maxValue / magnitude) * magnitude || 1;
  const width = 500,
    height = 140,
    inset = 10;
  const first = Date.parse(days[0]?.date ?? ""),
    last = Date.parse(days.at(-1)?.date ?? "");
  const points = days.map((d) => ({
    x:
      last === first
        ? width / 2
        : inset + ((width - 2 * inset) * (Date.parse(d.date) - first)) / (last - first),
    y: height - 5 - ((height - 14) * d.value) / ceiling,
  }));
  const line = points
    .map((p, i) => {
      if (!i) return `M ${p.x} ${p.y}`;
      const mid = (p.x + points[i - 1].x) / 2;
      return `C ${mid} ${points[i - 1].y} ${mid} ${p.y} ${p.x} ${p.y}`;
    })
    .join(" ");
  const labels = [ceiling, ceiling / 2, 0].map(compact);
  const peak = days.reduce<(typeof days)[number] | null>(
    (a, b) => (!a || b.daily > a.daily ? b : a),
    null,
  );
  const total = days.reduce((s, d) => s + cents(d.daily), 0) / 100;
  const focus = hover ?? index;
  function track(e: PointerEvent<HTMLDivElement>) {
    if (!points.length) return;
    const r = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * width;
    let best = 0;
    points.forEach((p, i) => {
      if (Math.abs(p.x - x) < Math.abs(points[best].x - x)) best = i;
    });
    setHover(best);
  }
  return (
    <section
      className="panel analytics-card spending-trend"
      id="spending-trend"
      tabIndex={-1}
      style={{ "--i": 0 } as CSSProperties}
    >
      <CardHead icon={TrendingUp} tone="aqua" title="Spending over time">
        <div className="chart-switch" role="group" aria-label="Spending measure">
          {(["Daily", "Running total"] as const).map((m) => (
            <button key={m} aria-pressed={mode === m} onClick={() => setMode(m)}>
              {m}
            </button>
          ))}
        </div>
      </CardHead>
      {active ? (
        <>
          <div className="mini-stats">
            <span style={{ "--series": "var(--s3)" } as CSSProperties}>
              <small>Recorded</small>
              <b>{fmt(total)}</b>
            </span>
            <span style={{ "--series": "var(--s2)" } as CSSProperties}>
              <small>Peak day</small>
              <b>{peak ? fmt(peak.daily) : "—"}</b>
            </span>
            <span style={{ "--series": "var(--s1)" } as CSSProperties}>
              <small>Avg / day</small>
              <b>{fmt(Math.round((total / days.length) * 100) / 100)}</b>
            </span>
          </div>
          <div className="time-chart">
            <div className="axis-values" aria-hidden="true">
              {labels.map((v, i) => (
                <span key={i}>{v}</span>
              ))}
            </div>
            <div
              className="time-plot"
              onPointerMove={track}
              onPointerLeave={() => setHover(null)}
              onClick={() => hover !== null && setSelected(days[hover].date)}
            >
              <svg
                width="100%"
                height="100%"
                viewBox={`0 0 ${width} ${height}`}
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id={gradient} x1="0" x2="0" y1="0" y2="1">
                    <stop style={{ stopColor: "var(--s3)" }} stopOpacity=".38" />
                    <stop offset="1" style={{ stopColor: "var(--s1)" }} stopOpacity=".02" />
                  </linearGradient>
                  <linearGradient id={gradient + "l"} x1="0" x2="1" y1="0" y2="0">
                    <stop style={{ stopColor: "var(--s3)" }} />
                    <stop offset="1" style={{ stopColor: "var(--s1)" }} />
                  </linearGradient>
                </defs>
                {[7, (height + 2) / 2, height - 5].map((y) => (
                  <line
                    key={y}
                    x1="0"
                    x2={width}
                    y1={y}
                    y2={y}
                    className="chart-gridline"
                    vectorEffect="non-scaling-stroke"
                  />
                ))}
                <path
                  d={
                    line +
                    ` L ${points.at(-1)!.x} ${height - 5} L ${points[0].x} ${height - 5} Z`
                  }
                  fill={`url(#${gradient})`}
                />
                <path
                  d={line}
                  fill="none"
                  stroke={`url(#${gradient}l)`}
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                />
                <line
                  x1={points[focus].x}
                  x2={points[focus].x}
                  y1={4}
                  y2={height - 5}
                  className="crosshair"
                  vectorEffect="non-scaling-stroke"
                />
              </svg>
              {points.map((p, i) => (
                <button
                  key={days[i].date}
                  className="plot-point"
                  aria-pressed={i === index}
                  data-hover={i === hover || undefined}
                  aria-label={dateLabel(days[i].date, true) + ", " + fmt(days[i].value)}
                  style={{
                    left: (p.x / width) * 100 + "%",
                    top: (p.y / height) * 100 + "%",
                  }}
                  onFocus={() => setSelected(days[i].date)}
                  onClick={() => setSelected(days[i].date)}
                >
                  <span />
                </button>
              ))}
              {hover !== null && (
                <Tip
                  x={(points[hover].x / width) * 100}
                  y={(points[hover].y / height) * 100}
                >
                  <small>{dateLabel(days[hover].date, true)}</small>
                  <b>{fmt(days[hover].value)}</b>
                  <span>
                    {days[hover].expenses.length} expense
                    {days[hover].expenses.length === 1 ? "" : "s"}
                    {mode === "Running total" ? " that day" : ""}
                  </span>
                </Tip>
              )}
            </div>
            <div className="time-ticks">
              {days
                .filter((_, i) => days.length <= 5 || i === 0 || i === days.length - 1)
                .map((d) => (
                  <span
                    key={d.date}
                    style={{ left: (points[days.indexOf(d)].x / width) * 100 + "%" }}
                  >
                    {dateLabel(d.date)}
                  </span>
                ))}
            </div>
          </div>
          <div className="day-readout" aria-live="polite">
            <div>
              <small>
                {dateLabel(active.date, true)} ·{" "}
                {mode === "Daily" ? "Daily spend" : "Running total"}
              </small>
              <strong>{fmt(active.value)}</strong>
            </div>
            <div className="stepper">
              <button
                aria-label="Previous expense date"
                disabled={index === 0}
                onClick={() => setSelected(days[index - 1].date)}
              >
                <ChevronLeft size={16} />
              </button>
              <button
                aria-label="Next expense date"
                disabled={index === days.length - 1}
                onClick={() => setSelected(days[index + 1].date)}
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
          <div className="date-expenses">
            {active.expenses.map((e) => (
              <button key={e.id} onClick={() => onExpense(e)}>
                {e.title}
                <ArrowRight size={13} />
              </button>
            ))}
          </div>
        </>
      ) : (
        <p className="chart-empty">Recorded expenses will appear here by date.</p>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Category donut                                                      */
/* ------------------------------------------------------------------ */

function CategoryChart({
  data,
  finance,
  onCategory,
}: {
  data: Snapshot;
  finance: Finance;
  onCategory: (name: string) => void;
}) {
  const [selection, setSelection] = useState(""),
    [hover, setHover] = useState("");
  const slices = categorySlices(data.categories);
  const selected = slices.find((c) => c.key === (hover || selection));
  const shares = slices.map((c) =>
    finance.expenses ? (c.amount / finance.expenses) * 100 : 0,
  );
  const ends = cumulative(shares);
  const arcs = slices.map((c, i) => ({
    ...c,
    start: ends[i] - shares[i],
    percentage: shares[i],
  }));
  const picked = arcs.find((c) => c.key === selection);
  const largest = arcs.reduce<(typeof arcs)[number] | null>(
    (a, b) => (!a || b.amount > a.amount ? b : a),
    null,
  );
  const heads = data.members.length;
  const toggle = (key: string) => {
    setHover("");
    setSelection((v) => (v === key ? "" : key));
  };
  const cash = (v: number) => money(v, data.tour.currency);
  return (
    <section
      className="panel analytics-card"
      id="expense-breakdown"
      tabIndex={-1}
      style={{ "--i": 1 } as CSSProperties}
    >
      <CardHead icon={ChartPie} tone="peach" title="Expense breakdown">
        <span className="chart-caption">Tap a slice to focus</span>
      </CardHead>
      {arcs.length ? (
        <>
          <div className="ring-layout">
            <div className="interactive-ring">
              <svg viewBox="0 0 112 112" aria-hidden="true" onPointerLeave={() => setHover("")}>
                <circle cx="56" cy="56" r="44" className="ring-track" />
                {arcs.map((c) => (
                  <circle
                    key={c.key}
                    cx="56"
                    cy="56"
                    r="44"
                    fill="none"
                    style={{ stroke: c.color }}
                    strokeWidth={selected?.key === c.key ? 18 : 14}
                    pathLength="100"
                    transform="rotate(-90 56 56)"
                    strokeDashoffset={-c.start}
                    strokeDasharray={`${Math.max(c.percentage - Math.min(arcs.length > 1 ? 0.9 : 0, c.percentage / 4), 0)} 100`}
                    opacity={!selected || selected.key === c.key ? 1 : 0.35}
                    onPointerEnter={() => setHover(c.key)}
                    onClick={() => toggle(c.key)}
                  />
                ))}
              </svg>
              <div className="ring-label" aria-live="polite">
                <small>{selected?.name ?? "Total spent"}</small>
                <strong>
                  <CountMoney
                    value={selected?.amount ?? finance.expenses}
                    currency={data.tour.currency}
                  />
                </strong>
                {selected && (
                  <em>{pctLabel(arcs.find((a) => a.key === selected.key)!.percentage)}</em>
                )}
              </div>
            </div>
            <div className="category-key" aria-label="Expense categories">
              {arcs.map((c) => (
                <button
                  key={c.key}
                  aria-pressed={selection === c.key}
                  onClick={() => toggle(c.key)}
                  onPointerEnter={() => setHover(c.key)}
                  onPointerLeave={() => setHover("")}
                  style={{ "--series": c.color, "--w": c.percentage + "%" } as CSSProperties}
                >
                  <i />
                  <span>{c.name}</span>
                  <b>{pctLabel(c.percentage)}</b>
                  <u aria-hidden="true" />
                </button>
              ))}
            </div>
          </div>
          {heads > 0 && (
            <div className="head-split">
              <div>
                <small>Each person&apos;s share</small>
                <b>{cash(finance.share ?? 0)}</b>
              </div>
              <div className="head-strip" aria-hidden="true">
                {arcs.map((c) => (
                  <i
                    key={c.key}
                    style={{ flexGrow: c.amount, background: c.color }}
                    data-dim={(selected && selected.key !== c.key) || undefined}
                    onPointerEnter={() => setHover(c.key)}
                    onPointerLeave={() => setHover("")}
                    onClick={() => toggle(c.key)}
                  />
                ))}
              </div>
            </div>
          )}
          <div className="chart-bottom">
            {picked ? (
              <>
                <span>
                  {heads
                    ? cash(Math.round((picked.amount / heads) * 100) / 100) + " per person"
                    : picked.name}
                </span>
                {picked.names.length === 1 ? (
                  <button className="link-btn" onClick={() => onCategory(picked.name)}>
                    See {picked.name} expenses <ArrowRight size={13} />
                  </button>
                ) : (
                  <b>{picked.names.join(", ")}</b>
                )}
              </>
            ) : (
              <>
                <span>Largest category</span>
                <b>{largest?.name}</b>
              </>
            )}
          </div>
        </>
      ) : (
        <p className="chart-empty">Categories appear when the first expense is recorded.</p>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Funding gauge                                                       */
/* ------------------------------------------------------------------ */

function FundingGauge({ data, finance }: { data: Snapshot; finance: Finance }) {
  const pct = finance.progress;
  const shown = useCountUp(pct ?? 0);
  const arc = Math.min(Math.max(shown, 0), 100);
  const grad = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const theta = Math.PI - (Math.PI * arc) / 100;
  const dot = { x: 100 + 80 * Math.cos(theta), y: 100 - 80 * Math.sin(theta) };
  const cash = (v: number) => money(v, data.tour.currency);
  const top = Math.max(finance.collected, finance.expenses, 1);
  const state =
    pct === null
      ? { tone: "neutral", icon: Gauge, label: "No expenses yet" }
      : pct >= 100
        ? { tone: "good", icon: CircleCheck, label: "Fully funded" }
        : pct >= 75
          ? { tone: "warning", icon: CircleDashed, label: "Almost there" }
          : { tone: "critical", icon: CircleAlert, label: "Needs funding" };
  return (
    <section
      className="panel analytics-card"
      id="funding-progress"
      tabIndex={-1}
      style={{ "--i": 2 } as CSSProperties}
    >
      <CardHead icon={Gauge} tone="gold" title="Funding progress">
        <span className={"state-chip tone-" + state.tone}>
          <state.icon size={13} />
          {state.label}
        </span>
      </CardHead>
      <div className="gauge">
        <svg viewBox="0 0 200 112" aria-hidden="true">
          <defs>
            <linearGradient id={grad} x1="0" x2="1" y1="0" y2="0">
              <stop style={{ stopColor: "var(--s2)" }} />
              <stop offset=".5" style={{ stopColor: "var(--s4)" }} />
              <stop offset="1" style={{ stopColor: "var(--s3)" }} />
            </linearGradient>
          </defs>
          <path d="M 20 100 A 80 80 0 0 1 180 100" className="gauge-track" pathLength="100" />
          <path
            d="M 20 100 A 80 80 0 0 1 180 100"
            className="gauge-value"
            pathLength="100"
            stroke={`url(#${grad})`}
            style={{ strokeDasharray: `${arc} 100` }}
          />
          {[25, 50, 75].map((t) => {
            const a = Math.PI - (Math.PI * t) / 100;
            return (
              <line
                key={t}
                className="gauge-tick"
                x1={100 + 64 * Math.cos(a)}
                y1={100 - 64 * Math.sin(a)}
                x2={100 + 69 * Math.cos(a)}
                y2={100 - 69 * Math.sin(a)}
              />
            );
          })}
          {pct !== null && <circle cx={dot.x} cy={dot.y} r="6.5" className="gauge-dot" />}
        </svg>
        <div className="gauge-label">
          <b>{pct === null ? "—" : Math.round(shown) + "%"}</b>
          <small>of expenses covered</small>
        </div>
      </div>
      <div className="duo-bars">
        {[
          { name: "Collected", value: finance.collected, color: "var(--s3)" },
          { name: "Expenses", value: finance.expenses, color: "var(--s2)" },
        ].map((r) => (
          <div key={r.name}>
            <span>
              <i style={{ background: r.color }} />
              {r.name}
            </span>
            <b>{cash(r.value)}</b>
            <div className="duo-track">
              <i style={{ width: (r.value / top) * 100 + "%", background: r.color }} />
            </div>
          </div>
        ))}
      </div>
      <div className={"fund-note tone-" + (finance.gap ? "critical" : "good")}>
        {finance.gap ? <ArrowDownRight size={16} /> : <Check size={16} />}
        <b>{cash(Math.abs(finance.balance))}</b>
        {finance.gap ? "left to cover" : finance.balance ? "surplus in the fund" : "fund is balanced"}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Fund flow (waterfall)                                               */
/* ------------------------------------------------------------------ */

function FundFlow({
  data,
  finance,
  onCategory,
}: {
  data: Snapshot;
  finance: Finance;
  onCategory: (name: string) => void;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const slices = categorySlices(data.categories);
  const cash = (v: number) => money(v, data.tour.currency);
  const start = cents(finance.collected);
  const spent = cumulative(slices.map((s) => cents(s.amount)));
  const steps = [
    {
      key: "collected",
      label: "Collected",
      from: 0,
      to: start / 100,
      amount: finance.collected,
      color: "var(--total)",
      total: true,
      category: null as string | null,
    },
    ...slices.map((s, i) => {
      return {
        key: s.key,
        label: s.name,
        from: (start - (spent[i - 1] ?? 0)) / 100,
        to: (start - spent[i]) / 100,
        amount: -s.amount,
        color: s.color,
        total: false,
        category: s.names.length === 1 ? s.name : null,
      };
    }),
    {
      key: "balance",
      label: "Balance",
      from: 0,
      to: finance.balance,
      amount: finance.balance,
      color: finance.balance >= 0 ? "var(--good)" : "var(--critical)",
      total: true,
      category: null as string | null,
    },
  ];
  const hi = Math.max(0, ...steps.map((s) => Math.max(s.from, s.to)));
  const lo = Math.min(0, ...steps.map((s) => Math.min(s.from, s.to)));
  const span = hi - lo || 1;
  const y = (v: number) => ((hi - v) / span) * 100;
  const h = hover === null ? null : steps[hover];
  return (
    <section
      className="panel analytics-card"
      id="fund-flow"
      tabIndex={-1}
      style={{ "--i": 3 } as CSSProperties}
    >
      <CardHead icon={Waves} tone="sky" title="Where the money goes">
        <span className="chart-caption">Collected → spent → balance</span>
      </CardHead>
      {finance.collected || finance.expenses ? (
        <div className="flow-chart">
          <div className="flow-axis" aria-hidden="true">
            <span style={{ top: "0%" }}>{compact(hi)}</span>
            <span style={{ top: y(0) + "%" }}>0</span>
            {lo < 0 && <span style={{ top: "100%" }}>{compact(lo)}</span>}
          </div>
          <div className="flow-plot" onPointerLeave={() => setHover(null)}>
            <span className="flow-zero" style={{ top: y(0) + "%" }} />
            {steps.map((s, i) => {
              const top = y(Math.max(s.from, s.to));
              const height = (Math.abs(s.to - s.from) / span) * 100;
              const negative = s.to < s.from || (s.total && s.to < 0);
              return (
                <button
                  key={s.key}
                  className={"flow-col" + (s.category ? " clickable" : "")}
                  style={{ "--i": i } as CSSProperties}
                  onPointerEnter={() => setHover(i)}
                  onFocus={() => setHover(i)}
                  onBlur={() => setHover(null)}
                  onClick={s.category ? () => onCategory(s.category!) : undefined}
                  aria-label={
                    s.label +
                    ", " +
                    (s.total ? cash(s.amount) : cash(-s.amount) + " spent, " + cash(s.to) + " left")
                  }
                >
                  <i
                    className={
                      "flow-bar" + (s.total ? (negative ? " total down" : " total") : "")
                    }
                    style={{
                      top: top + "%",
                      height: `max(${height}%, 3px)`,
                      background: s.color,
                    }}
                  />
                  {s.total && (
                    <em style={{ top: `calc(${top}% - 18px)` }}>
                      {compact(s.amount)}
                    </em>
                  )}
                  {i < steps.length - 1 && (
                    <span className="flow-link" style={{ top: y(s.to) + "%" }} />
                  )}
                </button>
              );
            })}
            {h && hover !== null && (
              <Tip x={((hover + 0.5) / steps.length) * 100} y={y(Math.max(h.from, h.to))}>
                <small>{h.label}</small>
                <b>{h.total ? cash(h.amount) : "−" + cash(-h.amount)}</b>
                {!h.total && <span>{cash(h.to)} left after</span>}
                {h.category && <span className="tip-hint">Click to see expenses</span>}
              </Tip>
            )}
          </div>
          <div className="flow-labels" aria-hidden="true">
            {steps.map((s) => (
              <span key={s.key} title={s.label}>
                {s.label}
              </span>
            ))}
          </div>
        </div>
      ) : (
        <p className="chart-empty">The flow appears once money is collected or spent.</p>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* All-member contributions                                            */
/* ------------------------------------------------------------------ */

const initials = (name: string) =>
  name
    .split(" ")
    .map((w) => w[0])
    .slice(0, 2)
    .join("");

export function MemberChart({
  finance,
  currency,
  wide = true,
}: {
  finance: Finance;
  currency: string;
  wide?: boolean;
}) {
  const [sort, setSort] = useState<"Name" | "Paid" | "Due">("Paid");
  const [filter, setFilter] = useState("");
  const [id, setId] = useState("");
  const cash = (v: number) => money(v, currency);
  const share = finance.share ?? 0;
  const order = {
    Name: (a: Member, b: Member) => a.name.localeCompare(b.name),
    Paid: (a: Member, b: Member) => b.paid - a.paid || a.name.localeCompare(b.name),
    Due: (a: Member, b: Member) =>
      b.due - b.excess - (a.due - a.excess) || a.name.localeCompare(b.name),
  }[sort];
  const rows = [...finance.members].sort(order);
  const max = Math.max(share, ...rows.map((m) => m.paid), 1) * 1.04;
  const counts = STATUSES.map((s) => ({
    ...s,
    n: finance.members.filter((m) => m.status === s.name).length,
  }));
  const outstanding = finance.members.reduce((s, m) => s + cents(m.due), 0) / 100;
  const settled = counts[0].n + counts[1].n;
  const member = finance.members.find((m) => m.id === id);
  const pos = new Map(finance.members.map((m, i) => [m.id, i]));
  return (
    <section
      className={"panel analytics-card" + (wide ? " span-all" : "")}
      id="member-comparison"
      tabIndex={-1}
      style={{ "--i": 4 } as CSSProperties}
    >
      <CardHead icon={Users} tone="lilac" title="Member contributions">
        {rows.length > 0 && (
          <div className="chart-switch" role="group" aria-label="Sort members by">
            {(["Paid", "Due", "Name"] as const).map((m) => (
              <button key={m} aria-pressed={sort === m} onClick={() => setSort(m)}>
                {m === "Name" ? "A–Z" : m === "Paid" ? "Top paid" : "Most due"}
              </button>
            ))}
          </div>
        )}
      </CardHead>
      {rows.length ? (
        <>
          <div className="status-overview">
            <div className="status-strip" aria-hidden="true">
              {counts
                .filter((c) => c.n)
                .map((c) => (
                  <i
                    key={c.name}
                    className={"tone-" + c.tone}
                    style={{ flexGrow: c.n }}
                    data-dim={(filter && filter !== c.name) || undefined}
                  />
                ))}
            </div>
            <div className="status-chips">
              {counts.map((c) => (
                <button
                  key={c.name}
                  className={"state-chip tone-" + c.tone}
                  aria-pressed={filter === c.name}
                  disabled={!c.n}
                  onClick={() => setFilter((f) => (f === c.name ? "" : c.name))}
                >
                  <c.icon size={13} />
                  {c.name}
                  <b>{c.n}</b>
                </button>
              ))}
            </div>
            <div className="status-summary">
              <span>
                <b>{settled}</b> of {rows.length} settled
              </span>
              <span>
                <b>{cash(outstanding)}</b> outstanding
              </span>
            </div>
          </div>
          <div
            className="member-bars"
            style={{ "--share": (share / max) * 100 + "%" } as CSSProperties}
          >
            {share > 0 && (
              <div className="mb-axis" aria-hidden="true">
                <span />
                <span className="mb-share-label">
                  <em>Equal share · {cash(share)}</em>
                </span>
                <span />
              </div>
            )}
            {rows.map((m, i) => {
              const st = statusOf(m.status);
              return (
                <button
                  key={m.id}
                  className="member-bar"
                  aria-pressed={id === m.id}
                  data-dim={(filter && filter !== m.status) || undefined}
                  onClick={() => setId((v) => (v === m.id ? "" : m.id))}
                  style={{ "--i": i, "--tone": `var(--${st.tone})` } as CSSProperties}
                  aria-label={`${m.name}: paid ${cash(m.paid)}, ${m.status}${
                    m.due ? ", " + cash(m.due) + " due" : m.excess ? ", " + cash(m.excess) + " excess" : ""
                  }`}
                >
                  <span className="mb-name">
                    <span className={"avatar av" + ((pos.get(m.id) ?? 0) % 4)}>
                      {initials(m.name)}
                    </span>
                    <span>{m.name}</span>
                  </span>
                  <span className="mb-track">
                    <i style={{ width: (m.paid / max) * 100 + "%" }} />
                  </span>
                  <span className="mb-value">
                    <b>{cash(m.paid)}</b>
                    <small>
                      <st.icon size={11} />
                      {m.excess
                        ? "+" + cash(m.excess)
                        : m.due
                          ? cash(m.due) + " due"
                          : "Settled"}
                    </small>
                  </span>
                </button>
              );
            })}
          </div>
          <div className="chart-bottom member-readout" aria-live="polite">
            {member ? (
              <>
                <span>
                  <b>{member.name}</b> paid {pctLabel(share ? (member.paid / share) * 100 : 0)} of
                  their share
                </span>
                <b className={"state-text tone-" + statusOf(member.status).tone}>
                  {member.excess
                    ? cash(member.excess) + " excess"
                    : member.due
                      ? cash(member.due) + " still due"
                      : "Share covered"}
                </b>
              </>
            ) : (
              <>
                <span>Select a member to see their balance</span>
                <b>Avg paid {cash(finance.average ?? 0)}</b>
              </>
            )}
          </div>
        </>
      ) : (
        <p className="chart-empty">Add current members to compare payments and equal shares.</p>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Expenses tab: category bars that filter the list                    */
/* ------------------------------------------------------------------ */

export function CategoryBars({
  data,
  finance,
  active,
  onPick,
}: {
  data: Snapshot;
  finance: Finance;
  active: string;
  onPick: (name: string) => void;
}) {
  const slices = categorySlices(data.categories);
  const max = Math.max(...slices.map((s) => s.amount), 1);
  if (!slices.length) return null;
  return (
    <section className="panel analytics-card cat-bars-card" style={{ "--i": 0 } as CSSProperties}>
      <CardHead icon={ChartColumn} tone="peach" title="Spending by category">
        <span className="chart-caption">Click a bar to filter</span>
      </CardHead>
      <div className="cat-bars">
        {slices.map((s, i) => {
          const single = s.names.length === 1;
          const on = single && active === s.name;
          return (
            <button
              key={s.key}
              aria-pressed={on}
              disabled={!single}
              data-dim={(active && !on) || undefined}
              onClick={() => onPick(on ? "" : s.name)}
              style={{ "--series": s.color, "--i": i } as CSSProperties}
            >
              <span className="cb-name">
                <i />
                {s.name}
              </span>
              <span className="cb-track">
                <u style={{ width: (s.amount / max) * 100 + "%" }} />
              </span>
              <span className="cb-value">
                <b>{money(s.amount, data.tour.currency)}</b>
                <small>
                  {pctLabel(finance.expenses ? (s.amount / finance.expenses) * 100 : 0)}
                </small>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Activity tab: event mix and events per day                          */
/* ------------------------------------------------------------------ */

export function ActivityCharts({ activity }: { activity: Snapshot["activity"] }) {
  const [hover, setHover] = useState<number | null>(null);
  if (!activity.length) return null;
  const types = ACTIVITY_TYPES.map((t) => ({
    type: t,
    n: activity.filter((a) => a.entity_type === t).length,
  })).filter((t) => t.n);
  const dhaka = (iso: string) =>
    new Date(Date.parse(iso) + 6 * 3600000).toISOString().slice(0, 10);
  const last = activity.map((a) => dhaka(a.created_at)).sort().at(-1)!;
  const days = Array.from({ length: 14 }, (_, i) => {
    const d = new Date(Date.parse(last) - (13 - i) * 86400000).toISOString().slice(0, 10);
    return { date: d, n: activity.filter((a) => dhaka(a.created_at) === d).length };
  });
  const top = Math.max(...days.map((d) => d.n), 1);
  return (
    <div className="analytics-grid activity-grid">
      <section className="panel analytics-card" style={{ "--i": 0 } as CSSProperties}>
        <CardHead icon={ChartPie} tone="lilac" title="What changed" />
        <div className="type-strip" aria-hidden="true">
          {types.map((t) => (
            <i
              key={t.type}
              style={{ flexGrow: t.n, background: activityColor(t.type) }}
            />
          ))}
        </div>
        <div className="type-key">
          {types.map((t) => (
            <span key={t.type} style={{ "--series": activityColor(t.type) } as CSSProperties}>
              <i />
              {t.type[0].toUpperCase() + t.type.slice(1)}s<b>{t.n}</b>
            </span>
          ))}
        </div>
      </section>
      <section className="panel analytics-card" style={{ "--i": 1 } as CSSProperties}>
        <CardHead icon={Activity} tone="aqua" title="Events per day">
          <span className="chart-caption">Last 14 days of activity</span>
        </CardHead>
        <div className="day-columns" onPointerLeave={() => setHover(null)}>
          {days.map((d, i) => (
            <button
              key={d.date}
              style={{ "--i": i } as CSSProperties}
              onPointerEnter={() => setHover(i)}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(null)}
              aria-label={`${dateLabel(d.date, true)}: ${d.n} event${d.n === 1 ? "" : "s"}`}
            >
              <i style={{ height: d.n ? `max(${(d.n / top) * 100}%, 6px)` : "2px" }} data-zero={!d.n || undefined} />
            </button>
          ))}
          {hover !== null && (
            <Tip
              x={((hover + 0.5) / days.length) * 100}
              y={100 - (days[hover].n / top) * 100}
            >
              <small>{dateLabel(days[hover].date, true)}</small>
              <b>
                {days[hover].n} event{days[hover].n === 1 ? "" : "s"}
              </b>
            </Tip>
          )}
        </div>
        <div className="time-ticks static">
          <span>{dateLabel(days[0].date)}</span>
          <span>{dateLabel(days.at(-1)!.date)}</span>
        </div>
      </section>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Overview grid                                                       */
/* ------------------------------------------------------------------ */

export default function TourCharts({
  data,
  finance,
  onExpense,
  onCategory,
}: {
  data: Snapshot;
  finance: Finance;
  onExpense: (expense: RecentExpense) => void;
  onCategory: (name: string) => void;
}) {
  return (
    <div className="analytics-grid">
      <SpendingTrend data={data} onExpense={onExpense} />
      <CategoryChart data={data} finance={finance} onCategory={onCategory} />
      <FundingGauge data={data} finance={finance} />
      <FundFlow data={data} finance={finance} onCategory={onCategory} />
      <MemberChart finance={finance} currency={data.tour.currency} />
    </div>
  );
}

