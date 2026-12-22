// ─────────────────────────────────────
// 倒计时模块：侧边抽屉 + 多个倒计时管理（增删改，本地保存）
// ─────────────────────────────────────
const STORAGE_KEY_COUNTDOWNS = 'ot_calc_countdowns';
const STORAGE_KEY_COUNTDOWN_PINNED = 'ot_calc_countdown_pinned';  // 首页展示中的倒计时 id
const LEGACY_KEY_COUNTDOWN = 'ot_calc_countdown';   // 旧版单条倒计时，自动迁移

let countdownItems = [];       // [{ id, name, date }]
let countdownEditingId = null; // 正在修改的条目 id
let pinnedCountdownId = null;  // 固定展示在首页的条目 id（同一时间仅一个）

// 目标日期距今天的天数（按本地日历日计算，避免时区/夏令时误差）
function calcCountdownDays(dateStr) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr || '');
  if (!m) return null;
  const target = Date.UTC(+m[1], +m[2] - 1, +m[3]);
  const now = new Date();
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target - today) / 86400000);
}

function countdownWeekday(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const names = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  return names[new Date(y, m - 1, d).getDay()];
}

function countdownEscape(str) {
  return String(str).replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[ch]));
}

function genCountdownId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

/* ── 自定义日期选择器（公历 + 农历）────────────────────── */
let cdPickerYear = 0;
let cdPickerMonth = 0;   // 0-11
let cdPickerOpen = false;

function toggleCountdownDatePicker() {
  if (cdPickerOpen) closeCountdownDatePicker();
  else openCountdownDatePicker();
}

function openCountdownDatePicker() {
  const input = document.getElementById('countdownDateInput');
  const val = input ? input.value : '';
  let y, m;
  if (calcCountdownDays(val) !== null) {
    const parts = val.split('-').map(Number);
    y = parts[0]; m = parts[1] - 1;
  } else {
    const now = new Date();
    y = now.getFullYear(); m = now.getMonth();
  }
  cdPickerYear = y;
  cdPickerMonth = m;
  renderCountdownDatePicker();
  const picker = document.getElementById('countdownDatePicker');
  if (picker) {
    picker.classList.add('open');
    picker.setAttribute('aria-hidden', 'false');
  }
  cdPickerOpen = true;
}

function closeCountdownDatePicker() {
  const picker = document.getElementById('countdownDatePicker');
  if (picker) {
    picker.classList.remove('open');
    picker.setAttribute('aria-hidden', 'true');
  }
  cdPickerOpen = false;
}

function cdPickerShiftMonth(delta) {
  const total = cdPickerYear * 12 + cdPickerMonth + delta;
  cdPickerYear = Math.floor(total / 12);
  cdPickerMonth = total - cdPickerYear * 12;
  renderCountdownDatePicker();
}

function cdPickerShiftYear(delta) {
  cdPickerYear += delta;
  renderCountdownDatePicker();
}

function renderCountdownDatePicker() {
  const title = document.getElementById('cdPickerTitle');
  const grid = document.getElementById('cdPickerGrid');
  if (!title || !grid) return;
  title.textContent = `${cdPickerYear}年${cdPickerMonth + 1}月`;

  const firstDow = new Date(cdPickerYear, cdPickerMonth, 1).getDay();   // 0=周日
  const daysInMonth = new Date(cdPickerYear, cdPickerMonth + 1, 0).getDate();
  const today = todayDateStr();
  const input = document.getElementById('countdownDateInput');
  const selected = input ? input.value : '';

  let html = '';
  for (let i = 0; i < firstDow; i++) html += '<span class="cd-day empty"></span>';
  for (let d = 1; d <= daysInMonth; d++) {
    const ds = `${cdPickerYear}-${pad2(cdPickerMonth + 1)}-${pad2(d)}`;
    const dow = (firstDow + d - 1) % 7;
    const cls = ['cd-day'];
    if (dow === 0 || dow === 6) cls.push('weekend');
    if (ds === today) cls.push('today');
    if (ds === selected) cls.push('selected');
    const lunar = getLunarInfo(ds);
    const lunarCls = 'cd-day-lunar' + (lunar.special ? ' special' : '');
    html += `<button type="button" class="${cls.join(' ')}" title="${countdownEscape(lunar.full)}" onclick="cdPickerSelect('${ds}')">` +
      `<span class="cd-day-num">${d}</span>` +
      `<span class="${lunarCls}">${countdownEscape(lunar.label)}</span>` +
      `</button>`;
  }
  grid.innerHTML = html;
}

function cdPickerSelect(dateStr) {
  const input = document.getElementById('countdownDateInput');
  if (input) input.value = dateStr;
  closeCountdownDatePicker();
}

function cdPickerPickToday() {
  cdPickerSelect(todayDateStr());
}

function loadCountdownItems() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_COUNTDOWNS);
    if (raw) {
      const arr = JSON.parse(raw);
      countdownItems = Array.isArray(arr) ? arr.filter(it => it && it.id && calcCountdownDays(it.date) !== null) : [];
      return;
    }
    // 迁移旧版单条倒计时
    const legacyRaw = localStorage.getItem(LEGACY_KEY_COUNTDOWN);
    if (legacyRaw) {
      const old = JSON.parse(legacyRaw);
      if (old && calcCountdownDays(old.date) !== null) {
        countdownItems = [{ id: genCountdownId(), name: old.name || '', date: old.date }];
        saveCountdownItems();
        localStorage.removeItem(LEGACY_KEY_COUNTDOWN);
      }
    }
  } catch (e) {
    countdownItems = [];
  }
}

function saveCountdownItems() {
  try {
    localStorage.setItem(STORAGE_KEY_COUNTDOWNS, JSON.stringify(countdownItems));
  } catch (e) { /* 忽略存储失败 */ }
}

function renderCountdownList() {
  const listEl = document.getElementById('countdownList');
  const badgeEl = document.getElementById('countdownFabBadge');
  if (!listEl) return;

  if (badgeEl) {
    badgeEl.textContent = countdownItems.length;
    badgeEl.style.display = countdownItems.length > 0 ? '' : 'none';
  }

  if (countdownItems.length === 0) {
    listEl.innerHTML = '<div class="cd-empty">还没有倒计时，先在上方添加一个吧～</div>';
    return;
  }

  const withDays = countdownItems.map(it => ({ ...it, days: calcCountdownDays(it.date) }));
  withDays.sort((a, b) => {
    const pa = a.days < 0 ? 1 : 0;
    const pb = b.days < 0 ? 1 : 0;
    if (pa !== pb) return pa - pb;
    return pa ? b.days - a.days : a.days - b.days;   // 未来：越近越靠前；过去：越近越靠前
  });

  listEl.innerHTML = withDays.map(it => {
    const nameHtml = countdownEscape(it.name || '目标日');
    const dateText = `${it.date} ${countdownWeekday(it.date)}`;
    let cls, badgeHtml;
    if (it.days > 0) {
      cls = 'upcoming';
      badgeHtml = `<span class="cd-item-label">还有</span><span class="cd-item-num">${it.days}</span><span class="cd-item-unit">天</span>`;
    } else if (it.days === 0) {
      cls = 'today';
      badgeHtml = '<span class="cd-item-today">就是今天 🎉</span>';
    } else {
      cls = 'past';
      badgeHtml = `<span class="cd-item-label">已过</span><span class="cd-item-num">${-it.days}</span><span class="cd-item-unit">天</span>`;
    }
    const pinned = it.id === pinnedCountdownId;
    return `<div class="cd-item ${cls}${pinned ? ' pinned' : ''}">
      <div class="cd-item-info">
        <div class="cd-item-name">${nameHtml}</div>
        <div class="cd-item-date">${dateText}</div>
      </div>
      <div class="cd-item-badge">${badgeHtml}</div>
      <div class="cd-item-actions">
        <button class="btn-icon cd-pin-btn${pinned ? ' active' : ''}" type="button" onclick="togglePinCountdown('${it.id}')" title="${pinned ? '取消首页展示' : '展示在首页'}">📌</button>
        <button class="btn-icon" type="button" onclick="editCountdown('${it.id}')" title="修改">✏️</button>
        <button class="btn-icon" type="button" onclick="deleteCountdown('${it.id}')" title="删除">✕</button>
      </div>
    </div>`;
  }).join('');
}

/* ── 抽屉开关 ─────────────────────────────────────────── */
function openCountdownDrawer() {
  const drawer = document.getElementById('countdownDrawer');
  const mask = document.getElementById('countdownMask');
  if (!drawer) return;
  closeCountdownDatePicker();
  renderCountdownList();
  drawer.classList.add('open');
  drawer.setAttribute('aria-hidden', 'false');
  if (mask) mask.classList.add('open');
  document.body.style.overflow = 'hidden';
  const nameEl = document.getElementById('countdownNameInput');
  if (nameEl && !countdownEditingId) nameEl.focus();
}

function closeCountdownDrawer() {
  const drawer = document.getElementById('countdownDrawer');
  const mask = document.getElementById('countdownMask');
  if (!drawer || !drawer.classList.contains('open')) return;
  closeCountdownDatePicker();
  drawer.classList.remove('open');
  drawer.setAttribute('aria-hidden', 'true');
  if (mask) mask.classList.remove('open');
  document.body.style.overflow = '';
}

/* ── 添加 / 修改 / 删除 ───────────────────────────────── */
function resetCountdownForm() {
  countdownEditingId = null;
  closeCountdownDatePicker();
  const nameEl = document.getElementById('countdownNameInput');
  const dateEl = document.getElementById('countdownDateInput');
  const titleEl = document.getElementById('countdownFormTitle');
  const submitBtn = document.getElementById('countdownSubmitBtn');
  const cancelBtn = document.getElementById('countdownCancelEdit');
  if (nameEl) nameEl.value = '';
  if (dateEl) dateEl.value = '';
  if (titleEl) titleEl.textContent = '➕ 添加倒计时';
  if (submitBtn) submitBtn.textContent = '添加';
  if (cancelBtn) cancelBtn.style.display = 'none';
}

function cancelCountdownEdit() {
  resetCountdownForm();
}

function submitCountdownForm() {
  const nameEl = document.getElementById('countdownNameInput');
  const dateEl = document.getElementById('countdownDateInput');
  const date = dateEl ? dateEl.value : '';
  const name = nameEl ? nameEl.value.trim() : '';

  if (calcCountdownDays(date) === null) {
    toast('请选择目标日期', 'error');
    if (dateEl) dateEl.focus();
    return;
  }

  if (countdownEditingId) {
    const item = countdownItems.find(it => it.id === countdownEditingId);
    if (item) {
      item.name = name;
      item.date = date;
    }
    toast('已修改倒计时', 'success');
  } else {
    countdownItems.push({ id: genCountdownId(), name, date });
    toast('已添加倒计时', 'success');
  }

  saveCountdownItems();
  resetCountdownForm();
  renderCountdownList();
  renderHomeCountdown();
}

function editCountdown(id) {
  const item = countdownItems.find(it => it.id === id);
  if (!item) return;
  closeCountdownDatePicker();
  countdownEditingId = id;
  const nameEl = document.getElementById('countdownNameInput');
  const dateEl = document.getElementById('countdownDateInput');
  const titleEl = document.getElementById('countdownFormTitle');
  const submitBtn = document.getElementById('countdownSubmitBtn');
  const cancelBtn = document.getElementById('countdownCancelEdit');
  if (nameEl) nameEl.value = item.name || '';
  if (dateEl) dateEl.value = item.date;
  if (titleEl) titleEl.textContent = '✏️ 修改倒计时';
  if (submitBtn) submitBtn.textContent = '保存修改';
  if (cancelBtn) cancelBtn.style.display = '';
  if (nameEl) nameEl.focus();
}

function deleteCountdown(id) {
  const item = countdownItems.find(it => it.id === id);
  if (!item) return;
  if (!confirm(`确定删除倒计时「${item.name || '目标日'}」吗？`)) return;
  countdownItems = countdownItems.filter(it => it.id !== id);
  if (pinnedCountdownId === id) {
    pinnedCountdownId = null;
    savePinnedCountdown();
  }
  if (countdownEditingId === id) resetCountdownForm();
  saveCountdownItems();
  renderCountdownList();
  renderHomeCountdown();
  toast('已删除倒计时', 'warning');
}

/* ── 首页展示：固定一个倒计时，首页实时动态倒计时 ────── */
function loadPinnedCountdown() {
  try {
    const pid = localStorage.getItem(STORAGE_KEY_COUNTDOWN_PINNED);
    pinnedCountdownId = pid && countdownItems.some(it => it.id === pid) ? pid : null;
  } catch (e) {
    pinnedCountdownId = null;
  }
}

function savePinnedCountdown() {
  try {
    if (pinnedCountdownId) localStorage.setItem(STORAGE_KEY_COUNTDOWN_PINNED, pinnedCountdownId);
    else localStorage.removeItem(STORAGE_KEY_COUNTDOWN_PINNED);
  } catch (e) { /* 忽略存储失败 */ }
}

function getPinnedCountdown() {
  if (!pinnedCountdownId) return null;
  return countdownItems.find(it => it.id === pinnedCountdownId) || null;
}

function togglePinCountdown(id) {
  const item = countdownItems.find(it => it.id === id);
  if (!item) return;
  if (pinnedCountdownId === id) {
    pinnedCountdownId = null;
    toast('已取消首页展示', 'info');
  } else {
    pinnedCountdownId = id;
    toast(`「${item.name || '目标日'}」已展示在首页`, 'success');
  }
  savePinnedCountdown();
  renderCountdownList();
  renderHomeCountdown();
}

function unpinHomeCountdown() {
  if (!pinnedCountdownId) return;
  pinnedCountdownId = null;
  savePinnedCountdown();
  renderCountdownList();
  renderHomeCountdown();
  toast('已取消首页展示', 'info');
}

function renderHomeCountdown() {
  const card = document.getElementById('homeCountdown');
  if (!card) return;
  const item = getPinnedCountdown();
  if (!item) {
    card.hidden = true;
    return;
  }
  card.hidden = false;
  const nameEl = document.getElementById('hcName');
  const dateEl = document.getElementById('hcDate');
  if (nameEl) nameEl.textContent = item.name || '目标日';
  if (dateEl) dateEl.textContent = `${item.date} ${countdownWeekday(item.date)}`;
  updateHomeCountdownTimer();
}

// 每秒刷新首页倒计时：天 + 时:分:秒（24 小时制）
function updateHomeCountdownTimer() {
  const item = getPinnedCountdown();
  if (!item) return;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(item.date || '');
  if (!m) return;
  // 以目标日结束（次日零点）为终点，与列表“还有 N 天”的日历日口径一致
  const deadline = new Date(+m[1], +m[2] - 1, +m[3] + 1, 0, 0, 0, 0).getTime();
  const diff = deadline - Date.now();

  const timerEl = document.getElementById('hcTimer');
  const statusEl = document.getElementById('hcStatus');
  const daysEl = document.getElementById('hcDays');
  const hoursEl = document.getElementById('hcHours');
  const minutesEl = document.getElementById('hcMinutes');
  const secondsEl = document.getElementById('hcSeconds');

  if (diff <= 0) {
    const days = calcCountdownDays(item.date);
    if (timerEl) timerEl.hidden = true;
    if (statusEl) statusEl.textContent = days !== null && days < 0 ? `已过 ${-days} 天` : '已结束';
    return;
  }

  if (timerEl) timerEl.hidden = false;
  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  if (daysEl) daysEl.textContent = days;
  if (hoursEl) hoursEl.textContent = pad2(hours);
  if (minutesEl) minutesEl.textContent = pad2(minutes);
  if (secondsEl) secondsEl.textContent = pad2(seconds);
  if (statusEl) {
    statusEl.textContent = days === 0 ? '就是今天 🎉 距离这一天结束还有' : '距离目标还有';
  }
}

(function initCountdown() {
  loadCountdownItems();
  loadPinnedCountdown();
  renderCountdownList();
  renderHomeCountdown();

  const nameEl = document.getElementById('countdownNameInput');
  const dateEl = document.getElementById('countdownDateInput');
  [nameEl, dateEl].forEach(el => {
    if (!el) return;
    el.addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        e.preventDefault();
        submitCountdownForm();
      }
    });
  });

  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (cdPickerOpen) { closeCountdownDatePicker(); return; }
    closeCountdownDrawer();
  });

  // 点击日期选择器外部时关闭
  document.addEventListener('click', e => {
    if (!cdPickerOpen) return;
    const picker = document.getElementById('countdownDatePicker');
    const input = document.getElementById('countdownDateInput');
    if (picker && picker.contains(e.target)) return;
    if (input && e.target === input) return;
    closeCountdownDatePicker();
  });

  // 跨过零点或页面重新可见时刷新剩余天数
  setInterval(() => {
    if (countdownItems.length) renderCountdownList();
  }, 60 * 1000);
  // 首页动态倒计时每秒刷新
  setInterval(() => {
    if (pinnedCountdownId) updateHomeCountdownTimer();
  }, 1000);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    if (countdownItems.length) renderCountdownList();
    if (pinnedCountdownId) updateHomeCountdownTimer();
  });
})();
