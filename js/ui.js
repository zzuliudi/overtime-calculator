// ─────────────────────────────────────
// 渲染
// ─────────────────────────────────────
function renderAll() {
  computeFlexFlags();   // 记录变动后重新判定弹性归属
  renderStats();
  renderTable();
  renderCalendar();
  renderPlanPanel();
  updateFlexCheckbox();
  updateActiveMonthBadge();
  saveRecords();
}

// 顶部“当前统计月份”标记：导入 Excel 选了月份后，所有统计都只针对该月
function updateActiveMonthBadge() {
  const el = document.getElementById('activeMonthBadge');
  if (el) el.textContent = '📅 当前统计：' + monthLabel(getActiveMonth());
}

function renderStats() {
  let weekdayMin = 0;
  let weekendMin = 0;
  let lateTotalMin = 0;
  let weekdayDeficitMin = 0;

  records.forEach(r => {
    if (r.plan) return;  // 计划记录不参与统计
    const result = calcOvertime(r.date, r.start, r.end, isFlexRecord(r));
    if (result.minutes > 0) {
      if (result.isWeekend) {
        weekendMin += result.minutes;
      } else {
        weekdayMin += result.minutes;
      }
    }
    if (!result.isWeekend) weekdayDeficitMin += companyDeficitMinutes(result);
    lateTotalMin += (result.lateMinutes || 0);
  });
  weekdayMin = Math.max(0, weekdayMin - weekdayDeficitMin);

  // 平日加班
  const wdHM = minToHM(weekdayMin);
  const elOT = document.getElementById('totalOvertime');
  elOT.textContent = wdHM.text;
  elOT.className = 'stat-value' + (weekdayMin === 0 ? ' zero' : '');

  // 弹性次数
  document.getElementById('remainingFlex').textContent = remainingFlexCount();

  // 迟到总时长
  const lateHM = minToHM(lateTotalMin);
  const elLate = document.getElementById('totalLate');
  elLate.textContent = lateHM.text;
  elLate.className = 'stat-value' + (lateTotalMin === 0 ? ' zero' : '');

  // 周末可加班工时 = 平日加班 / 1.5
  const weekendMaxMin = Math.floor(weekdayMin / 1.5);
  const wmHM = minToHM(weekendMaxMin);
  document.getElementById('weekendMax').textContent = wmHM.text;

  // 周末已加班工时
  const wdDone = minToHM(weekendMin);
  document.getElementById('weekendDone').textContent = wdDone.text;

  // 周末是否满足
  const statusEl   = document.getElementById('weekendStatus');
  const statusCard = document.getElementById('weekendStatusCard');

  if (weekdayMin === 0 && weekendMin === 0) {
    statusEl.textContent = '—';
    statusEl.className = 'stat-value';
    statusCard.querySelector('.stat-icon').textContent = '✅';
  } else if (weekendMin * 1.5 > weekdayMin) {
    // 不满足
    const deficit = Math.ceil(weekendMin * 1.5 - weekdayMin);
    const defHM = minToHM(deficit);
    statusEl.innerHTML = `<span class="weekend-status unsatisfied">🔴 不满足，需补 ${defHM.text}</span>`;
    statusCard.querySelector('.stat-icon').textContent = '⚠️';
  } else {
    // 已满足
    const remaining = weekendMaxMin - weekendMin;
    const remHM = minToHM(remaining);
    statusEl.innerHTML = `<span class="weekend-status satisfied">🟢 已满足，还可加 ${remHM.text}</span>`;
    statusCard.querySelector('.stat-icon').textContent = '✅';
  }
}

function renderTable() {
  const tbody = document.getElementById('tableBody');

  if (records.length === 0) {
    tbody.innerHTML =
      `<tr><td colspan="8">
        <div class="empty-state">
          <div class="empty-icon">📭</div>
          <p>暂无打卡记录</p>
          <p class="text-muted">请手动添加或点击"导入示例数据"开始</p>
        </div>
      </td></tr>`;
    return;
  }

  tbody.innerHTML = records.map((r, i) => {
    const weekend  = isOvertimeWeekend(r.date);
    const hi       = getHolidayInfo(r.date);
    const isWorkdayShift = hi && hi.type === 'workday';  // 调休工作日
    const result   = calcOvertime(r.date, r.start, r.end, isFlexRecord(r));
    const otHM     = minToHM(result.minutes);

    // 加班时长列
    let otHtml = '';
    if (result.minutes > 0) {
      otHtml = `<span class="ot-cell positive">${otHM.text}</span>`;
    } else if (result.status === 'deduct') {
      const dHM = minToHM(result.deductMinutes || 0);
      const dShort = dHM.h > 0 ? `${dHM.h}小时${dHM.min}分钟` : `${dHM.min}分钟`;
      otHtml =
        `<span class="ot-cell warn" title="需扣减工时：${dHM.text}">0 <span class="tag tag-warn">需扣减 ${dShort}</span></span>`;
    } else {
      otHtml = `<span class="ot-cell zero">0</span>`;
    }

    // 弹性列：周末不适用 / 计划 / 调休
    let flexHtml;
    if (r.plan) {
      flexHtml = '<span class="tag tag-plan">📋 计划</span>';
    } else if (weekend) {
      flexHtml = '<span class="tag tag-weekend">周末</span>';
    } else if (isWorkdayShift) {
      flexHtml = `<span class="tag tag-weekend" style="background:#eef2ff;color:#4338ca;">调休</span>`;
    } else if (isFlexRecord(r)) {
      flexHtml = '<span class="tag tag-flex">弹性</span>';
    } else if (timeToMin(r.start) < STD_START) {
      flexHtml = '<span class="tag tag-early">早到</span>';
    } else {
      flexHtml = '<span style="color:#9ca3af;">—</span>';
    }

    // 迟到时长列
    let lateHtml;
    if (r.plan || weekend) {
      lateHtml = '<span style="color:#9ca3af;">—</span>';
    } else if (result.lateMinutes > 0) {
      const lateHM = minToHM(result.lateMinutes);
      lateHtml = `<span class="tag tag-late">${lateHM.text}</span>`;
    } else {
      lateHtml = '<span style="color:var(--success);">—</span>';
    }

    // 日期列：周末加标记 / 计划加标记 / 调休加标记
    let dateHtml = fmtDate(r.date);
    if (r.plan) {
      dateHtml += ' <span class="tag tag-plan" style="font-size:10px;padding:1px 5px;">计划</span>';
    } else if (weekend) {
      dateHtml += ' <span class="tag tag-weekend" style="font-size:10px;padding:1px 5px;">周末</span>';
    } else if (isWorkdayShift) {
      dateHtml += ` <span class="tag" style="font-size:10px;padding:1px 5px;background:#eef2ff;color:#4338ca;">调休</span>`;
    }

    // 计划记录行样式
    const rowStyle = r.plan ? ' style="background:#fffbeb;"' : '';

    return `<tr${rowStyle}>
      <td>${i + 1}</td>
      <td>${dateHtml}</td>
      <td>${r.start}</td>
      <td>${r.end}</td>
      <td>${flexHtml}</td>
      <td>${lateHtml}</td>
      <td>${otHtml}</td>
      <td>
        <button class="btn-icon" onclick="deleteRecord(${i})" title="删除">✕</button>
      </td>
    </tr>`;
  }).join('');
}

// ─────────────────────────────────────
function updateFlexCheckbox() {
  const cb    = document.getElementById('inputFlex');
  const label = document.getElementById('flexCheckLabel');
  const date  = document.getElementById('inputDate').value;
  const start = document.getElementById('inputStart').value;
  const span  = label.querySelector('span');

  // 勾选框只作为自动判定结果的展示，不可手动修改
  cb.disabled = true;
  cb.checked  = false;
  label.style.opacity = '1';
  label.style.cursor  = 'default';

  if (!date || (date && isOvertimeWeekend(date))) {
    span.textContent = '休息日不适用弹性';
    return;
  }

  if (!/^\d{2}:\d{2}$/.test(start)) {
    span.textContent = '弹性（自动判定）';
    return;
  }

  const S = timeToMin(start);
  if (S <= STD_START) {
    span.textContent = S === STD_START ? '08:30 到岗，不使用弹性' : '08:30 前到岗，不使用弹性（早到计上午工时）';
    return;
  }

  if (remainingFlexCount() > 0) {
    cb.checked = true;
    span.textContent = `自动使用弹性（可用 ${remainingFlexCount()} 次）`;
  } else {
    span.textContent = '弹性次数已用完，按迟到处理';
  }
}

// ─────────────────────────────────────
// 操作
// ─────────────────────────────────────
function addRecord() {
  const date  = document.getElementById('inputDate').value;
  const start = document.getElementById('inputStart').value;
  const end   = document.getElementById('inputEnd').value;

  // 校验
  if (!date)  return toast('请选择日期', 'error');
  if (!start) return toast('请填写上班时间', 'error');
  if (!end)   return toast('请填写下班时间', 'error');

  if (!/^\d{2}:\d{2}$/.test(start) || !/^\d{2}:\d{2}$/.test(end)) {
    return toast('时间格式不正确', 'error');
  }

  if (timeToMin(start) >= timeToMin(end)) {
    return toast('上班时间不能晚于或等于下班时间', 'error');
  }

  // 同日已有记录则直接替换，以最新一次提交的数据为准
  const existsIdx = records.findIndex(r => r.date === date);
  const isReplace = existsIdx !== -1;

  if (isReplace && !confirm(`日期 ${fmtDate(date)} 已有记录，确定覆盖原记录吗？`)) {
    return;
  }

  // 先移除旧记录，避免旧记录占用弹性额度影响判定
  if (isReplace) records.splice(existsIdx, 1);

  const wasEmpty = records.length === 0;

  // 是否弹由到岗时间自动判定：08:30 后到岗才可能算弹，额度用满则按迟到处理
  const willBeFlex = !isOvertimeWeekend(date) && timeToMin(start) > STD_START && remainingFlexCount() > 0;

  records.push({ date, start, end, flex: willBeFlex });
  records.sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start));

  // 空数据时新增第一条记录，统计月份跟随该记录
  if (wasEmpty) setActiveMonth(date.slice(0, 7));

  renderAll();

  if (!isOvertimeWeekend(date) && timeToMin(start) > STD_START && !willBeFlex) {
    toast('弹性次数已用完，该记录按迟到处理', 'warning');
  } else if (isReplace) {
    toast(`已更新 ${fmtDate(date)} 的记录`, 'success');
  } else {
    toast('记录添加成功', 'success');
  }

  // 重置表单
  document.getElementById('inputStart').value = '08:30';
  document.getElementById('inputEnd').value   = '18:00';
  updateFlexCheckbox();
}

function deleteRecord(index) {
  if (!confirm('确定要删除这条记录吗？')) return;
  records.splice(index, 1);
  if (records.length === 0) setActiveMonth(null);
  renderAll();
  toast('记录已删除', 'warning');
}

function clearAll() {
  if (!confirm('确定要清空全部记录吗？此操作不可恢复。')) return;
  records = [];
  setActiveMonth(null);
  resetImportedDataset();   // 丢弃本次导入的完整数据集
  renderAll();
  toast('已清空全部记录', 'warning');
}

function importSample() {
  if (records.length > 0) {
    if (!confirm('当前已有记录，导入示例数据将追加到现有记录中，确定继续？')) return;
  }

  const samples = [
    { date: '2026-07-01', start: '08:19', end: '20:53', flex: true },
    { date: '2026-07-02', start: '08:25', end: '21:10', flex: true },
    { date: '2026-07-03', start: '08:28', end: '18:04', flex: true },
    { date: '2026-07-06', start: '09:15', end: '18:52', flex: true },
    { date: '2026-07-07', start: '08:23', end: '21:42', flex: true },
    { date: '2026-07-08', start: '08:27', end: '20:17', flex: true },
    { date: '2026-07-09', start: '09:19', end: '21:17', flex: true },
    { date: '2026-07-10', start: '08:23', end: '18:14', flex: true },
    { date: '2026-07-13', start: '09:14', end: '19:00', flex: true },
    { date: '2026-07-14', start: '08:14', end: '21:10', flex: true },
  ];

  // 是否弹由到岗时间自动判定，示例数据无需手工标记弹性
  const wasEmpty = records.length === 0;
  samples.forEach(s => {
    records.push({ date: s.date, start: s.start, end: s.end });
  });

  records.sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start));

  // 示例数据都是 2026-07，统计月份与日历都定位到该月
  if (wasEmpty) {
    setActiveMonth('2026-07');
    focusCalendarOnMonth('2026-07');
  }
  resetImportedDataset();
  renderAll();

  toast('已导入 10 条示例数据（弹性按到岗时间自动判定）', 'success');
}

// ─────────────────────────────────────
// Toast
// ─────────────────────────────────────
let toastTimer;

function toast(msg, type) {
  const existing = document.querySelector('.toast');
  if (existing) existing.remove();
  clearTimeout(toastTimer);

  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = msg;
  document.body.appendChild(el);

  toastTimer = setTimeout(() => {
    el.style.animation = 'fadeOut 0.3s ease forwards';
    setTimeout(() => el.remove(), 300);
  }, 2500);
}
