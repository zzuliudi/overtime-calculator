// ─────────────────────────────────────
// 周末加班计划模拟器
// ─────────────────────────────────────
function toggleSimulator() {
  document.getElementById('simCard').classList.toggle('open');
  if (document.getElementById('simCard').classList.contains('open')) {
    initSimulator();
  }
}

function initSimulator() {
  // 计算本周六日期
  const now = new Date();
  const dow = now.getDay();             // 0=日
  const daysUntilSat = dow === 6 ? 0 : (6 - dow);
  const sat = new Date(now);
  sat.setDate(now.getDate() + daysUntilSat);

  const yyyy = sat.getFullYear();
  const mm   = String(sat.getMonth() + 1).padStart(2, '0');
  const dd   = String(sat.getDate()).padStart(2, '0');
  const satStr = `${yyyy}-${mm}-${dd}`;

  const dateInput = document.getElementById('simDate');
  if (!dateInput.value) {
    dateInput.value = satStr;
  }
  updateSimulator();
}

function updateSimulator() {
  const dateVal  = document.getElementById('simDate').value;
  const startVal = document.getElementById('simStart').value;
  const endVal   = document.getElementById('simEnd').value;

  const addEl    = document.getElementById('simAdd');
  const totalEl  = document.getElementById('simTotal');
  const verdictEl = document.getElementById('simVerdict');
  const addBtn   = document.getElementById('simAddBtn');

  if (!dateVal || !startVal || !endVal) {
    addEl.textContent = '—';
    totalEl.textContent = '—';
    verdictEl.textContent = '请输入计划时间查看模拟结果';
    verdictEl.className = 'sim-verdict none';
    addBtn.disabled = true;
    return;
  }

  if (timeToMin(startVal) >= timeToMin(endVal)) {
    addEl.textContent = '时间错误';
    totalEl.textContent = '—';
    verdictEl.textContent = '上班时间不能晚于下班时间';
    verdictEl.className = 'sim-verdict bad';
    addBtn.disabled = true;
    return;
  }

  // 检查日期是否应按休息日加班规则计算
  const notRestDay = !isOvertimeWeekend(dateVal);
  const hi = getHolidayInfo(dateVal);

  // 按周末规则计算计划加班
  const planOT = calcWeekendOvertime(startVal, endVal);
  const planHM = minToHM(planOT.minutes);

  addEl.textContent = planHM.text;

  // 获取实际数据（排除计划记录）
  let weekdayMin = 0;
  let weekendMin = 0;
  let weekdayDeficitMin = 0;
  records.forEach(r => {
    if (r.plan) return;
    const result = calcOvertime(r.date, r.start, r.end, isFlexRecord(r));
    if (result.minutes > 0) {
      if (result.isWeekend) weekendMin += result.minutes;
      else weekdayMin += result.minutes;
    }
    if (!result.isWeekend) weekdayDeficitMin += companyDeficitMinutes(result);
  });
  weekdayMin = Math.max(0, weekdayMin - weekdayDeficitMin);

  // 当前周末已加班
  document.getElementById('simCurrent').textContent = minToHM(weekendMin).text;

  // 周末可加班上限
  const maxMin = Math.floor(weekdayMin / 1.5);
  document.getElementById('simMax').textContent = minToHM(maxMin).text;

  // 模拟后总计
  const simulatedTotal = weekendMin + planOT.minutes;
  totalEl.textContent = minToHM(simulatedTotal).text;

  // 判决
  if (notRestDay) {
    // 选中日期是工作日（含调休工作日），不应按周末加班规则
    let hint = '⚠️ 该日期为工作日';
    if (hi && hi.type === 'workday') hint = `⚠️ 该日期是「${hi.name}」调休上班日`;
    verdictEl.innerHTML = `${hint}，加班将按平日规则计算，不属于周末加班范畴。`;
    verdictEl.className = 'sim-verdict none';
    addBtn.disabled = true;
    return;
  }

  if (weekdayMin === 0 && weekendMin === 0) {
    verdictEl.textContent = '暂无实际加班数据，无法判断';
    verdictEl.className = 'sim-verdict none';
    addBtn.disabled = true;
  } else if (simulatedTotal * 1.5 > weekdayMin) {
    const deficit = Math.ceil(simulatedTotal * 1.5 - weekdayMin);
    verdictEl.innerHTML = `🔴 不满足，需补平日加班 <b>${minToHM(deficit).text}</b>`;
    verdictEl.className = 'sim-verdict bad';
    addBtn.disabled = false;
  } else {
    const remaining = maxMin - simulatedTotal;
    verdictEl.innerHTML = `🟢 已满足，还可加 <b>${minToHM(remaining).text}</b>`;
    verdictEl.className = 'sim-verdict ok';
    addBtn.disabled = false;
  }
}

function resetSimulator() {
  document.getElementById('simStart').value = '08:30';
  document.getElementById('simEnd').value   = '18:00';
  initSimulator();   // 重新设置日期并计算
}

function addPlanRecord() {
  const dateVal  = document.getElementById('simDate').value;
  const startVal = document.getElementById('simStart').value;
  const endVal   = document.getElementById('simEnd').value;

  if (!dateVal || !startVal || !endVal) return toast('请完善计划信息', 'error');
  if (timeToMin(startVal) >= timeToMin(endVal)) return toast('时间不合法', 'error');

  // 去重
  if (records.some(r => r.date === dateVal)) {
    return toast(`日期 ${fmtDate(dateVal)} 已有记录`, 'error');
  }

  const wasEmpty = records.length === 0;

  records.push({
    date: dateVal,
    start: startVal,
    end: endVal,
    flex: false,      // 计划记录不参与弹性
    plan: true,
  });

  records.sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start));
  if (wasEmpty) {
    setActiveMonth(dateVal.slice(0, 7));
    focusCalendarOnMonth(dateVal.slice(0, 7));
  }
  renderAll();

  toast(`已添加计划记录：${fmtDate(dateVal)}`, 'success');

  // 重置模拟器
  resetSimulator();
}
