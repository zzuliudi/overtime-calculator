// ─────────────────────────────────────
// 数据存储
// ─────────────────────────────────────
let records = [];

const STORAGE_KEY = 'ot_calc_records';
const STORAGE_KEY_MANUAL_HOLIDAY = 'ot_calc_manual_holiday';

function loadRecords() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) records = JSON.parse(raw);
  } catch (e) {
    records = [];
  }
}

function saveRecords() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
  } catch (e) {
    // localStorage 不可用时静默忽略，页面仍可正常计算
  }
}

// ─────────────────────────────────────
// 计算方式：分钟计算 / 公司计算（晚间加班0.5小时向下取整 + 未补足弹性/迟到按分钟扣 + 纯早到按分钟）
// ─────────────────────────────────────
const STORAGE_KEY_CALC_MODE = 'ot_calc_mode';
let calcMode = 'minute';   // 'minute' | 'company'

function loadCalcMode() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY_CALC_MODE);
    if (saved === 'minute' || saved === 'company') calcMode = saved;
  } catch (e) {
    calcMode = 'minute';
  }
}

function saveCalcMode() {
  try {
    localStorage.setItem(STORAGE_KEY_CALC_MODE, calcMode);
  } catch (e) {
    // localStorage 不可用时静默忽略
  }
}

// ─────────────────────────────────────
// 当前统计月份（导入 Excel 选择月份后生效）
// ─────────────────────────────────────
let activeMonth = null;   // 'YYYY-MM'；null 时自动取记录中最晚月份

function latestRecordMonth() {
  let latest = null;
  records.forEach(r => {
    const ym = String(r.date || '').slice(0, 7);
    if (/^\d{4}-\d{2}$/.test(ym) && (!latest || ym > latest)) latest = ym;
  });
  return latest;
}

function getActiveMonth() {
  if (activeMonth) return activeMonth;
  const latest = latestRecordMonth();
  if (latest) return latest;
  const now = new Date();
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}`;
}

function setActiveMonth(ym) {
  activeMonth = /^\d{4}-\d{2}$/.test(ym || '') ? ym : null;
}

function monthLabel(ym) {
  const [y, m] = String(ym).split('-').map(Number);
  return `${y}年${m}月`;
}

// ─────────────────────────────────────
// 本月加班目标（月度计划）
// ─────────────────────────────────────
const STORAGE_KEY_MONTH_PLAN = 'ot_calc_month_plan';
let monthPlan = {};   // { 'YYYY-MM': 目标小时数 }

function loadMonthPlan() {
  try { monthPlan = JSON.parse(localStorage.getItem(STORAGE_KEY_MONTH_PLAN)) || {}; }
  catch (e) { monthPlan = {}; }
}
function saveMonthPlan() {
  try {
    localStorage.setItem(STORAGE_KEY_MONTH_PLAN, JSON.stringify(monthPlan));
  } catch (e) { /* 忽略存储失败 */ }
}
