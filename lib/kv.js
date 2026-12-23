import { query, withDatabaseLock, withTransaction } from "./db.js";

export async function getBookings(client = null) {
  const sql = "SELECT payload FROM bookings ORDER BY booking_date, start_minute";
  const result = client ? await client.query(sql) : await query(sql);
  return result.rows.map((row) => row.payload);
}

export async function setBookings(list, client = null) {
  if (!Array.isArray(list)) throw new TypeError("Bookings must be an array");
  const write = async (connection) => {
    await connection.query("DELETE FROM bookings");
    for (const booking of list) {
      await connection.query(
        "INSERT INTO bookings (id, booking_date, start_minute, duration, payload) VALUES ($1, $2::date, $3, $4, $5::jsonb)",
        [String(booking.id), booking.date, booking.start, booking.duration, JSON.stringify(booking)]
      );
    }
  };
  if (client) return write(client);
  return withTransaction(write);
}

export async function withBookingsLock(callback) {
  return withDatabaseLock(callback);
}
