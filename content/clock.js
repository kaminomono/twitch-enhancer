// 直播時間顯示（放在播放器左側控制列，音量後面）
//   直播中：已開台時長（目前畫面）＋目前畫面的實際時刻（現在 − 播放器回報的直播延遲）
//   VOD：開始錄影時間 + 播放位置 = 目前畫面的實際時刻
TWE.clock = (() => {
  const S = () => TWE.settings;
  let busy = false;

  function remove() {
    const x = document.getElementById('twe-clock');
    if (x) x.remove();
  }

  function ensure() {
    const lc = TWE.util.controls('left');
    if (!lc) return null;
    let el = document.getElementById('twe-clock');
    if (!el || el.parentElement !== lc) {
      if (el) el.remove();
      el = document.createElement('span');
      el.id = 'twe-clock';
      el.className = 'twe-bar-text';
      lc.appendChild(el);
    }
    return el;
  }

  async function update() {
    if (busy) return;
    busy = true;
    try { await render(); } finally { busy = false; }
  }

  async function render() {
    const info = TWE.state && TWE.state.info;
    if (!S() || !S().enableClock || !TWE.util.isWatchPage() || !info || !info.loaded ||
        info.key !== TWE.state.pageKey || !info.start || !(info.isLive || info.kind === 'vod')) {
      remove();
      return;
    }
    const start = Date.parse(info.start);
    const t = await TWE.bridge.call('mediaTime');
    if (!t || isNaN(start)) { remove(); return; }
    const u = TWE.util;
    const fmt = S().clockFormat || TWE.DEFAULTS.clockFormat;
    let text = '(' + u.formatDate(new Date(t * 1000), fmt) + ')';
    if (info.isLive && S().clockUptime) text = u.formatDuration(t - start / 1000) + ' ' + text;
    const node = ensure();
    if (node && node.textContent !== text) node.textContent = text;
  }

  setInterval(update, 500);

  return { reset: remove, onSettings: update };
})();
