// ─────────────────────────────────────
// 常量
// ─────────────────────────────────────
const STD_START    =  8 * 60 + 30;   // 08:30 → 510 min
const LATE_START   =  9 * 60 + 30;   // 09:30 → 570 min
const STD_END      = 18 * 60 +  0;   // 18:00 → 1080 min
const OT_START     = 18 * 60 + 30;   // 18:30 → 1110 min
const MAX_FLEX     = 8;

// ─────────────────────────────────────
// 工具函数
// ─────────────────────────────────────
function timeToMin(t) {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
}

function minToHM(m) {
  const sign  = m < 0 ? '-' : '';
  const abs   = Math.abs(m);
  const h     = Math.floor(abs / 60);
  const min   = abs % 60;
  const dec   = Math.round((abs / 60) * 100) / 100;
  return {
    sign, h, min, dec,
    text: `${sign}${h}小时${min}分钟（${sign}${dec.toFixed(2)}h）`
  };
}

function fmtTime(min) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return String(h).padStart(2,'0') + ':' + String(m).padStart(2,'0');
}

function fmtDate(dateStr) {
  // dateStr: "YYYY-MM-DD" → "MM-DD"
  const parts = dateStr.split('-');
  return parts[1] + '-' + parts[2];
}

// 判断是否为周末（周六=6，周日=0）—— 仅用于视觉渲染
function isWeekend(dateStr) {
  const d = new Date(dateStr + 'T00:00:00');
  const dow = d.getDay();
  return dow === 0 || dow === 6;
}

// 计算两个区间的重叠分钟数
function rangeOverlap(a1, a2, b1, b2) {
  return Math.max(0, Math.min(a2, b2) - Math.max(a1, b1));
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

// 本地时区的今天（YYYY-MM-DD），避免 toISOString() 在清晨返回前一天
function todayDateStr() {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}
