import { kv } from "@vercel/kv";
import { randomUUID } from "node:crypto";

// Preview deployments must never read or mutate the live production schedule.
const PREFIX = process.env.VERCEL_ENV === "preview" ? "preview:" : "";
const KEY = `${PREFIX}bookings`;
const LOCK_KEY = `${PREFIX}bookings:write-lock`;

export async function getBookings() {
  const data = await kv.get(KEY);
  return Array.isArray(data) ? data : [];
}

export async function setBookings(list) {
  await kv.set(KEY, list);
}

export async function withBookingsLock(callback) {
  const token = randomUUID();
  const acquired = await kv.set(LOCK_KEY, token, { nx: true, ex: 30 });
  if (acquired !== "OK" && acquired !== true) {
    const error = new Error("BOOKINGS_LOCKED");
    error.code = "BOOKINGS_LOCKED";
    throw error;
  }
  try {
    return await callback();
  } finally {
    // Compare-and-delete atomically: a plain GET followed by DEL could delete
    // a newer lock if the original lease expired between those two commands.
    await kv.eval(
      "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end",
      [LOCK_KEY],
      [token]
    );
  }
}
