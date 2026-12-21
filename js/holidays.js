// 判断"是否应按周末加班规则计算"—— 综合调休标记
// - 调休工作日（type=workday）即使是周六/周日 → 返回 false
// - 法定假日（type=holiday）即使是周一~周五 → 返回 true（按休息日算）
// - 否则回退到 isWeekend()
function isOvertimeWeekend(dateStr) {
  const hi = getHolidayInfo(dateStr);
  if (hi) {
    if (hi.type === 'workday') return false;   // 调休工作日 → 走平日路径
    if (hi.type === 'holiday') return true;    // 法定/自定义假日 → 走周末加班路径
  }
  return isWeekend(dateStr);
}

// ── 2026年中国法定节假日 + 调休工作日（内置数据）──
// 来源：国务院办公厅关于2026年部分节假日安排的通知（2025年11月4日发布）
const BUILTIN_2026_HOLIDAYS = {
  // 一、元旦：1月1日-3日放假，共3天。1月4日（周日）上班。
  '2026-01-01': { name: '元旦', type: 'holiday' },
  '2026-01-02': { name: '元旦', type: 'holiday' },
  '2026-01-03': { name: '元旦', type: 'holiday' },
  '2026-01-04': { name: '元旦调休', type: 'workday' },
  // 二、春节：2月15日-23日放假，共9天。2月14日（周六）、2月28日（周六）上班。
  '2026-02-14': { name: '春节调休', type: 'workday' },
  '2026-02-15': { name: '春节', type: 'holiday' },
  '2026-02-16': { name: '春节', type: 'holiday' },
  '2026-02-17': { name: '春节', type: 'holiday' },
  '2026-02-18': { name: '春节', type: 'holiday' },
  '2026-02-19': { name: '春节', type: 'holiday' },
  '2026-02-20': { name: '春节', type: 'holiday' },
  '2026-02-21': { name: '春节', type: 'holiday' },
  '2026-02-22': { name: '春节', type: 'holiday' },
  '2026-02-23': { name: '春节', type: 'holiday' },
  '2026-02-28': { name: '春节调休', type: 'workday' },
  // 三、清明节：4月4日-6日放假，共3天。
  '2026-04-04': { name: '清明节', type: 'holiday' },
  '2026-04-05': { name: '清明节', type: 'holiday' },
  '2026-04-06': { name: '清明节', type: 'holiday' },
  // 四、劳动节：5月1日-5日放假，共5天。5月9日（周六）上班。
  '2026-05-01': { name: '劳动节', type: 'holiday' },
  '2026-05-02': { name: '劳动节', type: 'holiday' },
  '2026-05-03': { name: '劳动节', type: 'holiday' },
  '2026-05-04': { name: '劳动节', type: 'holiday' },
  '2026-05-05': { name: '劳动节', type: 'holiday' },
  '2026-05-09': { name: '劳动节调休', type: 'workday' },
  // 五、端午节：6月19日-21日放假，共3天。
  '2026-06-19': { name: '端午节', type: 'holiday' },
  '2026-06-20': { name: '端午节', type: 'holiday' },
  '2026-06-21': { name: '端午节', type: 'holiday' },
  // 六、中秋节：9月25日-27日放假，共3天。
  '2026-09-25': { name: '中秋节', type: 'holiday' },
  '2026-09-26': { name: '中秋节', type: 'holiday' },
  '2026-09-27': { name: '中秋节', type: 'holiday' },
  // 七、国庆节：10月1日-7日放假，共7天。9月20日（周日）、10月10日（周六）上班。
  '2026-09-20': { name: '国庆节调休', type: 'workday' },
  '2026-10-01': { name: '国庆节', type: 'holiday' },
  '2026-10-02': { name: '国庆节', type: 'holiday' },
  '2026-10-03': { name: '国庆节', type: 'holiday' },
  '2026-10-04': { name: '国庆节', type: 'holiday' },
  '2026-10-05': { name: '国庆节', type: 'holiday' },
  '2026-10-06': { name: '国庆节', type: 'holiday' },
  '2026-10-07': { name: '国庆节', type: 'holiday' },
  '2026-10-10': { name: '国庆节调休', type: 'workday' },
};

// ── 2027年中国法定节假日 + 调休工作日（内置数据）──
// 来源：《关于2027年部分节假日安排的通知》及公司放假安排
const BUILTIN_2027_HOLIDAYS = {
  // 一、元旦：1月1日（周五）至3日（周日）放假，共3天。
  '2027-01-01': { name: '元旦', type: 'holiday' },
  '2027-01-02': { name: '元旦', type: 'holiday' },
  '2027-01-03': { name: '元旦', type: 'holiday' },
  // 二、春节：2月5日（除夕、周五）至13日（正月初八、周六）放假调休，共9天。1月31日（周日）、2月14日（周日）上班。
  '2027-01-31': { name: '春节调休', type: 'workday' },
  '2027-02-05': { name: '春节', type: 'holiday' },
  '2027-02-06': { name: '春节', type: 'holiday' },
  '2027-02-07': { name: '春节', type: 'holiday' },
  '2027-02-08': { name: '春节', type: 'holiday' },
  '2027-02-09': { name: '春节', type: 'holiday' },
  '2027-02-10': { name: '春节', type: 'holiday' },
  '2027-02-11': { name: '春节', type: 'holiday' },
  '2027-02-12': { name: '春节', type: 'holiday' },
  '2027-02-13': { name: '春节', type: 'holiday' },
  '2027-02-14': { name: '春节调休', type: 'workday' },
  // 三、清明节：4月3日（周六）至5日（周一）放假，共3天。
  '2027-04-03': { name: '清明节', type: 'holiday' },
  '2027-04-04': { name: '清明节', type: 'holiday' },
  '2027-04-05': { name: '清明节', type: 'holiday' },
  // 四、劳动节：5月1日（周六）至5日（周三）放假调休，共5天。5月8日（周六）上班。
  '2027-05-01': { name: '劳动节', type: 'holiday' },
  '2027-05-02': { name: '劳动节', type: 'holiday' },
  '2027-05-03': { name: '劳动节', type: 'holiday' },
  '2027-05-04': { name: '劳动节', type: 'holiday' },
  '2027-05-05': { name: '劳动节', type: 'holiday' },
  '2027-05-08': { name: '劳动节调休', type: 'workday' },
  // 五、端午节：6月9日（周三）放假，共1天。
  '2027-06-09': { name: '端午节', type: 'holiday' },
  // 六、中秋节：9月15日（周三）放假，共1天。
  '2027-09-15': { name: '中秋节', type: 'holiday' },
  // 七、国庆节：10月1日（周五）至7日（周四）放假调休，共7天。9月26日（周日）、10月9日（周六）上班。
  '2027-09-26': { name: '国庆节调休', type: 'workday' },
  '2027-10-01': { name: '国庆节', type: 'holiday' },
  '2027-10-02': { name: '国庆节', type: 'holiday' },
  '2027-10-03': { name: '国庆节', type: 'holiday' },
  '2027-10-04': { name: '国庆节', type: 'holiday' },
  '2027-10-05': { name: '国庆节', type: 'holiday' },
  '2027-10-06': { name: '国庆节', type: 'holiday' },
  '2027-10-07': { name: '国庆节', type: 'holiday' },
  '2027-10-09': { name: '国庆节调休', type: 'workday' },
};

// 内置节假日总表（按年份合并）
const BUILTIN_HOLIDAYS = { ...BUILTIN_2026_HOLIDAYS, ...BUILTIN_2027_HOLIDAYS };

// 获取某日期的假期信息（内置 + 手动）
function getHolidayInfo(dateStr) {
  // 优先检查手动标记
  if (manualHolidays[dateStr]) {
    return manualHolidays[dateStr];
  }
  // 检查内置数据
  if (BUILTIN_HOLIDAYS[dateStr]) {
    return BUILTIN_HOLIDAYS[dateStr];
  }
  return null;
}

// 手动标记数据
let manualHolidays = {};

function loadManualHolidays() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_MANUAL_HOLIDAY);
    if (raw) manualHolidays = JSON.parse(raw);
  } catch (e) {
    manualHolidays = {};
  }
}

function saveManualHolidays() {
  try {
    localStorage.setItem(STORAGE_KEY_MANUAL_HOLIDAY, JSON.stringify(manualHolidays));
  } catch (e) { /* 忽略存储失败 */ }
}

function toggleHolidayMarker() {
  document.getElementById('holidayMarker').classList.toggle('open');
  if (document.getElementById('holidayMarker').classList.contains('open')) {
    renderMarkerList();
  }
}

function markHoliday() {
  const dateVal = document.getElementById('markerDate').value;
  if (!dateVal) return toast('请选择日期', 'error');
  const type = document.querySelector('input[name="markerType"]:checked').value;
  const name = prompt('请输入该日期的描述（可选，留空则用默认名称）：', type === 'holiday' ? '自定义假日' : '自定义调休');
  manualHolidays[dateVal] = {
    name: (name && name.trim()) ? name.trim() : (type === 'holiday' ? '自定义假日' : '自定义调休'),
    type: type
  };
  saveManualHolidays();
  renderMarkerList();
  renderCalendar();
  toast(`已标记 ${dateVal} 为${type === 'holiday' ? '假日' : '调休工作日'}`, 'success');
}

function unmarkHoliday() {
  const dateVal = document.getElementById('markerDate').value;
  if (!dateVal) return toast('请选择日期', 'error');
  if (!manualHolidays[dateVal]) return toast('该日期无手动标记', 'warning');
  delete manualHolidays[dateVal];
  saveManualHolidays();
  renderMarkerList();
  renderCalendar();
  toast(`已取消 ${dateVal} 的标记`, 'warning');
}

function clearAllManualHolidays() {
  if (Object.keys(manualHolidays).length === 0) return toast('无手动标记', 'warning');
  if (!confirm('确定要清空全部手动标记吗？此操作不可恢复。')) return;
  manualHolidays = {};
  saveManualHolidays();
  renderMarkerList();
  renderCalendar();
  toast('已清空全部手动标记', 'warning');
}

function renderMarkerList() {
  const list = document.getElementById('markerList');
  const entries = Object.entries(manualHolidays).sort((a, b) => a[0].localeCompare(b[0]));
  if (entries.length === 0) {
    list.innerHTML = '<div class="marker-empty">暂无手动标记</div>';
    return;
  }
  list.innerHTML = entries.map(([date, info]) => {
    const labelClass = info.type === 'holiday' ? 'holiday' : 'workday';
    const labelText = info.type === 'holiday' ? '🏖 假日' : '🏢 调休';
    return `<div class="marker-list-item">
      <span>
        <span class="ml-date">${date}</span>
        <span class="ml-label ${labelClass}">${labelText} ${info.name}</span>
      </span>
      <button class="btn-icon" onclick="deleteManualHoliday('${date}')" title="删除">✕</button>
    </div>`;
  }).join('');
}

function deleteManualHoliday(dateStr) {
  if (!confirm(`确定要删除 ${dateStr} 的手动标记吗？`)) return;
  delete manualHolidays[dateStr];
  saveManualHolidays();
  renderMarkerList();
  renderCalendar();
  toast(`已删除 ${dateStr} 的标记`, 'warning');
}
