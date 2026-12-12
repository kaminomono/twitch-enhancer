// 共用工具（ISOLATED world）
TWE.util = (() => {
  const pad = (n, w = 2) => String(Math.floor(n)).padStart(w, '0');
  const WEEK = ['日', '一', '二', '三', '四', '五', '六'];

  // 支援 yyyy MM dd HH mm ss ddd(星期)
  function formatDate(d, fmt) {
    return fmt.replace(/yyyy|MM|dd|HH|mm|ss|ddd/g, (t) => ({
      yyyy: d.getFullYear(), MM: pad(d.getMonth() + 1), dd: pad(d.getDate()),
      HH: pad(d.getHours()), mm: pad(d.getMinutes()), ss: pad(d.getSeconds()),
      ddd: WEEK[d.getDay()]
    }[t]));
  }

  function formatDuration(sec) {
    sec = Math.max(0, Math.floor(sec));
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
  }

  // Windows 非法字元換成底線
  function sanitizeFilename(name) {
    return String(name)
      .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_')
      .replace(/\s+/g, ' ')
      .replace(/[. ]+$/, '')
      .trim()
      .slice(0, 150) || 'screenshot';
  }

  // 非頻道的第一層路徑（與 main-world/player-bridge.js 相同）
  const RESERVED = new Set(('directory videos settings subscriptions inventory wallet drops search downloads jobs p store ' +
    'turbo prime friends messages payments popout moderator u user broadcast following bits team event activate ' +
    'login signup logout privacy terms legal partner creatorcamp products redeem annual-recap embed').split(' '));

  // 目前頁面：{ kind: 'vod', vodId, key } | { kind: 'channel', login, key } | null
  function page() {
    const path = location.pathname;
    let m = path.match(/^\/videos\/(\d+)/);
    if (m) return { kind: 'vod', vodId: m[1], key: 'v:' + m[1] };
    m = path.match(/^\/([A-Za-z0-9_]{1,25})\/?$/);
    if (m && !RESERVED.has(m[1].toLowerCase())) return { kind: 'channel', login: m[1].toLowerCase(), key: 'c:' + m[1].toLowerCase() };
    return null;
  }

  const isWatchPage = () => !!page();

  // 主播放器（換到其他頁面時 Twitch 會縮成右下角迷你播放器，同一個 .persistent-player）
  function playerRoot() {
    return document.querySelector('.persistent-player [data-a-target="video-player"]') ||
      document.querySelector('[data-a-target="video-player"]');
  }

  function getVideo() {
    const r = playerRoot();
    return (r && r.querySelector('video')) || null;
  }

  // 控制列（右側：設定 / 劇院模式 / 全螢幕；左側：播放 / 音量）
  function controls(side) {
    const r = playerRoot();
    return r ? r.querySelector('.player-controls__' + side + '-control-group') : null;
  }

  function isTyping(el) {
    if (!el) return false;
    const tag = el.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
  }

  function toast(msg, isError) {
    const host = playerRoot() || document.body;
    let box = document.getElementById('twe-toast');
    if (!box || box.parentElement !== host) {
      if (box) box.remove();
      box = document.createElement('div');
      box.id = 'twe-toast';
      host.appendChild(box);
    }
    box.textContent = msg;
    box.classList.toggle('twe-error', !!isError);
    box.classList.add('twe-show');
    clearTimeout(box._t);
    box._t = setTimeout(() => box.classList.remove('twe-show'), isError ? 3500 : 1800);
  }

  function beep() {
    try {
      const ctx = new AudioContext();
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = 1200;
      g.gain.setValueAtTime(0.15, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
      o.connect(g).connect(ctx.destination);
      o.start();
      o.stop(ctx.currentTime + 0.13);
      setTimeout(() => ctx.close(), 300);
    } catch (e) { /* ignore */ }
  }

  // 控制列按鈕（截圖 / 動圖 / REC / 標記），依固定順序放在右側控制列最前面
  const BTN_ORDER = ['twe-ss-button', 'twe-gif-button', 'twe-clip-button', 'twe-ts-button'];
  function placeButton(btn, cls) {
    const group = controls('right');
    if (!group) return false;
    const idx = BTN_ORDER.indexOf(cls);
    let after = null;
    for (let i = idx - 1; i >= 0 && !after; i--) after = group.querySelector(':scope > .' + BTN_ORDER[i]);
    group.insertBefore(btn, after ? after.nextSibling : group.firstChild);
    return true;
  }

  function makeButton(cls, html) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'twe-btn ' + cls;
    btn.innerHTML = html;
    return btn;
  }

  return {
    pad, formatDate, formatDuration, sanitizeFilename, page, isWatchPage, playerRoot, getVideo, controls,
    isTyping, toast, beep, placeButton, makeButton
  };
})();
