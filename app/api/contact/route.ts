import { NextRequest, NextResponse } from "next/server";
import { inboxDb, isEmail, clip, rateLimited } from "@/lib/inbox";

const CATS = ["退款申請", "報告沒收到或打不開", "付款問題", "合作洽詢", "其他"];

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (rateLimited(ip)) return NextResponse.json({ error: "too_many" }, { status: 429 });
  const body = await req.json().catch(() => null);
  if (!body || !isEmail(body.email)) return NextResponse.json({ error: "bad_email" }, { status: 400 });
  const text = clip(body.text, 1000);
  if (text.length < 5) return NextResponse.json({ error: "too_short" }, { status: 400 });
  const db = inboxDb();
  if (!db) return NextResponse.json({ error: "not_configured" }, { status: 503 });
  const no = "M" + Date.now().toString(36).toUpperCase().slice(-6);
  const { error } = await db.from("contact_messages").insert({
    no,
    category: CATS.includes(body.cat) ? body.cat : "其他",
    name: clip(body.name, 20),
    email: body.email.trim().toLowerCase(),
    order_no: clip(body.order, 30) || null,
    message: text,
  });
  if (error) return NextResponse.json({ error: "db" }, { status: 500 });
  return NextResponse.json({ ok: true, no });
}
