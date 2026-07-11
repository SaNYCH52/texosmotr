import { kv } from "@vercel/kv";

const KEY = "bookings";

export async function getBookings() {
  const data = await kv.get(KEY);
  return Array.isArray(data) ? data : [];
}

export async function setBookings(list) {
  await kv.set(KEY, list);
}
