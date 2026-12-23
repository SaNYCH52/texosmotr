import { query, withDatabaseLock } from "./db.js";

export async function getBookings() {
  const result = await query(
    "SELECT payload FROM bookings ORDER BY booking_date, start_minute"
  );
  return result.rows.map((row) => row.payload);
}

export async function setBookings(list) {
  if (!Array.isArray(list)) throw new TypeError("Bookings must be an array");
  await query("BEGIN");
  try {
    await query("DELETE FROM bookings");
    for (const booking of list) {
      await query(
        "INSERT INTO bookings (id, booking_date, start_minute, duration, payload) VALUES ($1, $2::date, $3, $4, $5::jsonb)",
        [String(booking.id), booking.date, booking.start, booking.duration, JSON.stringify(booking)]
      );
    }
    await query("COMMIT");
  } catch (error) {
    await query("ROLLBACK");
    throw error;
  }
}

export async function withBookingsLock(callback) {
  return withDatabaseLock(callback);
}
