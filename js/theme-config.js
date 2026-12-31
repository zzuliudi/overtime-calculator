/* ============================================================
   🎨 主题配置中心
   ------------------------------------------------------------
   给朋友发主题，主要改这里：
   1) active  —— 朋友打开「不带参数」的链接/文件时看到的主题。
                 你想发哪个主题，就把它设成哪个。
   2) allowed —— 允许通过 ?theme=xxx 访问的主题列表。
                 想给不同朋友发不同主题，就把这些主题 id 放进来；
                 发之前把不想让对方看到的 id 删掉，对方即使手动改
                 链接参数，也会自动回退到 active 主题。
   3) themes  —— 所有保留的主题。新增主题时在这里加一项即可。
   ============================================================ */
window.THEME_CONFIG = {

  // 对外发布的默认主题（朋友直接打开文件时看到它）
  // 设为 '' 表示正常主题（非节日，不加载任何主题 CSS 与装饰）
  active: 'newday',

  // 允许通过链接参数访问的主题
  // 例：想只让朋友看到圣诞主题，就改成 ['christmas']
  allowed: ['christmas', 'newyear', 'newday'],

  themes: {
    christmas: {
      name: '圣诞',
      icon: '🎄',
      greeting: '🎅 Merry Christmas · 圣诞加班季',
      footer: '🎄 Merry Christmas & Happy New Year',
      footerSub: '愿每一分钟加班，都被温柔而准确地计算 ✨',
      css: 'css/themes/christmas.css',
      decor: 'snow'          // 飘雪
    },

    newyear: {
      name: '新年',
      icon: '🧧',
      greeting: '🧨 新年快乐 · 开工大吉',
      footer: '🧧 新年快乐 · 万事顺遂',
      footerSub: '新的一年，愿加班少一点，收获多一点 🎉',
      css: 'css/themes/newyear.css',
      decor: 'sparkle'       // 金色星屑
    },

    newday: {
      name: '元旦',
      icon: '🎊',
      greeting: '🎊 元旦快乐 · 2027 元气满满',
      footer: '🎊 元旦快乐 · 奔向新一年',
      footerSub: '新的一天，新的开始，活力满格向前冲 ✨',
      css: 'css/themes/newday.css',
      decor: 'confetti'      // 彩色纸屑
    }

    /* ── 后续新增主题示例（复制模板并在上方加一项）──
    qingming: {
      name: '清明',
      icon: '🌿',
      greeting: '🌿 清明 · 万物皆洁齐',
      footer: '🌿 清明时节 · 清朗明净',
      footerSub: '慎终追远，也别忘了好好生活',
      css: 'css/themes/qingming.css',
      decor: 'rain'          // 需在 js/theme.js 的 DECOR 表里加对应类型
    },
    labor: { ... }
    ── */
  }
};
