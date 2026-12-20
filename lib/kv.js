import { kv } from "@vercel/kv";
import { randomUUID } from "node:crypto";

const KEY = "bookings";
const LOCK_KEY = "bookings:write-lock";

export async function getBookings() {
  const data = await kv.get(KEY);
  return Array.isArray(data) ? data : [];
}

export async function setBookings(list) {
  await kv.set(KEY, list);
}

export async function withBookingsLock(callback) {
  const token = randomUUID();
  const acquired = await kv.set(LOCK_KEY, token, { nx: true, ex: 20 });
  if (acquired !== "OK" && acquired !== true) {
    const error = new Error("BOOKINGS_LOCKED");
    error.code = "BOOKINGS_LOCKED";
    throw error;
  }
  try {
    return await callback();
  } finally {
    if (await kv.get(LOCK_KEY) === token) await kv.del(LOCK_KEY);
  }
}
