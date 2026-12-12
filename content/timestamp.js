// 時間標記（與 yt-enhancer 相同的操作方式）
//   觸發：頁面熱鍵（預設 Z）、瀏覽器全域快速鍵 Alt+Shift+Z（background 轉送）、控制列「標記」按鈕、側邊欄「記錄」按鈕
//   時間基準：VOD = 播放位置；直播中 = 已開台時長（目前畫面實際時刻 − 開台時間，對應之後的 VOD 時間）
//   資料存 chrome.storage.local.tsData：
//     { [id]: { id（直播 s<直播ID>／VOD v<VOD ID>）, kind（live / vod）, login, title, author, url, vodId, streamId,
//               isLive, start, created, updated, marks: [{ id, t（秒）, wall（實際時刻 ms，可為 null）, note }] } }
//   清單、備註、複製、匯出在瀏覽器側邊欄（sidepanel/）
TWE.timestamp = (() => {
  const S = () => TWE.settings;
  const MAX_VIDEOS = 300;   // 超過時刪除最久沒更新的

  async function freshInfo() {
    const st = TWE.state;
    if (st && st.info && st.info.loaded && st.info.key === st.pageKey) return st.info;
    const i = await TWE.bridge.call('info');
    return i && i.loaded ? i : null;
  }

  // 目前頁面對應的時間標記 ID（側邊欄用來判斷目前分頁）
  function currentId() {
    const i = TWE.state && TWE.state.info;
    if (!i || !i.loaded || i.key !== TWE.state.pageKey) {
      const pg = TWE.util.page();
      return pg && pg.kind === 'vod' ? 'v' + pg.vodId : null;
    }
    return i.id || null;
  }

  async function record() {
    if (!S().enableTimestamp || !TWE.util.isWatchPage()) return;
    const v = TWE.util.getVideo();
    const info = await freshInfo();
    if (!v || !info || !info.id) {
      TWE.util.toast(info && info.kind === 'channel' && !info.isLive ? '無法記錄：頻道目前沒有直播' : '無法記錄：找不到影片', true);
      return;
    }
    let t, wall = null;
    const mt = await TWE.bridge.call('mediaTime');   // 目前畫面的實際時刻（epoch 秒）
    const start = info.start ? Date.parse(info.start) : NaN;
    if (info.isLive) {
      if (!mt || isNaN(start)) { TWE.util.toast('無法記錄：取不到開台時間', true); return; }
      t = mt - start / 1000;
      wall = Math.round(mt * 1000);
    } else {
      t = v.currentTime;
      if (!isNaN(start)) wall = Math.round(start + t * 1000);
    }
    const lead = Math.max(0, Number(S().tsLead) || 0);
    t = Math.max(0, Math.round((t - lead) * 1000) / 1000);
    if (wall !== null) wall -= lead * 1000;

    const { tsData = {} } = await chrome.storage.local.get('tsData');
    const now = Date.now();
    let id = info.id;
    // 看 VOD 時，若這部 VOD 是之前直播中記過標記的那場，就記在同一筆紀錄裡（時間軸相同）
    if (!info.isLive && info.vodId && !tsData[id]) {
      const liveId = Object.keys(tsData).find((k) => tsData[k].kind === 'live' && tsData[k].vodId === info.vodId);
      if (liveId) id = liveId;
    }
    const entry = tsData[id] || { id, kind: info.isLive ? 'live' : 'vod', created: now, marks: [] };
    entry.login = info.login || entry.login || '';
    entry.author = info.author || entry.author || entry.login;
    entry.title = info.title || entry.title || document.title.replace(/ - Twitch$/, '');
    entry.streamId = info.streamId || entry.streamId || null;
    entry.vodId = info.vodId || entry.vodId || null;
    entry.isLive = entry.kind === 'live';
    entry.start = info.start || entry.start || null;
    entry.url = entry.vodId ? TWE.vodUrl(entry.vodId) : 'https://www.twitch.tv/' + entry.login;
    entry.updated = now;
    entry.marks.push({ id: now.toString(36) + Math.random().toString(36).slice(2, 6), t, wall, note: '' });
    entry.marks.sort((a, b) => a.t - b.t);
    tsData[id] = entry;

    const ids = Object.keys(tsData);
    if (ids.length > MAX_VIDEOS) {
      ids.sort((a, b) => (tsData[a].updated || 0) - (tsData[b].updated || 0))
        .slice(0, ids.length - MAX_VIDEOS).forEach((x) => delete tsData[x]);
    }
    await chrome.storage.local.set({ tsData });
    TWE.util.toast(`已記錄時間標記 ${TWE.tsFormat.comment(t)}（第 ${entry.marks.length} 筆）` +
      (lead ? `，已提前 ${lead} 秒` : ''));
  }

  // 跳到指定時間點（側邊欄點選標記時；只有 VOD 可以跳，Twitch 直播不能倒轉）
  function seek(t) {
    const v = TWE.util.getVideo();
    const i = TWE.state && TWE.state.info;
    if (!v || (i && i.isLive)) return false;
    v.currentTime = Math.max(0, t);
    return true;
  }

  function ensureButton() {
    const want = S() && S().enableTimestamp && S().tsButton && TWE.util.isWatchPage();
    const existing = document.querySelector('[data-a-target="video-player"] .twe-ts-button');
    if (!want) { if (existing) existing.remove(); return; }
    if (existing) return;
    const btn = TWE.util.makeButton('twe-ts-button', '<span class="twe-ts-label">標記</span>');
    btn.setAttribute('aria-label', '記錄時間標記');
    btn.title = '記錄時間標記 (' + TWE.hotkeyLabel(S().hkTimestamp) + ' / Alt+Shift+Z)';
    btn.addEventListener('click', (e) => { e.stopPropagation(); record(); });
    TWE.util.placeButton(btn, 'twe-ts-button');   // 放在截圖 / 動圖 / REC 按鈕右邊
  }

  // 只有相關設定改變時才重建按鈕（每次記錄都會寫 storage，避免按鈕閃爍）
  let sig = '';
  function onSettings() {
    const s = S();
    const now = [s.enableTimestamp, s.tsButton, s.hkTimestamp].join('|');
    if (now === sig) return;
    sig = now;
    const b = document.querySelector('[data-a-target="video-player"] .twe-ts-button');
    if (b) b.remove();
    ensureButton();
  }

  // 直播中錄製中的 VOD ID 晚一點才查得到：查到後補進這場直播的紀錄
  function syncVodId() {
    const i = TWE.state && TWE.state.info;
    if (!i || !i.isLive || !i.vodId || !i.id) return;
    chrome.storage.local.get('tsData').then(({ tsData = {} }) => {
      const e = tsData[i.id];
      if (!e || e.vodId === i.vodId) return;
      e.vodId = i.vodId;
      e.url = TWE.vodUrl(i.vodId);
      chrome.storage.local.set({ tsData });
    });
  }

  // background（全域快速鍵）與側邊欄的指令
  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (!msg || !msg.type) return;
    if (msg.type === 'twe-ts-current') {
      const i = TWE.state && TWE.state.info;
      const pg = TWE.util.page();
      sendResponse({
        id: TWE.util.isWatchPage() ? currentId() : null, isLive: !!(i && i.isLive),
        vodId: pg && pg.kind === 'vod' ? pg.vodId : (i ? i.vodId || null : null)
      });
      return;
    }
    if (msg.type === 'twe-ts-record') {
      record().then(() => sendResponse({ ok: true }), (e) => sendResponse({ ok: false, error: String(e) }));
      return true;
    }
    if (msg.type === 'twe-ts-seek') {
      const pg = TWE.util.page();
      if (!pg || pg.kind !== 'vod' || pg.vodId !== String(msg.vodId)) { sendResponse({ ok: false }); return; }
      sendResponse({ ok: seek(Number(msg.t) || 0) });
    }
  });

  setInterval(ensureButton, 1000);
  setInterval(syncVodId, 30000);

  return { record, seek, onSettings, syncVodId };
})();
