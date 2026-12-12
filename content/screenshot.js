// 截圖：以影片原生解析度擷取，存檔 / 剪貼簿 / 兩者
TWE.screenshot = (() => {
  const S = () => TWE.settings;
  const MIME = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' };
  let busy = false;

  const toBlob = (canvas, mime, q) => new Promise((res, rej) =>
    canvas.toBlob((b) => (b ? res(b) : rej(new Error('toBlob 失敗'))), mime, q));

  const blobToDataUrl = (blob) => new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = () => rej(r.error);
    r.readAsDataURL(blob);
  });

  // 範本變數：{date}=yyyyMMdd {time}=HHmmss {yyyy}{MM}{dd}{HH}{mm}{ss}
  //           {channel}=頻道帳號 {name}=頻道顯示名稱 {title} {id}=VOD ID（直播中為直播 ID） {pos}=播放位置 H-mm-ss（直播中為已開台時長）
  function buildName(video, now) {
    const u = TWE.util;
    const info = TWE.state.info || {};
    const page = u.page() || {};
    let posSec = video.currentTime;
    if (info.isLive && info.start) posSec = Date.now() / 1000 - (Number(info.latency) || 0) - Date.parse(info.start) / 1000;
    const pos = u.formatDuration(posSec).replace(/:/g, '-');
    const vars = {
      date: u.formatDate(now, 'yyyyMMdd'),
      time: u.formatDate(now, 'HHmmss'),
      yyyy: u.formatDate(now, 'yyyy'), MM: u.formatDate(now, 'MM'), dd: u.formatDate(now, 'dd'),
      HH: u.formatDate(now, 'HH'), mm: u.formatDate(now, 'mm'), ss: u.formatDate(now, 'ss'),
      channel: info.login || page.login || 'twitch',
      name: info.author || info.login || page.login || '',
      id: info.vodId && !info.isLive ? info.vodId : (info.streamId || page.vodId || 'unknown'),
      title: info.title || document.title.replace(/ - Twitch$/, ''),
      pos
    };
    const name = (S().ssTemplate || TWE.DEFAULTS.ssTemplate)
      .replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
    return u.sanitizeFilename(name);
  }

  async function take() {
    if (!S().enableScreenshot || busy) return;
    const u = TWE.util;
    const v = u.getVideo();
    if (!v || !v.videoWidth) { u.toast('無法截圖：影片尚未載入', true); return; }
    busy = true;
    try {
      const now = new Date();
      const canvas = document.createElement('canvas');
      canvas.width = v.videoWidth;
      canvas.height = v.videoHeight;
      canvas.getContext('2d').drawImage(v, 0, 0, canvas.width, canvas.height);

      const fmt = MIME[S().ssFormat] ? S().ssFormat : 'png';
      const out = S().ssOutput;
      const errors = [];
      let savedName = '';

      if (out === 'file' || out === 'both') {
        try {
          const blob = await toBlob(canvas, MIME[fmt], Number(S().ssQuality) || 0.92);
          // Firefox：直接傳 Blob（訊息為 structured clone）；Chromium 只能傳可 JSON 化的 dataURL
          const r = await chrome.runtime.sendMessage(Object.assign({
            type: 'twe-download', name: buildName(v, now), ext: fmt,
            folder: S().ssFolder, hideUi: !!S().ssHideDownloadUi
          }, TWE.isFirefox ? { blob } : { dataUrl: await blobToDataUrl(blob) }));
          if (!r || !r.ok) throw new Error((r && r.error) || '下載失敗');
          savedName = r.filename;
        } catch (e) { errors.push('存檔失敗：' + e.message); }
      }
      if (out === 'clipboard' || out === 'both') {
        try {
          const png = await toBlob(canvas, 'image/png');   // 剪貼簿只支援 PNG
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
        } catch (e) { errors.push('複製到剪貼簿失敗（頁面需取得焦點）'); }
      }

      if (errors.length) u.toast(errors.join('；'), true);
      else {
        if (S().ssNotify) u.toast(out === 'clipboard' ? '截圖已複製到剪貼簿' : '已儲存 ' + savedName);
        if (S().ssSound) u.beep();
      }
    } catch (e) {
      u.toast('截圖失敗：' + e.message, true);
    } finally {
      busy = false;
    }
  }

  function ensureButton() {
    const want = S().enableScreenshot && S().ssButton && TWE.util.isWatchPage();
    const existing = document.querySelector('[data-a-target="video-player"] .twe-ss-button');
    if (!want) { if (existing) existing.remove(); return; }
    if (existing) return;
    const btn = TWE.util.makeButton('twe-ss-button', '<svg viewBox="0 0 24 24"><path d="M9 3 7.2 5H4a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3.2L15 3H9zm3 5a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9zm0 2a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z"/></svg>');
    btn.title = '截圖 (' + TWE.hotkeyLabel(S().hkScreenshot) + ')';
    btn.setAttribute('aria-label', '截圖');
    btn.addEventListener('click', (e) => { e.stopPropagation(); take(); });
    TWE.util.placeButton(btn, 'twe-ss-button');
  }

  function onSettings() {
    const b = document.querySelector('[data-a-target="video-player"] .twe-ss-button');
    if (b) b.remove();
    ensureButton();
  }

  return { take, ensureButton, onSettings, buildName };   // buildName 供 GIF 錄製共用檔名範本
})();
