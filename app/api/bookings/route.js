import { NextResponse } from "next/server";
import { getBookings, setBookings } from "../../../lib/kv";
import { findCategory, hasFreeWorker } from "../../../lib/categories";

// Без пароля мастера отдаём только занятое время: телефоны и госномера
// клиентов посторонним видеть нельзя.
export async function GET(request) {
  const password = request.headers.get("x-admin-password");
  const isAdmin = !!process.env.ADMIN_PASSWORD && password === process.env.ADMIN_PASSWORD;
  const all = await getBookings();
  const bookings = isAdmin ? all : all.map(({ date, start, duration }) => ({ date, start, duration }));
  return NextResponse.json({ bookings }, { headers: { "Cache-Control": "no-store" } });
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
  const dayBookings = bookings.filter((b) => b.date === date);
  if (!hasFreeWorker(start, category.duration, dayBookings)) {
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
