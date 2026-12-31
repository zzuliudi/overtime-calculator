// ─────────────────────────────────────
// 更新公告：记录每次提交/推送的更新内容
// 新增更新时在数组最前面插入一条（id 建议用本次提交的短 hash）
// ─────────────────────────────────────
const APP_CHANGELOG = [
  {
    id: '2026-12-31-default-theme',
    date: '2026-12-31',
    title: '支持「正常主题（非节日）」',
    items: [
      '主题配置 active 设为空字符串即启用正常主题：不加载节日主题 CSS 与装饰',
      '可通过 ?theme=default 访问正常主题，主题预览面板新增「正常主题（非节日）」入口',
      '补齐正常主题页眉标语与页脚的基础样式'
    ]
  },
  {
    id: '2026-12-31-flex-early-tags',
    date: '2026-12-31',
    title: '「是否弹性」标签配色区分',
    items: [
      '元旦主题：「弹性」改为琥珀色，「早到」保持青色，两者颜色明显区分',
      '新年主题：「弹性」为金色，「早到」改为绿色',
      '默认主题保持「弹性」琥珀色 / 「早到」绿色'
    ]
  },
  {
    id: '2026-12-22-excel-progress',
    date: '2026-12-22',
    title: 'Excel 导入进度条 & 公告弹窗样式优化',
    items: [
      'Excel 导入新增顶部全局进度条：实时展示加载 / 解析 / 整理各阶段进度，完成后自动收起',
      '大表格分块解析并让出主线程，导入过程界面不再卡顿',
      '更新公告弹窗全新排版：标签与日期分列、标题突出显示、条目分隔并带勾选图标',
      '修复弹窗顶部两个圆角被头部背景遮挡、缺少金色边框的问题'
    ]
  },
  {
    id: '2026-12-22-changelog',
    date: '2026-12-22',
    title: '新增更新公告功能',
    items: [
      '右下角新增「📢 更新公告」悬浮按钮，有新更新时显示红点提醒',
      '有新更新时首次打开页面自动弹出公告，点击关闭后不再重复弹出，下次更新时再次提醒',
      '公告只展示最近一次更新的内容'
    ]
  },
  {
    id: 'e094e5a',
    date: '2026-12-22',
    title: '首页动态倒计时 & 界面体验优化',
    items: [
      '倒计时列表新增 📌 按钮：可选中一个倒计时固定展示在首页顶部（同一时间仅展示一个）',
      '首页倒计时按「天 : 时 : 分 : 秒」每秒动态刷新，目标日当天自动切换为 24 小时倒计时',
      '页面标题与下方内容之间增加间距，右侧日历区滚动到底部不再被遮挡',
      '优化右侧日历滚动条样式：细胶囊滑块，悬停 / 拖动有蓝色反馈'
    ]
  },
  {
    id: '276fd03',
    date: '2026-12-21',
    title: '公司计算口径改为按实际分钟汇总',
    items: [
      '公司口径按实际分钟汇总，不再取整',
      '弹性 / 迟到分钟大于当天刷卡加班时形成负值，抵减其他天数'
    ]
  },
  {
    id: 'c435c4e',
    date: '2026-12-21',
    title: '新增分钟 / 公司计算口径切换',
    items: [
      '顶部新增「分钟计算 / 公司计算」两种计算口径切换',
      '补充圣诞主题交互效果'
    ]
  },
  {
    id: '8281f15',
    date: '2026-12-21',
    title: '修复 Excel 导入无反应',
    items: [
      '内置 SheetJS，修复 CDN 无法访问导致 Excel 导入无反应的问题'
    ]
  },
  {
    id: '65be02e',
    date: '2026-12-21',
    title: '初始版本上线',
    items: [
      '智能工时加班计算器：打卡记录、加班统计、弹性 / 迟到计算',
      '日历视图、法定假日 / 调休识别、自定义假期标记',
      '本月加班目标、周末加班计划模拟器、多倒计时管理',
      '支持 Excel 导入与示例数据'
    ]
  }
];

const STORAGE_KEY_CHANGELOG_SEEN = 'ot_calc_changelog_seen';

function changelogEscape(str) {
  return String(str).replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[ch]));
}

function getLatestChangelogId() {
  return APP_CHANGELOG.length ? APP_CHANGELOG[0].id : '';
}

function isChangelogUnread() {
  try {
    return localStorage.getItem(STORAGE_KEY_CHANGELOG_SEEN) !== getLatestChangelogId();
  } catch (e) {
    return false;
  }
}

function markChangelogSeen() {
  try {
    localStorage.setItem(STORAGE_KEY_CHANGELOG_SEEN, getLatestChangelogId());
  } catch (e) { /* 忽略存储失败 */ }
  updateChangelogDot();
}

function updateChangelogDot() {
  const dot = document.getElementById('changelogFabDot');
  if (dot) dot.style.display = isChangelogUnread() ? '' : 'none';
}

function renderChangelogList() {
  const listEl = document.getElementById('changelogList');
  if (!listEl) return;
  if (!APP_CHANGELOG.length) {
    listEl.innerHTML = '<div class="cl-empty">暂无更新记录</div>';
    return;
  }
  // 只展示最新一次更新的内容
  const entry = APP_CHANGELOG[0];
  const itemsHtml = (entry.items || []).map(text => `<li>${changelogEscape(text)}</li>`).join('');
  listEl.innerHTML = `<div class="cl-entry latest">
    <div class="cl-entry-top">
      <span class="cl-badge">${changelogEscape(entry.tag || '最新更新')}</span>
      <span class="cl-date">${changelogEscape(entry.date || '')}</span>
    </div>
    <div class="cl-title">${changelogEscape(entry.title || '')}</div>
    <ul class="cl-items">${itemsHtml}</ul>
  </div>`;
}

function openChangelogModal() {
  const modal = document.getElementById('changelogModal');
  if (!modal) return;
  renderChangelogList();
  modal.classList.add('open');
  modal.setAttribute('aria-hidden', 'false');
  markChangelogSeen();
}

function closeChangelogModal() {
  const modal = document.getElementById('changelogModal');
  if (!modal || !modal.classList.contains('open')) return;
  modal.classList.remove('open');
  modal.setAttribute('aria-hidden', 'true');
}

(function initChangelog() {
  renderChangelogList();
  updateChangelogDot();

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') closeChangelogModal();
  });

  // 有未查看的新更新时，首次打开页面自动弹出一次公告
  if (isChangelogUnread()) {
    setTimeout(() => {
      if (!document.hidden) openChangelogModal();
    }, 500);
  }
})();
