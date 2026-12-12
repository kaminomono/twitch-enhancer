// 網頁內滿版：播放器填滿視窗，聊天室固定在右側（與 yt-enhancer 相同的操作方式）
//   播放器：.persistent-player（Twitch 換頁時會縮成迷你播放器的同一個元素）
//   聊天室：.channel-root__right-column（直播與 VOD 相同；Twitch 本身以 transform 定位，滿版時改為 fixed）
TWE.layout = (() => {
  const root = document.documentElement;
  let active = false;
  let manualExitFor = null;     // 手動離開滿版的頁面，同一個頁面不再自動進入
  let chatHidden = null;        // null = 進入滿版時套用預設值
  let chatExpandTried = false;  // 每個頁面只嘗試展開一次被收合的聊天室
  let lastSig = '';
  let resizer = null;

  const S = () => TWE.settings;
  const chatCol = () => document.querySelector('.channel-root__right-column');

  function hasChat() {
    const c = chatCol();
    return !!c && c.classList.contains('channel-root__right-column--expanded');
  }

  // 依視窗寬度 × 比例計算，再套用最小 / 最大寬度
  function chatWidthPx() {
    const s = S();
    let w = Math.round(window.innerWidth * (Number(s.chatWidthRatio) || 20) / 100);
    if (s.chatMaxWidth > 0) w = Math.min(w, s.chatMaxWidth);
    w = Math.max(w, Number(s.chatMinWidth) || 0);
    return Math.min(w, Math.round(window.innerWidth * 0.7));   // 視窗過窄時仍保留播放器空間
  }

  function fireResize() {
    window.dispatchEvent(new Event('resize'));
    setTimeout(() => window.dispatchEvent(new Event('resize')), 300);
  }

  function ensureResizer() {
    if (resizer && document.body.contains(resizer)) return;
    resizer = document.createElement('div');
    resizer.id = 'twe-chat-resizer';
    resizer.title = '拖曳調整聊天室寬度';
    document.body.appendChild(resizer);
    resizer.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      const overlay = document.createElement('div');   // 覆蓋層避免播放器 / 聊天室吃掉滑鼠事件
      overlay.id = 'twe-drag-overlay';
      document.body.appendChild(overlay);
      resizer.classList.add('dragging');
      let raf = 0;
      let width = chatWidthPx();
      const move = (ev) => {
        const max = Math.min(S().chatMaxWidth > 0 ? S().chatMaxWidth : Infinity, window.innerWidth * 0.7);
        width = Math.round(Math.min(Math.max(window.innerWidth - ev.clientX, Number(S().chatMinWidth) || 200), max));
        if (raf) return;
        raf = requestAnimationFrame(() => {
          raf = 0;
          root.style.setProperty('--twe-chat-w', width + 'px');
          window.dispatchEvent(new Event('resize'));
        });
      };
      const up = () => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        overlay.remove();
        resizer.classList.remove('dragging');
        // 換算成比例後記住（取到小數一位），各螢幕共用
        const ratio = Math.round(width / window.innerWidth * 1000) / 10;
        TWE.settings.chatWidthRatio = ratio;
        chrome.storage.local.set({ chatWidthRatio: ratio });
        lastSig = '';
        apply();
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
    });
  }

  function apply() {
    const fs = !!document.fullscreenElement;            // 原生全螢幕（F）時暫停滿版樣式
    const on = active && !fs && TWE.util.isWatchPage();

    // 聊天室被 Twitch 收合時，第一次進入滿版自動展開一次
    if (on && !chatHidden && !hasChat() && !chatExpandTried && chatCol()) {
      const btn = document.querySelector('[data-a-target="right-column__toggle-collapse-btn"]');
      if (btn) btn.click();
      chatExpandTried = true;
    }
    const showChat = on && hasChat() && !chatHidden;
    const w = showChat ? chatWidthPx() : 0;
    const sig = [on, showChat, w].join('|');
    if (sig === lastSig) return;
    lastSig = sig;

    if (on) ensureResizer();
    root.classList.toggle('twe-fp', on);
    root.classList.toggle('twe-fp-nochat', !showChat);
    root.style.setProperty('--twe-chat-w', w + 'px');
    fireResize();
  }

  function enter() {
    if (!TWE.util.isWatchPage()) return;
    if (chatHidden === null) chatHidden = !S().chatVisibleDefault;
    active = true;
    apply();
  }

  function exit(manual) {
    if (manual) manualExitFor = TWE.state.pageKey;
    active = false;
    chatHidden = null;
    apply();
  }

  function toggle() {
    if (!S().enableLayout) return;
    if (active) exit(true);
    else { manualExitFor = null; enter(); }
  }

  function toggleChat() {
    if (!active || !S().enableLayout) return;
    chatHidden = !chatHidden;
    if (!chatHidden) chatExpandTried = false;   // 要顯示時，若被 Twitch 收合就再展開一次
    apply();
  }

  function whitelisted(info) {
    if (!S().whitelistEnabled) return true;
    const list = S().whitelist.split(/\r?\n/).map((s) => s.trim().toLowerCase().replace(/^.*twitch\.tv\//, '').replace(/[/?#].*$/, '')).filter(Boolean);
    if (!list.length) return true;
    return !!info.login && list.includes(info.login.toLowerCase());
  }

  function eligible() {
    const info = TWE.state.info;
    const key = TWE.state.pageKey;
    if (!info || !info.loaded || info.key !== key || manualExitFor === key) return false;
    if (info.kind === 'channel' ? !(info.isLive && S().autoOnLive) : !S().autoOnVod) return false;   // 離線頻道頁不進入
    if (!whitelisted(info)) return false;
    const v = TWE.util.getVideo();
    return !!v && v.readyState >= 2;
  }

  function tick() {
    if (!S().enableLayout || !TWE.util.isWatchPage()) {
      if (active) exit(false);
      return;
    }
    if (!active && S().autoFullpage && eligible()) enter();
    else apply();                                         // 聊天室可能稍後才出現
  }

  function onPageChange() {
    chatExpandTried = false;
    if (active) exit(false);                              // 換頁後依新頁面條件重新判斷
  }

  function onSettings() { lastSig = ''; apply(); }

  document.addEventListener('fullscreenchange', () => { lastSig = ''; apply(); });
  window.addEventListener('resize', () => { if (active) apply(); });

  return { tick, toggle, toggleChat, onPageChange, onSettings, isActive: () => active };
})();
