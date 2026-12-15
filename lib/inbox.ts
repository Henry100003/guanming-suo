// 上線前名單與客服留言：寫入 Supabase；未設定 Supabase 時回報未設定（不寫本機檔）
import { createClient, SupabaseClient } from "@supabase/supabase-js";

let sb: SupabaseClient | null = null;
export function inboxDb(): SupabaseClient | null {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  if (!sb) sb = createClient(url, key, { auth: { persistSession: false } });
  return sb;
}

export const isEmail = (v: unknown): v is string =>
  typeof v === "string" && v.length <= 120 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

export const clip = (v: unknown, n: number): string => (typeof v === "string" ? v.trim().slice(0, n) : "");

// 同一 IP 短時間內的送出次數限制（單一伺服器實例內有效，擋掉明顯的灌單）
const hits = new Map<string, number[]>();
export function rateLimited(ip: string, max = 5, windowMs = 10 * 60 * 1000): boolean {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < windowMs);
  list.push(now);
  hits.set(ip, list);
  return list.length > max;
}
