// ─────────────────────────────────────
// 计算方式切换（分钟计算 / 公司计算）
// 公共组件：不依赖任何节日主题
// ─────────────────────────────────────
const CALC_MODE_META = {
  minute: {
    name: '分钟计算',
    desc: '<strong>分钟计算（当前计算原则）：</strong>每天加班按分钟精确累计——早到分钟计入上午工时，弹性时间按分钟抵扣，不做取整。例如某天算出 0小时51分钟，就记 0小时51分钟。',
  },
  company: {
    name: '公司计算',
    desc: '<strong>公司计算：</strong>按分钟汇总，不做取整——① 每天取 <b>18:30 后的时长 + 08:30 前早到分钟</b>（即“刷卡加班时数”）；② 按实际分钟减去当天使用的<b>弹性分钟</b>（08:30 后到岗分钟，单次上限 60 分钟，即使当天没有晚间加班也照扣）；③ 按实际分钟减去<b>迟到分钟</b>（弹性日 09:30 后、无弹日 08:30 后）；④ 工作日按天有正有负一起累加，弹性/迟到大于当天刷卡加班时形成负值，抵减当月其他天加班；⑤ 周末加班按扣除午休 12:00–13:30、晚餐 18:00–18:30 后的实际分钟计。示例：12-02 刷卡 3小时19分 − 弹性 10 分钟 = 3小时9分；12-01 刷卡 7 分钟 − 弹性 33 分钟 = −26 分钟；12-17 无弹、刷卡 3小时15分 − 迟到 13 分钟 = 3小时2分。',
  },
};

function setCalcMode(mode) {
  if (mode !== 'minute' && mode !== 'company') return;
  if (calcMode === mode) return;
  calcMode = mode;
  saveCalcMode();
  updateCalcModeUI();
  renderAll();
  const simCard = document.getElementById('simCard');
  if (simCard && simCard.classList.contains('open')) updateSimulator();
  toast(`已切换为「${CALC_MODE_META[mode].name}」`, 'success');
}

function updateCalcModeUI() {
  document.querySelectorAll('.calc-tab').forEach(btn => {
    const active = btn.dataset.mode === calcMode;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', active ? 'true' : 'false');
  });
  const desc = document.getElementById('calcModeDesc');
  if (desc) desc.innerHTML = (CALC_MODE_META[calcMode] || CALC_MODE_META.minute).desc;
}
