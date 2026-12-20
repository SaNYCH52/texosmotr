import { NextResponse } from "next/server";
import {
  clearFailedLogins, createAdminSession, getLoginAttempts,
  hasValidOrigin, recordFailedLogin,
} from "../../../../lib/security";

export const runtime = "nodejs";

export async function POST(request) {
  if (!hasValidOrigin(request)) return NextResponse.json({ error: "Недопустимый источник запроса." }, { status: 403 });
  if (!process.env.ADMIN_PASSWORD || !process.env.ADMIN_SESSION_SECRET || process.env.ADMIN_SESSION_SECRET.length < 32) {
    return NextResponse.json({ error: "Авторизация не настроена. Проверьте переменные окружения." }, { status: 503 });
  }
  const state = await getLoginAttempts(request);
  if (state.locked) return NextResponse.json({
    ok: false, locked: true, attemptsRemaining: 0, retryAfter: state.retryAfter,
    error: `Слишком много попыток. Повторите через ${Math.ceil(state.retryAfter / 60)} мин.`,
  }, { status: 429, headers: { "Retry-After": String(state.retryAfter), "Cache-Control": "no-store" } });

  let body;
  try {
    if (Number(request.headers.get("content-length") || 0) > 2048) return NextResponse.json({ error: "Слишком большой запрос." }, { status: 413 });
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Некорректный запрос." }, { status: 400 });
  }
  const password = typeof body?.password === "string" ? body.password : "";
  if (password.length > 256) return NextResponse.json({ error: "Некорректный пароль." }, { status: 400 });

  if (password !== process.env.ADMIN_PASSWORD) {
    const failed = await recordFailedLogin(request);
    return NextResponse.json({
      ok: false, locked: failed.locked, attemptsRemaining: failed.attemptsRemaining,
      retryAfter: failed.retryAfter,
      error: failed.locked ? `Попытки закончились. Вход заблокирован на ${Math.ceil(failed.retryAfter / 60)} мин.`
        : `Неверный пароль. Осталось попыток: ${failed.attemptsRemaining} из 10.`,
    }, { status: failed.locked ? 429 : 401, headers: { "Cache-Control": "no-store", ...(failed.locked ? { "Retry-After": String(failed.retryAfter) } : {}) } });
  }

  await clearFailedLogins(request);
  const session = createAdminSession();
  const response = NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  response.cookies.set("admin_session", session.token, {
    httpOnly: true, secure: process.env.NODE_ENV === "production",
    sameSite: "strict", path: "/", maxAge: session.maxAge,
  });
  return response;
}
