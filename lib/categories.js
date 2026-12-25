// Общие данные и «чистые» функции, которые используются и в браузере
// (компонент сайта), и на сервере (API-роуты) — поэтому здесь нет
// ничего, что зависит от window/document.

export const CATEGORIES = [
  {
    code: "M1",
    title: "Легковые автомобили",
    note: "Приём ежедневно, кроме воскресенья",
    price: 1238,
    duration: 30,
    days: "except-sunday",
    approx: false,
  },
  {
    code: "M2",
    title: "Автобусы малой вместимости",
    note: "До 5 тонн · запись только по вторникам",
    price: 2213,
    duration: 60,
    days: "tuesday",
    approx: false,
  },
  {
    code: "M3",
    title: "Автобусы большой вместимости",
    note: "Свыше 5 тонн · запись только по вторникам",
    price: 2660,
    duration: 60,
    days: "tuesday",
    approx: false,
  },
  {
    code: "N1",
    title: "Грузовые до 3,5 т",
    note: "Приём ежедневно, кроме воскресенья",
    price: 1344,
    duration: 30,
    days: "except-sunday",
    approx: false,
  },
  {
    code: "N2",
    title: "Грузовые 3,5–12 т",
    note: "Приём ежедневно, кроме воскресенья",
    price: 2594,
    duration: 60,
    days: "except-sunday",
    approx: false,
  },
  {
    code: "N3",
    title: "Грузовые свыше 12 т",
    note: "Приём ежедневно, кроме воскресенья",
    price: 2778,
    duration: 60,
    days: "except-sunday",
    approx: false,
  },
  {
    code: "O1/O2",
    title: "Прицепы до 3,5 т",
    note: "Приём ежедневно, кроме воскресенья",
    price: 1027,
    duration: 30,
    days: "except-sunday",
    approx: false,
  },
  {
    code: "O3/O4",
    title: "Прицепы и полуприцепы свыше 3,5 т",
    note: "Приём ежедневно, кроме воскресенья",
    price: 1805,
    duration: 60,
    days: "except-sunday",
    approx: false,
  },
  {
    code: "L",
    title: "Мототехника",
    note: "Приём ежедневно, кроме воскресенья",
    price: 423,
    duration: 20,
    days: "except-sunday",
    approx: false,
  },
];

export const CAR_BRANDS = [
  "Lada (ВАЗ)", "ГАЗ", "УАЗ", "Toyota", "Kia", "Hyundai", "Volkswagen",
  "Renault", "Nissan", "Skoda", "Chevrolet", "Mitsubishi", "Ford", "Honda",
  "Mazda", "Subaru", "BMW", "Mercedes-Benz", "Audi", "Volvo", "Lexus",
  "Land Rover", "Opel", "Peugeot", "Citroen", "Fiat", "Suzuki",
  "Chery", "Geely", "Haval", "Great Wall", "Changan", "Exeed", "Omoda",
  "Tank", "JAC", "Datsun", "МАЗ", "КАМАЗ", "Iveco", "Scania", "MAN",
  "Другое",
];

export const OPEN_MIN = 8 * 60; // 08:00
export const CLOSE_MIN = 20 * 60; // 20:00
export const GRID_STEP = 30; // minutes
export const CAPACITY = 2; // два сотрудника — две машины одновременно

export const MONTHS_RU = [
  "Январь","Февраль","Март","Апрель","Май","Июнь",
  "Июль","Август","Сентябрь","Октябрь","Ноябрь","Декабрь",
];
export const WEEKDAYS_RU = ["Пн","Вт","Ср","Чт","Пт","Сб","Вс"];

// Реквизиты ИП (показываются в самом верху сайта).
export const IP_NAME = "Демкин Александр Вячеславович";
export const OGRNIP = "326508100401926";
export const INN = "235003443043";

export const ADDRESS = "Московская область, г. Истра, ул. Панфилова, д. 46А/7";
export const PHONE_DISPLAY = "8 (926) 276-16-92";
export const PHONE_TEL = "+79262761692";
export const SECONDARY_PHONE_DISPLAY = "+7 (977) 883-50-99";
export const SECONDARY_PHONE_TEL = "+79778835099";

export function pad2(n) { return n < 10 ? "0" + n : "" + n; }
export function toISO(d) { return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; }
export function minutesToTime(m) { return `${pad2(Math.floor(m / 60))}:${pad2(m % 60)}`; }
export function isSameDay(a, b) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}
export function startOfDay(d) { const c = new Date(d); c.setHours(0, 0, 0, 0); return c; }

// The booking business operates in Moscow time, regardless of the visitor's
// device timezone. Calendar dates remain YYYY-MM-DD values, not UTC instants.
export function moscowDateISO(date = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/Moscow", year: "numeric", month: "2-digit", day: "2-digit",
    }).formatToParts(date).map((part) => [part.type, part.value])
  );
  return `${parts.year}-${parts.month}-${parts.day}`;
}
export function moscowNowMinutes(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Moscow", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).format(date);
  const [hours, minutes] = parts.split(":").map(Number);
  return hours * 60 + minutes;
}
export function moscowTodayDate(date = new Date()) {
  const [year, month, day] = moscowDateISO(date).split("-").map(Number);
  return new Date(year, month - 1, day);
}
export function findCategory(code) { return CATEGORIES.find((c) => c.code === code); }

export function getMonthCells(year, month) {
  const first = new Date(year, month, 1);
  const startWeekday = (first.getDay() + 6) % 7; // Monday = 0
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells = [];
  for (let i = 0; i < startWeekday; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(new Date(year, month, d));
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

export function categoryAllowsWeekday(category, weekday) {
  // weekday: 0 = Sunday ... 6 = Saturday (JS convention)
  if (weekday === 0) return false; // закрыто в воскресенье
  if (category.days === "tuesday") return weekday === 2;
  return true;
}

// Проверка пересечения интервалов [start, start+duration) в минутах от полуночи.
export function overlaps(startA, durationA, startB, durationB) {
  return startA < startB + durationB && startB < startA + durationA;
}

// Есть ли свободный сотрудник на весь интервал. Считаем, сколько записей идёт
// одновременно: две записи подряд не занимают обоих сотрудников.
export function hasFreeWorker(start, duration, dayBookings) {
  // Fail closed on malformed data: an old/corrupt booking must never make
  // the calendar show capacity that the server cannot safely verify.
  if (!Number.isInteger(start) || !Number.isInteger(duration) || duration <= 0) return false;
  if (!Array.isArray(dayBookings)) return false;

  const candidateEnd = start + duration;
  const events = [{ time: start, delta: 1 }, { time: candidateEnd, delta: -1 }];

  for (const booking of dayBookings) {
    if (
      !Number.isInteger(booking?.start) ||
      !Number.isInteger(booking?.duration) ||
      booking.duration <= 0
    ) return false;

    const bookingEnd = booking.start + booking.duration;
    const clippedStart = Math.max(start, booking.start);
    const clippedEnd = Math.min(candidateEnd, bookingEnd);
    if (clippedStart < clippedEnd) {
      events.push({ time: clippedStart, delta: 1 });
      events.push({ time: clippedEnd, delta: -1 });
    }
  }

  // Half-open intervals [start, end): process departures before arrivals
  // at the same minute, so back-to-back bookings do not overlap.
  events.sort((a, b) => a.time - b.time || a.delta - b.delta);
  let occupied = 0;
  for (const event of events) {
    occupied += event.delta;
    if (occupied > CAPACITY) return false;
  }
  return true;
}

export function getAvailableSlots(category, date, bookings, now = new Date()) {
  const iso = toISO(date);
  const dayBookings = bookings.filter((b) => b.date === iso);
  const today = iso === moscowDateISO(now);
  const nowMinutes = moscowNowMinutes(now);
  const slots = [];
  const step = Math.min(GRID_STEP, category.duration); // мотоциклы — каждые 20 минут
  for (let t = OPEN_MIN; t + category.duration <= CLOSE_MIN; t += step) {
    if (today && t <= nowMinutes) continue;
    if (hasFreeWorker(t, category.duration, dayBookings)) slots.push(t);
  }
  return slots;
}

export function formatDateRu(date) {
  return `${date.getDate()} ${MONTHS_RU[date.getMonth()].toLowerCase()}, ${WEEKDAYS_RU[(date.getDay() + 6) % 7]}`;
}
