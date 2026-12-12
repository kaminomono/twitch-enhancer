// 直播觀看人數（僅直播中）
//   來源：頻道資訊區的 [data-a-target="animated-channel-viewers-count"]（滿版時該區塊只是被播放器蓋住，仍會更新）
//         找不到時用 GQL 的 viewersCount（約 1 分鐘更新一次）
TWE.viewers = (() => {
  const S = () => TWE.settings;
  const POS = ['tl', 'tr', 'bl', 'br'];

  function readCount(info) {
    const el = document.querySelector('[data-a-target="animated-channel-viewers-count"]');
    const m = el ? (el.textContent || '').match(/\d[\d,，.]*/) : null;
    if (m) {
      const n = parseInt(m[0].replace(/[,，.]/g, ''), 10);
      if (Number.isFinite(n)) return n;
    }
    return Number.isFinite(info.viewers) ? info.viewers : null;
  }

  function removeAll() {
    ['twe-viewers', 'twe-viewers-ov'].forEach((id) => {
      const x = document.getElementById(id);
      if (x) x.remove();
    });
  }

  function update() {
    const info = TWE.state && TWE.state.info;
    const s = S();
    if (!s || !TWE.util.isWatchPage() || !info || info.key !== TWE.state.pageKey || !info.isLive) {
      removeAll();
      return;
    }
    const n = readCount(info);
    const text = n === null ? '' : '👁 ' + n.toLocaleString('en-US');

    // 控制列（放在直播時間後面）
    let bar = document.getElementById('twe-viewers');
    const lc = TWE.util.controls('left');
    if (s.viewersInBar && text && lc) {
      if (!bar) { bar = document.createElement('span'); bar.id = 'twe-viewers'; bar.className = 'twe-bar-text'; }
      if (lc.lastChild !== bar) lc.appendChild(bar);
      if (bar.textContent !== text) bar.textContent = text;
    } else if (bar) bar.remove();

    // 影片角落常駐疊加
    let ov = document.getElementById('twe-viewers-ov');
    const host = TWE.util.playerRoot();
    const want = s.viewersOverlay && text && host && (!s.viewersOverlayFpOnly || TWE.layout.isActive());
    if (want) {
      if (!ov || ov.parentElement !== host) {
        if (ov) ov.remove();
        ov = document.createElement('div');
        ov.id = 'twe-viewers-ov';
        host.appendChild(ov);
      }
      const pos = POS.includes(s.viewersOverlayPos) ? s.viewersOverlayPos : 'tl';
      if (ov.dataset.pos !== pos) ov.dataset.pos = pos;
      if (ov.textContent !== text) ov.textContent = text;
    } else if (ov) ov.remove();
  }

  setInterval(update, 1000);

  return { reset: removeAll, onSettings: update };
})();
