"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { flushSync } from "react-dom";
import {
  Phone,
  Mail,
  MapPin,
  ChevronLeft,
  ChevronRight,
  Check,
  X,
  Lock,
  Trash2,
  Plus,
  Clock,
  ShieldCheck,
  Printer,
} from "lucide-react";
import {
  CATEGORIES,
  CAR_BRANDS,
  MONTHS_RU,
  WEEKDAYS_RU,
  ADDRESS,
  PHONE_DISPLAY,
  PHONE_TEL,
  SECONDARY_PHONE_DISPLAY,
  SECONDARY_PHONE_TEL,
  IP_NAME,
  OGRNIP,
  INN,
  toISO,
  minutesToTime,
  startOfDay,
  moscowDateISO,
  moscowTodayDate,
  findCategory,
  getMonthCells,
  categoryAllowsWeekday,
  getAvailableSlots,
  formatDateRu,
} from "../lib/categories";

/* ---------------------------------------------------------------
   API helpers
--------------------------------------------------------------- */

async function apiGetBookings() {
  const res = await fetch("/api/bookings", { cache: "no-store" });
  if (!res.ok) throw new Error("Не удалось загрузить расписание. Обновите страницу или попробуйте ещё раз.");
  const data = await res.json();
  if (!Array.isArray(data.bookings)) throw new Error("Сервер вернул некорректное расписание.");
  return data.bookings;
}

async function apiCreateBooking(payload) {
  const res = await fetch("/api/bookings", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Не удалось сохранить запись.");
  return data.booking;
}

async function apiDeleteBooking(id) {
  const res = await fetch(`/api/bookings/${id}`, { method: "DELETE" });
  return res.ok;
}

async function apiAdminLogin(password) {
  const res = await fetch("/api/admin/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password }),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, ...data };
}

async function apiAdminLogout() {
  const res = await fetch("/api/admin/logout", { method: "POST" });
  return res.ok;
}

// Следующий рабочий день (воскресенье — выходной).
function nextWorkday() {
  const d = moscowTodayDate();
  d.setDate(d.getDate() + 1);
  if (d.getDay() === 0) d.setDate(d.getDate() + 1);
  return toISO(d);
}

// ЗАВТРА: когда будет готова почта, эта функция должна вызывать реальную
// отправку письма (например, свой API-роут /api/notify через Resend/SMTP).
// Сейчас это заглушка — уведомление просто печатается в консоль браузера.
function notifyByEmail(booking) {
  console.log("[email stub] Новая запись:", booking);
}

/* ---------------------------------------------------------------
   Component
--------------------------------------------------------------- */

export default function BookingSite() {
  const [bookings, setBookings] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [bookingsError, setBookingsError] = useState("");

  const [selectedCode, setSelectedCode] = useState(null);
  const [viewYear, setViewYear] = useState(() => moscowTodayDate().getFullYear());
  const [viewMonth, setViewMonth] = useState(() => moscowTodayDate().getMonth());
  const [selectedDate, setSelectedDate] = useState(null);
  const [selectedSlot, setSelectedSlot] = useState(null);
  const [brand, setBrand] = useState("");
  const [brandOther, setBrandOther] = useState("");
  const [plate, setPlate] = useState("");
  const [phone, setPhone] = useState("+7");
  const [phoneCountry, setPhoneCountry] = useState("+7");
  const [confirmed, setConfirmed] = useState(null);
  const [formError, setFormError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submittingRef = useRef(false);

  const [adminOpen, setAdminOpen] = useState(false);
  const [adminAuthed, setAdminAuthed] = useState(false);
  const [pwInput, setPwInput] = useState("");
  const [pwError, setPwError] = useState("");
  const [manualForm, setManualForm] = useState({ code: "M1", date: "", time: "", brand: "", brandOther: "", plate: "", phone: "" });
  const [manualError, setManualError] = useState("");
  const [printDate, setPrintDate] = useState(nextWorkday);
  const [printError, setPrintError] = useState("");

  useEffect(() => {
    let active = true;
    const refresh = async () => {
      try {
        const list = await apiGetBookings();
        if (!active) return;
        setBookings(list);
        setBookingsError("");
      } catch (error) {
        if (active) setBookingsError(error.message || "Не удалось загрузить расписание.");
      } finally {
        if (active) setLoaded(true);
      }
    };

    (async () => {
      try {
        const session = await fetch("/api/admin/session", { cache: "no-store" }).then((r) => r.json());
        if (active && session.authenticated) setAdminAuthed(true);
      } catch {
        // Booking availability is loaded separately; admin-session failure
        // must not be interpreted as an empty booking calendar.
      }
      await refresh();
    })();

    const onFocus = () => refresh();
    window.addEventListener("focus", onFocus);
    const interval = window.setInterval(refresh, 20000);
    return () => {
      active = false;
      window.removeEventListener("focus", onFocus);
      window.clearInterval(interval);
    };
  }, []);

  const category = selectedCode ? findCategory(selectedCode) : null;
  const monthCells = useMemo(() => getMonthCells(viewYear, viewMonth), [viewYear, viewMonth]);
  const today = startOfDay(moscowTodayDate());

  function dateStatus(date) {
    if (!category) return "disabled";
    if (startOfDay(date) < today) return "past";
    const weekday = date.getDay();
    if (!categoryAllowsWeekday(category, weekday)) return "closed";
    const slots = getAvailableSlots(category, date, bookings);
    if (slots.length === 0) return "full";
    return "open";
  }

  function pickCategory(code) {
    setSelectedCode(code);
    setSelectedDate(null);
    setSelectedSlot(null);
    setConfirmed(null);
    setFormError("");
    setBrand("");
    setBrandOther("");
    setPlate("");
    setPhone("+7");
    setPhoneCountry("+7");
    const el = document.getElementById("booking-widget");
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function pickDate(date) {
    if (dateStatus(date) !== "open") return;
    setSelectedDate(toISO(date));
    setSelectedSlot(null);
  }

  function changeMonth(delta) {
    let m = viewMonth + delta;
    let y = viewYear;
    if (m < 0) { m = 11; y -= 1; }
    if (m > 11) { m = 0; y += 1; }
    setViewMonth(m);
    setViewYear(y);
  }

  const canGoBack = !(viewYear === today.getFullYear() && viewMonth === today.getMonth());

  async function submitBooking(e) {
    e.preventDefault();
    setFormError("");
    if (!category || !selectedDate || selectedSlot === null) {
      setFormError("Выберите категорию, дату и время.");
      return;
    }
    if (!brand) {
      setFormError("Выберите марку автомобиля.");
      return;
    }
    const finalBrand = brand === "Другое" ? brandOther.trim() : brand;
    if (!finalBrand) {
      setFormError("Укажите марку автомобиля.");
      return;
    }
    if (plate.trim().length < 4) {
      setFormError("Укажите гос. номер автомобиля.");
      return;
    }
    const phonePrefix = phoneCountry === "+7-KZ" ? "+7" : phoneCountry;
    const normalizedPhone = phone.startsWith(phonePrefix)
      ? phonePrefix + phone.slice(phonePrefix.length).replace(/\D/g, "")
      : phonePrefix + phone.replace(/\D/g, "");
    const phoneDigits = normalizedPhone.replace(/\D/g, "");
    if (phoneDigits.length < 10 || phoneDigits.length > 15) {
      setFormError("Укажите полный номер телефона с кодом выбранной страны.");
      return;
    }
    if (submittingRef.current) return;
    submittingRef.current = true;
    setIsSubmitting(true);

    try {
      const booking = await apiCreateBooking({
        code: category.code,
        date: selectedDate,
        start: selectedSlot,
        brand: finalBrand,
        plate: plate.trim().toUpperCase(),
        phone: normalizedPhone,
      });
      notifyByEmail(booking);
      setConfirmed(booking);
      setBrand("");
      setBrandOther("");
      setPlate("");
      setPhone("+7");
      setPhoneCountry("+7");
      try {
        const fresh = await apiGetBookings();
        setBookings(fresh);
        setBookingsError("");
      } catch (refreshError) {
        setBookingsError(refreshError.message || "Запись создана, но расписание не удалось обновить.");
      }
    } catch (err) {
      try {
        const fresh = await apiGetBookings();
        setBookings(fresh);
        setBookingsError("");
      } catch (refreshError) {
        setBookingsError(refreshError.message || "Не удалось обновить расписание.");
      }
      setSelectedSlot(null);
      setFormError(err.message);
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  }

  function resetBookingFlow() {
    setSelectedCode(null);
    setSelectedDate(null);
    setSelectedSlot(null);
    setConfirmed(null);
    setFormError("");
    setBrand("");
    setBrandOther("");
    setPlate("");
    setPhone("");
  }

  /* ---------------- Admin ---------------- */

  async function tryAdminLogin(e) {
    e.preventDefault();
    const result = await apiAdminLogin(pwInput);
    if (result.ok) {
      setBookings(await apiGetBookings());
      setAdminAuthed(true);
      setPwInput("");
      setPwError("");
    } else {
      setPwError(result.error || "Не удалось войти.");
    }
  }

  async function deleteBooking(id) {
    const ok = await apiDeleteBooking(id);
    if (ok) {
      const fresh = await apiGetBookings();
      setBookings(fresh);
    }
  }

  async function logoutAdmin() {
    await apiAdminLogout();
    setAdminAuthed(false);
    setAdminOpen(false);
    setBookings(await apiGetBookings());
  }

  async function printGateList() {
    setPrintError("");
    // Перед печатью берём свежие записи: кто-то мог записаться только что.
    // Если загрузка не удалась, не печатаем: пустой или старый лист введёт охрану в заблуждение.
    const fresh = await apiGetBookings();
    if (!fresh.some((b) => b.date === printDate && b.plate)) {
      setPrintError("На эту дату записей нет или список не загрузился.");
      return;
    }
    flushSync(() => setBookings(fresh));
    window.print();
  }

  async function addManualBooking(e) {
    e.preventDefault();
    setManualError("");
    const cat = findCategory(manualForm.code);
    if (!manualForm.date || !manualForm.time) {
      setManualError("Укажите дату и время.");
      return;
    }
    const finalBrand = manualForm.brand === "Другое" ? manualForm.brandOther.trim() : manualForm.brand;
    if (!finalBrand) {
      setManualError("Укажите марку автомобиля.");
      return;
    }
    if (manualForm.plate.trim().length < 4) {
      setManualError("Укажите гос. номер автомобиля.");
      return;
    }
    const [h, m] = manualForm.time.split(":").map(Number);
    const start = h * 60 + m;

    try {
      const booking = await apiCreateBooking({
        code: cat.code,
        date: manualForm.date,
        start,
        brand: finalBrand,
        plate: manualForm.plate.trim().toUpperCase(),
        phone: manualForm.phone.trim(),
        manual: true,
      });
      notifyByEmail(booking);
      const fresh = await apiGetBookings();
      setBookings(fresh);
      setManualForm({ code: "M1", date: "", time: "", brand: "", brandOther: "", plate: "", phone: "" });
    } catch (err) {
      setManualError(err.message);
    }
  }

  const sortedBookings = useMemo(
    () => [...bookings].sort((a, b) => (a.date + minutesToTime(a.start)).localeCompare(b.date + minutesToTime(b.start))),
    [bookings]
  );
  const upcomingBookings = useMemo(() => {
    const nowIso = moscowDateISO();
    return sortedBookings.filter((b) => b.date >= nowIso);
  }, [sortedBookings]);

  const gateList = sortedBookings.filter((b) => b.date === printDate);

  // Exact visitor entrance: КПП, not the general site address.
  const gateCoordinates = "55.913854,36.835474";
  const mapSrc = `https://www.google.com/maps?q=${gateCoordinates}&output=embed`;
  const yandexHref = "https://yandex.ru/maps/?rtext=~55.913854,36.835474&rtt=auto";
  const googleHref = "https://www.google.com/maps/dir/?api=1&destination=55.913854%2C36.835474&travelmode=driving";

  return (
    <div className="site">
      {/* ---------------- Requisites ---------------- */}
      <div className="requisites">
        <div className="section-inner requisites-inner">
          <span>ИП {IP_NAME}</span>
          <span>ОГРНИП {OGRNIP}</span>
          <span>ИНН {INN}</span>
          <span>{ADDRESS}</span>
          <a href={`tel:${PHONE_TEL}`}>{PHONE_DISPLAY}</a>
        </div>
      </div>

      {/* ---------------- Header ---------------- */}
      <header className="header">
        <div className="header-inner">
          <div className="brand">
            <span className="brand-mark">ТО</span>
            <div className="brand-text">
              <span className="brand-name">ПУНКТ ТЕХОСМОТРА</span>
              <span className="brand-city">г. Истра</span>
            </div>
          </div>
          <nav className="nav">
            <a href="#categories">Категории</a>
            <a href="#booking-widget">Запись</a>
            <a href="#prices">Цены</a>
            <a href="#contacts">Контакты</a>
          </nav>
          <div className="header-actions">
            <a className="header-phone" href={`tel:${PHONE_TEL}`}>
              <Phone size={16} strokeWidth={2.2} />
              {PHONE_DISPLAY}
            </a>
            <button className="admin-btn" onClick={() => setAdminOpen(true)}>
              <Lock size={14} strokeWidth={2.2} />
              Кабинет мастера
            </button>
          </div>
        </div>
      </header>

      {/* ---------------- Hero ---------------- */}
      <section className="hero">
        <div className="hero-inner">
          <div className="hero-copy">
            <span className="eyebrow">Аккредитованный пункт технического осмотра</span>
            <h1>
              Техосмотр<br />без очередей<br /><span className="hero-accent">по записи</span>
            </h1>
            <p className="hero-lead">
              Выберите категорию транспорта, свободное время в календаре — и приезжайте
              точно к своему часу. Диагностическая карта оформляется на месте.
            </p>
            <div className="fee-notice" role="note" aria-label="Государственная пошлина">
              <strong>ВНИМАНИЕ: ГОСПОШЛИНА — 500 ₽</strong>
              <span>Оплачивается отдельно на месте. Это государственная пошлина за внесение сведений в ЕАИСТО при оформлении диагностической карты (подп. 147 п. 1 ст. 333.33 НК РФ). В стоимость техосмотра не входит.</span>
            </div>
            <div className="hero-actions">
              <a href="#categories" className="btn btn-primary">Выбрать категорию</a>
              <a href="#contacts" className="btn btn-ghost">Как проехать</a>
            </div>
            <div className="hero-hours">
              <Clock size={16} strokeWidth={2.2} />
              Пн–Сб 08:00–20:00 · Вс — выходной
            </div>
          </div>

          <div className="hero-card" aria-hidden="true">
            <div className="hero-card-top">
              <span>ДИАГНОСТИЧЕСКАЯ КАРТА</span>
              <ShieldCheck size={20} strokeWidth={2} />
            </div>
            <div className="hero-card-code">М1</div>
            <div className="hero-card-row"><span>Категория ТС</span><span>M1 — легковой</span></div>
            <div className="hero-card-row"><span>Длительность</span><span>30 мин</span></div>
            <div className="hero-card-row"><span>Стоимость осмотра</span><span>1 238 ₽</span></div>
            <div className="hero-card-stamp">ПРОЙДЕНО</div>
          </div>
        </div>
      </section>

      {/* ---------------- Categories ---------------- */}
      <section className="categories" id="categories">
        <div className="section-inner">
          <div className="section-head">
            <span className="section-eyebrow">Классификация ТС</span>
            <h2>Выберите категорию</h2>
          </div>
          <div className="cat-grid">
            {CATEGORIES.map((c) => (
              <button
                key={c.code}
                className={"cat-card" + (selectedCode === c.code ? " cat-card-active" : "")}
                onClick={() => pickCategory(c.code)}
              >
                <span className="cat-code">{c.code}</span>
                <span className="cat-title">{c.title}</span>
                <span className="cat-note">{c.note}</span>
                <span className="cat-meta">
                  <span className="cat-price">{c.price.toLocaleString("ru-RU")} ₽{c.approx ? "*" : ""}</span>
                  <span className="cat-duration">{c.duration} мин</span>
                </span>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* ---------------- Booking widget ---------------- */}
      <section className="booking" id="booking-widget">
        <div className="section-inner">
          <div className="section-head">
            <span className="section-eyebrow">Стенд записи</span>
            <h2>Календарь свободного времени</h2>
          </div>

          {!loaded ? (
            <p className="muted">Загрузка календаря…</p>
          ) : bookingsError ? (
            <div className="booking-error">
              <p className="form-error">{bookingsError} Свободное время временно скрыто, чтобы не показать ошибочные слоты.</p>
              <button type="button" className="btn btn-primary" onClick={async () => {
                setLoaded(false);
                try {
                  const fresh = await apiGetBookings();
                  setBookings(fresh);
                  setBookingsError("");
                } catch (error) {
                  setBookingsError(error.message || "Не удалось загрузить расписание.");
                } finally {
                  setLoaded(true);
                }
              }}>Повторить загрузку</button>
            </div>
          ) : confirmed ? (
            <ConfirmedCard booking={confirmed} onReset={resetBookingFlow} />
          ) : (
            <div className="booking-grid">
              <div className="booking-step">
                <div className="step-label"><span>01</span> Категория</div>
                {category ? (
                  <div className="step-chosen">
                    <span className="chip">{category.code} — {category.title}</span>
                    <button className="link-btn" onClick={() => pickCategory(null)}>Изменить</button>
                  </div>
                ) : (
                  <p className="muted">Выберите категорию транспорта выше, чтобы открыть календарь.</p>
                )}
              </div>

              {category && (
                <div className="booking-step">
                  <div className="step-label"><span>02</span> Дата</div>
                  <div className="calendar">
                    <div className="calendar-nav">
                      <button className="cal-nav-btn" onClick={() => changeMonth(-1)} disabled={!canGoBack} aria-label="Предыдущий месяц">
                        <ChevronLeft size={18} />
                      </button>
                      <span className="calendar-title">{MONTHS_RU[viewMonth]} {viewYear}</span>
                      <button className="cal-nav-btn" onClick={() => changeMonth(1)} aria-label="Следующий месяц">
                        <ChevronRight size={18} />
                      </button>
                    </div>
                    <div className="calendar-weekdays">
                      {WEEKDAYS_RU.map((w) => <span key={w}>{w}</span>)}
                    </div>
                    <div className="calendar-grid">
                      {monthCells.map((d, i) => {
                        if (!d) return <span key={i} className="cal-cell cal-cell-empty" />;
                        const status = dateStatus(d);
                        const iso = toISO(d);
                        const isSelected = selectedDate === iso;
                        return (
                          <button
                            key={i}
                            className={
                              "cal-cell" +
                              (status === "open" ? " cal-open" : "") +
                              (status !== "open" ? " cal-disabled" : "") +
                              (isSelected ? " cal-selected" : "")
                            }
                            disabled={status !== "open"}
                            onClick={() => pickDate(d)}
                          >
                            {d.getDate()}
                          </button>
                        );
                      })}
                    </div>
                    <div className="calendar-legend">
                      <span><i className="dot dot-open" /> свободно</span>
                      <span><i className="dot dot-full" /> занято / недоступно</span>
                    </div>
                  </div>
                </div>
              )}

              {category && selectedDate && (
                <div className="booking-step">
                  <div className="step-label"><span>03</span> Время</div>
                  <p className="muted small">{formatDateRu(new Date(selectedDate + "T00:00:00"))}</p>
                  <div className="slots">
                    {getAvailableSlots(category, new Date(selectedDate + "T00:00:00"), bookings).map((m) => (
                      <button
                        key={m}
                        className={"slot" + (selectedSlot === m ? " slot-active" : "")}
                        onClick={() => setSelectedSlot(m)}
                      >
                        {minutesToTime(m)}
                      </button>
                    ))}
                    {getAvailableSlots(category, new Date(selectedDate + "T00:00:00"), bookings).length === 0 && (
                      <p className="muted small">На эту дату свободного времени не осталось.</p>
                    )}
                  </div>
                </div>
              )}

              {category && selectedDate && selectedSlot !== null && (
                <div className="booking-step">
                  <div className="step-label"><span>04</span> Автомобиль и контакты</div>
                  <form className="booking-form" onSubmit={submitBooking}>
                    <label>
                      Марка автомобиля
                      <select value={brand} onChange={(e) => setBrand(e.target.value)}>
                        <option value="" disabled>Выберите марку</option>
                        {CAR_BRANDS.map((b) => <option key={b} value={b}>{b}</option>)}
                      </select>
                    </label>
                    {brand === "Другое" && (
                      <label>
                        Марка (другое)
                        <input value={brandOther} onChange={(e) => setBrandOther(e.target.value)} placeholder="Укажите марку" />
                      </label>
                    )}
                    <label>
                      Гос. номер автомобиля
                      <input value={plate} onChange={(e) => setPlate(e.target.value.toUpperCase())} placeholder="А 123 ВС 777" />
                    </label>
                    <label>
                      Телефон
                      <select
                        value={phoneCountry}
                        onChange={(e) => {
                          setPhoneCountry(e.target.value);
                          setPhone(e.target.value === "+7-KZ" ? "+7" : e.target.value);
                        }}
                        aria-label="Страна телефонного номера"
                      >
                        <option value="+7">Россия (+7)</option>
                        <option value="+374">Армения (+374)</option>
                        <option value="+375">Беларусь (+375)</option>
                        <option value="+7-KZ">Казахстан (+7)</option>
                        <option value="+995">Грузия (+995)</option>
                        <option value="+994">Азербайджан (+994)</option>
                        <option value="+998">Узбекистан (+998)</option>
                        <option value="+996">Кыргызстан (+996)</option>
                        <option value="+992">Таджикистан (+992)</option>
                        <option value="+49">Германия (+49)</option>
                      </select>
                      <input
                        type="tel"
                        value={phone}
                        onFocus={() => {
                          const prefix = phoneCountry === "+7-KZ" ? "+7" : phoneCountry;
                          if (!phone) setPhone(prefix);
                        }}
                        onChange={(e) => {
                          const prefix = phoneCountry === "+7-KZ" ? "+7" : phoneCountry;
                          const raw = e.target.value;
                          const digits = raw.replace(/\D/g, "");
                          const prefixDigits = prefix.replace(/\D/g, "");
                          const national = raw.startsWith(prefix)
                            ? raw.slice(prefix.length).replace(/\D/g, "")
                            : digits.startsWith(prefixDigits) && raw.startsWith("+")
                              ? digits.slice(prefixDigits.length)
                              : digits;
                          setPhone(prefix + national);
                        }}
                        placeholder="+7"
                        autoComplete="tel"
                      />
                    </label>
                    {formError && <p className="form-error">{formError}</p>}
                    <button type="submit" className="btn btn-primary" disabled={isSubmitting}>{isSubmitting ? "Отправляем…" : "Подтвердить запись"}</button>
                  </form>
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* ---------------- Prices ---------------- */}
      <section className="prices" id="prices">
        <div className="section-inner">
          <div className="section-head">
            <span className="section-eyebrow">Прайс-лист</span>
            <h2>Стоимость осмотра</h2>
          </div>
          <div className="price-table">
            <div className="price-row price-head">
              <span>Категория</span><span>Транспорт</span><span>Время приёма</span><span>Стоимость</span>
            </div>
            {CATEGORIES.map((c) => (
              <div className="price-row" key={c.code}>
                <span className="price-code">{c.code}</span>
                <span>{c.title}</span>
                <span className="mono">{c.duration} мин</span>
                <span className="mono">{c.price.toLocaleString("ru-RU")} ₽{c.approx ? "*" : ""}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ---------------- Contacts ---------------- */}
      <section className="contacts" id="contacts">
        <div className="section-inner">
          <div className="section-head">
            <span className="section-eyebrow">Как нас найти</span>
            <h2>Контакты</h2>
          </div>
          <div className="contacts-grid">
            <div className="contact-card">
              <div className="contact-row"><Phone size={18} strokeWidth={2.2} /><a href={`tel:${PHONE_TEL}`}>{PHONE_DISPLAY}</a></div>
              <div className="contact-row"><Phone size={18} strokeWidth={2.2} /><a href={`tel:${SECONDARY_PHONE_TEL}`}>{SECONDARY_PHONE_DISPLAY}</a></div>
              <div className="contact-row"><Mail size={18} strokeWidth={2.2} /><a href="mailto:alek-demkin@yandex.ru">alek-demkin@yandex.ru</a></div>
              <div className="contact-row"><MapPin size={18} strokeWidth={2.2} /><span>{ADDRESS}</span></div>
              <div className="contact-row"><Clock size={18} strokeWidth={2.2} /><span>Пн–Сб 08:00–20:00, Вс — выходной</span></div>
              <p className="contact-note">Для въезда на техосмотр подъезжайте к КПП по указанной точке. На въезде охрана подскажет, куда пройти.</p>
              <a className="btn btn-ghost btn-small" href={yandexHref} target="_blank" rel="noopener noreferrer">
                Маршрут до КПП в Яндекс.Картах
              </a>
              <a className="btn btn-ghost btn-small" href={googleHref} target="_blank" rel="noopener noreferrer">
                Маршрут до КПП в Google Картах
              </a>
            </div>
            <div className="map-wrap">
              <iframe
                title="Карта проезда"
                src={mapSrc}
                width="100%"
                height="100%"
                style={{ border: 0 }}
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
              />
            </div>
          </div>
        </div>
      </section>

      <footer className="footer">
        <span>© {new Date().getFullYear()} Пункт технического осмотра, г. Истра</span>
      </footer>

      {/* ---------------- Лист для КПП (виден только при печати) ---------------- */}
      {adminAuthed && printDate && (
        <div className="print-sheet">
          <h1>Въезд на техосмотр {printDate.split("-").reverse().join(".")}</h1>
          <table>
            <thead>
              <tr><th>№</th><th>Марка</th><th>Гос. номер</th><th>Телефон</th><th>Время въезда</th><th>Отметка</th></tr>
            </thead>
            <tbody>
              {gateList.map((b, i) => (
                <tr key={b.id || i}><td>{i + 1}</td><td>{b.brand}</td><td>{b.plate}</td><td>{b.phone || "—"}</td><td>{minutesToTime(b.start)}</td><td><span className="print-box" /></td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* ---------------- Admin modal ---------------- */}
      {adminOpen && (
        <div className="modal-backdrop" onClick={() => setAdminOpen(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <button className="modal-close" onClick={() => setAdminOpen(false)} aria-label="Закрыть">
              <X size={18} />
            </button>
            {!adminAuthed ? (
              <form className="admin-login" onSubmit={tryAdminLogin}>
                <h3>Кабинет мастера</h3>
                <p className="muted small">Введите пароль для доступа к записям.</p>
                <input type="password" value={pwInput} onChange={(e) => setPwInput(e.target.value)} placeholder="Пароль" autoFocus />
                {pwError && <p className="form-error">{pwError}</p>}
                <button type="submit" className="btn btn-primary">Войти</button>
              </form>
            ) : (
              <div className="admin-panel">
                <div className="admin-print">
                  <h4><Printer size={14} strokeWidth={2.4} /> Список для КПП</h4>
                  <div className="print-controls">
                    <input type="date" value={printDate} onChange={(e) => { setPrintDate(e.target.value); setPrintError(""); }} />
                    <button type="button" className="btn btn-primary btn-small" onClick={printGateList}>Распечатать</button>
                  </div>
                  <p className="muted small">Машин на эту дату: {gateList.length}</p>
                  {printError && <p className="form-error">{printError}</p>}
                </div>

                <div className="admin-panel-actions">
                  <button type="button" className="btn btn-ghost btn-small" onClick={logoutAdmin}>Выйти из кабинета</button>
                </div>
                <h3>Записи ({upcomingBookings.length} предстоящих)</h3>
                <div className="admin-list">
                  {upcomingBookings.length === 0 && <p className="muted small">Предстоящих записей нет.</p>}
                  {upcomingBookings.map((b) => (
                    <div className="admin-row" key={b.id}>
                      <div className="admin-row-main">
                        <span className="chip chip-small">{b.code}</span>
                        <div>
                          <div className="admin-row-title">
                            {b.brand} · <span className="mono">{b.plate}</span> {b.manual && <em className="manual-tag">вручную</em>}
                          </div>
                          <div className="muted small mono">
                            {new Date(b.date + "T00:00:00").toLocaleDateString("ru-RU", { weekday: "short", day: "numeric", month: "long" })} · {minutesToTime(b.start)}–{minutesToTime(b.start + b.duration)} · {b.price.toLocaleString("ru-RU")} ₽
                          </div>
                          {b.phone && <div className="muted small">{b.phone}</div>}
                        </div>
                      </div>
                      <button
                        className="icon-btn"
                        onClick={() => window.confirm(`Удалить запись ${b.brand} ${b.plate}?`) && deleteBooking(b.id)}
                      >
                        <Trash2 size={20} /> Удалить
                      </button>
                    </div>
                  ))}
                </div>

                <div className="admin-manual">
                  <h4><Plus size={14} strokeWidth={2.4} /> Добавить запись вручную</h4>
                  <form className="manual-form" onSubmit={addManualBooking}>
                    <select value={manualForm.code} onChange={(e) => setManualForm({ ...manualForm, code: e.target.value })}>
                      {CATEGORIES.map((c) => <option key={c.code} value={c.code}>{c.code} — {c.title}</option>)}
                    </select>
                    <input type="date" value={manualForm.date} onChange={(e) => setManualForm({ ...manualForm, date: e.target.value })} />
                    <input type="time" value={manualForm.time} onChange={(e) => setManualForm({ ...manualForm, time: e.target.value })} />
                    <select value={manualForm.brand} onChange={(e) => setManualForm({ ...manualForm, brand: e.target.value })}>
                      <option value="" disabled>Марка авто</option>
                      {CAR_BRANDS.map((b) => <option key={b} value={b}>{b}</option>)}
                    </select>
                    {manualForm.brand === "Другое" && (
                      <input
                        placeholder="Марка (другое)"
                        value={manualForm.brandOther}
                        onChange={(e) => setManualForm({ ...manualForm, brandOther: e.target.value })}
                      />
                    )}
                    <input placeholder="Гос. номер" value={manualForm.plate} onChange={(e) => setManualForm({ ...manualForm, plate: e.target.value.toUpperCase() })} />
                    <input placeholder="Телефон" value={manualForm.phone} onChange={(e) => setManualForm({ ...manualForm, phone: e.target.value })} />
                    {manualError && <p className="form-error">{manualError}</p>}
                    <button type="submit" className="btn btn-primary btn-small">Добавить</button>
                  </form>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------
   Confirmation "diagnostic card"
--------------------------------------------------------------- */

function ConfirmedCard({ booking, onReset }) {
  const d = new Date(booking.date + "T00:00:00");
  return (
    <div className="confirm-wrap">
      <div className="confirm-card">
        <div className="confirm-top">
          <span>ДИАГНОСТИЧЕСКАЯ КАРТА · ЗАПИСЬ</span>
          <ShieldCheck size={20} strokeWidth={2} />
        </div>
        <div className="confirm-code">{booking.code}</div>
        <div className="confirm-row"><span>Марка авто</span><span>{booking.brand}</span></div>
        <div className="confirm-row"><span>Гос. номер</span><span className="mono">{booking.plate}</span></div>
        <div className="confirm-row"><span>Телефон</span><span>{booking.phone}</span></div>
        <div className="confirm-row"><span>Дата</span><span>{formatDateRu(d)}</span></div>
        <div className="confirm-row"><span>Время</span><span className="mono">{minutesToTime(booking.start)}–{minutesToTime(booking.start + booking.duration)}</span></div>
        <div className="confirm-row"><span>Стоимость осмотра</span><span className="mono">{booking.price.toLocaleString("ru-RU")} ₽</span></div>
        <div className="confirm-row"><span>Госпошлина ЕАИСТО</span><strong className="mono">500 ₽ · на месте</strong></div>
        <div className="confirm-stamp"><Check size={16} strokeWidth={3} /> ЗАПИСЬ ПОДТВЕРЖДЕНА</div>
      </div>
      <p className="muted small confirm-hint">
        Пожалуйста, приезжайте на 5–10 минут раньше. При себе иметь документы на транспортное средство.
      </p>
      <button className="btn btn-ghost" onClick={onReset}>Записать ещё один автомобиль</button>
    </div>
  );
}
