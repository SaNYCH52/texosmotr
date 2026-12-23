import test from "node:test";
import assert from "node:assert/strict";
import {
  CATEGORIES,
  categoryAllowsWeekday,
  getAvailableSlots,
  hasFreeWorker,
  moscowDateISO,
  moscowNowMinutes,
} from "../lib/categories.js";

const M1 = CATEGORIES.find((item) => item.code === "M1");

test("Moscow date and clock do not depend on device timezone", () => {
  const instant = new Date("2026-12-23T08:00:00.000Z"); // 11:00 in Moscow
  assert.equal(moscowDateISO(instant), "2026-12-23");
  assert.equal(moscowNowMinutes(instant), 11 * 60);
});

test("calendar hides today's slots that have already started in Moscow", () => {
  const instant = new Date("2026-12-23T08:00:00.000Z"); // 11:00 in Moscow
  const date = new Date(2026, 11, 23);
  const slots = getAvailableSlots(M1, date, [], instant);
  assert.ok(slots.every((minute) => minute > 11 * 60));
  assert.ok(slots.includes(11 * 60 + 30));
});

test("capacity allows two simultaneous vehicles but not a third", () => {
  const twoBookings = [
    { start: 600, duration: 60 },
    { start: 600, duration: 60 },
  ];
  assert.equal(hasFreeWorker(600, 30, twoBookings), false);
  assert.equal(hasFreeWorker(630, 30, twoBookings), false);
});

test("back-to-back bookings do not overlap", () => {
  const bookings = [{ start: 600, duration: 30 }];
  assert.equal(hasFreeWorker(630, 30, bookings), true);
});

test("malformed stored booking fails closed", () => {
  assert.equal(hasFreeWorker(600, 30, [{ start: 600, duration: 0 }]), false);
});

test("bus categories are available only on Tuesday; Sunday is closed", () => {
  const tuesday = new Date(2026, 11, 22).getDay();
  const wednesday = new Date(2026, 11, 23).getDay();
  assert.equal(categoryAllowsWeekday(CATEGORIES.find((item) => item.code === "M2"), tuesday), true);
  assert.equal(categoryAllowsWeekday(CATEGORIES.find((item) => item.code === "M2"), wednesday), false);
  assert.equal(categoryAllowsWeekday(M1, 0), false);
});
