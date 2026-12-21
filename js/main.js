// ─────────────────────────────────────
// 初始化
// ─────────────────────────────────────
(function init() {
  // 设置默认日期为今天
  const today = new Date();
  const yyyy  = today.getFullYear();
  const mm    = pad2(today.getMonth() + 1);
  const dd    = pad2(today.getDate());
  document.getElementById('inputDate').value = `${yyyy}-${mm}-${dd}`;

  // 日期 / 上班时间变化时刷新弹性自动判定提示
  document.getElementById('inputDate').addEventListener('change', updateFlexCheckbox);
  document.getElementById('inputStart').addEventListener('input', updateFlexCheckbox);
  document.getElementById('inputStart').addEventListener('change', updateFlexCheckbox);

  // 模拟器输入实时更新
  ['simDate', 'simStart', 'simEnd'].forEach(id => {
    document.getElementById(id).addEventListener('input', updateSimulator);
  });

  loadRecords();
  loadCalcMode();
  loadManualHolidays();
  loadMonthPlan();
  updateCalcModeUI();

  // 有历史记录时，统计月份默认取记录中最晚月份
  if (!activeMonth) setActiveMonth(latestRecordMonth());

  // 如果本地保存的数据跨越多个月份，允许用户直接选择一个月份统计
  const loadedMonths = groupMonths(records);
  if (loadedMonths.length > 1) {
    seedImportedDataset(records);
    setTimeout(() => {
      toast(`检测到已保存的数据包含 ${loadedMonths.length} 个月份，点击「选择统计月份」只计算其中一个月`, 'warning');
    }, 300);
  }

  // 先定位日历再统一渲染，避免初始化时重复渲染
  initCalendarState();
  renderAll();
  updateMonthSwitchButton();
  initMonthPicker();

  // 计划加班目标输入框支持回车保存
  document.getElementById('planTargetInput').addEventListener('keydown', function(e) {
    if (e.key === 'Enter') savePlanTarget();
  });

  // 设置标记日期输入框默认值
  const md = document.getElementById('markerDate');
  if (md) md.value = `${yyyy}-${mm}-${dd}`;
})();
