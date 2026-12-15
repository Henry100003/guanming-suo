import { NextRequest, NextResponse } from "next/server";
import { inboxDb, isEmail, clip, rateLimited } from "@/lib/inbox";

const PRODUCTS = ["love", "chart", "liunian", "dayun", "career", "match", "monthly", "bundle"];

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (rateLimited(ip)) return NextResponse.json({ error: "too_many" }, { status: 429 });
  const body = await req.json().catch(() => null);
  if (!body || !isEmail(body.email)) return NextResponse.json({ error: "bad_email" }, { status: 400 });
  const product = PRODUCTS.includes(body.product) ? body.product : "love";
  const b = body.birth || {};
  const db = inboxDb();
  if (!db) return NextResponse.json({ error: "not_configured" }, { status: 503 });
  const { error } = await db.from("waitlist").insert({
    email: body.email.trim().toLowerCase(),
    product,
    name: clip(body.name, 20),
    birth_date: clip(b.date, 10) || null,
    birth_time: clip(b.time, 5) || null,
    calendar: clip(b.cal, 4) || null,
    birth_place: clip(b.place, 40) || null,
    gender: clip(b.gender, 4) || null,
  });
  if (error) return NextResponse.json({ error: "db" }, { status: 500 });
  return NextResponse.json({ ok: true });
}
