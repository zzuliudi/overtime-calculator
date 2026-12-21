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
  return {
    minutes:  Math.max(0, ot),
    status:   ot > 0 ? 'ot' : 'none',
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
    return {
      minutes: Math.max(0, diff1830) + earlyMin,
      status:  (diff1830 > 0 || earlyMin > 0) ? 'ot' : 'none',
      lateMinutes,
    };
  }

  // 有弹：只需补足 08:30→09:30 这 1 小时（补时上限 60 分钟）
  // 超过 09:30 的迟到部分不补工时，按迟到扣工资处理
  const flex      = Math.min(S - STD_START, LATE_START - STD_START);   // > 0，最多 60
  const diff1800  = E - STD_END;         // 下班 − 18:00

  // 迟到时长：09:30 内属于弹性范围，超过 09:30 的部分才算迟到
  const lateMinutes = Math.max(0, S - LATE_START);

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
  const ot = diff1830 - flex;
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
