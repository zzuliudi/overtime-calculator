/* ============================================================
   🎄 圣诞主题 · 互动增强层
   - 仅在 ACTIVE_THEME === 'christmas' 时激活，其它主题零影响
   - 「雪大 / 雪小」按钮：点击切换下雪强度，明确反馈当前档位
   - 鼠标跟随（ImageTrail 图标轨迹）已抽到通用模块 js/trail-follow.js，
     圣诞 / 元旦 / 春节三个主题共用，避免重复生成轨迹层
   - 不改任何原有计算逻辑、元素 ID 与数据结构
   - ?nointeractive=1 可关闭本层（截图/调试用）
   ============================================================ */
(function () {
  'use strict';

  if (window.ACTIVE_THEME !== 'christmas') return;
  var qs = new URLSearchParams(location.search);
  if (qs.get('nointeractive') === '1') return;

  var link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = 'css/themes/christmas-interactive.css';
  document.head.appendChild(link);

  /* theme.js 在 DOMContentLoaded 里才生成雪花层，
     所以必须等 DOM 就绪后再初始化，否则拿不到 .snow-layer */
  function init() {

    /* ── 下雪强度 ───────────────────────────────────────── */
    var snowLayer = document.querySelector('.snow-layer');

    // 追加一批仅在「雪大」时显示的密集雪花
    if (snowLayer) {
      var frag = document.createDocumentFragment();
      for (var i = 0; i < 64; i++) {
        var flake = document.createElement('i');
        flake.className = 'xsnow-extra';
        flake.textContent = ['❄', '❅', '❆', '✦', '❄', '❆'][i % 6];
        var x = ((i * 31 + 7) % 97) + 1;
        var d = 7 + (i * 5) % 9;
        var delay = -((i * 3) % 14);
        var size = 7 + (i * 4) % 9;
        flake.style.cssText = '--x:' + x + '%;--d:' + d + 's;--delay:' + delay + 's;--size:' + size + 'px';
        frag.appendChild(flake);
      }
      snowLayer.appendChild(frag);
    }

    var snowMode = 'normal';   // normal | heavy | light
    var ctrl = document.createElement('div');
    ctrl.className = 'xmas-snow-ctrl';
    ctrl.setAttribute('role', 'group');
    ctrl.setAttribute('aria-label', '调节下雪效果');
    ctrl.innerHTML =
      '<span class="xmas-snow-label">❄ 雪量</span>' +
      '<button type="button" class="xmas-snow-btn" data-snow="heavy" aria-pressed="false">' +
        '<span class="ico">❄</span>雪大</button>' +
      '<button type="button" class="xmas-snow-btn" data-snow="light" aria-pressed="false">' +
        '<span class="ico">❅</span>雪小</button>';
    document.body.appendChild(ctrl);

    var btns = ctrl.querySelectorAll('.xmas-snow-btn');
    function applySnow() {
      if (snowLayer) {
        snowLayer.classList.toggle('snow-heavy', snowMode === 'heavy');
        snowLayer.classList.toggle('snow-light', snowMode === 'light');
      }
      Array.prototype.forEach.call(btns, function (b) {
        var on = b.getAttribute('data-snow') === snowMode;
        b.classList.toggle('active', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    }
    Array.prototype.forEach.call(btns, function (btn) {
      btn.addEventListener('click', function () {
        var kind = btn.getAttribute('data-snow');
        snowMode = snowMode === kind ? 'normal' : kind;  // 再点一次恢复默认
        applySnow();
      });
    });
    applySnow();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
