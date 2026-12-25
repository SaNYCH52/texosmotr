import { NextResponse } from "next/server";
import { getBookings, setBookings, withBookingsLock } from "../../../lib/kv";
import { findCategory, hasFreeWorker, categoryAllowsWeekday, OPEN_MIN, CLOSE_MIN } from "../../../lib/categories";
import { isAdminRequest, rateLimit, hasValidOrigin } from "../../../lib/security";
import { randomUUID } from "node:crypto";

export const runtime = "nodejs";

function fail(message, status, extra = {}) {
  return NextResponse.json({ error: message, ...extra }, { status, headers: { "Cache-Control": "no-store" } });
}
function moscowDate(date = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Moscow", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date).map(x => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}
function validate(body, admin) {
  const { code, date, start, brand, plate, phone, manual } = body || {};
  const category = findCategory(code);
  if (!category || typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: "Некорректная категория или дата." };
  const day = new Date(`${date}T00:00:00.000Z`);
  if (Number.isNaN(day.getTime()) || day.toISOString().slice(0, 10) !== date) return { error: "Некорректная дата." };
  if (date < moscowDate()) return { error: "Нельзя записаться на прошедшую дату." };
  if (day.getTime() > Date.now() + 366 * 86400000) return { error: "Запись доступна не более чем на год вперёд." };
  if (!categoryAllowsWeekday(category, day.getUTCDay())) return { error: "В выбранный день эта категория не принимается." };
  const step = Math.min(30, category.duration);
  if (!Number.isInteger(start) || start < OPEN_MIN || start + category.duration > CLOSE_MIN || (start - OPEN_MIN) % step !== 0) return { error: "Выбранное время недоступно." };
  if (date === moscowDate()) {
    const [h, m] = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Moscow", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date()).split(":").map(Number);
    if (start <= h * 60 + m) return { error: "Нельзя записаться на прошедшее время." };
  }
  if (manual && !admin) return { error: "Недостаточно прав для ручной записи.", status: 403 };
  const cleanBrand = typeof brand === "string" ? brand.trim() : "";
  const cleanPlate = typeof plate === "string" ? plate.trim().toUpperCase() : "";
  const rawPhone = typeof phone === "string" ? phone.trim() : "";
  const phoneDigits = rawPhone.replace(/\D/g, "");
  const cleanPhone = rawPhone ? `+${phoneDigits}` : "";
  const digits = cleanPhone.replace(/\D/g, "");
  if (!cleanBrand || cleanBrand.length > 60 || /[<>]/.test(cleanBrand)) return { error: "Укажите корректную марку автомобиля." };
  if (cleanPlate.length < 4 || cleanPlate.length > 15 || !/^[\p{L}\p{N}\s-]+$/u.test(cleanPlate)) return { error: "Укажите корректный госномер автомобиля." };
  if ((!manual && (digits.length < 10 || digits.length > 15)) || (manual && cleanPhone && (digits.length < 10 || digits.length > 15))) return { error: "Укажите корректный номер телефона." };
  return { value: { category, date, start, brand: cleanBrand, plate: cleanPlate, phone: cleanPhone, manual: !!manual } };
}

export async function GET(request) {
  try {
    const rate = await rateLimit(request, "bookings-read", 120, 60);
    if (!rate.allowed) return fail("Слишком много запросов. Попробуйте позже.", 429, { retryAfter: rate.retryAfter });
    const all = await getBookings();
    const bookings = isAdminRequest(request) ? all : all.map(({ date, start, duration }) => ({ date, start, duration }));
    return NextResponse.json({ bookings }, { headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
  } catch (error) {
    console.error("Bookings read failed:", error);
    return fail("Сервис записи временно недоступен. Попробуйте позже.", 503);
  }
}

export async function POST(request) {
  if (!hasValidOrigin(request)) return fail("Недопустимый источник запроса.", 403);
  const rate = await rateLimit(request, "bookings-create", 8, 60);
  if (!rate.allowed) return fail("Слишком много попыток записи. Попробуйте позже.", 429, { retryAfter: rate.retryAfter });
  let body;
  try {
    if (Number(request.headers.get("content-length") || 0) > 4096) return fail("Слишком большой запрос.", 413);
    body = await request.json();
  } catch { return fail("Некорректный запрос.", 400); }

  const admin = isAdminRequest(request);
  const checked = validate(body, admin);
  if (checked.error) return fail(checked.error, checked.status || 400);
  const { category, date, start, brand, plate, phone, manual } = checked.value;
  try {
    const booking = await withBookingsLock(async (client) => {
      const bookings = await getBookings(client);
      if (!hasFreeWorker(start, category.duration, bookings.filter(b => b.date === date))) {
        const error = new Error("SLOT_TAKEN"); error.code = "SLOT_TAKEN"; throw error;
      }
      const item = {
        id: `${Date.now()}-${randomUUID()}`, code: category.code, title: category.title,
        date, start, duration: category.duration, price: category.price,
        brand, plate, phone, createdAt: new Date().toISOString(), manual,
      };
      await setBookings([...bookings, item], client);
      return item;
    });
    return NextResponse.json({ booking }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error.code === "SLOT_TAKEN") return fail("Это время уже занято, выберите другое.", 409);
    if (error.code === "BOOKINGS_LOCKED") return fail("Сервис записи занят. Повторите запрос через несколько секунд.", 503, { retryAfter: 2 });
    console.error("Booking create failed:", error);
    return fail("Не удалось сохранить запись. Попробуйте позже.", 503);
  }
}
