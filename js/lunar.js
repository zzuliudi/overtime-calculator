// ─────────────────────────────────────
// 农历（1900–2100，纯算法无外部依赖）
// ─────────────────────────────────────
const LUNAR_INFO = [
  // 每项编码：低4位=闰月，0x10000=闰月30天，其余位=各月是否30天
  0x04bd8,0x04ae0,0x0a570,0x054d5,0x0d260,0x0d950,0x16554,0x056a0,0x09ad0,0x055d2,
  0x04ae0,0x0a5b6,0x0a4d0,0x0d250,0x1d255,0x0b540,0x0d6a0,0x0ada2,0x095b0,0x14977,
  0x04970,0x0a4b0,0x0b4b5,0x06a50,0x06d40,0x1ab54,0x02b60,0x09570,0x052f2,0x04970,
  0x06566,0x0d4a0,0x0ea50,0x06e95,0x05ad0,0x02b60,0x186e3,0x092e0,0x1c8d7,0x0c950,
  0x0d4a0,0x1d8a6,0x0b550,0x056a0,0x1a5b4,0x025d0,0x092d0,0x0d2b2,0x0a950,0x0b557,
  0x06ca0,0x0b550,0x15355,0x04da0,0x0a5b0,0x14573,0x052b0,0x0a9a8,0x0e950,0x06aa0,
  0x0aea6,0x0ab50,0x04b60,0x0aae4,0x0a570,0x05260,0x0f263,0x0d950,0x05b57,0x056a0,
  0x096d0,0x04dd5,0x04ad0,0x0a4d0,0x0d4d4,0x0d250,0x0d558,0x0b540,0x0b6a0,0x195a6,
  0x095b0,0x049b0,0x0a974,0x0a4b0,0x0b27a,0x06a50,0x06d40,0x0af46,0x0ab60,0x09570,
  0x04af5,0x04970,0x064b0,0x074a3,0x0ea50,0x06b58,0x055c0,0x0ab60,0x096d5,0x092e0,
  0x0c960,0x0d954,0x0d4a0,0x0da50,0x07552,0x056a0,0x0abb7,0x025d0,0x092d0,0x0cab5,
  0x0a950,0x0b4a0,0x0baa4,0x0ad50,0x055d9,0x04ba0,0x0a5b0,0x15176,0x052b0,0x0a930,
  0x07954,0x06aa0,0x0ad50,0x05b52,0x04b60,0x0a6e6,0x0a4e0,0x0d260,0x0ea65,0x0d530,
  0x05aa0,0x076a3,0x096d0,0x04afb,0x04ad0,0x0a4d0,0x1d0b6,0x0d250,0x0d520,0x0dd45,
  0x0b5a0,0x056d0,0x055b2,0x049b0,0x0a577,0x0a4b0,0x0aa50,0x1b255,0x06d20,0x0ada0,
  0x14b63,0x09370,0x049f8,0x04970,0x064b0,0x168a6,0x0ea50,0x06b20,0x1a6c4,0x0aae0,
  0x0a2e0,0x0d2e3,0x0c960,0x0d557,0x0d4a0,0x0da50,0x05d55,0x056a0,0x0a6d0,0x055d4,
  0x052d0,0x0a9b8,0x0a950,0x0b4a0,0x0b6a6,0x0ad50,0x055a0,0x0aba4,0x0a5b0,0x052b0,
  0x0b273,0x06930,0x07337,0x06aa0,0x0ad50,0x14b55,0x04b60,0x0a570,0x054e4,0x0d160,
  0x0e968,0x0d520,0x0daa0,0x16aa6,0x056d0,0x04ae0,0x0a9d4,0x0a2d0,0x0d150,0x0f252,
  0x0d520
];

const LUNAR_MONTH_NAMES = ['正','二','三','四','五','六','七','八','九','十','冬','腊'];
const LUNAR_DAY_P1 = ['日','一','二','三','四','五','六','七','八','九','十'];
const LUNAR_DAY_P2 = ['初','十','廿','卅'];

// 农历节日（月-日）
const LUNAR_FESTIVALS = {
  '1-1':  '春节',
  '1-15': '元宵节',
  '2-2':  '龙抬头',
  '5-5':  '端午节',
  '7-7':  '七夕',
  '7-15': '中元节',
  '8-15': '中秋节',
  '9-9':  '重阳节',
  '12-8': '腊八节',
  '12-23':'小年',
  '12-24':'小年',
};

// 二十四节气（索引 n → month*2 / month*2+1）
const SOLAR_TERMS = ['小寒','大寒','立春','雨水','惊蛰','春分','清明','谷雨','立夏','小满','芒种','夏至','小暑','大暑','立秋','处暑','白露','秋分','寒露','霜降','立冬','小雪','大雪','冬至'];
const S_TERM_INFO = [0,21208,42467,63836,85337,107014,128867,150921,173149,195551,218072,240693,263343,285989,308563,331033,353350,375494,397447,419210,440795,462224,483532,504758];

function lLeapMonth(y)  { return LUNAR_INFO[y - 1900] & 0xf; }
function lLeapDays(y)   { return lLeapMonth(y) ? ((LUNAR_INFO[y - 1900] & 0x10000) ? 30 : 29) : 0; }
function lMonthDays(y, m) { return (LUNAR_INFO[y - 1900] & (0x10000 >> m)) ? 30 : 29; }
function lYearDays(y) {
  let sum = 348;
  for (let i = 0x8000; i > 0x8; i >>= 1) sum += (LUNAR_INFO[y - 1900] & i) ? 1 : 0;
  return sum + lLeapDays(y);
}

// 公历 → 农历
function solar2lunar(y, m, d) {
  let offset = Math.floor((Date.UTC(y, m - 1, d) - Date.UTC(1900, 0, 31)) / 86400000);
  let i, temp = 0;
  for (i = 1900; i < 2101 && offset > 0; i++) {
    temp = lYearDays(i);
    offset -= temp;
  }
  if (offset < 0) { offset += temp; i--; }
  const year = i;
  let leap = lLeapMonth(year);
  let isLeap = false;
  for (i = 1; i < 13 && offset > 0; i++) {
    if (leap > 0 && i === leap + 1 && !isLeap) { --i; isLeap = true; temp = lLeapDays(year); }
    else temp = lMonthDays(year, i);
    if (isLeap && i === leap + 1) isLeap = false;
    offset -= temp;
  }
  if (offset === 0 && leap > 0 && i === leap + 1) {
    if (isLeap) isLeap = false;
    else { isLeap = true; --i; }
  }
  if (offset < 0) { offset += temp; --i; }
  return { year, month: i, day: offset + 1, isLeap };
}

// 节气落在某月的哪一天
function sTermDay(y, n) {
  const offDate = new Date((31556925974.7 * (y - 1900) + S_TERM_INFO[n] * 60000) + Date.UTC(1900, 0, 6, 2, 5));
  return offDate.getUTCDate();
}

function getSolarTerm(y, m, d) {
  const n = (m - 1) * 2;
  if (d === sTermDay(y, n))     return SOLAR_TERMS[n];
  if (d === sTermDay(y, n + 1)) return SOLAR_TERMS[n + 1];
  return '';
}

function lunarDayName(day) {
  if (day === 10) return '初十';
  if (day === 20) return '二十';
  if (day === 30) return '三十';
  return LUNAR_DAY_P2[Math.floor(day / 10)] + LUNAR_DAY_P1[day % 10];
}

// 返回 { label: 单元格显示文本, full: 完整农历描述, special: 节日/节气（无则为''） }
function getLunarInfo(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const l = solar2lunar(y, m, d);
  const dayName = lunarDayName(l.day);
  const monthLabel = (l.isLeap ? '闰' : '') + LUNAR_MONTH_NAMES[l.month - 1] + '月';

  let special = LUNAR_FESTIVALS[l.month + '-' + l.day] || '';
  if (!special && l.month === 12 && l.day === lMonthDays(l.year, 12)) special = '除夕';
  if (!special) special = getSolarTerm(y, m, d);

  return {
    label:  special || dayName,
    full:   '农历' + monthLabel + dayName + (special ? '（' + special + '）' : ''),
    special,
  };
}
