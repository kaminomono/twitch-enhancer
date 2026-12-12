// GIF 錄製：點一下開始、再點一下停止並輸出（熱鍵預設 F8）
//   輸出格式可選 GIF / APNG / WebP（設定 gifFormat，開始錄製時固定）
//   依設定幀率從影片擷取畫面（JPEG，或設定為無損時用 PNG），逐幀送到 offscreen document 編碼，不佔用 Twitch 頁面效能
//   尺寸：原生解析度，或「長邊上限」等比縮小（縱向影片限制高、橫向限制寬）
//   錄製途中畫質切換造成影片解析度改變時，仍固定輸出開始時的尺寸
//   超過時間上限自動停止；輸出沿用截圖的資料夾與檔名範本（時間為開始錄製的當下）
TWE.gif = (() => {
  const S = () => TWE.settings;
  let rec = null;

  const FORMAT_LABEL = { gif: 'GIF', apng: 'APNG', webp: 'WebP' };
  const curFormat = () => (FORMAT_LABEL[S().gifFormat] ? S().gifFormat : 'gif');
  const label = () => FORMAT_LABEL[rec ? rec.format : curFormat()];

  const send = (data) => chrome.runtime.sendMessage(Object.assign({ type: 'twe-gif' }, data))
    .catch((e) => ({ ok: false, error: String(e && e.message || e) }));

  const toBlob = (canvas, mime, q) => new Promise((res, rej) =>
    canvas.toBlob((b) => (b ? res(b) : rej(new Error('toBlob 失敗'))), mime, q));

  const blobToDataUrl = (blob) => new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = () => rej(r.error);
    r.readAsDataURL(blob);
  });

  function outputSize(v) {
    let w = v.videoWidth, h = v.videoHeight;
    const max = Number(S().gifMaxEdge) || 0;
    const long = Math.max(w, h);
    if (max > 0 && long > max) {
      const k = max / long;
      w = Math.round(w * k);
      h = Math.round(h * k);
    }
    return { w: Math.max(1, w), h: Math.max(1, h) };
  }

  const elapsedSec = () => (rec ? (performance.now() - rec.startAt) / 1000 : 0);
  const maxSec = () => Math.max(1, Number(S().gifMaxSeconds) || 30);

  function enqueue(frame) {
    const r = rec;
    r.queued++;
    r.chain = r.chain.then(async () => {
      if (r.failed || r.cancelled) return;
      try {
        const dataUrl = await blobToDataUrl(frame.blob);
        const res = await send({ cmd: 'frame', id: r.id, dataUrl, delay: frame.delay });
        if (!res || !res.ok) r.failed = (res && res.error) || '編碼失敗';
      } catch (e) { r.failed = String(e && e.message || e); }
      r.encoded++;
      if (r.stopping) TWE.util.toast(`${FORMAT_LABEL[r.format]} 編碼中 ${r.encoded} / ${r.queued}`);
    });
  }

  function capture() {
    const r = rec;
    if (!r || r.stopping || r.capturing) return;   // 上一幀尚未轉成 JPEG / PNG 時略過這一幀
    const v = TWE.util.getVideo();
    if (!v || !v.videoWidth) return;
    r.capturing = true;
    const t = performance.now();
    r.ctx.drawImage(v, 0, 0, r.w, r.h);
    (r.lossless ? toBlob(r.canvas, 'image/png') : toBlob(r.canvas, 'image/jpeg', 0.92)).then((blob) => {
      r.capturing = false;
      if (r.stopping) return;
      // 前一幀的顯示時間 = 這一幀與前一幀的擷取間隔（掉幀時播放速度仍正確）
      if (r.prev) { r.prev.delay = t - r.prev.t; enqueue(r.prev); }
      r.prev = { blob, t };
    }, () => { r.capturing = false; });
  }

  async function start() {
    if (!S().enableGif || rec) return;
    const v = TWE.util.getVideo();
    if (!v || !v.videoWidth) { TWE.util.toast('無法錄製：影片尚未載入', true); return; }
    const { w, h } = outputSize(v);
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const name = TWE.screenshot.buildName(v, new Date());
    const format = curFormat();
    const lossless = S().gifCapture === 'lossless';
    const paletteMode = S().gifPalette;
    rec = { id, w, h, name, format, lossless, paletteMode, starting: true };
    updateButton();
    const r0 = await send({
      cmd: 'start', id, w, h, paletteMode, format, lossless, webpQuality: Number(S().gifWebpQuality) || 0.9
    });
    if (!r0 || !r0.ok) {
      rec = null;
      updateButton();
      TWE.util.toast(`無法開始錄製 ${FORMAT_LABEL[format]}：` + ((r0 && r0.error) || ''), true);
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    Object.assign(rec, {
      starting: false, canvas, ctx: canvas.getContext('2d'), chain: Promise.resolve(),
      queued: 0, encoded: 0, prev: null, capturing: false, stopping: false, failed: null,
      startAt: performance.now()
    });
    const fps = Math.min(50, Math.max(1, Number(S().gifFps) || 15));
    capture();
    rec.timer = setInterval(capture, 1000 / fps);
    rec.tick = setInterval(() => {
      updateButton();
      if (elapsedSec() >= maxSec()) stop();
    }, 200);
    TWE.util.toast(`開始錄製 ${FORMAT_LABEL[format]}（${w}×${h}，${fps}fps，上限 ${maxSec()} 秒` +
      (lossless ? '，無損擷取' : '') + '）');
  }

  async function stop() {
    const r = rec;
    if (!r || r.starting || r.stopping) return;
    r.stopping = true;
    clearInterval(r.timer);
    clearInterval(r.tick);
    if (r.prev) { r.prev.delay = performance.now() - r.prev.t; enqueue(r.prev); r.prev = null; }
    updateButton();
    const L = FORMAT_LABEL[r.format];
    TWE.util.toast(`${L} 編碼中 ${r.encoded} / ${r.queued}`);
    await r.chain;
    if (r.failed) {
      await send({ cmd: 'cancel', id: r.id });
      rec = null;
      updateButton();
      TWE.util.toast(`${L} 輸出失敗：` + r.failed, true);
      return;
    }
    if (r.format === 'gif' && r.paletteMode === 'global') TWE.util.toast(`${L} 以全片調色盤輸出中（${r.queued} 幀），請稍候…`);
    else if (r.format !== 'gif') TWE.util.toast(`${L} 組裝中，請稍候…`);
    const res = await send({
      cmd: 'finish', id: r.id, name: r.name, folder: S().ssFolder, hideUi: !!S().ssHideDownloadUi
    });
    rec = null;
    updateButton();
    if (!res || !res.ok) { TWE.util.toast(`${L} 輸出失敗：` + ((res && res.error) || ''), true); return; }
    const mb = (res.bytes / 1048576).toFixed(1);
    TWE.util.toast(`已儲存 ${res.filename}（${res.frames} 幀，${mb} MB）`);
    if (S().ssSound) TWE.util.beep();
  }

  function toggle() {
    if (!S().enableGif) return;
    if (!rec) { start(); return; }
    if (rec.starting) return;
    if (rec.stopping) { TWE.util.toast(`${label()} 編碼中 ${rec.encoded} / ${rec.queued}，請稍候`); return; }
    stop();
  }

  function updateButton() {
    const btn = document.querySelector('[data-a-target="video-player"] .twe-gif-button');
    if (!btn) return;
    const lbl = btn.querySelector('.twe-gif-label');
    let text = label();
    let state = '';
    if (rec && rec.stopping) { text = '編碼'; state = 'encoding'; }
    else if (rec) { text = '● ' + Math.floor(elapsedSec()); state = 'recording'; }
    if (lbl && lbl.textContent !== text) lbl.textContent = text;
    btn.classList.toggle('recording', state === 'recording');
    btn.classList.toggle('encoding', state === 'encoding');
    btn.title = rec ? (rec.stopping ? label() + ' 編碼中' : '停止錄製並輸出 ' + label()) : '錄製 ' + label() + ' (' + TWE.hotkeyLabel(S().hkGif) + ')';
  }

  function ensureButton() {
    const want = S().enableGif && S().gifButton && TWE.util.isWatchPage();
    const existing = document.querySelector('[data-a-target="video-player"] .twe-gif-button');
    if (!want) { if (existing && !rec) existing.remove(); return; }
    if (existing) return;
    const btn = TWE.util.makeButton('twe-gif-button', '<span class="twe-gif-label">' + label() + '</span>');
    btn.setAttribute('aria-label', '錄製 ' + label());
    btn.addEventListener('click', (e) => { e.stopPropagation(); toggle(); });
    if (!TWE.util.placeButton(btn, 'twe-gif-button')) return;   // 放在截圖按鈕右邊
    updateButton();
  }

  // 換頁面時，錄到一半的內容直接輸出
  function onVideoChange() { if (rec && !rec.stopping && !rec.starting) stop(); }

  function onSettings() {
    const b = document.querySelector('[data-a-target="video-player"] .twe-gif-button');
    if (b && !rec) b.remove();
    ensureButton();
  }

  return { toggle, ensureButton, onVideoChange, onSettings, isRecording: () => !!rec };
})();
