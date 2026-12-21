// 计算口径转换：
//   minute  → 按分钟精确累计（原有规则）
//   company → 公司口径（以 12-01~12-17 的 19.55h 为基准反推）：
//             ① 弹性已补足的弹性日：晚间加班从 18:30 起算，按 0.5 小时向下取整
//             ② 弹性未补足的天数：按实际未补分钟从当月加班中扣减（deductMinutes）
//             ③ 纯早到（当天无晚间加班）按实际分钟计入；有晚间加班时早到并入当天再取整
//             ④ 迟到按实际分钟从当天加班中扣减
function applyCalcMode(minutes) {
  if (minutes <= 0) return 0;
  if (calcMode === 'company') return Math.floor(minutes / 30) * 30;
  return minutes;
}

// 公司口径下需从当月总加班中额外扣减的分钟（弹性未补足）
function companyDeficitMinutes(result) {
  if (calcMode !== 'company') return 0;
  return (result && result.status === 'deduct') ? (result.deductMinutes || 0) : 0;
}

// 周末加班计算（不区分迟到早退，扣除午休和晚餐时段）
function calcWeekendOvertime(startTime, endTime) {
  const S = timeToMin(startTime);
  const E = timeToMin(endTime);
  if (E <= S) return { minutes: 0, status: 'none', isWeekend: true };

  const total = E - S;

  // 午休 12:00~13:30 = 720~810 分钟
  const lunchOverlap  = rangeOverlap(S, E, 720, 810);
  // 晚餐 18:00~18:30 = 1080~1110 分钟
  const dinnerOverlap = rangeOverlap(S, E, 1080, 1110);

  const ot = total - lunchOverlap - dinnerOverlap;
  const minutes = applyCalcMode(Math.max(0, ot));
  return {
    minutes,
    status:   minutes > 0 ? 'ot' : 'none',
    isWeekend: true,
    lateMinutes: 0,
  };
}

// ─────────────────────────────────────
// 核心算法
// ─────────────────────────────────────
function calcOvertime(dateStr, startTime, endTime, useFlex) {
  // 休息日（周末或法定假日）使用独立的计算规则
  if (isOvertimeWeekend(dateStr)) {
    return calcWeekendOvertime(startTime, endTime);
  }

  const S = timeToMin(startTime);
  const E = timeToMin(endTime);
  const diff1830  = E - OT_START;        // 下班 − 18:30

  // 上午有效工时：08:30 前打卡的早到分钟，无条件计入（08:30 − 上班时间）
  const earlyMin = Math.max(0, STD_START - S);

  // 是否"弹"：由到岗时间决定，08:30（含）之前一律不算弹，无论是否勾选
  const isFlexDay = useFlex && S > STD_START;

  if (!isFlexDay) {
    // 无弹：迟到从 08:30 起算（迟到扣工资，不再补工时）；18:30 后照常算加班
    const lateMinutes = Math.max(0, S - STD_START);
    const evening = Math.max(0, diff1830);
    let minutes;
    if (calcMode === 'company') {
      // 公司口径：有晚间加班时，早到并入当天一起按 0.5 小时向下取整，再扣迟到分钟；
      // 纯早到（没有晚间加班）按实际分钟保留
      minutes = evening > 0
        ? Math.max(0, applyCalcMode(evening + earlyMin) - lateMinutes)
        : earlyMin;
    } else {
      minutes = evening + earlyMin;
    }
    return {
      minutes,
      status:  minutes > 0 ? 'ot' : 'none',
      lateMinutes,
    };
  }

  // 有弹：只需补足 08:30→09:30 这 1 小时（补时上限 60 分钟）
  // 超过 09:30 的迟到部分不补工时，按迟到扣工资处理
  const flex      = Math.min(S - STD_START, LATE_START - STD_START);   // > 0，最多 60
  const diff1800  = E - STD_END;         // 下班 − 18:00

  // 迟到时长：09:30 内属于弹性范围，超过 09:30 的部分才算迟到
  const lateMinutes = Math.max(0, S - LATE_START);

  if (calcMode === 'company') {
    // 公司口径：弹性未补足的记录保留需扣减分钟（计入当月总扣减）；
    // 弹性已补足的记录不按天扣弹性，晚间加班按 0.5 小时向下取整，再扣迟到分钟
    if (diff1800 < flex) {
      return { minutes: 0, status: 'deduct', lateMinutes, deductMinutes: flex - diff1800 };
    }
    const minutes = Math.max(0, applyCalcMode(Math.max(0, diff1830)) - lateMinutes);
    return { minutes, status: minutes > 0 ? 'ot' : 'none', lateMinutes };
  }

  if (diff1800 < flex) {
    // 下班至18:00的时长不足抵扣弹性迟到，需扣减差额（应到 18:00+flex 与实际下班的差距）
    return { minutes: 0, status: 'deduct', lateMinutes, deductMinutes: flex - diff1800 };
  }

  if (diff1800 === flex) {
    return { minutes: 0, status: 'none', lateMinutes };
  }

  if (diff1830 <= flex) {
    return { minutes: 0, status: 'none', lateMinutes };
  }

  // diff1830 > flex
  const ot = applyCalcMode(diff1830 - flex);
  return { minutes: Math.max(0, ot), status: ot > 0 ? 'ot' : 'none', lateMinutes };
}

// ─────────────────────────────────────
// 弹性次数（自动判定，不依赖勾选框）
// ─────────────────────────────────────
// 规则：08:30（含）之前到岗一律不算弹；08:30 之后到岗按时间先后占用额度（最多 8 次），
//       额度用完的记录视为"无弹"，按迟到处理。
let flexCache = new Map();   // 记录对象 → 是否为弹

function computeFlexFlags() {
  flexCache = new Map();
  const list = records
    .filter(r => !r.plan)
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start));

  let used = 0;
  list.forEach(r => {
    const eligible = !isOvertimeWeekend(r.date) && timeToMin(r.start) > STD_START;
    const isFlex   = eligible && used < MAX_FLEX;
    if (isFlex) used++;
    flexCache.set(r, isFlex);
  });
}

function isFlexRecord(r) {
  if (r.plan) return false;
  if (!flexCache.has(r)) computeFlexFlags();
  return flexCache.get(r) === true;
}

function usedFlexCount() {
  computeFlexFlags();
  let n = 0;
  flexCache.forEach(v => { if (v) n++; });
  return n;
}

function remainingFlexCount() {
  return Math.max(0, MAX_FLEX - usedFlexCount());
}
