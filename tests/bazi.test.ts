import { computeChart } from "../lib/bazi";
// 已知命例比對（依節氣換月）
const cases: [number, number, number, number, string][] = [
  [1990, 5, 15, 14, "庚午 辛巳 庚辰 癸未"],
  [2000, 2, 4, 21, "庚辰 戊寅 壬辰 辛亥"], // 立春 20:40 之後 → 庚辰年
  [2000, 2, 4, 19, "己卯 丁丑 壬辰 庚戌"], // 立春前仍屬己卯年
  [1984, 2, 2, 12, "癸亥 乙丑 丙寅 甲午"],
];
// 節氣交接前後 3 分鐘（交接時刻另以天文曆 PyEphem 與壽星曆 sxtwl 獨立驗證）
const boundary: [number, number, number, number, number, string][] = [
  [1990, 9, 8, 5, 34, "庚午 甲申 丙子 辛卯"],
  [1990, 9, 8, 5, 40, "庚午 乙酉 丙子 辛卯"],
  [1972, 5, 5, 17, 58, "壬子 甲辰 丙申 丁酉"],
  [1972, 5, 5, 18, 4, "壬子 乙巳 丙申 丁酉"],
  [2013, 3, 5, 18, 11, "癸巳 甲寅 庚午 乙酉"],
  [2013, 3, 5, 18, 17, "癸巳 乙卯 庚午 乙酉"],
  [2030, 12, 7, 10, 4, "庚戌 丁亥 丙子 癸巳"],
  [2030, 12, 7, 10, 10, "庚戌 戊子 丙子 癸巳"],
  [1961, 4, 5, 8, 39, "辛丑 辛卯 戊辰 丙辰"],
  [1961, 4, 5, 8, 45, "辛丑 壬辰 戊辰 丙辰"],
  [1952, 4, 5, 4, 12, "壬辰 癸卯 辛巳 庚寅"],
  [1952, 4, 5, 4, 18, "壬辰 甲辰 辛巳 庚寅"],

];
let fail = 0;
for (const [y, m, d, h, mi, exp] of boundary) {
  const got = computeChart({ name: "t", gender: "male", year: y, month: m, day: d, hour: h, minute: mi }).pillars.map((p) => p.gan + p.zhi).join(" ");
  if (got !== exp) fail++;
  console.log(got === exp ? "OK  " : "FAIL", `節氣邊界 ${y}/${m}/${d} ${h}:${mi}`, got);
}
// 出生地校正：年月柱看標準時間、日時柱看真太陽時
const placeCases: [string, any, string][] = [
  ["1950/7/1 00:30 台北（夏令時間）", { year: 1950, month: 7, day: 1, hour: 0, minute: 30, place: "taipei" }, "庚寅 壬午 丁酉 庚子"],
  ["1944/3/1 10:00 台北（日本時間 UTC+9）", { year: 1944, month: 3, day: 1, hour: 10, minute: 0, place: "taipei" }, "甲申 丙寅 甲子 戊辰"],
  ["1970/6/1 12:00 新加坡（UTC+7:30）", { year: 1970, month: 6, day: 1, hour: 12, minute: 0, place: "singapore" }, "庚戌 辛巳 壬子 丙午"],
  ["1992/6/15 08:30 台北", { year: 1992, month: 6, day: 15, hour: 8, minute: 30, place: "taipei" }, "壬申 丙午 壬戌 甲辰"],
];
for (const [lbl, inp, exp] of placeCases) {
  const got = computeChart({ name: "t", gender: "female", ...inp }).pillars.map((p) => p.gan + p.zhi).join(" ");
  if (got !== exp) fail++;
  console.log(got === exp ? "OK  " : "FAIL", lbl, got);
}
const lc = computeChart({ name: "t", gender: "male", year: 2024, month: 3, day: 5, hour: null, minute: 0 });
console.log(lc.notes.length ? "OK  " : "FAIL", "節氣當天時辰不詳會提醒", lc.notes[0]);
if (!lc.notes.length) fail++;
for (const [y, m, d, h, exp] of cases) {
  const c = computeChart({ name: "t", gender: "male", year: y, month: m, day: d, hour: h, minute: 0 });
  const got = c.pillars.map((p) => p.gan + p.zhi).join(" ");
  const ok = got === exp;
  if (!ok) fail++;
  console.log(ok ? "OK  " : "FAIL", `${y}/${m}/${d} ${h}h`, got, ok ? "" : `(expected ${exp})`);
}
const c = computeChart({ name: "t", gender: "female", year: 1990, month: 5, day: 15, hour: null, minute: 0 });
console.log("3 pillars:", c.pillars.length === 3 ? "OK" : "FAIL", c.strength, c.favorable, c.daYun.slice(0, 3).map((d) => d.ganZhi + d.startAge));
if (fail) process.exit(1);
