/* ============================================================
   ✨ 通用鼠标跟随 · ImageTrail 图标轨迹
   ------------------------------------------------------------
   三套主题共用同一套算法（灵感来自 ricoui.com 的 ImageTrail）：
     缓存位置平滑跟随 → 放大淡入 → 上飘缩小淡出
   - christmas : 圣诞图标 + 松绿/圣诞红/金/冰蓝
   - newyear   : 春节图标 + 中国红/烫金
   - newday    : 元旦图标 + 紫/青/粉活力撞色
   - 不改任何原有计算逻辑、元素 ID 与数据结构
   - ?nointeractive=1 可关闭（截图/调试用）
   ============================================================ */
(function () {
  'use strict';

  /* ── 各主题的图标与徽章配色 ───────────────────────────── */
  var THEMES = {
    christmas: {
      icons: ['🎄', '🎅', '🎁', '❄️', '🦌', '⭐', '🔔', '🍬', '🧦', '🎉', '🌟', '🍪'],
      colors: [
        'linear-gradient(145deg,#0d5c3f,#0a3c2a)',  // 松绿
        'linear-gradient(145deg,#d63036,#8c0d16)',  // 圣诞红
        'linear-gradient(145deg,#e8b84b,#b7861f)',  // 金
        'linear-gradient(145deg,#dbeafe,#93c5fd)'   // 冰蓝
      ],
      border: 'rgba(255,240,200,.72)',
      shadow: 'rgba(8,46,34,.32)'
    },
    newyear: {
      icons: ['🧧', '🏮', '🐉', '💰', '🎊', '🧨', '🥟', '⭐', '🎆', '福', '🎁', '✨'],
      colors: [
        'linear-gradient(145deg,#c8102e,#7a0b18)',  // 中国红
        'linear-gradient(145deg,#f2c14e,#a8790b)',  // 烫金
        'linear-gradient(145deg,#e05c2e,#a8321a)',  // 橘红
        'linear-gradient(145deg,#8c0d16,#480810)'   // 深酒红
      ],
      border: 'rgba(255,224,150,.78)',
      shadow: 'rgba(120,10,20,.34)'
    },
    newday: {
      icons: ['🎊', '🎉', '🎈', '🥳', '✨', '🎁', '🌟', '💫', '🌈', '🎆', '🍾', '🎇'],
      colors: [
        'linear-gradient(145deg,#7c3aed,#4c1d95)',  // 电光紫
        'linear-gradient(145deg,#06b6d4,#0e7490)',  // 青
        'linear-gradient(145deg,#ec4899,#be185d)',  // 活力粉
        'linear-gradient(145deg,#f59e0b,#d97706)'   // 亮橙
      ],
      border: 'rgba(255,255,255,.82)',
      shadow: 'rgba(76,29,149,.3)'
    }
  };

  var theme = window.ACTIVE_THEME;
  var cfg = THEMES[theme];
  if (!cfg) return;

  var qs = new URLSearchParams(location.search);
  if (qs.get('nointeractive') === '1') return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  // 轨迹样式只注入一次（即使将来有多个模块引用）
  if (!document.querySelector('link[data-trail-css]')) {
    var link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = 'css/themes/trail-follow.css';
    link.setAttribute('data-trail-css', '1');
    document.head.appendChild(link);
  }

  function init() {
    var THRESHOLD = 72;      // 鼠标移动超过该距离才浮现下一个图标
    var ICON_SIZE = 66;

    var layer = document.createElement('div');
    layer.className = 'tf-layer tf-' + theme;
    layer.setAttribute('aria-hidden', 'true');
    layer.style.setProperty('--tf-border', cfg.border);
    layer.style.setProperty('--tf-shadow', cfg.shadow);
    document.body.appendChild(layer);

    var items = cfg.icons.map(function (ch, i) {
      var el = document.createElement('div');
      el.className = 'tf-icon';
      el.textContent = ch;
      el.style.width = el.style.height = ICON_SIZE + 'px';
      el.style.margin = (-ICON_SIZE / 2) + 'px 0 0 ' + (-ICON_SIZE / 2) + 'px';
      el.style.background = cfg.colors[i % cfg.colors.length];
      layer.appendChild(el);
      return { el: el, timeline: null };
    });

    var mouse = { x: -999, y: -999 };
    var cache = { x: 0, y: 0 };       // 平滑跟随位置（lerp）
    var lastShow = { x: 0, y: 0 };    // 上次浮现图标时鼠标位置
    var pos = 0, z = 1, started = false;

    function dist(a, b) {
      var dx = a.x - b.x, dy = a.y - b.y;
      return Math.sqrt(dx * dx + dy * dy);
    }

    // Web Animations API：从缓存位置 → 鼠标位置 → 淡出上飘
    function showNext() {
      pos = (pos + 1) % items.length;
      var item = items[pos];
      var el = item.el;
      if (el.animate) {
        if (item.timeline) item.timeline.cancel();
        el.style.zIndex = ++z;
        item.timeline = el.animate([
          { opacity: 0, transform: 'translate3d(' + cache.x + 'px,' + cache.y + 'px,0) scale(.45) rotate(-18deg)' },
          { opacity: 1, transform: 'translate3d(' + mouse.x + 'px,' + mouse.y + 'px,0) scale(1) rotate(0deg)', offset: 0.42 },
          { opacity: 1, transform: 'translate3d(' + mouse.x + 'px,' + (mouse.y - 6) + 'px,0) scale(1) rotate(0deg)', offset: 0.6 },
          { opacity: 0, transform: 'translate3d(' + mouse.x + 'px,' + (mouse.y - 34) + 'px,0) scale(.28) rotate(16deg)' }
        ], {
          duration: 900,
          easing: 'cubic-bezier(.22,.68,.24,1)',
          fill: 'forwards'
        });
      } else {
        // 降级：直接定位 + CSS 动画
        el.style.zIndex = ++z;
        el.style.left = mouse.x + 'px';
        el.style.top = mouse.y + 'px';
        el.classList.remove('fallback-pop');
        void el.offsetWidth;
        el.classList.add('fallback-pop');
      }
      lastShow = { x: mouse.x, y: mouse.y };
    }

    function loop() {
      cache.x += (mouse.x - cache.x) * 0.12;
      cache.y += (mouse.y - cache.y) * 0.12;
      if (dist(mouse, lastShow) > THRESHOLD) showNext();
      requestAnimationFrame(loop);
    }

    function onMove(e) {
      var p = e.touches ? e.touches[0] : e;
      mouse.x = p.clientX;
      mouse.y = p.clientY;
      if (!started) {
        started = true;
        cache.x = mouse.x;
        cache.y = mouse.y;
        lastShow = { x: mouse.x, y: mouse.y };
        requestAnimationFrame(loop);
      }
    }
    window.addEventListener('mousemove', onMove, { passive: true });
    window.addEventListener('touchmove', onMove, { passive: true });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
