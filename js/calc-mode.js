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
    desc: '<strong>公司计算：</strong>① 弹性已补足的弹性日，晚间加班从 18:30 起算并按 0.5 小时向下取整（不足 30 分钟不计）；② 弹性未补足的天数，按实际未补分钟从当月加班总工时中扣减；③ 纯早到（当天无晚间加班）按实际分钟计入，有晚间加班时早到并入当天一起取整；④ 迟到按实际分钟从当天加班中扣减。例如晚间加班 3小时19分钟 → 记 3小时0分钟；12-17 记 3小时0分钟 − 迟到 13 分钟 = 2小时47分钟。',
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
