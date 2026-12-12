// 播放器橋接（MAIN world）：頻道 / VOD 資訊（GQL）、Twitch 播放器實體、固定畫質、延遲過大自動追上（往前跳）
// 與 ISOLATED world 以 CustomEvent（字串 detail）溝通：twe:req / twe:res / twe:cfg
//   播放器實體：從 [data-a-target="video-player"] 的 React fiber 往上找 props.mediaPlayerInstance
//               （Amazon IVS 播放器：getQualities / setQuality / getQuality / getLiveLatency…）
//   GQL：gql.twitch.tv，使用 Twitch 網頁本身的公開 Client-Id，只查公開資料
(() => {
  if (window.__tweBridge) return;
  window.__tweBridge = true;

  const CLIENT_ID = 'kimne78kx3ncx6brgo4mv6wki5h1ko';
  let cfg = { quality: 'highest', qualityRestore: true, catchUp: true, catchUpThreshold: 6, catchUpTarget: 2 };
  try {
    const s = localStorage.getItem('twe:cfg');
    if (s) cfg = Object.assign(cfg, JSON.parse(s));
  } catch (e) { /* ignore */ }

  // ===== 頁面判斷 =====
  // 非頻道的第一層路徑（twitch.tv/<這些> 不是頻道頁）
  const RESERVED = new Set(('directory videos settings subscriptions inventory wallet drops search downloads jobs p store ' +
    'turbo prime friends messages payments popout moderator u user broadcast following bits team event activate ' +
    'login signup logout privacy terms legal partner creatorcamp products redeem annual-recap embed').split(' '));

  function page() {
    const path = location.pathname;
    let m = path.match(/^\/videos\/(\d+)/);
    if (m) return { kind: 'vod', vodId: m[1], key: 'v:' + m[1] };
    m = path.match(/^\/([A-Za-z0-9_]{1,25})\/?$/);
    if (m && !RESERVED.has(m[1].toLowerCase())) return { kind: 'channel', login: m[1].toLowerCase(), key: 'c:' + m[1].toLowerCase() };
    return null;
  }

  // ===== 播放器實體 =====
  let playerCache = null;
  let playerEl = null;

  function videoPlayerEl() {
    return document.querySelector('.persistent-player [data-a-target="video-player"]') ||
      document.querySelector('[data-a-target="video-player"]');
  }

  function player() {
    const el = videoPlayerEl();
    if (!el) return null;
    if (playerCache && playerEl === el && el.isConnected) return playerCache;
    const key = Object.keys(el).find((k) => k.startsWith('__reactFiber'));
    let f = key ? el[key] : null;
    let found = null;
    for (let d = 0; f && d < 80; d++) {
      const p = f.memoizedProps;
      if (p && p.mediaPlayerInstance && typeof p.mediaPlayerInstance.getQualities === 'function') { found = p.mediaPlayerInstance; break; }
      f = f.return;
    }
    playerCache = found;
    playerEl = found ? el : null;
    return found;
  }

  function video() {
    const el = videoPlayerEl();
    return (el && el.querySelector('video')) || document.querySelector('video');
  }

  // ===== GQL =====
  async function gql(query) {
    const r = await fetch('https://gql.twitch.tv/gql', {
      method: 'POST',
      headers: { 'Client-Id': CLIENT_ID },
      body: JSON.stringify({ query })
    });
    if (!r.ok) throw new Error('GQL HTTP ' + r.status);
    const j = await r.json();
    if (j.errors && !j.data) throw new Error(j.errors.map((e) => e.message).join('; '));
    return j.data;
  }
  const esc = (s) => String(s).replace(/[^A-Za-z0-9_]/g, '');

  // 直播中錄製中的 VOD：archiveVideo，沒有時找最新一部 ARCHIVE 且開始時間接近開台時間
  async function findVod(login, streamCreated) {
    const d = await gql(`{user(login:"${esc(login)}"){stream{archiveVideo{id}} videos(first:3,type:ARCHIVE,sort:TIME){edges{node{id status createdAt}}}}}`);
    const u = d && d.user;
    if (!u) return null;
    if (u.stream && u.stream.archiveVideo && u.stream.archiveVideo.id) return u.stream.archiveVideo.id;
    const t0 = Date.parse(streamCreated);
    const n = ((u.videos && u.videos.edges) || []).map((e) => e.node)
      .find((v) => v && Math.abs(Date.parse(v.createdAt) - t0) < 10 * 60 * 1000);
    return n ? n.id : null;
  }

  let meta = null;          // 目前頁面的資訊
  let metaKey = null;
  let metaAt = 0;
  let metaBusy = false;

  async function loadMeta() {
    const pg = page();
    if (!pg) { meta = null; metaKey = null; return; }
    const stale = metaKey !== pg.key || Date.now() - metaAt > (meta && meta.isLive ? 60000 : 600000);
    if (!stale || metaBusy) return;
    metaBusy = true;
    const key = pg.key;
    try {
      let m;
      if (pg.kind === 'vod') {
        const d = await gql(`{video(id:"${esc(pg.vodId)}"){id title createdAt recordedAt lengthSeconds broadcastType owner{id login displayName}}}`);
        const v = d && d.video;
        m = {
          kind: 'vod', key, id: 'v' + pg.vodId, vodId: pg.vodId, isLive: false,
          title: v ? v.title || '' : '', login: v && v.owner ? v.owner.login : '', author: v && v.owner ? v.owner.displayName : '',
          start: v ? (v.recordedAt || v.createdAt) : null, isArchive: !!(v && v.broadcastType === 'ARCHIVE'), viewers: null
        };
      } else {
        const d = await gql(`{user(login:"${esc(pg.login)}"){id login displayName stream{id createdAt viewersCount title type}}}`);
        const u = d && d.user;
        const s = u && u.stream;
        const live = !!(s && s.type === 'live');
        m = {
          kind: 'channel', key, id: live ? 's' + s.id : null, isLive: live, streamId: live ? s.id : null,
          title: live ? s.title || '' : '', login: u ? u.login : pg.login, author: u ? u.displayName : pg.login,
          start: live ? s.createdAt : null, viewers: live ? s.viewersCount : null,
          vodId: meta && meta.key === key && meta.streamId === (s && s.id) ? meta.vodId : null
        };
        if (live && !m.vodId) { try { m.vodId = await findVod(m.login, m.start); } catch (e) { /* ignore */ } }
      }
      if ((page() || {}).key === key) { meta = m; metaKey = key; metaAt = Date.now(); }
    } catch (e) {
      metaAt = Date.now() - 50000;   // 失敗時 10 秒後重試
    } finally {
      metaBusy = false;
    }
  }

  function info() {
    const pg = page();
    if (!pg) return null;
    const out = Object.assign({ kind: pg.kind, key: pg.key, loaded: !!(meta && meta.key === pg.key) },
      meta && meta.key === pg.key ? meta : {});
    const p = player();
    if (p) {
      try {
        const q = p.getQuality && p.getQuality();
        out.quality = q ? q.name : null;
        if (out.isLive) out.latency = p.getLiveLatency ? p.getLiveLatency() : null;
      } catch (e) { /* ignore */ }
    }
    return out;
  }

  // 目前畫面的實際時刻（epoch 秒）：直播 = 現在 − 延遲；VOD = 開始錄影時間 + 播放位置
  function mediaTime() {
    const i = info();
    if (!i || !i.loaded) return null;
    const v = video();
    if (i.isLive) {
      const p = player();
      let lat = 0;
      try { lat = p && p.getLiveLatency ? Number(p.getLiveLatency()) || 0 : 0; } catch (e) { lat = 0; }
      return Date.now() / 1000 - lat;
    }
    if (i.start && v) return Date.parse(i.start) / 1000 + v.currentTime;
    return null;
  }

  // ===== 固定畫質 =====
  let appliedFor = null;
  let hiddenQuality = null;   // 分頁切到背景時的畫質（Twitch 在背景可能降畫質）

  function sortedQualities(p) {
    return (p.getQualities() || []).filter((q) => q && q.group !== 'auto' && q.name !== 'Auto')
      .sort((a, b) => (b.height - a.height) || ((b.framerate || 0) - (a.framerate || 0)) || ((b.bitrate || 0) - (a.bitrate || 0)));
  }

  function pickQuality(list) {
    if (!list.length) return null;
    if (!cfg.quality || cfg.quality === 'highest') return list[0];
    const want = Number(cfg.quality);
    return list.find((q) => q.height <= want) || list[list.length - 1];   // 沒有時往下找最接近的
  }

  function applyQuality(force) {
    if (!cfg.quality) return false;
    const pg = page();
    const p = player();
    if (!pg || !p) return false;
    if (!force && appliedFor === pg.key) return false;
    let list;
    try { list = sortedQualities(p); } catch (e) { return false; }
    const target = pickQuality(list);
    if (!target) return false;
    try {
      const cur = p.getQuality && p.getQuality();
      if (!(cur && cur.group === target.group && !(p.isAutoQualityMode && p.isAutoQualityMode()))) p.setQuality(target);
    } catch (e) { return false; }
    appliedFor = pg.key;
    return target.name;
  }

  document.addEventListener('visibilitychange', () => {
    const p = player();
    if (!p || !cfg.quality || !cfg.qualityRestore) return;
    try {
      if (document.hidden) {
        const q = p.getQuality();
        hiddenQuality = q && !(p.isAutoQualityMode && p.isAutoQualityMode()) ? q.group : null;
        return;
      }
      if (!hiddenQuality) return;
      const want = hiddenQuality;
      hiddenQuality = null;
      setTimeout(() => {
        const q = p.getQuality();
        if (q && q.group !== want) {
          const t = sortedQualities(p).find((x) => x.group === want);
          if (t) p.setQuality(t);
        }
      }, 500);
    } catch (e) { /* ignore */ }
  });

  // ===== 延遲過大自動追上 =====
  // Twitch 直播播放器會把播放速度強制改回 1 倍（實測 setPlaybackRate / video.playbackRate 都會被還原），
  // 所以不用加速，改為在「已下載的緩衝範圍內」往前跳：目標延遲 = catchUpTarget
  //   緩衝不夠（資料還沒下載到）時跳不了，等下一次；跳完冷卻 5 秒避免連續跳
  let lastJump = 0;

  function catchUp() {
    const pg = page();
    const i = meta && pg && meta.key === pg.key ? meta : null;
    const p = player();
    const v = video();
    if (!cfg.catchUp || !i || !i.isLive || !p || !v || v.paused || v.seeking) return;
    if (Date.now() - lastJump < 5000) return;
    let lat;
    try { lat = Number(p.getLiveLatency()); } catch (e) { return; }
    if (!Number.isFinite(lat) || lat <= 0) return;
    const th = Math.max(1, Number(cfg.catchUpThreshold) || 6);
    const target = Math.max(0.5, Math.min(th - 0.5, Number(cfg.catchUpTarget) || 2));
    if (lat <= th) return;
    try {
      const b = v.buffered;
      if (!b.length) return;
      const end = b.end(b.length - 1);
      const to = Math.min(v.currentTime + (lat - target), end - 0.5);   // 留 0.5 秒緩衝避免卡住
      if (to - v.currentTime < 1) return;                                // 跳不到 1 秒以上就不跳
      v.currentTime = to;
      lastJump = Date.now();
    } catch (e) { /* ignore */ }
  }

  // ===== 指令 =====
  document.addEventListener('twe:cfg', (e) => {
    try {
      const prevQ = cfg.quality;
      cfg = Object.assign(cfg, JSON.parse(e.detail));
      if (cfg.quality !== prevQ) appliedFor = null;   // 設定變更時對目前頁面重新套用
    } catch (err) { /* ignore */ }
  });

  document.addEventListener('twe:req', async (e) => {
    let req;
    try { req = JSON.parse(e.detail); } catch (err) { return; }
    let result = null;
    let error = null;
    try {
      if (req.cmd === 'info') { await loadMeta(); result = info(); }
      else if (req.cmd === 'mediaTime') result = mediaTime();
      else if (req.cmd === 'applyQuality') result = applyQuality(true);
      else if (req.cmd === 'latency') { const p = player(); result = p && p.getLiveLatency ? p.getLiveLatency() : null; }
      else if (req.cmd === 'refreshVod') {
        if (meta && meta.isLive && !meta.vodId) { try { meta.vodId = await findVod(meta.login, meta.start); } catch (x) { /* ignore */ } }
        result = meta ? meta.vodId || null : null;
      }
    } catch (err) { error = String(err); }
    document.dispatchEvent(new CustomEvent('twe:res', { detail: JSON.stringify({ id: req.id, result, error }) }));
  });

  // 換頁時清除快取、重新套用畫質
  let lastKey = null;
  setInterval(() => {
    const pg = page();
    const k = pg ? pg.key : null;
    if (k !== lastKey) { lastKey = k; appliedFor = null; playerCache = null; }
    if (pg) loadMeta();
    applyQuality(false);
    catchUp();
  }, 1000);
})();
