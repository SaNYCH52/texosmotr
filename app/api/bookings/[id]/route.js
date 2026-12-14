import { NextResponse } from "next/server";
import { getBookings, setBookings } from "../../../../lib/kv";

export async function DELETE(request, { params }) {
  const password = request.headers.get("x-admin-password");
  if (!process.env.ADMIN_PASSWORD || password !== process.env.ADMIN_PASSWORD) {
    return NextResponse.json({ error: "Неверный пароль." }, { status: 401 });
  }

  const { id } = await params;
  const bookings = await getBookings();
  const next = bookings.filter((b) => b.id !== id);
  await setBookings(next);

  return NextResponse.json({ ok: true });
}
