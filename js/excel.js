// ─────────────────────────────────────
// Excel 导入（支持多月份 → 选择要计算的月份）
// 优化：只扫描 B/K 两列 + 按月懒解析，单月导入不再为其他月份做深度解析
// ─────────────────────────────────────
// 优先使用仓库内置的 SheetJS（离线可用），失败时再回退到 CDN
const XLSX_SOURCES = [
  'js/vendor/xlsx.full.min.js',
  'https://registry.npmmirror.com/xlsx/0.18.5/files/dist/xlsx.full.min.js',
];

// 预编译正则，避免每行重复创建
const RE_TODAY = /当天[：:]([^|]+)/;
const RE_TIME  = /\d{1,2}:\d{2}/g;
const MAX_SCAN_ROWS = 100000;   // 防御异常大的表格范围

let xlsxPromise = null;
let activeXLSX = null;      // 当前文件使用的 SheetJS 实例，供按月懒解析使用

// 本次导入文件的轻量原始数据：只保留日期 + 刷卡单元格引用
// 刷卡文本不做任何解析，等选中月份后再处理，避免单月导入时为其他月份做无用功
let importedRawRows = [];              // [{ date: 'YYYY-MM-DD', swipeCell }]
let importedMonths = [];               // [{ key: 'YYYY-MM', count }]
let importedSkipped = 0;               // 当前月份跳过的行数
let parsedMonthCache = new Map();      // ym -> { records, skipped }，切月份时直接复用
let importedAllRecords = [];            // 本地已保存的完整记录（兼容 main.js 的月份切换）
let importMode = null;                  // 用户选择的导入方式：'single' | 'multi'

// 按需加载 SheetJS：避免页面初始化时阻塞；优先加载本地内置文件，不依赖网络
function loadXLSXScript(src) {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.charset = 'utf-8';
    script.onload = () => {
      if (window.XLSX) resolve(window.XLSX);
      else reject(new Error('Excel 解析库加载异常'));
    };
    script.onerror = () => reject(new Error('无法加载：' + src));
    document.head.appendChild(script);
  });
}

function ensureXLSX() {
  if (window.XLSX) return Promise.resolve(window.XLSX);
  if (!xlsxPromise) {
    xlsxPromise = (async () => {
      let lastErr = null;
      for (const src of XLSX_SOURCES) {
        try {
          return await loadXLSXScript(src);
        } catch (e) {
          lastErr = e;
        }
      }
      xlsxPromise = null;
      throw new Error('Excel 解析库加载失败，请检查 js/vendor/xlsx.full.min.js 是否存在');
    })();
  }
  return xlsxPromise;
}

// ─────────────────────────────────────
// 全局进度条：加载 / 解析 Excel 时展示进度，完成后自动关闭
// ─────────────────────────────────────
const ExcelProgress = (() => {
  let root = null, fill = null, textEl = null, pctEl = null;
  let hideTimer = null;
  let lastPercent = 0;

  function ensure() {
    if (root && document.body.contains(root)) return;
    root = document.createElement('div');
    root.className = 'global-progress';
    root.setAttribute('role', 'progressbar');
    root.setAttribute('aria-hidden', 'true');
    root.setAttribute('aria-valuemin', '0');
    root.setAttribute('aria-valuemax', '100');
    root.innerHTML = `
      <div class="gp-meta">
        <span class="gp-label"><span class="gp-spinner"></span><span class="gp-text"></span></span>
        <span class="gp-pct">0%</span>
      </div>
      <div class="gp-track"><div class="gp-fill"></div></div>`;
    document.body.appendChild(root);
    fill = root.querySelector('.gp-fill');
    textEl = root.querySelector('.gp-text');
    pctEl = root.querySelector('.gp-pct');
  }

  function applyPercent(p) {
    const v = Math.max(0, Math.min(100, Math.round(p)));
    lastPercent = v;
    fill.style.width = v + '%';
    pctEl.textContent = v + '%';
    root.setAttribute('aria-valuenow', String(v));
  }

  function show(text) {
    ensure();
    clearTimeout(hideTimer);
    root.classList.remove('done', 'error', 'visible');
    applyPercent(0);
    textEl.textContent = text || '正在处理…';
    root.setAttribute('aria-hidden', 'false');
    // 先以初始态挂载，再触发过渡
    requestAnimationFrame(() => root.classList.add('visible'));
  }

  // 进度只增不减，避免视觉回退
  function set(percent, text) {
    if (!root) return;
    applyPercent(Math.max(lastPercent, percent));
    if (text) textEl.textContent = text;
  }

  function finish(text) {
    if (!root) return;
    applyPercent(100);
    textEl.textContent = text || '解析完成';
    root.classList.add('done');
    clearTimeout(hideTimer);
    hideTimer = setTimeout(hide, 420);
  }

  function fail(text) {
    if (!root) return;
    textEl.textContent = text || '解析失败';
    root.classList.add('error');
    clearTimeout(hideTimer);
    hideTimer = setTimeout(hide, 1400);
  }

  function hide() {
    if (!root) return;
    root.classList.remove('visible');
    root.setAttribute('aria-hidden', 'true');
    hideTimer = setTimeout(() => {
      root.classList.remove('done', 'error');
      applyPercent(0);
    }, 260);
  }

  return { show, set, finish, fail, hide };
})();

// 让出主线程，确保进度条的更新能先绘制出来
function yieldToUI() {
  return new Promise(resolve => setTimeout(resolve, 16));
}

// 点击导入按钮：先让用户选择单月 / 跨月，再打开文件选择框
function prepareExcelImport() {
  ensureXLSX().catch(() => {});   // 失败时在真正解析阶段再提示
  openImportModeModal();
}

/* ── 导入方式选择弹窗 ───────────────────────────────────── */
function openImportModeModal() {
  const modal = document.getElementById('importModeModal');
  if (!modal) { document.getElementById('inputExcel').click(); return; }

  const note = document.getElementById('importModeNote');
  if (note) {
    note.innerHTML = importMode
      ? `上次选择：<b>${importMode === 'single' ? '单月数据' : '跨月数据'}</b>`
      : '上次选择：<b>未设置</b>';
  }
  document.querySelectorAll('.mode-option').forEach(btn => {
    btn.classList.toggle('selected', btn.dataset.mode === importMode);
  });

  modal.classList.add('open');
  modal.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';
  const first = modal.querySelector('.mode-option');
  if (first) first.focus();
}

function closeImportModeModal() {
  const modal = document.getElementById('importModeModal');
  if (!modal || !modal.classList.contains('open')) return;
  modal.classList.remove('open');
  modal.setAttribute('aria-hidden', 'true');
  document.body.style.overflow = '';
}

function chooseImportMode(mode) {
  importMode = mode === 'single' ? 'single' : 'multi';
  closeImportModeModal();
  document.getElementById('inputExcel').click();
}

async function handleExcelImport(event) {
  const input = event.target;
  const file = input.files && input.files[0];
  input.value = '';
  if (!file) return;

  try {
    ExcelProgress.show('正在准备解析 Excel…');
    await yieldToUI();
    ExcelProgress.set(6);

    let XLSX = window.XLSX;
    if (!XLSX) {
      ExcelProgress.set(10, '正在加载 Excel 解析库…');
      await yieldToUI();
      XLSX = await ensureXLSX();
    }
    activeXLSX = XLSX;
    ExcelProgress.set(24, '正在读取文件…');
    await yieldToUI();
    const buffer = await file.arrayBuffer();

    ExcelProgress.set(38, '正在解析工作簿…');
    await yieldToUI();
    const workbook = XLSX.read(new Uint8Array(buffer), { type: 'array' });
    const sheetName = workbook.SheetNames[0];
    if (!sheetName) throw new Error('文件中没有工作表');

    // 第一阶段：轻量扫描，只取日期列和打卡列，建立月份索引
    ExcelProgress.set(55, '正在扫描打卡数据…');
    await yieldToUI();
    const scanned = await scanSheet(XLSX, workbook.Sheets[sheetName], ratio => {
      ExcelProgress.set(55 + ratio * 27, '正在扫描打卡数据…');
    });
    if (scanned.rows.length === 0) {
      ExcelProgress.fail('未解析到有效打卡记录');
      toast('未从 Excel 中解析到有效打卡记录', 'warning');
      return;
    }

    ExcelProgress.set(84, '正在整理月份数据…');
    await yieldToUI();

    importedRawRows = scanned.rows;
    importedAllRecords = [];   // 本次是 Excel 导入，清掉本地记录快照
    importedMonths = groupMonths(importedRawRows);
    parsedMonthCache.clear();

    if (importMode === 'single') {
      // 单月快速路径：不做月份选择，直接取数据中的月份解析并统计
      await quickSingleMonthImport();
    } else {
      // 跨月路径：列出所有月份让用户选择
      if (importedMonths.length > 1) {
        ExcelProgress.finish('扫描完成');
        openMonthPicker();
      } else {
        await applyMonthSelection(importedMonths[0].key);
        ExcelProgress.finish('导入完成');
      }
    }
  } catch (err) {
    ExcelProgress.fail('解析失败');
    console.error(err);
    toast('Excel 解析失败：' + (err && err.message ? err.message : err), 'error');
  }
}

// 单月快速路径：跳过月份选择弹窗，直接按文件中数据所在月份解析统计
async function quickSingleMonthImport() {
  if (!importedMonths.length) {
    ExcelProgress.fail('未解析到有效打卡记录');
    toast('未从 Excel 中解析到有效打卡记录', 'warning');
    return;
  }

  // 取数据中最后一个月份（通常是最新的那个月）
  const ym = importedMonths[importedMonths.length - 1].key;
  ExcelProgress.set(90, '正在解析月度打卡记录…');
  await yieldToUI();
  const ok = applyMonthSelection(ym, { skipConfirm: true, silent: true });
  if (!ok) {
    ExcelProgress.fail('该月份没有有效打卡记录');
    return;
  }
  ExcelProgress.finish('导入完成');

  const parsed = parsedMonthCache.get(ym);
  let msg = `已按单月模式导入 ${monthLabel(ym)} 共 ${parsed.records.length} 条记录`;
  if (parsed.skipped > 0) msg += `（跳过 ${parsed.skipped} 条周末/请假行）`;
  if (importedMonths.length > 1) {
    msg += `；文件含 ${importedMonths.length} 个月，已取最新月份，其他月份请用跨月模式`;
    toast(msg, 'warning');
  } else {
    toast(msg, 'success');
  }
}

/* ── 第一阶段：只读取 B 列(日期) 和 K 列(刷卡)，不全表物化 ────────── */
function cellText(XLSX, cell) {
  if (!cell) return '';
  // inlineStr / sharedString 都是字符串；数字日期保留 number 交给 SSF 解析
  if (cell.t === 'inlineStr') {
    if (Array.isArray(cell.is)) return cell.is.map(x => x.t || '').join('');
    if (cell.is && cell.is.t) return cell.is.t;
    return cell.v != null ? String(cell.v) : '';
  }
  if (cell.t === 's' || cell.t === 'str') {
    return cell.w != null ? String(cell.w) : (cell.v != null ? String(cell.v) : '');
  }
  if (typeof cell.v === 'number') return cell.v;
  return cell.v != null ? String(cell.v) : (cell.w || '');
}

function normalizeDate(XLSX, dateRaw) {
  let dateStr;
  if (typeof dateRaw === 'number') {
    const d = XLSX.SSF.parse_date_code(dateRaw);
    if (!d) return '';
    dateStr = `${d.y}-${pad2(d.m)}-${pad2(d.d)}`;
  } else {
    dateStr = String(dateRaw).trim().slice(0, 10).replace(/\//g, '-');
  }
  return /^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? dateStr : '';
}

async function scanSheet(XLSX, sheet, onProgress) {
  const rows = [];
  if (!sheet || !sheet['!ref']) return { rows };

  const range = XLSX.utils.decode_range(sheet['!ref']);
  const endRow = Math.min(range.e.r, range.s.r + MAX_SCAN_ROWS);
  // 列前缀只算一次，循环内直接拼行号，避免每行创建对象
  const colName = c => XLSX.utils.encode_cell({ r: 0, c }).replace(/\d+$/, '');
  const datePrefix = colName(range.s.c + 1);    // B 列：日期
  const swipePrefix = colName(range.s.c + 10);  // K 列：刷卡数据
  const startRow = range.s.r + 1;
  const totalRows = Math.max(1, endRow - startRow + 1);
  const CHUNK = 2000;

  // 从第 2 行开始（跳过表头），只访问这两个单元格
  for (let r = startRow; r <= endRow; r++) {
    const rowNo = r + 1;
    const dCell = sheet[datePrefix + rowNo];
    const sCell = sheet[swipePrefix + rowNo];
    if (dCell && sCell) {
      const dateStr = normalizeDate(XLSX, cellText(XLSX, dCell));
      // 只保留单元格引用，不做字符串拼接/正则；时间解析留给选中的月份
      if (dateStr) rows.push({ date: dateStr, swipeCell: sCell });
    }

    // 大表分块让出主线程，让进度条能实时刷新
    if ((r - startRow + 1) % CHUNK === 0 && r < endRow) {
      if (onProgress) onProgress((r - startRow + 1) / totalRows);
      await yieldToUI();
    }
  }
  if (onProgress) onProgress(1);
  return { rows };
}

/* ── 第二阶段：只解析被选中月份，结果缓存 ─────────────────────── */
function parseMonthRecords(ym) {
  if (parsedMonthCache.has(ym)) return parsedMonthCache.get(ym);

  const prefix = ym + '-';

  // 本地已保存记录的月份切换：数据本身已是解析好的 {date,start,end}，直接过滤
  if (importedRawRows.length === 0 && importedAllRecords.length > 0) {
    const list = importedAllRecords
      .filter(r => r.date.startsWith(prefix))
      .map(r => ({ date: r.date, start: r.start, end: r.end, plan: !!r.plan }))
      .sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start));
    const result = { records: list, skipped: 0 };
    parsedMonthCache.set(ym, result);
    return result;
  }

  const out = [];
  const seen = new Set();
  let skipped = 0;

  for (const row of importedRawRows) {
    if (!row.date.startsWith(prefix)) continue;

    const swipeText = cellText(activeXLSX, row.swipeCell);
    const todayMatch = RE_TODAY.exec(String(swipeText));
    if (!todayMatch) {
      skipped++;
      continue;
    }
    const times = todayMatch[1].match(RE_TIME);
    if (!times || times.length < 2) {
      skipped++;
      continue;
    }

    const norm = t => {
      const [h, m] = t.split(':').map(Number);
      return pad2(h) + ':' + pad2(m);
    };
    const start = norm(times[0]);                    // 首次打卡 = 上班
    const end = norm(times[times.length - 1]);       // 末次打卡 = 下班

    if (seen.has(row.date)) continue;   // 同一日期只保留一条
    seen.add(row.date);
    out.push({ date: row.date, start, end });
  }

  out.sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start));
  const result = { records: out, skipped };
  parsedMonthCache.set(ym, result);
  return result;
}

function groupMonths(list) {
  const map = new Map();
  list.forEach(r => {
    const ym = r.date.slice(0, 7);
    map.set(ym, (map.get(ym) || 0) + 1);
  });
  return [...map.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([key, count]) => ({ key, count }));
}

// ─────────────────────────────────────
// 月份选择弹窗
// ─────────────────────────────────────
function openMonthPicker() {
  const modal = document.getElementById('monthPickerModal');
  const grid = document.getElementById('monthGrid');
  if (!modal || !grid || importedMonths.length === 0) return;

  document.getElementById('monthPickerCount').textContent = importedMonths.length;

  const current = getActiveMonth();
  grid.innerHTML = importedMonths.map((m, idx) => {
    const [y, mm] = m.key.split('-').map(Number);
    const isLatest = idx === importedMonths.length - 1;
    const isCurrent = records.length > 0 && m.key === current;
    let tag = '';
    if (isCurrent) {
      tag = '<span class="mo-tag" style="background:var(--success);">当前</span>';
    } else if (isLatest) {
      tag = '<span class="mo-tag">最新</span>';
    }
    return `<button type="button" class="month-option${isCurrent ? ' imported' : ''}" data-month="${m.key}" onclick="selectImportMonth('${m.key}')">
      <span class="mo-label">${y}年${mm}月 ${tag}</span>
      <span class="mo-count">${m.count} 条打卡</span>
    </button>`;
  }).join('');

  document.getElementById('monthPickerNote').textContent = records.length > 0
    ? `选择后将用所选月份的数据覆盖当前 ${records.length} 条记录，其他月份不会导入。`
    : '选择后只导入所选月份的数据，其他月份不会参与计算。';

  modal.classList.add('open');
  modal.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';

  const first = grid.querySelector('.month-option');
  if (first) first.focus();
}

function closeMonthPicker() {
  const modal = document.getElementById('monthPickerModal');
  if (!modal || !modal.classList.contains('open')) return;
  modal.classList.remove('open');
  modal.setAttribute('aria-hidden', 'true');
  document.body.style.overflow = '';
}

function selectImportMonth(ym) {
  if (applyMonthSelection(ym)) closeMonthPicker();
}

// 只导入所选月份，覆盖当前记录；统计/日历/目标面板都会切换到该月
// opts.skipConfirm: 单月快速路径跳过覆盖确认；opts.silent: 由调用方自行提示
function applyMonthSelection(ym, opts = {}) {
  const parsed = parseMonthRecords(ym);
  const monthRecords = parsed.records;
  if (monthRecords.length === 0) {
    if (!opts.silent) toast('该月份没有有效打卡记录', 'warning');
    return false;
  }

  if (!opts.skipConfirm && records.length > 0 &&
      !confirm(`导入 ${monthLabel(ym)} 的 ${monthRecords.length} 条记录将覆盖当前 ${records.length} 条记录，确定继续？`)) {
    return false;
  }

  records = monthRecords.map(r => (r.plan
    ? { date: r.date, start: r.start, end: r.end, plan: true }
    : { date: r.date, start: r.start, end: r.end }));
  records.sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start));

  importedSkipped = parsed.skipped;
  setActiveMonth(ym);
  focusCalendarOnMonth(ym);
  updateMonthSwitchButton();
  renderAll();

  if (!opts.silent) {
    let msg = `已导入 ${monthLabel(ym)} 共 ${monthRecords.length} 条记录`;
    if (importedSkipped > 0) msg += `（跳过 ${importedSkipped} 条周末/请假行）`;
    toast(msg, 'success');
  }
  return true;
}

// 从"切换导入月份"按钮重新打开选择框
function reopenMonthPicker() {
  if (importedMonths.length > 1) openMonthPicker();
}

function updateMonthSwitchButton() {
  const btn = document.getElementById('switchMonthBtn');
  if (btn) btn.style.display = importedMonths.length > 1 ? '' : 'none';
}

// 用本地已保存的记录建立月份数据集（供 main.js 初始化时调用）
function seedImportedDataset(list) {
  importedRawRows = [];
  importedAllRecords = list.map(r => ({ ...r }));
  importedMonths = groupMonths(importedAllRecords);
  activeXLSX = null;
  parsedMonthCache.clear();
  updateMonthSwitchButton();
}

function resetImportedDataset() {
  importedRawRows = [];
  importedAllRecords = [];
  importedMonths = [];
  importedSkipped = 0;
  importMode = null;
  parsedMonthCache.clear();
  updateMonthSwitchButton();
}

// 弹窗遮罩点击 / Esc 关闭
function initMonthPicker() {
  const modal = document.getElementById('monthPickerModal');
  if (modal) {
    modal.addEventListener('click', e => {
      if (e.target === modal) closeMonthPicker();
    });
  }

  const modeModal = document.getElementById('importModeModal');
  if (modeModal) {
    modeModal.addEventListener('click', e => {
      if (e.target === modeModal) closeImportModeModal();
    });
  }

  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    closeImportModeModal();
    closeMonthPicker();
  });
  updateMonthSwitchButton();
}
