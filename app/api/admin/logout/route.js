import { NextResponse } from "next/server";
import { hasValidOrigin, isAdminRequest } from "../../../../lib/security";

export async function POST(request) {
  if (!hasValidOrigin(request)) return NextResponse.json({ error: "Недопустимый источник запроса." }, { status: 403 });
  if (!isAdminRequest(request)) return NextResponse.json({ error: "Требуется авторизация." }, { status: 401 });
  const response = NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  response.cookies.set("admin_session", "", {
    httpOnly: true, secure: process.env.NODE_ENV === "production",
    sameSite: "strict", path: "/", maxAge: 0,
  });
  return response;
}
