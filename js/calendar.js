// ─────────────────────────────────────
// 日历
// ─────────────────────────────────────
const _calNow = new Date();
let calYear  = _calNow.getFullYear();
let calMonth = _calNow.getMonth() + 1;

function initCalendarState() {
  // 默认显示数据中最晚月份的日历，否则当月
  if (records.length > 0) {
    const dates = records.map(r => r.date).sort();
    const last  = dates[dates.length - 1];
    const [y, m] = last.split('-').map(Number);
    calYear  = y;
    calMonth = m;
  } else {
    const now = new Date();
    calYear  = now.getFullYear();
    calMonth = now.getMonth() + 1;
  }
}

function initCalendar() {
  initCalendarState();
  renderCalendar();
}

// 切换到指定月份的日历（导入某月数据时使用）
function focusCalendarOnMonth(ym) {
  const [y, m] = String(ym).split('-').map(Number);
  if (y && m) { calYear = y; calMonth = m; }
}

function changeMonth(delta) {
  calMonth += delta;
  if (calMonth > 12) { calMonth = 1;  calYear++; }
  if (calMonth < 1)  { calMonth = 12; calYear--; }
  renderCalendar();
}

function renderCalendar() {
  document.getElementById('calMonthLabel').textContent = `${calYear}年 ${calMonth}月`;

  // 构建当月每天的加班数据索引
  const otMap = {};
  records.forEach(r => {
    otMap[r.date] = {
      ...calcOvertime(r.date, r.start, r.end, isFlexRecord(r)),
      plan: r.plan || false,
    };
  });

  const todayStr = todayDateStr();

  const grid = document.getElementById('calendarGrid');
  grid.innerHTML = '';

  // 当月第一天是星期几（0=日）
  const firstDow = new Date(calYear, calMonth - 1, 1).getDay();
  // 当月天数
  const daysInMonth = new Date(calYear, calMonth, 0).getDate();

  // 填充前置空白（上月末的几天）
  const prevDays = new Date(calYear, calMonth - 1, 0).getDate();
  for (let i = firstDow - 1; i >= 0; i--) {
    const d    = prevDays - i;
    const m    = calMonth === 1 ? 12 : calMonth - 1;
    const y    = calMonth === 1 ? calYear - 1 : calYear;
    const dateStr = `${y}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
    grid.appendChild(makeCell(d, 'other-month', dateStr, otMap));
  }

  // 当月日期
  for (let d = 1; d <= daysInMonth; d++) {
    const dateStr = `${calYear}-${String(calMonth).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
    const classes = [];
    const dow = new Date(calYear, calMonth - 1, d).getDay();
    if (dow === 0 || dow === 6) classes.push('weekend');
    if (dateStr === todayStr) classes.push('today');
    grid.appendChild(makeCell(d, classes.join(' '), dateStr, otMap));
  }

  // 填充后置空白（下月初的几天）
  const remaining = 7 - (grid.children.length % 7);
  if (remaining < 7) {
    for (let d = 1; d <= remaining; d++) {
      const m = calMonth === 12 ? 1 : calMonth + 1;
      const y = calMonth === 12 ? calYear + 1 : calYear;
      const dateStr = `${y}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
      grid.appendChild(makeCell(d, 'other-month', dateStr, otMap));
    }
  }
}

function makeCell(dayNum, extraClass, dateStr, otMap) {
  const cell = document.createElement('div');
  cell.className = 'calendar-cell' + (extraClass ? ' ' + extraClass : '');

  const numSpan = document.createElement('span');
  numSpan.className = 'day-num';
  numSpan.textContent = dayNum;
  cell.appendChild(numSpan);

  // ── 农历日期（日期下方的小字）──
  const lunar = getLunarInfo(dateStr);
  if (!extraClass.includes('other-month')) {
    const lunarSpan = document.createElement('span');
    lunarSpan.className = 'day-lunar';
    lunarSpan.textContent = lunar.label;
    lunarSpan.title = lunar.full;
    if (lunar.special) lunarSpan.classList.add('lunar-special');
    cell.appendChild(lunarSpan);
  }

  // ── 假期/调休标记 (badge) ──
  const hi = getHolidayInfo(dateStr);
  let holidayTooltipText = '';
  if (hi) {
    const badge = document.createElement('span');
    badge.className = 'day-badge';
    if (hi.type === 'holiday' && BUILTIN_HOLIDAYS[dateStr]) {
      // 内置法定假日
      badge.textContent = '休';
      badge.style.background = hi.name === '春节' ? '#f59e0b' : '#fbbf24';
      badge.style.color = '#b45309';
      cell.classList.add('holiday');
      holidayTooltipText = dateStr + ' ' + hi.name;
    } else if (hi.type === 'holiday') {
      // 手动标记假日
      badge.textContent = '休';
      badge.style.background = '#ec4899';
      badge.style.color = '#fff';
      cell.classList.add('manual-holiday');
      holidayTooltipText = dateStr + ' 🏖 ' + hi.name;
    } else {
      // 调休工作日
      badge.textContent = '班';
      badge.style.background = '#6366f1';
      badge.style.color = '#fff';
      cell.classList.add('workday-shift');
      holidayTooltipText = dateStr + ' 🏢 ' + hi.name;
    }
    cell.appendChild(badge);
    cell.title = holidayTooltipText;
  }

  // 显示加班时长
  const otResult = otMap[dateStr];
  if (otResult) {
    const otSpan = document.createElement('span');
    otSpan.className = 'day-ot';
    if (otResult.plan) {
      // 计划记录：用琥珀色标记
      const hm = minToHM(otResult.minutes);
      otSpan.textContent = (otResult.minutes > 0 ? hm.h + 'h' + hm.min + 'm' : '0');
      otSpan.classList.add(otResult.minutes > 0 ? 'wkot' : 'zero');
      otSpan.style.color = '#f59e0b';
      cell.title = (holidayTooltipText || dateStr) + ' [计划]';
    } else if (otResult.minutes > 0) {
      const hm = minToHM(otResult.minutes);
      otSpan.textContent = hm.h + 'h' + hm.min + 'm';
      otSpan.classList.add(otResult.isWeekend ? 'wkot' : 'positive');
      // 如果有迟到，附加迟到标记
      if (otResult.lateMinutes > 0) {
        otSpan.textContent += ' 迟';
        cell.title = (holidayTooltipText || dateStr) + ' 加班' + hm.text + ' + 迟到' + minToHM(otResult.lateMinutes).text;
      } else if (holidayTooltipText) {
        cell.title = holidayTooltipText + ' 加班' + hm.text;
      }
    } else if (otResult.status === 'deduct') {
      const dHM = minToHM(otResult.deductMinutes || 0);
      otSpan.textContent = `扣减${dHM.h}h${dHM.min}m`;
      otSpan.classList.add('deduct');
      cell.title = (holidayTooltipText ? holidayTooltipText + ' ' : '') + '需扣减工时：' + dHM.text;
    } else if (otResult.lateMinutes > 0) {
      // 有迟到但无加班/扣减标记
      const lateHM = minToHM(otResult.lateMinutes);
      otSpan.textContent = '迟到' + lateHM.h + 'h' + lateHM.min + 'm';
      otSpan.style.color = '#f97316';
      otSpan.style.fontWeight = '600';
      if (holidayTooltipText) cell.title = holidayTooltipText + ' 迟到' + lateHM.text;
    } else {
      otSpan.textContent = '0';
      otSpan.classList.add('zero');
      if (holidayTooltipText) cell.title = holidayTooltipText + ' 加班0';
    }
    cell.appendChild(otSpan);
  } else if (!hi) {
    // 无加班数据且无假期标记：设置基础 title
    cell.title = dateStr;
  }

  // 点击日期 → 跳转到表单
  cell.addEventListener('click', function() {
    document.getElementById('inputDate').value = dateStr;
    updateFlexCheckbox();
    // 滚动到表单
    document.querySelector('.panel').scrollIntoView({ behavior: 'smooth' });
  });

  // ── hover tooltip（仅假期/特殊标记时显示增强tooltip）──
  if (hi) {
    cell.addEventListener('mouseenter', function(e) {
      const tooltip = document.createElement('div');
      tooltip.className = 'calendar-tooltip';
      const icon = hi.type === 'workday' ? '💼' : '🎉';
      const labelName = hi.name || (hi.type === 'holiday' ? '假日' : '调休工作日');
      tooltip.textContent = icon + ' ' + labelName;
      cell.style.position = 'relative';
      cell.appendChild(tooltip);
    });
    cell.addEventListener('mouseleave', function() {
      const t = cell.querySelector('.calendar-tooltip');
      if (t) t.remove();
    });
  }

  // title 中补充农历信息
  cell.title = (cell.title || dateStr) + ' · ' + lunar.full;

  return cell;
}
