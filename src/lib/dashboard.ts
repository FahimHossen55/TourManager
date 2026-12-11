import type { TourSettings, Expense, ActivityEvent } from "./types";

export type Snapshot = {
  tour: TourSettings;
  members: { id: string; name: string; paid: number }[];
  collected: number;
  categories: { name: string; amount: number }[];
  recent: Pick<
    Expense,
    | "id"
    | "title"
    | "amount"
    | "category"
    | "payer"
    | "expense_date"
    | "receipt_path"
  >[];
  activity: Pick<
    ActivityEvent,
    "id" | "created_at" | "entity_type" | "action"
  >[];
};
export const emptyTour: TourSettings = {
  id: "",
  name: "Our group tour",
  destination: "",
  start_date: "",
  end_date: "",
  description: "",
  currency: "BDT",
  cover_image_path: null,
};
export const emptySnapshot: Snapshot = {
  tour: emptyTour,
  members: [],
  categories: [],
  recent: [],
  activity: [],
  collected: 0,
};
export const sample: Snapshot = {
  tour: {
    ...emptyTour,
    name: "Saint Martin’s Island",
    destination: "Cox’s Bazar, Bangladesh",
    start_date: "2026-12-20",
    end_date: "2026-12-23",
    description: "A four-day coastal getaway with friends.",
  },
  categories: [
    { name: "Accommodation", amount: 24000 },
    { name: "Transport", amount: 14400 },
    { name: "Food & drinks", amount: 7200 },
    { name: "Activities", amount: 2400 },
  ],
  collected: 42000,
  members: [
    "Aisha Rahman",
    "Arif Hasan",
    "Farhan Ahmed",
    "Ishrat Jahan",
    "Jamil Khan",
    "Maliha Islam",
    "Nadia Akter",
    "Rafi Chowdhury",
    "Sadia Karim",
    "Samir Ali",
    "Tanvir Haque",
    "Zara Amin",
  ].map((name, i) => ({
    id: String(i),
    name,
    paid: [4500, 4000, 3500, 4000, 4000, 3500, 4000, 4000, 2500, 4000, 4000, 0][
      i
    ],
  })),
  recent: [
    {
      title: "Beachside resort booking",
      category: "Accommodation",
      amount: 24000,
      expense_date: "2026-12-10",
    },
    {
      title: "Round-trip ferry tickets",
      category: "Transport",
      amount: 14400,
      expense_date: "2026-12-09",
    },
    {
      title: "Group meal reservation",
      category: "Food & drinks",
      amount: 7200,
      expense_date: "2026-12-08",
    },
    {
      title: "Island cycling tour",
      category: "Activities",
      amount: 2400,
      expense_date: "2026-12-07",
    },
  ].map((e, i) => ({
    ...e,
    id: String(i),
    receipt_path: null,
    payer: "Tour organizer",
  })),
  activity: [
    {
      id: "1",
      entity_type: "expense",
      action: "create",
      created_at: "2026-12-10T10:00:00Z",
    },
    {
      id: "2",
      entity_type: "payment",
      action: "create",
      created_at: "2026-12-09T11:20:00Z",
    },
  ],
};

export function finances(data: Snapshot) {
  const expenseCents = data.categories.reduce(
    (s, c) => s + Math.round(c.amount * 100),
    0,
  );
  const collectedCents = Math.round(data.collected * 100);
  const count = data.members.length;
  const share = count ? Math.round(expenseCents / count) : null;
  const difference = collectedCents - expenseCents;
  return {
    expenses: expenseCents / 100,
    collected: collectedCents / 100,
    balance: difference / 100,
    gap: Math.max(0, -difference) / 100,
    share: share === null ? null : share / 100,
    average: count ? Math.round(collectedCents / count) / 100 : null,
    progress: expenseCents ? (collectedCents / expenseCents) * 100 : null,
    members: data.members.map((m) => {
      const delta = Math.round(m.paid * 100) - (share ?? 0);
      return {
        ...m,
        due: Math.max(0, -delta) / 100,
        excess: Math.max(0, delta) / 100,
        status:
          delta > 0
            ? "Excess paid"
            : delta === 0
              ? "Paid"
              : m.paid
                ? "Partially paid"
                : "Due",
      };
    }),
  };
}
export function money(value: number | null, currency = "BDT") {
  if (value === null) return "Not available";
  const symbol = currency === "BDT" || currency === "৳" ? "৳" : currency + " ";
  return (
    (value < 0 ? "−" : "") +
    symbol +
    Math.abs(value).toLocaleString("en-BD", {
      maximumFractionDigits: 2,
      minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
    })
  );
}
export function dateLabel(date: string, year = false) {
  if (!date) return "Dates pending";
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Dhaka",
    day: "numeric",
    month: "short",
    ...(year ? { year: "numeric" } : {}),
  }).format(new Date(date));
}
export function dhakaDay(now = new Date()) {
  return new Date(+now + 6 * 3600000).toISOString().slice(0, 10);
}
export function departure(tour: TourSettings, today: string) {
  if (!tour.start_date) return "Dates pending";
  const days = Math.round(
    (Date.parse(tour.start_date) - Date.parse(today)) / 86400000,
  );
  return days > 0
    ? days + " " + (days === 1 ? "day" : "days") + " to go"
    : tour.end_date && tour.end_date < today
      ? "Tour completed"
      : "On tour";
}
