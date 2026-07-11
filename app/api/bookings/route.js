import { NextResponse } from "next/server";
import { getBookings, setBookings } from "../../../lib/kv";
import { findCategory, overlaps } from "../../../lib/categories";

export async function GET() {
  const bookings = await getBookings();
  return NextResponse.json({ bookings });
}

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Некорректный запрос." }, { status: 400 });
  }

  const { code, date, start, brand, plate, phone, manual } = body || {};
  const category = findCategory(code);

  if (!category || !date || typeof start !== "number" || !brand || !plate || !phone) {
    return NextResponse.json({ error: "Заполните все обязательные поля." }, { status: 400 });
  }

  const bookings = await getBookings();
  const clash = bookings.some(
    (b) => b.date === date && overlaps(start, category.duration, b.start, b.duration)
  );
  if (clash) {
    return NextResponse.json({ error: "Это время уже занято, выберите другое." }, { status: 409 });
  }

  const booking = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    code: category.code,
    title: category.title,
    date,
    start,
    duration: category.duration,
    price: category.price,
    brand: String(brand).trim(),
    plate: String(plate).trim().toUpperCase(),
    phone: String(phone).trim(),
    createdAt: new Date().toISOString(),
    manual: !!manual,
  };

  const next = [...bookings, booking];
  await setBookings(next);

  // TODO (завтра, когда будет готова почта): здесь нужно вызвать отправку
  // письма-уведомления о новой записи, например через Resend или SMTP.
  // Пока просто логируем на сервере.
  console.log("[booking created]", booking);

  return NextResponse.json({ booking });
}
