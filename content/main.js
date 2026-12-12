// 主流程：載入設定、偵測 SPA 換頁、定期更新頻道 / VOD 資訊
(async () => {
  TWE.state = { pageKey: null, info: null };
  TWE.settings = await TWE.loadSettings();

  chrome.storage.onChanged.addListener(async (changes, area) => {
    if (area !== 'local') return;
    // 時間標記資料不是設定：記錄標記或打備註時不重新套用各功能
    if (Object.keys(changes).every((k) => k === 'tsData' || k === 'updateInfo')) return;
    TWE.settings = await TWE.loadSettings();
    TWE.layout.onSettings();
    TWE.screenshot.onSettings();
    TWE.clock.onSettings();
    TWE.viewers.onSettings();
    TWE.gif.onSettings();
    TWE.clip.onSettings();
    TWE.timestamp.onSettings();
  });

  let lastStreamId = null;
  function onNavigate() {
    const pg = TWE.util.page();
    const key = pg ? pg.key : null;
    if (key === TWE.state.pageKey) return;
    TWE.state.pageKey = key;
    TWE.state.info = null;
    lastStreamId = null;
    TWE.layout.onPageChange();
    TWE.clock.reset();
    TWE.viewers.reset();
    TWE.gif.onVideoChange();
    TWE.clip.onVideoChange();
    TWE.extras.onPageChange();
  }

  async function refreshInfo() {
    if (!TWE.state.pageKey) return;
    const info = await TWE.bridge.call('info');
    if (!info || info.key !== TWE.state.pageKey) return;
    // 同一個頻道頁：下播 / 重新開台時直播 ID 會變
    if (info.loaded && lastStreamId !== null && info.streamId !== lastStreamId && TWE.state.info && TWE.state.info.loaded) {
      TWE.gif.onVideoChange();
      TWE.clip.onVideoChange();
    }
    if (info.loaded) lastStreamId = info.streamId || '';
    TWE.state.info = info;
  }

  let lastUrl = '';
  let running = false;
  const loop = async () => {
    if (running) return;
    running = true;
    try {
      if (location.href !== lastUrl) { lastUrl = location.href; onNavigate(); }
      await refreshInfo();
      TWE.layout.tick();
      TWE.screenshot.ensureButton();
      TWE.gif.ensureButton();
      TWE.clip.ensureButton();
    } finally {
      running = false;
    }
  };
  loop();
  setInterval(loop, 1000);
})();
