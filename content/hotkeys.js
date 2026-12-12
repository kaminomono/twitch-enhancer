// 熱鍵（與 yt-enhancer 相同：F2 滿版、H 聊天室、F4 截圖、F8 動圖、F9 MP4、Z 時間標記）
//   聊天室輸入框（contenteditable）中只接受 F1–F12
TWE.hotkeys = (() => {
  const S = () => TWE.settings;

  const actions = {
    toggleFullpage: () => TWE.layout.toggle(),
    toggleChat: () => TWE.layout.toggleChat(),
    screenshot: () => TWE.screenshot.take(),
    gif: () => TWE.gif.toggle(),
    clip: () => TWE.clip.toggle(),
    timestamp: () => TWE.timestamp.record()
  };

  // 各動作所屬模組的開關
  const enabled = (action) => (action === 'screenshot' ? S().enableScreenshot
    : action === 'gif' ? S().enableGif : action === 'clip' ? S().enableClip
    : action === 'timestamp' ? S().enableTimestamp : S().enableLayout);

  function findAction(e) {
    const map = [['hkScreenshot', 'screenshot'], ['hkGif', 'gif'], ['hkClip', 'clip'], ['hkTimestamp', 'timestamp'], ['hkToggleFullpage', 'toggleFullpage'], ['hkToggleChat', 'toggleChat']];
    for (const [key, action] of map) {
      if (TWE.hotkeyMatches(e, S()[key])) return action;
    }
    return null;
  }

  window.addEventListener('keydown', (e) => {
    if (!S() || !TWE.util.isWatchPage() || e.repeat) return;
    const action = findAction(e);
    if (!action || !enabled(action)) return;
    if (TWE.util.isTyping(e.target) && !/^F\d+$/.test(e.code)) return;
    if (action === 'toggleChat' && !TWE.layout.isActive()) return;   // 非滿版時不攔截
    if (action === 'toggleFullpage' && document.fullscreenElement) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    actions[action]();
  }, true);

  return { actions };
})();
