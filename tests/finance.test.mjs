import { test } from "node:test";
import assert from "node:assert/strict";
import {
  finances,
  emptySnapshot,
  departure,
  sample,
} from "../src/lib/dashboard.ts";

test("empty fund and roster have unavailable per-head values", () => {
  const f = finances(emptySnapshot);
  assert.equal(f.progress, null);
  assert.equal(f.share, null);
  assert.equal(f.average, null);
  assert.equal(f.balance, 0);
});
test("fractional amounts, deficits, and overpayments stay distinct", () => {
  const data = {
    ...emptySnapshot,
    categories: [
      { name: "Ferry", amount: 10.1 },
      { name: "Food", amount: 0.2 },
    ],
    collected: 8.25,
    members: [
      { id: "1", name: "A", paid: 6.25 },
      { id: "2", name: "B", paid: 2 },
    ],
  };
  const f = finances(data);
  assert.equal(f.share, 5.15);
  assert.equal(f.balance, -2.05);
  assert.equal(f.gap, 2.05);
  assert.equal(f.members[0].excess, 1.1);
  assert.equal(f.members[1].due, 3.15);
  assert.equal(f.members[1].status, "Partially paid");
  const archived = finances({
    ...data,
    members: data.members.slice(0, 1),
    collected: 11,
  });
  assert.equal(archived.share, 10.3);
  assert.equal(archived.balance, 0.7);
  assert.equal(archived.gap, 0);
});
test("sample aggregate matches roster and countdown respects tour dates", () => {
  assert.equal(
    sample.collected,
    sample.members.reduce((total, m) => total + m.paid, 0),
  );
  assert.equal(departure(sample.tour, "2026-12-11"), "9 days to go");
  assert.equal(departure(sample.tour, "2026-12-21"), "On tour");
  assert.equal(departure(sample.tour, "2026-12-24"), "Tour completed");
});
