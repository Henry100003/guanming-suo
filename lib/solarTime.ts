// 出生時間校正：
// 1) 標準時間（UTC+8）：鐘錶時間扣掉當時的時區差（日光節約時間、1945/9/21 前台灣的日本時間、
//    1981 年前新馬的 UTC+7:30 等），用來對照節氣 → 年柱、月柱、大運起運。
// 2) 真太陽時 = 實際時刻（UTC）+ 出生地經度 × 4 分鐘 + 均時差，用來排日柱、時柱。
// 當時的時區差以執行環境內建的國際時區資料庫（IANA tzdata）判斷，台灣部分與中央氣象署公告一致。

export interface BirthPlace {
  id: string;
  label: string;
  longitude: number | null; // null = 不校正
  /** 標準時區的中央經線（UTC+8 為 120°E） */
  meridian: number;
  /** 是否套用台灣歷年日光節約時間（保留相容；實際校正改用 tz） */
  taiwanDst: boolean;
  /** IANA 時區，用來查當時的 UTC 偏移（含日光節約時間與歷史時區） */
  tz?: string;
}

export const BIRTH_PLACES: BirthPlace[] = [
  ["taipei", "台北市", 121.56], ["newtaipei", "新北市", 121.47], ["keelung", "基隆市", 121.74],
  ["taoyuan", "桃園市", 121.30], ["hsinchu", "新竹縣市", 120.97], ["miaoli", "苗栗縣", 120.82],
  ["taichung", "台中市", 120.68], ["changhua", "彰化縣", 120.54], ["nantou", "南投縣", 120.69],
  ["yunlin", "雲林縣", 120.54], ["chiayi", "嘉義縣市", 120.45], ["tainan", "台南市", 120.21],
  ["kaohsiung", "高雄市", 120.31], ["pingtung", "屏東縣", 120.49], ["yilan", "宜蘭縣", 121.75],
  ["hualien", "花蓮縣", 121.60], ["taitung", "台東縣", 121.14], ["penghu", "澎湖縣", 119.57],
  ["kinmen", "金門縣", 118.32], ["matsu", "連江縣（馬祖）", 119.95],
].map(([id, label, longitude]): BirthPlace => ({ id: id as string, label: label as string, longitude: longitude as number, meridian: 120, taiwanDst: true, tz: "Asia/Taipei" }))
  .concat([
    { id: "hongkong", label: "香港", longitude: 114.17, meridian: 120, taiwanDst: false, tz: "Asia/Hong_Kong" },
    { id: "macau", label: "澳門", longitude: 113.54, meridian: 120, taiwanDst: false, tz: "Asia/Macau" },
    { id: "kualalumpur", label: "馬來西亞 吉隆坡", longitude: 101.69, meridian: 120, taiwanDst: false, tz: "Asia/Kuala_Lumpur" },
    { id: "singapore", label: "新加坡", longitude: 103.82, meridian: 120, taiwanDst: false, tz: "Asia/Singapore" },
    { id: "other", label: "其他地區（不校正）", longitude: null, meridian: 120, taiwanDst: false },
  ]);

export function findPlace(id: string | undefined | null): BirthPlace | null {
  return BIRTH_PLACES.find((p) => p.id === id) ?? null;
}

/** 依名稱找出生地（接受「台灣 台中市」「臺中」「台中市」等寫法） */
export function findPlaceByName(name: string | undefined | null): BirthPlace | null {
  const q = String(name ?? "").replace(/臺/g, "台").replace(/^台灣\s*/, "").replace(/\s+/g, " ").trim();
  if (!q) return null;
  return BIRTH_PLACES.find((p) => p.id !== "other" && (p.label === q || p.label.startsWith(q) || q.startsWith(p.label.replace(/縣市|市|縣|（.*）/g, "")))) ?? null;
}

/** 某地鐘錶時間當下的 UTC 偏移（分鐘），依 IANA 時區資料庫 */
export function utcOffsetMinutes(tz: string, t: { year: number; month: number; day: number; hour: number; minute: number }): number {
  const want = Date.UTC(t.year, t.month - 1, t.day, t.hour, t.minute);
  const fmt = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" });
  let u = want - 480 * 60_000;
  for (let k = 0; k < 3; k++) {
    const p = Object.fromEntries(fmt.formatToParts(new Date(u)).map((x) => [x.type, x.value]));
    const local = Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour), Number(p.minute));
    u = want - (local - u);
  }
  return Math.round((want - u) / 60_000);
}

type Wall = { year: number; month: number; day: number; hour: number; minute: number };
const shift = (t: Wall, minutes: number): Wall => {
  const d = new Date(Date.UTC(t.year, t.month - 1, t.day, t.hour, t.minute) + Math.round(minutes) * 60_000);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(), hour: d.getUTCHours(), minute: d.getUTCMinutes() };
};

/** 鐘錶時間 → 標準時間（UTC+8 掛鐘時間），用來對照節氣。不知道出生地時原樣傳回。 */
export function toStandardTime(t: Wall, place: BirthPlace | null): Wall & { offsetMinutes: number } {
  if (!place?.tz) return { ...t, offsetMinutes: 0 };
  const off = utcOffsetMinutes(place.tz, t) - 480;
  return { ...shift(t, -off), offsetMinutes: off };
}

// 台灣歷年夏令時間／日光節約時間（起日 00:00 至迄日 00:00，鐘錶撥快 1 小時）
// 資料來源：Wikipedia「Time in Taiwan」，與中央氣象署公告一致；1945 年及更早不處理。
const TW_DST: [number, string, string][] = [
  [1946, "05-15", "10-01"], [1947, "04-15", "11-01"],
  [1948, "05-01", "10-01"], [1949, "05-01", "10-01"], [1950, "05-01", "10-01"], [1951, "05-01", "10-01"],
  [1952, "03-01", "11-01"], [1953, "04-01", "11-01"], [1954, "04-01", "11-01"],
  [1955, "04-01", "10-01"], [1956, "04-01", "10-01"], [1957, "04-01", "10-01"], [1958, "04-01", "10-01"], [1959, "04-01", "10-01"],
  [1960, "06-01", "10-01"], [1961, "06-01", "10-01"],
  [1974, "04-01", "10-01"], [1975, "04-01", "10-01"],
  [1979, "07-01", "10-01"],
];

export function isTaiwanDst(year: number, month: number, day: number): boolean {
  const md = `${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  return TW_DST.some(([y, s, e]) => y === year && md >= s && md < e);
}

/** 均時差（分鐘），常用近似式，誤差約 ±30 秒 */
export function equationOfTime(year: number, month: number, day: number): number {
  const n = Math.round((Date.UTC(year, month - 1, day) - Date.UTC(year, 0, 0)) / 86_400_000);
  const b = (2 * Math.PI * (n - 81)) / 365;
  return 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b);
}

export interface SolarTimeResult {
  year: number; month: number; day: number; hour: number; minute: number;
  placeLabel: string;
  dstMinutes: number; // 當時時區比 UTC+8 多出的分鐘數（日光節約時間、日本時間等；新馬早年為負值）
  longitudeMinutes: number;
  eotMinutes: number;
  totalMinutes: number;
}

export function toTrueSolarTime(
  t: { year: number; month: number; day: number; hour: number; minute: number },
  place: BirthPlace,
): SolarTimeResult | null {
  if (place.longitude === null) return null;
  const dstMinutes = place.tz ? utcOffsetMinutes(place.tz, t) - 480 : place.taiwanDst && isTaiwanDst(t.year, t.month, t.day) ? 60 : 0;
  const longitudeMinutes = (place.longitude - place.meridian) * 4;
  const eotMinutes = equationOfTime(t.year, t.month, t.day);
  const totalMinutes = -dstMinutes + longitudeMinutes + eotMinutes;
  const d = new Date(Date.UTC(t.year, t.month - 1, t.day, t.hour, t.minute) + Math.round(totalMinutes) * 60_000);
  return {
    year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(), hour: d.getUTCHours(), minute: d.getUTCMinutes(),
    placeLabel: place.label,
    dstMinutes,
    longitudeMinutes: Math.round(longitudeMinutes * 10) / 10,
    eotMinutes: Math.round(eotMinutes * 10) / 10,
    totalMinutes: Math.round(totalMinutes * 10) / 10,
  };
}
