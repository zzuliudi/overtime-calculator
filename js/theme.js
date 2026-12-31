/* ============================================================
   🎨 主题加载器
   - 读取 ?theme=xxx（且必须在 allowed 白名单内），否则用 active 主题
   - 注入对应主题 CSS、节日装饰、页眉/页脚文案
   - 只有加 ?admin=1 才会出现「仅你可见」的切换面板；
     朋友打开普通链接时，这个面板完全不存在。
   ============================================================ */
(function () {
  'use strict';

  var cfg = window.THEME_CONFIG;
  if (!cfg) return;

  var themes = cfg.themes || {};
  var ids = Object.keys(themes);
  if (!ids.length) return;

  // 正常主题（非节日）：theme id 为 ''，不加载主题 CSS 与装饰，仅用 styles.css 基础样式
  var DEFAULT_THEME = {
    icon: '⏱️',
    greeting: '认真记录每一分钟工时',
    footer: '智能工时加班计算器',
    footerSub: '每一分钟工时，都清清楚楚 ✨'
  };

  var qs = new URLSearchParams(window.location.search);
  var wanted = qs.get('theme');
  if (wanted === 'default') wanted = '';      // ?theme=default 与 ?theme= 等价，均表示正常主题
  var allowed = cfg.allowed || ids;
  var id = cfg.active || '';

  // 白名单外的主题一律回退到 active —— 朋友改链接也看不到未授权主题
  if (wanted !== null && (wanted === '' || (allowed.indexOf(wanted) !== -1 && themes[wanted]))) {
    id = wanted;
  }
  // active 配置了不存在的主题时回退到首个主题
  if (id && !themes[id]) id = ids[0];

  var theme = id ? themes[id] : null;
  window.ACTIVE_THEME = id;
  document.documentElement.setAttribute('data-theme', id || 'default');

  // 主题 CSS 追加在 styles.css 之后，保证覆盖顺序正确（正常主题不加载）
  if (theme && theme.css) {
    var link = document.createElement('link');
    link.rel = 'stylesheet';
    link.id = 'active-theme-css';
    link.href = theme.css;
    document.head.appendChild(link);
  }

  /* 装饰元素类型表：新增装饰类型时在这里加一项 */
  var DECOR = {
    snow:     { cls: 'snow-layer',     ch: '❄', n: 18 },
    sparkle:  { cls: 'sparkle-layer',  ch: '✦', n: 26 },
    rain:     { cls: 'rain-layer',     ch: '💧', n: 16 },
    leaf:     { cls: 'leaf-layer',     ch: '🍃', n: 16 },
    confetti: { cls: 'confetti-layer', ch: ['🎊', '✨', '🎉', '🎈', '⭐', '💫'], n: 24 }
  };

  function buildDecor(type) {
    var spec = DECOR[type] || DECOR.snow;
    var html = '<div class="' + spec.cls + '">';
    for (var i = 0; i < spec.n; i++) {
      var x = ((i * 47 + 13) % 97) + 1;          // 1% ~ 97%
      var d = 11 + (i * 7) % 12;                  // 11s ~ 22s
      var delay = -((i * 5) % 19);                // 负延迟，打开时就有雪花
      var size = 8 + (i * 3) % 9;                 // 8px ~ 16px
      var ch = Array.isArray(spec.ch) ? spec.ch[i % spec.ch.length] : spec.ch;
      html += '<i style="--x:' + x + '%;--d:' + d + 's;--delay:' + delay + 's;--size:' + size + 'px">' + ch + '</i>';
    }
    return html + '</div>';
  }

  function applyText(t) {
    if (t.title) document.title = '🎨 ' + t.title + ' · ' + t.name + '版';
    var el;
    if ((el = document.getElementById('themeIcon')))     el.textContent = t.icon || '🎨';
    if ((el = document.getElementById('themeTitle')))    el.textContent = t.title || '智能工时加班计算器';
    if ((el = document.getElementById('themeGreeting'))) el.textContent = t.greeting || '';
    if ((el = document.getElementById('footerGreeting')))el.textContent = t.footer || '';
    if ((el = document.getElementById('footerSub')))     el.textContent = t.footerSub || '';
  }

  function shareLink(themeId) {
    var param = themeId ? encodeURIComponent(themeId) : 'default';
    return location.href.split('?')[0].split('#')[0] + '?theme=' + param;
  }

  /* ── 仅自己可见的预览切换面板 ───────────────────────── */
  var ADMIN_CSS = '' +
    '.theme-admin{position:fixed;right:18px;bottom:18px;z-index:3000;width:284px;' +
      'background:#fffdf8;border:2px solid #d4af37;border-radius:14px;' +
      'box-shadow:0 14px 44px rgba(8,46,34,.3);font-family:inherit;font-size:13px;color:#21352a;overflow:hidden}' +
    '.theme-admin-head{display:flex;align-items:center;justify-content:space-between;' +
      'padding:11px 14px;background:linear-gradient(135deg,#082e22,#0d4633);color:#fff8e7}' +
    '.theme-admin-head b{font-size:13px;letter-spacing:.5px}' +
    '.theme-admin-close{border:none;background:transparent;color:#ffe6a7;font-size:14px;cursor:pointer}' +
    '.theme-admin-tip{padding:10px 14px 0;color:#7b6f57;font-size:11px;line-height:1.6}' +
    '.theme-admin-list{padding:10px 14px;display:flex;flex-direction:column;gap:6px}' +
    '.theme-admin-item{display:flex;align-items:center;justify-content:space-between;' +
      'padding:8px 12px;border:1px solid #e6d9c2;border-radius:9px;background:#fffefa;' +
      'font-family:inherit;font-size:13px;color:#374f3e;cursor:pointer;text-align:left}' +
    '.theme-admin-item:hover{border-color:#c0202b;background:#fde9e9}' +
    '.theme-admin-item.active{border-color:#0d4633;background:#e9f3ea;font-weight:700}' +
    '.theme-admin-item em{font-style:normal;font-size:10px;color:#a9760b}' +
    '.theme-admin-link{margin:0 14px;padding:8px 10px;background:#fdf6ea;border:1px dashed #d4af37;' +
      'border-radius:8px;font-size:10px;color:#6b5c40;word-break:break-all;line-height:1.5}' +
    '.theme-admin-copy{display:block;width:calc(100% - 28px);margin:10px 14px 14px;height:34px;' +
      'border:none;border-radius:8px;background:linear-gradient(180deg,#d63036,#a9151e);' +
      'color:#fff8e7;font-family:inherit;font-size:12px;font-weight:600;cursor:pointer}' +
    '.theme-admin-copy:hover{filter:brightness(1.08)}' +
    '@media(max-width:720px){.theme-admin{right:10px;bottom:10px;width:calc(100% - 20px)}}';

  function copyText(text) {
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); } catch (e) { /* ignore */ }
      document.body.removeChild(ta);
      window.alert('链接已复制，发给朋友即可：\n' + text);
    }
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).catch(fallback);
      window.alert('链接已复制，发给朋友即可。');
    } else {
      fallback();
    }
  }

  function openAdminPanel() {
    var style = document.createElement('style');
    style.textContent = ADMIN_CSS;
    document.head.appendChild(style);

    var box = document.createElement('div');
    box.className = 'theme-admin';
    var html = '<div class="theme-admin-head"><b>🎨 主题预览（仅你可见）</b>' +
               '<button type="button" class="theme-admin-close" aria-label="关闭">✕</button></div>' +
               '<div class="theme-admin-tip">点主题预览，复制下方链接发给朋友。对方只会看到该主题，且没有这个面板。</div>' +
               '<div class="theme-admin-list">';
    html += '<button type="button" class="theme-admin-item' + (!theme ? ' active' : '') +
            '" data-id=""><span>⏱️ 正常主题（非节日）</span>' +
            (!theme ? '<em>当前</em>' : '') + '</button>';
    ids.forEach(function (tid) {
      var t = themes[tid];
      html += '<button type="button" class="theme-admin-item' + (tid === id ? ' active' : '') +
              '" data-id="' + tid + '"><span>' + (t.icon || '🎨') + ' ' + (t.name || tid) + '</span>' +
              (tid === id ? '<em>当前</em>' : '') + '</button>';
    });
    html += '</div><div class="theme-admin-link">' + shareLink(id) + '</div>' +
            '<button type="button" class="theme-admin-copy">📋 复制这个主题的链接</button>';
    box.innerHTML = html;
    document.body.appendChild(box);

    box.querySelector('.theme-admin-close').addEventListener('click', function () { box.remove(); });
    box.querySelector('.theme-admin-copy').addEventListener('click', function () { copyText(shareLink(window.ACTIVE_THEME)); });
    Array.prototype.forEach.call(box.querySelectorAll('.theme-admin-item'), function (btn) {
      btn.addEventListener('click', function () {
        location.href = shareLink(btn.getAttribute('data-id')) + '&admin=1';
      });
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    applyText(theme || DEFAULT_THEME);
    var decorBox = document.getElementById('theme-decor');
    if (decorBox) decorBox.innerHTML = theme ? buildDecor(theme.decor) : '';
    if (qs.get('admin') === '1') openAdminPanel();
  });
})();
