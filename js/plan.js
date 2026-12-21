// ─────────────────────────────────────
// 加班目标（跟随当前统计月份）
// ─────────────────────────────────────

// 判断是否为工作日（手动标记 → 内置节假日/调休 → 周一至周五）
function isWorkday(dateStr) {
  const hi = getHolidayInfo(dateStr);
  if (hi) return hi.type === 'workday';
  return !isWeekend(dateStr);
}

let lastPlanYM = null;

function renderPlanPanel() {
  const ym  = getActiveMonth();
  const [y, mm] = ym.split('-').map(Number);
  const daysInMonth = new Date(y, mm, 0).getDate();

  document.getElementById('planMonthLabel').textContent = `${y}年${mm}月`;

  // 切换统计月份时同步目标输入框（避免覆盖用户正在输入的内容）
  if (lastPlanYM !== ym) {
    const input = document.getElementById('planTargetInput');
    input.value = (monthPlan[ym] != null) ? monthPlan[ym] : '';
    lastPlanYM = ym;
  }

  // 本月已加班（仅平日加班，不含周末与计划记录）
  let doneMin = 0;
  let deficitMin = 0;
  records.forEach(r => {
    if (r.plan || isOvertimeWeekend(r.date)) return;
    if (!r.date.startsWith(ym + '-')) return;
    const result = calcOvertime(r.date, r.start, r.end, isFlexRecord(r));
    doneMin += result.minutes;
    deficitMin += companyDeficitMinutes(result);
  });
  doneMin = Math.max(0, doneMin - deficitMin);
  document.getElementById('planDone').textContent =
    doneMin === 0 ? '0小时0分钟' : minToHM(doneMin).text;

  const target = (monthPlan[ym] != null) ? monthPlan[ym] : null;
  let gapMin = null;

  const gapEl = document.getElementById('planGap');
  const barEl = document.getElementById('planProgressBar');
  const pctEl = document.getElementById('planProgressLabel');

  if (target == null) {
    gapEl.textContent = '— 未设置目标';
    gapEl.className = 'pm-value';
    barEl.style.width = '0%';
    barEl.classList.remove('over');
    pctEl.textContent = '—';
  } else {
    const targetMin = Math.round(target * 60);
    gapMin = targetMin - doneMin;
    if (gapMin > 0) {
      gapEl.textContent = '还差 ' + minToHM(gapMin).text;
      gapEl.className = 'pm-value gap-ok';
    } else if (gapMin < 0) {
      gapEl.textContent = '已超出 ' + minToHM(-gapMin).text;
      gapEl.className = 'pm-value gap-done';
    } else {
      gapEl.textContent = '已达标 🎉';
      gapEl.className = 'pm-value gap-done';
    }
    const pct = targetMin > 0 ? Math.min(100, Math.round(doneMin / targetMin * 100)) : (doneMin > 0 ? 100 : 0);
    barEl.style.width = pct + '%';
    barEl.classList.toggle('over', pct >= 100);
    pctEl.textContent = pct + '%';
  }

  // 剩余工作日（按节假日/调休口径）
  // 当前月：从今天算起；未来月：整月；已过去的月：0 天
  const now = new Date();
  const curYM = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}`;
  let startDay = 1;
  let note;
  if (ym < curYM) {
    startDay = daysInMonth + 1;
    note = `${y}年${mm}月已结束`;
  } else if (ym > curYM) {
    startDay = 1;
    note = `统计范围 ${mm}月1日 ~ ${mm}月${daysInMonth}日`;
  } else {
    startDay = now.getDate();
    note = `统计范围 ${mm}月${startDay}日 ~ ${mm}月${daysInMonth}日`;
  }

  let workdays = 0;
  for (let d = startDay; d <= daysInMonth; d++) {
    const dateStr = `${y}-${String(mm).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
    if (isWorkday(dateStr)) workdays++;
  }
  document.getElementById('planWorkdays').textContent = workdays + ' 天';
  document.getElementById('planWorkdaysNote').textContent = note;

  // 提示语
  const label = monthLabel(ym);
  const tipEl = document.getElementById('planTip');
  const parts = [];
  if (target == null) {
    parts.push(`填写上方"计划加班工时"并点击"保存目标"，即可查看${label}的缺口与剩余工作日。`);
  } else {
    parts.push(`${label}目标 <b>${Number(target)}</b> 小时`);
    if (gapMin > 0) {
      parts.push(`还差 <b>${minToHM(gapMin).text}</b>`);
      if (workdays > 0) {
        const perDay = gapMin / 60 / workdays;
        parts.push(`剩余工作日 <b>${workdays}</b> 天`);
        parts.push(`平均每天需补约 <b>${perDay.toFixed(2)}</b> 小时`);
      } else if (ym < curYM) {
        parts.push('该月份已结束');
      } else {
        parts.push('本月已无剩余工作日');
      }
    } else {
      parts.push(`${label}目标已完成 🎉`);
    }
  }
  tipEl.innerHTML = '💡 ' + parts.join(' · ');
}

function savePlanTarget() {
  const ym  = getActiveMonth();
  const input = document.getElementById('planTargetInput');
  const raw = input.value.trim();
  const val = parseFloat(raw);
  if (raw === '' || isNaN(val) || val < 0) {
    return toast('请输入有效的小时数（≥ 0）', 'error');
  }
  monthPlan[ym] = Math.round(val * 100) / 100;
  saveMonthPlan();
  renderPlanPanel();
  toast(`已设置 ${monthLabel(ym)} 加班目标：${monthPlan[ym]} 小时`, 'success');
}

function clearPlanTarget() {
  const ym = getActiveMonth();
  if (monthPlan[ym] == null) return toast(`${monthLabel(ym)} 未设置目标`, 'warning');
  if (!confirm(`确定要清除 ${monthLabel(ym)} 的加班目标吗？`)) return;
  delete monthPlan[ym];
  document.getElementById('planTargetInput').value = '';
  saveMonthPlan();
  renderPlanPanel();
  toast('已清除目标', 'warning');
}
