import { NextRequest, NextResponse } from "next/server";
import { qingshanChart } from "@/lib/qingshan";

// 青山網站排盤：只計算、不儲存
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ error: "資料格式不正確" }, { status: 400 });
  const r = qingshanChart(body);
  if ("error" in r) return NextResponse.json(r, { status: 400 });
  return NextResponse.json(r, { headers: { "cache-control": "no-store" } });
}
