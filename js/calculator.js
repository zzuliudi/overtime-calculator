// 计算口径说明：
//   minute  → 分钟计算（原有规则）：弹性按天抵扣，需补足才计加班
//   company → 公司口径（以 02251 的 19.55h、01891 的 11 月 1-19 日 24.73h / 1-26 日 31.81h 为基准）：
//             每天取 18:30 后的时长 + 08:30 前早到分钟（即“刷卡加班时数”），
//             按实际分钟减去当天使用的弹性分钟和迟到分钟后汇总，不做取整；
//             周末加班按扣除午休/晚餐后的实际分钟计（与分钟口径一致）。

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
  const minutes = Math.max(0, ot);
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
    const rawMinutes = Math.max(0, diff1830) + earlyMin;  // 刷卡加班时数
    if (calcMode === 'company') {
      // 公司口径：刷卡加班分钟 − 迟到分钟（可能为负，抵减当月其他天加班）
      const minutes = rawMinutes - lateMinutes;
      return {
        minutes,
        status:  minutes > 0 ? 'ot' : (minutes < 0 ? 'deduct' : 'none'),
        lateMinutes,
        deductMinutes: minutes < 0 ? -minutes : 0,
      };
    }
    return {
      minutes: rawMinutes,
      status:  rawMinutes > 0 ? 'ot' : 'none',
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
    // 公司口径：刷卡加班分钟 − 弹性分钟 − 迟到分钟（可能为负，抵减当月其他天加班）
    const rawMinutes = Math.max(0, diff1830) + earlyMin;
    const minutes = rawMinutes - flex - lateMinutes;
    return {
      minutes,
      status:  minutes > 0 ? 'ot' : (minutes < 0 ? 'deduct' : 'none'),
      lateMinutes,
      deductMinutes: minutes < 0 ? -minutes : 0,
    };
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
  const ot = Math.max(0, diff1830 - flex);
  return { minutes: ot, status: ot > 0 ? 'ot' : 'none', lateMinutes };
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
