"use client";
import { useEffect, useRef, useState } from "react";
import {
  Plus,
  Pencil,
  Archive,
  RotateCcw,
  Trash2,
  Check,
  Search,
} from "lucide-react";
import {
  dateLabel,
  dhakaDay,
  finances,
  money,
  type Snapshot,
} from "@/lib/dashboard";
type Row = { id: string; [key: string]: string | number | boolean | null };
type Roster = { id: string; name: string; archived: boolean };
type Resource =
  "tour_settings" | "members" | "expenses" | "payments" | "activity_events";
const labels = {
  tour_settings: "Tour settings",
  members: "Members",
  expenses: "Expenses",
  payments: "Payments",
  activity_events: "Activity & notifications",
};
const nouns = {
  tour_settings: "tour",
  members: "member",
  expenses: "expense",
  payments: "payment",
  activity_events: "event",
};
const methods = ["Cash", "bKash", "Nagad", "Bank", "Other"];
const initialFilters = {
  search: "",
  from: "",
  to: "",
  category: "",
  payer: "",
  member: "",
  method: "",
};
type Fields = keyof typeof initialFilters;
function localTime(s?: string) {
  return new Date((s ? +new Date(s) : Date.now()) + 21600000)
    .toISOString()
    .slice(0, 16);
}
export default function AdminLedger({
  resource,
  snapshot,
  roster,
  initial,
}: {
  resource: Resource;
  snapshot: Snapshot;
  roster: Roster[];
  initial?: { rows: Record<string, unknown>[]; total: number };
}) {
  const [rows, setRows] = useState<Row[]>((initial?.rows ?? []) as Row[]),
    [total, setTotal] = useState(initial?.total ?? 0),
    [page, setPage] = useState(1),
    [filters, setFilters] = useState(initialFilters),
    [revision, refresh] = useState(0);
  const [edit, setEdit] = useState<Row | null>(
      resource === "tour_settings" && initial
        ? (((initial.rows[0] as Row | undefined) ?? { id: "" }))
        : null,
    ),
    [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(!initial),
    [msg, message] = useState(""),
    [failure, setFailure] = useState(""),
    [notifications, setNotifications] = useState<Row[]>([]);
  const [latest, setLatest] = useState(snapshot),
    [auditTab, setAuditTab] = useState("audit");
  const activeResource =
    resource === "activity_events" && auditTab === "notifications"
      ? "notifications"
      : resource;
  const tour = resource === "tour_settings",
    members = resource === "members",
    expenses = resource === "expenses",
    payments = resource === "payments",
    activity = resource === "activity_events";
  const noun = nouns[resource],
    currency = latest.tour.currency,
    cash = (v: number | null) => money(v, currency),
    finance = finances(latest);
  // The server renders page 1 with no filters; fetch only when the view changes.
  const queryKey = JSON.stringify([activeResource, filters, page, revision]);
  const loadedKey = useRef(initial ? queryKey : "");
  useEffect(() => {
    if (!activity) return;
    const controller = new AbortController();
    fetch("/api/admin/notifications", { signal: controller.signal, cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((v) => v && setNotifications(v.rows))
      .catch(() => {});
    return () => controller.abort();
  }, [activity, revision]);
  useEffect(() => {
    if (loadedKey.current === queryKey) return;
    let active = true;
    const controller = new AbortController();
    const load = async () => {
      setLoading(true);
      setFailure("");
      try {
        const query = new URLSearchParams({ ...filters, page: String(page) });
        const response = await fetch(
          "/api/admin/" + activeResource + "?" + query,
          { signal: controller.signal, cache: "no-store" },
        );
        if (!response.ok)
          throw Error("Unable to load this page. Refresh or sign in again.");
        const json = await response.json();
        if (!active) return;
        setRows(json.rows);
        setTotal(json.total);
        loadedKey.current = queryKey;
        if (tour) setEdit(json.rows[0] ?? { id: "" });
        if (revision) {
          const r = await fetch("/api/dashboard", {
            signal: controller.signal,
          });
          if (r.ok && active) setLatest((await r.json()).data);
        }
      } catch (e) {
        if (active) setFailure((e as Error).message);
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
      controller.abort();
    };
  }, [queryKey, activeResource, filters, page, revision, tour]);
  async function save(form: FormData) {
    if (busy) return;
    setBusy(true);
    message("");
    try {
      const res = await fetch("/api/admin/" + resource, {
        method: "POST",
        body: form,
      });
      const v = await res.json();
      if (!res.ok) throw Error(v.error);
      setEdit(null);
      message("Changes saved.");
      refresh((n) => n + 1);
    } catch (e) {
      message((e as Error).message || "Save failed. Try again.");
    } finally {
      setBusy(false);
    }
  }
  function mutate(row: Row, action: string) {
    const confirmText =
      action === "archive"
        ? "Archive this member? Their payments will be preserved and current equal shares will change."
        : action === "restore"
          ? "Restore this member and recalculate equal shares?"
          : "Delete this " + noun + "? The audit log will retain its history.";
    if (!confirm(confirmText)) return;
    const form = new FormData();
    form.set("id", row.id);
    form.set("action", action);
    form.set("version", String(row.updated_at));
    void save(form);
  }
  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    form.set("action", "save");
    if (edit?.id) {
      form.set("id", edit.id);
      form.set("version", String(edit.updated_at));
    }
    if (payments)
      form.set(
        "payment_at",
        new Date(String(form.get("payment_at")) + ":00+06:00").toISOString(),
      );
    void save(form);
  }
  function field(
    name: string,
    label: string,
    type = "text",
    required = false,
    initial = "",
  ) {
    return (
      <label>
        {label}
        <input
          name={name}
          type={type}
          required={required}
          defaultValue={String(edit?.[name] ?? initial)}
          {...(type === "number"
            ? { min: ".01", max: "9999999999.99", step: ".01" }
            : {})}
          {...(name === "category" ? { list: "categories" } : {})}
          {...(name === "payer" ? { list: "payers" } : {})}
        />
      </label>
    );
  }
  function filter(key: Fields, title: string, type = "text") {
    return (
      <label>
        {title}
        <input
          type={type}
          value={filters[key]}
          onChange={(e) => change(key, e.target.value)}
        />
      </label>
    );
  }
  function change(k: Fields, v: string) {
    setPage(1);
    setFilters({ ...filters, [k]: v });
  }
  const rosterName = (id: unknown) =>
    roster.find((m) => m.id === id)?.name ?? "Archived member";
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>{labels[resource]}</h1>
          <p>
            {tour
              ? "Set the destination, dates, currency, and cover photo."
              : members
                ? "Changing the current roster recalculates every member’s equal share."
                : activity
                  ? "Review changes and financial notifications."
                  : expenses
                    ? "Record costs, categories, payers, and receipts."
                    : "Record contributions received from tour members."}
          </p>
        </div>
        {!tour && !activity && !edit && (
          <button
            className="primary"
            onClick={() => {
              message("");
              setEdit({ id: "" });
            }}
          >
            <Plus size={16} />
            Add {noun}
          </button>
        )}
      </div>
      {(msg || failure) && (
        <div className="notice" role="status">
          {failure || msg}
        </div>
      )}
      {edit && (
        <form
          key={edit.id + "-" + revision}
          className="panel form-grid"
          onSubmit={submit}
        >
          <h2>{tour ? "Tour profile" : (edit.id ? "Edit " : "Add ") + noun}</h2>
          {(tour || members) &&
            field("name", tour ? "Tour name" : "Member name", "text", true)}
          {tour && (
            <>
              {field("destination", "Destination", "text", true)}
              {field("start_date", "Start date", "date", true)}
              {field("end_date", "End date", "date", true)}
              {field(
                "currency",
                "Currency (3-letter code)",
                "text",
                true,
                "BDT",
              )}
            </>
          )}
          {expenses && (
            <>
              {field("title", "Expense title", "text", true)}
              {field("category", "Category", "text", true)}
              <datalist id="categories">
                {latest.categories.map((c) => (
                  <option key={c.name}>{c.name}</option>
                ))}
              </datalist>
              {field("expense_date", "Expense date", "date", true, dhakaDay())}
              {field("payer", "Paid by (optional)")}
              <datalist id="payers">
                {latest.members.map((m) => (
                  <option key={m.id}>{m.name}</option>
                ))}
              </datalist>
            </>
          )}
          {payments && (
            <>
              <label>
                Member
                <select
                  name="member_id"
                  required
                  defaultValue={String(edit.member_id ?? "")}
                >
                  <option value="">Select member</option>
                  {roster
                    .filter((m) => !m.archived || m.id === edit.member_id)
                    .map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                        {m.archived ? " (archived)" : ""}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                Payment time (Dhaka)
                <input
                  required
                  name="payment_at"
                  type="datetime-local"
                  defaultValue={localTime(
                    edit.payment_at ? String(edit.payment_at) : undefined,
                  )}
                />
              </label>
              <label>
                Method
                <select
                  name="method"
                  defaultValue={String(edit.method ?? "Cash")}
                >
                  {methods.map((m) => (
                    <option key={m}>{m}</option>
                  ))}
                </select>
              </label>
              {field("reference", "Reference ID (optional)")}
            </>
          )}
          {(expenses || payments) &&
            field("amount", "Amount (" + currency + ")", "number", true)}
          {!members && (
            <label>
              {tour
                ? "Tour description"
                : payments
                  ? "Private note (optional)"
                  : "Description (optional)"}
              <textarea
                name={payments ? "note" : "description"}
                defaultValue={String(
                  edit[payments ? "note" : "description"] ?? "",
                )}
                maxLength={1600}
              />
            </label>
          )}
          {(tour || expenses) && (
            <label>
              {tour ? "Cover photo" : "Receipt (optional)"}
              <input
                name="file"
                type="file"
                accept={
                  "image/jpeg,image/png,image/webp" +
                  (expenses ? ",application/pdf" : "")
                }
              />
              <small>
                {edit[tour ? "cover_image_path" : "receipt_path"]
                  ? "Choose a file to replace the current attachment. "
                  : ""}
                Up to 4 MB.
              </small>
            </label>
          )}
          <div className="form-actions">
            <button disabled={busy} className="primary">
              <Check size={15} />
              {busy ? "Saving…" : "Save " + noun}
            </button>
            {!tour && (
              <button
                className="text-btn"
                type="button"
                onClick={() => setEdit(null)}
              >
                Cancel
              </button>
            )}
          </div>
        </form>
      )}
      {!tour && (
        <>
          {!activity ? (
            <div className="panel admin-filter">
              <div className="filter-title">
                <Search size={15} />
                Filter records
              </div>
              {filter(
                "search",
                members
                  ? "Member name"
                  : expenses
                    ? "Expense title"
                    : "Reference ID",
              )}
              {expenses && (
                <>
                  {filter("category", "Category")}
                  {filter("payer", "Payer")}
                </>
              )}
              {payments && (
                <>
                  <label>
                    Member
                    <select
                      value={filters.member}
                      onChange={(e) => change("member", e.target.value)}
                    >
                      <option value="">All members</option>
                      {roster.map((m) => (
                        <option value={m.id} key={m.id}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Method
                    <select
                      value={filters.method}
                      onChange={(e) => change("method", e.target.value)}
                    >
                      <option value="">All methods</option>
                      {methods.map((m) => (
                        <option key={m}>{m}</option>
                      ))}
                    </select>
                  </label>
                </>
              )}
              {!members && (
                <>
                  {filter("from", "From", "date")}
                  {filter("to", "To", "date")}
                </>
              )}
              <button
                className="text-btn"
                onClick={() => {
                  setFilters(initialFilters);
                  setPage(1);
                }}
              >
                Reset filters
              </button>
            </div>
          ) : (
            <div className="form-actions">
              <button
                className="share"
                onClick={() => {
                  setAuditTab("audit");
                  setPage(1);
                }}
              >
                Audit log
              </button>
              <button
                className="share"
                onClick={() => {
                  setAuditTab("notifications");
                  setPage(1);
                }}
              >
                Notifications {notifications.some((n) => !n.read) ? "•" : ""}
              </button>
              {auditTab === "notifications" && (
                <button
                  className="text-btn"
                  onClick={async () => {
                    try {
                      const r = await fetch("/api/admin/notifications", {
                        method: "POST",
                      });
                      if (!r.ok) throw Error();
                      refresh((n) => n + 1);
                    } catch {
                      message("Could not mark notifications as read.");
                    }
                  }}
                >
                  Mark all read
                </button>
              )}
            </div>
          )}
          <section className="panel record-list" aria-busy={loading}>
            {loading ? (
              <p className="empty">Loading records…</p>
            ) : rows.length ? (
              rows.map((row) => (
                <article key={row.id}>
                  <div>
                    <strong>
                      {members
                        ? row.name
                        : expenses
                          ? row.title
                          : payments
                            ? rosterName(row.member_id)
                            : row.message}
                    </strong>
                    <small>
                      {members
                        ? row.archived
                          ? "Archived · excluded from equal share"
                          : "Current · paid " +
                            cash(
                              finance.members.find((m) => m.id === row.id)
                                ?.paid ?? 0,
                            )
                        : expenses
                          ? [
                              row.category,
                              row.payer,
                              dateLabel(String(row.expense_date), true),
                            ]
                              .filter(Boolean)
                              .join(" · ")
                          : payments
                            ? [
                                row.method,
                                dateLabel(String(row.payment_at), true),
                                row.reference,
                              ]
                                .filter(Boolean)
                                .join(" · ")
                            : new Date(String(row.created_at)).toLocaleString(
                                "en-GB",
                                { timeZone: "Asia/Dhaka" },
                              )}
                    </small>
                    {members && !row.archived && (
                      <small>
                        Share {cash(finance.share)} · Due{" "}
                        {cash(
                          finance.members.find((m) => m.id === row.id)?.due ??
                            0,
                        )}{" "}
                        · Excess{" "}
                        {cash(
                          finance.members.find((m) => m.id === row.id)
                            ?.excess ?? 0,
                        )}
                      </small>
                    )}
                    {expenses && row.receipt_path && (
                      <a
                        className="text-btn"
                        href={"/api/admin/receipt?id=" + row.id}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Open receipt
                      </a>
                    )}
                    {activity && auditTab === "audit" && (
                      <details>
                        <summary>Change details</summary>
                        <pre>
                          {JSON.stringify(
                            {
                              actor: row.actor_id,
                              record: row.entity_id,
                              before: row.before_data,
                              after: row.after_data,
                            },
                            null,
                            2,
                          )}
                        </pre>
                      </details>
                    )}
                    {activity && auditTab === "notifications" && (
                      <small>{row.read ? "Read" : "Unread"}</small>
                    )}
                  </div>
                  {(expenses || payments) && <b>{cash(Number(row.amount))}</b>}
                  {!activity && (
                    <div className="record-actions">
                      <button
                        className="icon-button"
                        aria-label={"Edit " + noun}
                        onClick={() => {
                          setEdit(row);
                          message("");
                          window.scrollTo(0, 0);
                        }}
                      >
                        <Pencil size={16} />
                      </button>
                      <button
                        className="icon-button"
                        disabled={busy}
                        aria-label={
                          members
                            ? row.archived
                              ? "Restore member"
                              : "Archive member"
                            : "Delete " + noun
                        }
                        onClick={() =>
                          mutate(
                            row,
                            members
                              ? row.archived
                                ? "restore"
                                : "archive"
                              : "delete",
                          )
                        }
                      >
                        {members ? (
                          row.archived ? (
                            <RotateCcw size={16} />
                          ) : (
                            <Archive size={16} />
                          )
                        ) : (
                          <Trash2 size={16} />
                        )}
                      </button>
                    </div>
                  )}
                </article>
              ))
            ) : (
              <p className="empty">No matching records.</p>
            )}
          </section>
          <div className="pager">
            <button
              disabled={page === 1 || loading}
              onClick={() => setPage((n) => n - 1)}
            >
              Previous
            </button>
            <small>
              Page {page} of {Math.max(1, Math.ceil(total / 20))} · {total}{" "}
              records
            </small>
            <button
              disabled={page * 20 >= total || loading}
              onClick={() => setPage((n) => n + 1)}
            >
              Next
            </button>
          </div>
        </>
      )}
      {tour && loading && <p className="empty">Loading tour profile…</p>}
    </>
  );
}
