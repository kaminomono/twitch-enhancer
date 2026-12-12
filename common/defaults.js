// 共用預設值與工具（ISOLATED world / 設定頁 / 側邊欄共用）
// 注意：同一 frame 可能被載入多次，因此不使用頂層 const/let
var TWE = globalThis.TWE || (globalThis.TWE = {});

// Firefox 版（firefox/manifest.json）與 Chromium 版共用程式碼，少數地方需要分開處理
TWE.isFirefox = (function () {
  try { return chrome.runtime.getURL('').indexOf('moz-extension:') === 0; } catch (e) { return false; }
})();

// 片段錄製格式：瀏覽器能錄 MP4 就是 MP4，否則（例如 Firefox）是 WebM；介面文字跟著顯示
TWE.clipCanMp4 = function () {
  try { return typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported('video/mp4'); } catch (e) { return false; }
};
TWE.clipFormatName = function () { return TWE.clipCanMp4() ? 'MP4' : 'WebM'; };

TWE.DEFAULTS = {
  // ===== 版面（網頁內滿版） =====
  enableLayout: true,
  autoFullpage: true,
  autoOnLive: true,          // 直播中自動滿版
  autoOnVod: true,           // VOD（/videos/ID）自動滿版
  whitelistEnabled: false,   // 啟用白名單（關閉 = 全部頻道套用）
  whitelist: '',             // 每行一個頻道帳號（網址 twitch.tv/ 後面那段）
  chatVisibleDefault: true,  // 進入滿版時預設顯示聊天室
  chatWidthRatio: 20,        // 聊天室寬度佔視窗寬度的百分比（多螢幕寬度不同時依比例調整）
  chatMinWidth: 300,         // 最小寬度 px
  chatMaxWidth: 600,         // 最大寬度 px，0 = 不限制

  // ===== 熱鍵（與 yt-enhancer 相同） =====
  hkToggleFullpage: 'F2',
  hkToggleChat: 'KeyH',
  hkScreenshot: 'F4',
  hkGif: 'F8',
  hkClip: 'F9',
  hkTimestamp: 'KeyZ',       // 記錄時間標記（另有瀏覽器全域快速鍵 Alt+Shift+Z）

  // ===== 更新 =====
  updateCheck: true,         // 每 6 小時檢查 GitHub 上是否有新版本（只提示，不會自動安裝）

  // ===== 截圖 =====
  enableScreenshot: true,
  ssButton: true,                           // 播放器控制列顯示截圖按鈕
  ssFormat: 'png',                          // png | jpg | webp
  ssQuality: 0.92,                          // jpg / webp 品質
  ssOutput: 'file',                         // file | clipboard | both
  ssFolder: '',                             // 下載資料夾底下的子資料夾，空白 = 下載資料夾
  ssTemplate: '{date}_{time}_{channel}',    // 檔名範本
  ssNotify: false,                          // 截圖完成提示
  ssSound: false,                           // 截圖提示音
  ssHideDownloadUi: false,                  // 截圖下載時暫停瀏覽器下載提示

  // ===== 動圖錄製（輸出沿用截圖的資料夾與檔名範本） =====
  enableGif: true,
  gifButton: true,
  gifMaxEdge: 0,             // 長邊上限 px，0 = 原生解析度
  gifFps: 15,
  gifMaxSeconds: 30,
  gifFormat: 'gif',          // gif | apng | webp
  gifCapture: 'jpeg',        // jpeg | lossless
  gifWebpQuality: '0.9',
  gifPalette: 'fixed',       // fixed | global | frame

  // ===== MP4 片段錄製（輸出沿用截圖的資料夾與檔名範本） =====
  enableClip: true,
  clipButton: true,
  clipBitrate: 8,            // Mbps
  clipMaxMinutes: 10,        // 0 = 不限制
  clipRemux: true,           // 存檔前轉成一般 MP4（不重新編碼）

  // ===== 時間標記（清單在瀏覽器側邊欄） =====
  enableTimestamp: true,
  tsButton: true,
  tsLead: 0,                 // 記錄時往前提前的秒數
  tsUtawaku: false,          // 歌回模式
  tsUtaFormatted: false,
  tsUtaPadLeft: false,

  // ===== 畫質 =====
  enableQuality: true,
  quality: 'highest',        // highest | 1080 | 720 | 480 | 360 | 160
  qualityRestore: true,      // 分頁切到背景時被 Twitch 降畫質，回來後恢復

  // ===== 直播時間 =====
  enableClock: true,
  clockUptime: true,         // 直播中在時刻前面顯示已開台時長
  clockFormat: 'yyyy/MM/dd HH:mm:ss',

  // ===== 觀看人數（僅直播中） =====
  viewersInBar: true,        // 控制列時間旁
  viewersOverlay: false,     // 影片角落常駐疊加
  viewersOverlayPos: 'tl',   // tl | tr | bl | br
  viewersOverlayFpOnly: true, // 疊加只在滿版時顯示（一般版面 Twitch 頁面本身就有人數）

  // ===== 延遲過大自動追上（僅直播中） =====
  enableCatchUp: true,
  catchUpThreshold: 6,       // 延遲超過幾秒時往前跳
  catchUpTarget: 2,          // 跳到延遲剩幾秒（Twitch 直播不能加速播放，只能在已下載的緩衝內往前跳）

  // ===== 聊天室 =====
  enableChatCopy: true,
  chatCopyTrigger: 'click',  // click | alt（Alt + 點擊）
  chatCopySelection: true,   // 選取文字複製時，把表情轉成名稱

  // ===== 便利功能 =====
  autoClaimPoints: true,     // 自動領取頻道點數獎勵寶箱
  autoClaimToast: false,     // 領取時顯示提示
  autoSkipMature: true       // 自動略過成熟內容 / 內容分級確認畫面
};

TWE.QUALITY_OPTIONS = [
  ['highest', '最高畫質（來源）'],
  ['1080', '1080p'],
  ['720', '720p'],
  ['480', '480p'],
  ['360', '360p'],
  ['160', '160p']
];

TWE.loadSettings = function () {
  return new Promise(function (resolve) {
    chrome.storage.local.get(TWE.DEFAULTS, function (s) { resolve(s); });
  });
};

// 熱鍵字串格式：Ctrl+Alt+Shift+Meta+<KeyboardEvent.code>
TWE.hotkeyFromEvent = function (e) {
  if (['ControlLeft', 'ControlRight', 'AltLeft', 'AltRight', 'ShiftLeft', 'ShiftRight', 'MetaLeft', 'MetaRight'].includes(e.code)) return null;
  var parts = [];
  if (e.ctrlKey) parts.push('Ctrl');
  if (e.altKey) parts.push('Alt');
  if (e.shiftKey) parts.push('Shift');
  if (e.metaKey) parts.push('Meta');
  parts.push(e.code);
  return parts.join('+');
};

TWE.hotkeyMatches = function (e, spec) {
  if (!spec) return false;
  return TWE.hotkeyFromEvent(e) === spec;
};

TWE.hotkeyLabel = function (spec) {
  if (!spec) return '（未設定）';
  return spec.split('+').map(function (p) {
    if (/^Key[A-Z]$/.test(p)) return p.slice(3);
    if (/^Digit\d$/.test(p)) return p.slice(5);
    if (p === 'Escape') return 'Esc';
    return p;
  }).join(' + ');
};

// 時間標記的網址
TWE.vodUrl = function (vodId, t) {
  var u = 'https://www.twitch.tv/videos/' + vodId;
  if (t !== undefined && t !== null && TWE.tsFormat) u += '?t=' + TWE.tsFormat.twitch(t);
  return u;
};
