// 把 MAIN world（main-world/player-bridge.js）需要的設定鏡像到 localStorage「twe:cfg」，變更時發 twe:cfg 事件即時套用
(() => {
  const pick = (s) => ({
    quality: s.enableQuality ? s.quality : '',
    qualityRestore: !!s.qualityRestore,
    catchUp: !!s.enableCatchUp,
    catchUpThreshold: Number(s.catchUpThreshold) || 6,
    catchUpTarget: Number(s.catchUpTarget) || 2
  });
  function push(s) {
    const json = JSON.stringify(pick(s));
    try { localStorage.setItem('twe:cfg', json); } catch (e) { /* ignore */ }
    document.dispatchEvent(new CustomEvent('twe:cfg', { detail: json }));
  }
  TWE.loadSettings().then(push);
  chrome.storage.onChanged.addListener((c, area) => {
    if (area !== 'local' || Object.keys(c).every((k) => k === 'tsData' || k === 'updateInfo')) return;
    TWE.loadSettings().then(push);
  });
})();
