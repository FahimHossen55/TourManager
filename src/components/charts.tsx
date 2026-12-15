"use client";
import { CircleAlert, CircleArrowUp, CircleCheck, CircleDashed } from "lucide-react";
import { money, type Snapshot } from "@/lib/dashboard";

export type Slice = { name: string; names: string[]; amount: number; color: string };

const COLORS = 7;

/** Largest categories get their own colour; anything past seven is grouped as "Other". */
export function categorySlices(categories: Snapshot["categories"]): Slice[] {
  const sorted = [...categories]
    .filter((c) => c.amount > 0)
    .sort((a, b) => b.amount - a.amount);
  const head = sorted.length > COLORS + 1 ? sorted.slice(0, COLORS) : sorted;
  const tail = sorted.slice(head.length);
  const slices = head.map((c, i) => ({
    name: c.name,
    names: [c.name],
    amount: c.amount,
    color: `var(--c${i + 1})`,
  }));
  if (tail.length)
    slices.push({
      name: `Other (${tail.length})`,
      names: tail.map((c) => c.name),
      amount: tail.reduce((s, c) => s + Math.round(c.amount * 100), 0) / 100,
      color: "var(--c-other)",
    });
  return slices;
}

export const STATUSES = {
  Paid: { tone: "good", icon: CircleCheck },
  "Excess paid": { tone: "info", icon: CircleArrowUp },
  "Partially paid": { tone: "warn", icon: CircleDashed },
  Due: { tone: "bad", icon: CircleAlert },
} as const;

export function StatusTag({ status }: { status: string }) {
  const s = STATUSES[status as keyof typeof STATUSES] ?? STATUSES.Due;
  return (
    <span className={"tag " + s.tone}>
      <s.icon size={13} aria-hidden="true" />
      {status}
    </span>
  );
}

/** Plain donut of category totals with a clickable legend. */
export function CategoryDonut({
  slices,
  currency,
  onPick,
}: {
  slices: Slice[];
  currency: string;
  onPick?: (name: string) => void;
}) {
  const total = slices.reduce((s, c) => s + c.amount, 0);
  if (!total) return <p className="empty">No expenses recorded yet.</p>;
  const r = 15.9155; // circumference of 100 units
  const parts = slices.map((s) => (s.amount / total) * 100);
  const starts = parts.map((_, i) => parts.slice(0, i).reduce((a, b) => a + b, 0));
  return (
    <div className="donut">
      <svg viewBox="0 0 42 42" role="img" aria-label="Spending by category">
        <circle cx="21" cy="21" r={r} fill="none" stroke="var(--line)" strokeWidth="6" />
        {slices.map((s, i) => (
            <circle
              key={s.name}
              cx="21"
              cy="21"
              r={r}
              fill="none"
              stroke={s.color}
              strokeWidth="6"
              strokeDasharray={`${parts[i]} ${100 - parts[i]}`}
              strokeDashoffset={25 - starts[i]}
            />
        ))}
      </svg>
      <ul className="legend">
        {slices.map((s) => (
          <li key={s.name}>
            <button
              type="button"
              onClick={() => onPick?.(s.names.length === 1 ? s.name : "")}
              disabled={!onPick}
            >
              <i style={{ background: s.color }} aria-hidden="true" />
              <span>{s.name}</span>
              <small>{Math.round((s.amount / total) * 100)}%</small>
              <b>{money(s.amount, currency)}</b>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Progress({ value, label }: { value: number | null; label: string }) {
  const width = Math.min(Math.max(value ?? 0, 0), 100);
  return (
    <div className="progress">
      <div className="progress-label">
        <span>{label}</span>
        <b>{value === null ? "No expenses yet" : Math.round(value) + "%"}</b>
      </div>
      <div
        className="bar"
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(width)}
      >
        <span style={{ width: width + "%" }} />
      </div>
    </div>
  );
}
