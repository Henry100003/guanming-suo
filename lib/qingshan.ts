// 青山網站（public/qingshan）用的排盤資料：把 computeChart 的結果整理成前台需要的形狀，
// 並用規則推算流年逐月、大運的順逆指數。所有干支都由排盤算出，不由文案寫死。
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { Lunar, Solar } = require("lunar-javascript");
import { computeChart, shiShenOf, SHISHEN_GROUP, type Chart, type Element } from "./bazi";
import { DAY_MASTER_TEXT } from "./features";
import { loveProfile } from "./love";
import { findPlaceByName } from "./solarTime";

const GAN_EL: Record<string, Element> = { 甲: "木", 乙: "木", 丙: "火", 丁: "火", 戊: "土", 己: "土", 庚: "金", 辛: "金", 壬: "水", 癸: "水" };
const ZHI_EL: Record<string, Element> = { 子: "水", 丑: "土", 寅: "木", 卯: "木", 辰: "土", 巳: "火", 午: "火", 未: "土", 申: "金", 酉: "金", 戌: "土", 亥: "水" };
const ZHI_MAIN: Record<string, string> = { 子: "癸", 丑: "己", 寅: "甲", 卯: "乙", 辰: "戊", 巳: "丙", 午: "丁", 未: "己", 申: "庚", 酉: "辛", 戌: "戊", 亥: "壬" };
const PEACH: Record<string, string> = { 申: "酉", 子: "酉", 辰: "酉", 寅: "卯", 午: "卯", 戌: "卯", 巳: "午", 酉: "午", 丑: "午", 亥: "子", 卯: "子", 未: "子" };
const CLASH: Record<string, string> = { 子: "午", 午: "子", 丑: "未", 未: "丑", 寅: "申", 申: "寅", 卯: "酉", 酉: "卯", 辰: "戌", 戌: "辰", 巳: "亥", 亥: "巳" };

export interface QsInput { date: string; time?: string; cal?: string; leap?: boolean; place?: string; gender?: string; name?: string }

const clamp = (n: number) => Math.max(1, Math.min(5, Math.round(n)));

/** 干支對命主的喜忌分數：喜用 +1、忌 −1（天干、地支各算一次） */
function fav(c: Chart, gz: string): number {
  let s = 0;
  for (const e of [GAN_EL[gz[0]], ZHI_EL[gz[1]]]) {
    if (c.favorable.includes(e)) s += 1;
    if (c.unfavorable.includes(e)) s -= 1;
  }
  return s;
}

function rate(c: Chart, gz: string) {
  const dm = c.dayMaster.gan;
  const groups = [SHISHEN_GROUP[shiShenOf(dm, gz[0])], SHISHEN_GROUP[shiShenOf(dm, ZHI_MAIN[gz[1]])]];
  const spouse = c.input.gender === "female" ? "官殺" : "財星";
  const day = c.pillars[2].zhi, yr = c.pillars[0].zhi;
  const f = fav(c, gz) * 0.5;
  const love = 3 + f + (groups.includes(spouse) ? 1 : 0) + (gz[1] === PEACH[day] || gz[1] === PEACH[yr] ? 1 : 0) - (CLASH[day] === gz[1] ? 1 : 0);
  const career = 3 + f + (groups.includes("官殺") ? 1 : 0) + (groups.includes("印星") ? 0.5 : 0) - (groups.includes("食傷") && groups.includes("官殺") ? 0.5 : 0);
  const money = 3 + f + (groups.includes("財星") ? 1 : 0) - (groups.includes("比劫") ? 1 : 0) + (groups.includes("食傷") ? 0.5 : 0);
  return { love: clamp(love), career: clamp(career), money: clamp(money) };
}

export function qingshanChart(body: QsInput, now = new Date()) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(body.date ?? ""));
  if (!m) return { error: "出生日期格式不正確" };
  let [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  let lunarInput: string | null = null;
  if (body.cal === "農曆") {
    try {
      const lu = Lunar.fromYmd(year, body.leap ? -month : month, day);
      const so = lu.getSolar();
      lunarInput = `農曆 ${year} 年 ${body.leap ? "閏" : ""}${month} 月 ${day} 日`;
      [year, month, day] = [so.getYear(), so.getMonth(), so.getDay()];
    } catch {
      return { error: body.leap ? "這一年沒有這個閏月，請再確認" : "農曆日期不正確（例如小月沒有三十日）" };
    }
  }
  const tm = /^(\d{1,2}):(\d{2})$/.exec(String(body.time ?? ""));
  const place = findPlaceByName(body.place);
  const gender = body.gender === "男生" || body.gender === "male" ? "male" : "female";
  if (year < 1901 || year > 2099) return { error: "出生年份需介於 1901–2099" };
  const c = computeChart(
    { name: String(body.name ?? "").slice(0, 20) || "你", gender, year, month, day, hour: tm ? Number(tm[1]) : null, minute: tm ? Number(tm[2]) : 0, place: place?.id },
    now,
  );
  const notes = [...c.notes];
  if (tm && !place) notes.push("出生地不在校正清單內，出生時間以台灣時間（UTC+8）計算、未校正真太陽時；若在海外出生，請先換算成台灣時間再輸入");

  const dm = c.dayMaster.gan;
  const love = loveProfile(c, now);
  const lnYear = now.getMonth() >= 9 ? now.getFullYear() + 1 : now.getFullYear(); // 10 月起看明年
  const lnGz: string = Solar.fromYmd(lnYear, 6, 1).getLunar().getEightChar().getYear();
  const months = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 1].map((mm) => {
    const y = mm === 1 ? lnYear + 1 : lnYear;
    const gz: string = Solar.fromYmd(y, mm, 15).getLunar().getEightChar().getMonth();
    return { label: `${mm}月`, gz, ...rate(c, gz) };
  });
  const thisYear = now.getFullYear();

  return {
    input: { solarDate: `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`, lunarInput, place: place?.label ?? null, gender, hourKnown: c.hourKnown },
    lunarText: c.lunarText,
    pillars: c.pillars.map((p) => ({
      label: p.label, gan: p.gan, zhi: p.zhi, god: p.ganShiShen, nayin: p.naYin, diShi: p.diShi,
      hidden: p.hideGan.map((h) => h.gan), hgod: p.hideGan.map((h) => h.shiShen),
    })),
    dayMaster: { ...c.dayMaster, ...DAY_MASTER_TEXT[dm] },
    strength: c.strength,
    elements: c.elementScores,
    favorable: c.favorable,
    unfavorable: c.unfavorable,
    shiShenCounts: c.shiShenCounts,
    yunStart: c.yunStart,
    daYun: c.daYun.map((d) => ({ ...d, cur: thisYear >= d.startYear && thisYear <= d.endYear, rating: clamp(3 + fav(c, d.ganZhi)) })),
    liunian: { year: lnYear, gz: lnGz, ganShiShen: shiShenOf(dm, lnGz[0]), zhiShiShen: shiShenOf(dm, ZHI_MAIN[lnGz[1]]), months },
    love: { ...love, years: love.years.slice(0, 10) },
    solarTime: c.solarTime ?? null,
    notes,
  };
}
