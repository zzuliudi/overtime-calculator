/* ============================================================
   🧧 新年主题 · 互动彩蛋层
   - 仅在 ACTIVE_THEME === 'newyear' 时激活，其它主题零影响
   - 福气页：抽新年签 / 电子烟花 / 电子鞭炮 / 灯笼彩蛋
   - 小游戏页：红包雨 / 福气大转盘 / 猜灯谜
   - 氛围动画：顶部悬挂灯笼 / 稀疏金元宝飘落
   - 不改任何原有计算逻辑、元素 ID 与数据结构
   - ?nointeractive=1 可关闭本层（截图/调试用）
   ============================================================ */
(function () {
  'use strict';

  if (window.ACTIVE_THEME !== 'newyear') return;
  var qs = new URLSearchParams(location.search);
  if (qs.get('nointeractive') === '1') return;

  var reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  var link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = 'css/themes/newyear-interactive.css';
  document.head.appendChild(link);

  /* ── 数据 ── */
  var FORTUNES = [
    { level: '上上签', sign: '签', text: '今日准点下班，老板亲自批准 🎉' },
    { level: '上上签', sign: '发', text: '本月目标提前达成，奖金翻倍 💰' },
    { level: '上签',   sign: '顺', text: '加班有惊喜，调休有着落 🧧' },
    { level: '上签',   sign: '旺', text: '遇到懂你的产品，需求不再改 🎊' },
    { level: '中签',   sign: '稳', text: '咖啡续命中，好运在路上 ☕' },
    { level: '中签',   sign: '闲', text: '摸鱼五分钟，元气一整天 🐟' },
    { level: '小吉',   sign: '吉', text: '通勤一路绿灯，电梯刚好等到 🚀' },
    { level: '平安签', sign: '安', text: '少加班，多睡觉，身体是革命本钱 🌙' },
    { level: '彩蛋签', sign: '福', text: '抽到隐藏款：今天的需求一次过 ✨' }
  ];
  var WHEEL_PRIZES = [
    '上上签 · 准点下班', '红包 8.88 元', '咖啡续命一杯', '需求一次过',
    '奖金翻倍', '福气满满', '早点休息', '好运连连'
  ];
  var WHEEL_EMOJIS = ['🎉', '🧧', '☕', '🎊', '💰', '🏮', '🌙', '✨'];
  var RIDDLES = [
    { q: '身穿红衣裳，过年人人忙，贴在门两边，祝福保平安（打一物）', opts: ['春联', '灯笼', '福字'], a: 0 },
    { q: '红红口袋挂门前，夜里发光喜气连，过年过节它最忙（打一物）', opts: ['红包', '灯笼', '对联'], a: 1 },
    { q: '白白一片天上落，过年添喜小朋友乐，点了它就噼啪响（打一物）', opts: ['雪花', '鞭炮', '饺子'], a: 1 },
    { q: '红的皮白的馅，除夕夜里全家见，吃了它呀不孤单（打一物）', opts: ['汤圆', '月饼', '饺子'], a: 2 },
    { q: '红纸包着压岁钱，长辈见了笑着给，小孩拿到乐开颜（打一物）', opts: ['红包', '信封', '钱包'], a: 0 },
    { q: '不用吃饭不用睡，天天陪你到天黑，你走它也走（打一物）', opts: ['福字', '影子', '灯笼'], a: 1 }
  ];
  var PACKET_AMOUNTS = ['8.88', '18.88', '66.66', '88.88', '6.66', '28.88', '188.88', '0.01'];

  /* ── 本地计数（按天清零） ── */
  function today() {
    var d = new Date();
    return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  }
  function readCount(key) {
    try {
      var d = JSON.parse(localStorage.getItem(key) || '{}');
      return d.date === today() ? (d.n || 0) : 0;
    } catch (e) { return 0; }
  }
  function bumpCount(key) {
    var n = readCount(key) + 1;
    try { localStorage.setItem(key, JSON.stringify({ date: today(), n: n })); } catch (e) {}
    return n;
  }

  /* ── 构建 UI ── */
  var fab = document.createElement('div');
  fab.className = 'ny-fab';
  fab.id = 'nyFab';
  fab.setAttribute('role', 'button');
  fab.setAttribute('tabindex', '0');
  fab.setAttribute('aria-label', '打开新年福袋');
  fab.innerHTML = '<span class="ny-fab-ico">🧧</span><span class="ny-fab-tag">福袋</span>';
  document.body.appendChild(fab);

  var wheelCells = '';
  for (var w = 0; w < 8; w++) {
    var a = w * 45 + 22.5;
    wheelCells += '<span class="ny-wheel-emoji" style="transform:rotate(' + a + 'deg) translateY(-33px) rotate(' + (-a) + 'deg)">' + WHEEL_EMOJIS[w] + '</span>';
  }

  var panel = document.createElement('div');
  panel.className = 'ny-panel';
  panel.id = 'nyPanel';
  panel.setAttribute('aria-hidden', 'true');
  panel.innerHTML =
    '<div class="ny-panel-head">' +
      '<span class="ny-panel-title">🧧 新年福袋</span>' +
      '<div class="ny-lanterns" aria-label="点击灯笼摇一摇">' +
        '<button type="button" class="ny-lantern" title="点我摇一摇">🏮</button>' +
        '<button type="button" class="ny-lantern" title="点我摇一摇">🏮</button>' +
        '<button type="button" class="ny-lantern" title="点我摇一摇">🏮</button>' +
      '</div>' +
      '<button type="button" class="ny-panel-close" aria-label="收起">✕</button>' +
    '</div>' +
    '<div class="ny-tabs">' +
      '<button type="button" class="ny-tab active" data-tab="bless">🎁 福气</button>' +
      '<button type="button" class="ny-tab" data-tab="game">🎮 小游戏</button>' +
    '</div>' +
    '<div class="ny-view active" id="nyViewBless">' +
      '<div class="ny-panel-body">' +
        '<div class="ny-tip">点一下，讨个好彩头 · 今日已抽 <b id="nyCount">' + readCount('nyFortune') + '</b> 签</div>' +
        '<div class="ny-actions">' +
          '<button type="button" class="ny-act" data-act="draw"><span>🎋</span>抽新年签</button>' +
          '<button type="button" class="ny-act" data-act="fw"><span>🎆</span>放烟花</button>' +
          '<button type="button" class="ny-act" data-act="cracker"><span>🧨</span>放鞭炮</button>' +
        '</div>' +
        '<div class="ny-result" id="nyResult">' +
          '<div class="ny-sign" id="nySign">福</div>' +
          '<div class="ny-result-text" id="nyResultText">点击「抽新年签」，看看你的新年加班运势～</div>' +
        '</div>' +
      '</div>' +
    '</div>' +
    '<div class="ny-view" id="nyViewGame">' +
      '<div class="ny-panel-body">' +
        '<div class="ny-game">' +
          '<div class="ny-game-head"><span>🧧 红包雨</span><span class="ny-game-score" id="nyPacketScore">今日拆 ' + readCount('nyPacket') + ' 个</span></div>' +
          '<button type="button" class="ny-game-btn" data-act="rain">开始红包雨 🧧</button>' +
          '<div class="ny-game-fb" id="nyRainFb">点一下，满屏红包落下来，拆开有惊喜！</div>' +
        '</div>' +
        '<div class="ny-game">' +
          '<div class="ny-game-head"><span>🎡 福气大转盘</span><span class="ny-game-score">手气如何？</span></div>' +
          '<div class="ny-wheel-wrap"><div class="ny-wheel" id="nyWheel">' + wheelCells + '</div><div class="ny-wheel-pin"></div></div>' +
          '<button type="button" class="ny-game-btn" data-act="spin">转一次 🎯</button>' +
          '<div class="ny-game-fb" id="nyWheelResult">点「转一次」抽取你的新年福气</div>' +
        '</div>' +
        '<div class="ny-game">' +
          '<div class="ny-game-head"><span>🏮 猜灯谜</span><span class="ny-game-score" id="nyRiddleScore">答对 ' + readCount('nyRiddle') + ' 题</span></div>' +
          '<div class="ny-riddle-q" id="nyRiddleQ">灯谜加载中…</div>' +
          '<div class="ny-riddle-opts" id="nyRiddleOpts"></div>' +
          '<div class="ny-game-fb" id="nyRiddleFb">选一个答案试试看～</div>' +
          '<button type="button" class="ny-game-btn ghost" data-act="riddleNext">换一题 🔄</button>' +
        '</div>' +
      '</div>' +
    '</div>';
  document.body.appendChild(panel);

  /* ── 标签切换 ── */
  var tabs = panel.querySelectorAll('.ny-tab');
  Array.prototype.forEach.call(tabs, function (tab) {
    tab.addEventListener('click', function () {
      Array.prototype.forEach.call(tabs, function (t) { t.classList.toggle('active', t === tab); });
      panel.querySelector('#nyViewBless').classList.toggle('active', tab.getAttribute('data-tab') === 'bless');
      panel.querySelector('#nyViewGame').classList.toggle('active', tab.getAttribute('data-tab') === 'game');
    });
  });

  /* ── 开合面板 ── */
  function setPanel(open) {
    panel.classList.toggle('open', open);
    fab.classList.toggle('open', open);
    panel.setAttribute('aria-hidden', open ? 'false' : 'true');
  }
  function togglePanel() { setPanel(!panel.classList.contains('open')); }
  fab.addEventListener('click', togglePanel);
  fab.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); togglePanel(); }
  });
  panel.querySelector('.ny-panel-close').addEventListener('click', function () { setPanel(false); });
  document.addEventListener('click', function (e) {
    if (!panel.classList.contains('open')) return;
    if (panel.contains(e.target) || fab.contains(e.target)) return;
    if (e.target.closest && e.target.closest('.ny-rain-layer')) return;  // 红包雨不算面板外点击
    setPanel(false);
  });

  /* ── 电子烟花 canvas ── */
  var fwCanvas = null, fwCtx = null, fwParticles = [], fwRAF = null;
  function ensureCanvas() {
    if (fwCanvas) return;
    fwCanvas = document.createElement('canvas');
    fwCanvas.className = 'ny-fw-canvas';
    document.body.appendChild(fwCanvas);
    fwCtx = fwCanvas.getContext('2d');
    fwCanvas.width = window.innerWidth;
    fwCanvas.height = window.innerHeight;
    window.addEventListener('resize', function () {
      if (!fwCanvas) return;
      fwCanvas.width = window.innerWidth;
      fwCanvas.height = window.innerHeight;
    });
  }
  function burst(x, y) {
    var colors = ['#e60012', '#ffd700', '#ff8c00', '#fff4c2', '#ff5e7e', '#fff'];
    var total = reduceMotion ? 18 : 42;
    for (var i = 0; i < total; i++) {
      var a = Math.random() * Math.PI * 2, sp = 2 + Math.random() * 4.5;
      fwParticles.push({
        x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: 1, size: 1.6 + Math.random() * 2.2,
        color: colors[(Math.random() * colors.length) | 0]
      });
    }
  }
  function fwLoop() {
    if (!fwCtx || !fwCanvas) { fwRAF = null; return; }
    fwCtx.clearRect(0, 0, fwCanvas.width, fwCanvas.height);
    for (var i = fwParticles.length - 1; i >= 0; i--) {
      var p = fwParticles[i];
      p.x += p.vx; p.y += p.vy; p.vy += 0.045; p.vx *= 0.992; p.life -= 0.011;
      if (p.life <= 0) { fwParticles.splice(i, 1); continue; }
      fwCtx.globalAlpha = Math.max(0, p.life);
      fwCtx.fillStyle = p.color;
      fwCtx.beginPath();
      fwCtx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      fwCtx.fill();
    }
    fwCtx.globalAlpha = 1;
    if (fwParticles.length) {
      fwRAF = requestAnimationFrame(fwLoop);
    } else {
      cancelAnimationFrame(fwRAF); fwRAF = null;
      fwCanvas.remove(); fwCanvas = null; fwCtx = null;
    }
  }
  function celebrate() {
    if (reduceMotion) return;
    ensureCanvas();
    burst(window.innerWidth * 0.5, window.innerHeight * 0.4);
    if (!fwRAF) fwRAF = requestAnimationFrame(fwLoop);
  }

  /* ── 福气：抽签 / 烟花 / 鞭炮 ── */
  var signEl = document.getElementById('nySign');
  var textEl = document.getElementById('nyResultText');
  function drawFortune() {
    var f = FORTUNES[(Math.random() * FORTUNES.length) | 0];
    var result = document.getElementById('nyResult');
    result.classList.remove('flip');
    void result.offsetWidth;
    result.classList.add('flip');
    setTimeout(function () {
      signEl.textContent = f.sign;
      textEl.innerHTML = '<b>' + f.level + '</b>　' + f.text;
      document.getElementById('nyCount').textContent = bumpCount('nyFortune');
    }, reduceMotion ? 0 : 240);
  }
  function firework() {
    if (reduceMotion) { textEl.textContent = '🎆 烟花绽放（已简化动画）'; return; }
    ensureCanvas();
    for (var b = 0; b < 3; b++) {
      (function (n) {
        setTimeout(function () {
          if (!fwCanvas) return;
          burst(fwCanvas.width * (0.2 + Math.random() * 0.6), fwCanvas.height * (0.18 + Math.random() * 0.3));
          if (!fwRAF) fwRAF = requestAnimationFrame(fwLoop);
        }, n * 280);
      })(b);
    }
    textEl.textContent = '🎆 新年烟花为你绽放！';
  }
  function firecracker() {
    if (reduceMotion) { textEl.textContent = '🧨 鞭炮响啦！新年快乐！'; return; }
    var layer = document.createElement('div');
    layer.className = 'ny-cracker-layer';
    layer.setAttribute('aria-hidden', 'true');
    var chars = ['🧨', '🎉', '✨', '🎊', '🧧', '🏮'];
    for (var i = 0; i < 22; i++) {
      var s = document.createElement('i');
      s.textContent = chars[(Math.random() * chars.length) | 0];
      s.style.left = (Math.random() * 96 + 2) + '%';
      s.style.animationDelay = (Math.random() * 0.9) + 's';
      s.style.animationDuration = (1.5 + Math.random() * 1.3) + 's';
      layer.appendChild(s);
    }
    document.body.appendChild(layer);
    setTimeout(function () { layer.remove(); }, 3400);
    textEl.textContent = '🧨 噼里啪啦，新年快乐！';
  }

  /* ── 小游戏 1：红包雨 ── */
  var rainActive = false;
  function packetRain() {
    if (rainActive) return;
    rainActive = true;
    var fb = document.getElementById('nyRainFb');
    fb.textContent = '红包来啦！点开任意红包拆惊喜 🧧';
    var layer = document.createElement('div');
    layer.className = 'ny-rain-layer';
    layer.setAttribute('aria-hidden', 'true');
    var total = reduceMotion ? 1 : 12;
    var opened = false;
    function finish() {
      if (!layer.parentNode) return;
      layer.classList.add('fade-out');
      setTimeout(function () { if (layer.parentNode) layer.remove(); rainActive = false; }, 500);
    }
    for (var i = 0; i < total; i++) {
      (function (n) {
        var p = document.createElement('button');
        p.type = 'button';
        p.className = 'ny-rain-packet';
        p.textContent = '🧧';
        p.style.left = (Math.random() * 88 + 4) + '%';
        p.style.animationDelay = (n * 0.12) + 's';
        p.style.animationDuration = (2.1 + Math.random() * 0.9) + 's';
        p.setAttribute('aria-label', '拆红包');
        p.addEventListener('click', function () {
          if (opened) return;
          opened = true;
          var amt = PACKET_AMOUNTS[(Math.random() * PACKET_AMOUNTS.length) | 0];
          p.classList.add('opened');
          p.innerHTML = '<span class="ny-packet-amt">' + (amt === '0.01' ? '1分' : '¥' + amt) + '</span>';
          document.getElementById('nyPacketScore').textContent = '今日拆 ' + bumpCount('nyPacket') + ' 个';
          fb.innerHTML = amt === '0.01'
            ? '哈哈哈拆到「1 分钱」😝 明年一定暴富！'
            : '🧧 拆到 <b>¥' + amt + '</b>！新年好彩头～';
          celebrate();
          setTimeout(finish, 1400);
        });
        layer.appendChild(p);
      })(i);
    }
    document.body.appendChild(layer);
    setTimeout(finish, 4200);
  }

  /* ── 小游戏 2：福气大转盘 ── */
  var wheelEl = document.getElementById('nyWheel');
  var wheelAngle = 0, spinning = false;
  function spinWheel() {
    if (spinning) return;
    spinning = true;
    var fb = document.getElementById('nyWheelResult');
    fb.textContent = '转动中，好运将至…';
    var idx = (Math.random() * WHEEL_PRIZES.length) | 0;
    if (reduceMotion) {
      fb.innerHTML = '🎁 抽到 <b>' + WHEEL_PRIZES[idx] + '</b>！';
      spinning = false;
      return;
    }
    var delta = (360 - idx * 45 - 22.5 + 360) % 360;
    wheelAngle += 360 * 5 + delta;
    wheelEl.style.transition = 'transform 3.1s cubic-bezier(.17,.67,.16,1)';
    wheelEl.style.transform = 'rotate(' + wheelAngle + 'deg)';
    setTimeout(function () {
      fb.innerHTML = '🎁 抽到 <b>' + WHEEL_PRIZES[idx] + '</b>！';
      spinning = false;
      celebrate();
    }, 3200);
  }

  /* ── 小游戏 3：猜灯谜 ── */
  var curRiddle = null, riddleLocked = false;
  function showRiddle() {
    curRiddle = RIDDLES[(Math.random() * RIDDLES.length) | 0];
    riddleLocked = false;
    document.getElementById('nyRiddleQ').textContent = curRiddle.q;
    var box = document.getElementById('nyRiddleOpts');
    box.innerHTML = '';
    curRiddle.opts.forEach(function (opt, i) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'ny-riddle-opt';
      b.textContent = opt;
      b.setAttribute('data-i', i);
      box.appendChild(b);
    });
    document.getElementById('nyRiddleFb').textContent = '选一个答案试试看～';
  }
  function answerRiddle(btn) {
    if (riddleLocked || !curRiddle) return;
    riddleLocked = true;
    var i = parseInt(btn.getAttribute('data-i'), 10);
    var opts = document.querySelectorAll('#nyRiddleOpts .ny-riddle-opt');
    var fb = document.getElementById('nyRiddleFb');
    if (i === curRiddle.a) {
      btn.classList.add('correct');
      fb.textContent = '🎉 答对啦！真聪明，新年福气 +1～';
      document.getElementById('nyRiddleScore').textContent = '答对 ' + bumpCount('nyRiddle') + ' 题';
      celebrate();
    } else {
      btn.classList.add('wrong');
      if (opts[curRiddle.a]) opts[curRiddle.a].classList.add('right');
      fb.textContent = '差一点点～ 正确答案是「' + curRiddle.opts[curRiddle.a] + '」，换一题再战！';
    }
  }
  showRiddle();

  /* ── 面板事件委托 ── */
  panel.addEventListener('click', function (e) {
    var opt = e.target.closest('.ny-riddle-opt');
    if (opt) { answerRiddle(opt); return; }
    var btn = e.target.closest('.ny-act, .ny-game-btn');
    if (!btn) return;
    var act = btn.getAttribute('data-act');
    if (act === 'draw') drawFortune();
    else if (act === 'fw') firework();
    else if (act === 'cracker') firecracker();
    else if (act === 'rain') packetRain();
    else if (act === 'spin') spinWheel();
    else if (act === 'riddleNext') showRiddle();
    btn.classList.remove('pulse');
    void btn.offsetWidth;
    btn.classList.add('pulse');
  });

  /* ── 灯笼彩蛋：点击摇摆 + 飘祝福字 ── */
  Array.prototype.forEach.call(panel.querySelectorAll('.ny-lantern'), function (lan) {
    lan.addEventListener('click', function (e) {
      e.stopPropagation();
      lan.classList.remove('swing');
      void lan.offsetWidth;
      lan.classList.add('swing');
      if (reduceMotion) return;
      var bless = document.createElement('span');
      bless.className = 'ny-bless';
      bless.textContent = ['福', '发', '顺', '旺'][(Math.random() * 4) | 0];
      bless.style.left = (e.clientX - 10) + 'px';
      bless.style.top = (e.clientY - 10) + 'px';
      document.body.appendChild(bless);
      setTimeout(function () { bless.remove(); }, 1200);
    });
  });

  /* ── 氛围动画：顶部悬挂灯笼 + 稀疏金元宝 ── */
  if (!reduceMotion) {
    var header = document.querySelector('.app-header .container');
    if (header) {
      var hang = document.createElement('div');
      hang.className = 'ny-hang-lanterns';
      hang.setAttribute('aria-hidden', 'true');
      hang.innerHTML = '<span>🏮</span><span>🏮</span>';
      header.appendChild(hang);
    }
    var amb = document.createElement('div');
    amb.className = 'ny-ambient-layer';
    amb.setAttribute('aria-hidden', 'true');
    document.body.appendChild(amb);
    function dropIngot() {
      var ingot = document.createElement('i');
      ingot.textContent = ['💰', '✨', '🧧'][(Math.random() * 3) | 0];
      ingot.style.left = (Math.random() * 94 + 2) + '%';
      ingot.style.animationDuration = (8 + Math.random() * 4) + 's';
      amb.appendChild(ingot);
      setTimeout(function () { ingot.remove(); }, 13000);
    }
    setTimeout(dropIngot, 2000);
    setInterval(dropIngot, 6000);
  }
})();
