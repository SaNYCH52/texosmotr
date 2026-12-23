import { NextResponse } from "next/server";
import { getBookings, setBookings, withBookingsLock } from "../../../../lib/kv";
import { isAdminRequest, rateLimit, hasValidOrigin } from "../../../../lib/security";

export async function DELETE(request, { params }) {
  if (!hasValidOrigin(request)) return NextResponse.json({ error: "Недопустимый источник запроса." }, { status: 403 });
  if (!isAdminRequest(request)) return NextResponse.json({ error: "Требуется авторизация." }, { status: 401 });
  const rate = await rateLimit(request, "booking-delete", 30, 60);
  if (!rate.allowed) return NextResponse.json({ error: "Слишком много запросов. Попробуйте позже." }, {
    status: 429, headers: { "Retry-After": String(rate.retryAfter), "Cache-Control": "no-store" },
  });
  const { id } = await params;
  if (typeof id !== "string" || id.length > 100) return NextResponse.json({ error: "Некорректный идентификатор." }, { status: 400 });
  try {
    const deleted = await withBookingsLock(async (client) => {
      const bookings = await getBookings(client);
      const next = bookings.filter(b => b.id !== id);
      if (next.length === bookings.length) return false;
      await setBookings(next, client);
      return true;
    });
    if (!deleted) return NextResponse.json({ error: "Запись не найдена." }, { status: 404 });
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error.code === "BOOKINGS_LOCKED") return NextResponse.json({ error: "Сервис занят. Повторите запрос позже." }, { status: 503 });
    console.error("Booking delete failed:", error);
    return NextResponse.json({ error: "Не удалось удалить запись. Попробуйте позже." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
