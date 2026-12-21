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
    toast('正在解析 Excel…', 'info');
    // 让提示先绘制出来，再做同步的重活，避免界面看起来"卡死"
    await new Promise(resolve => requestAnimationFrame(() => resolve()));

    const XLSX = await ensureXLSX();
    activeXLSX = XLSX;
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(new Uint8Array(buffer), { type: 'array' });
    const sheetName = workbook.SheetNames[0];
    if (!sheetName) throw new Error('文件中没有工作表');

    // 第一阶段：轻量扫描，只取日期列和打卡列，建立月份索引
    const scanned = scanSheet(XLSX, workbook.Sheets[sheetName]);
    if (scanned.rows.length === 0) {
      toast('未从 Excel 中解析到有效打卡记录', 'warning');
      return;
    }

    importedRawRows = scanned.rows;
    importedAllRecords = [];   // 本次是 Excel 导入，清掉本地记录快照
    importedMonths = groupMonths(importedRawRows);
    parsedMonthCache.clear();

    if (importMode === 'single') {
      // 单月快速路径：不做月份选择，直接取数据中的月份解析并统计
      quickSingleMonthImport();
    } else {
      // 跨月路径：列出所有月份让用户选择
      if (importedMonths.length > 1) {
        openMonthPicker();
      } else {
        applyMonthSelection(importedMonths[0].key);
      }
    }
  } catch (err) {
    console.error(err);
    toast('Excel 解析失败：' + (err && err.message ? err.message : err), 'error');
  }
}

// 单月快速路径：跳过月份选择弹窗，直接按文件中数据所在月份解析统计
function quickSingleMonthImport() {
  if (!importedMonths.length) {
    toast('未从 Excel 中解析到有效打卡记录', 'warning');
    return;
  }

  // 取数据中最后一个月份（通常是最新的那个月）
  const ym = importedMonths[importedMonths.length - 1].key;
  const ok = applyMonthSelection(ym, { skipConfirm: true, silent: true });
  if (!ok) return;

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

function scanSheet(XLSX, sheet) {
  const rows = [];
  if (!sheet || !sheet['!ref']) return { rows };

  const range = XLSX.utils.decode_range(sheet['!ref']);
  const endRow = Math.min(range.e.r, range.s.r + MAX_SCAN_ROWS);
  // 列前缀只算一次，循环内直接拼行号，避免每行创建对象
  const colName = c => XLSX.utils.encode_cell({ r: 0, c }).replace(/\d+$/, '');
  const datePrefix = colName(range.s.c + 1);    // B 列：日期
  const swipePrefix = colName(range.s.c + 10);  // K 列：刷卡数据

  // 从第 2 行开始（跳过表头），只访问这两个单元格
  for (let r = range.s.r + 1; r <= endRow; r++) {
    const rowNo = r + 1;
    const dCell = sheet[datePrefix + rowNo];
    const sCell = sheet[swipePrefix + rowNo];
    if (!dCell || !sCell) continue;

    const dateStr = normalizeDate(XLSX, cellText(XLSX, dCell));
    if (!dateStr) continue;

    // 只保留单元格引用，不做字符串拼接/正则；时间解析留给选中的月份
    rows.push({ date: dateStr, swipeCell: sCell });
  }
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
