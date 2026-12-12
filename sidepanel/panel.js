// 時間標記側邊欄：查看、編輯備註、跳轉、複製、匯出、刪除
//   資料來源：chrome.storage.local.tsData（content/timestamp.js 寫入）
//   自動跟隨目前分頁的直播 / VOD（向分頁的 content script 詢問），也可從下拉選單切換
//   紀錄 ID：直播 s<直播ID>、VOD v<VOD ID>；看某場直播的 VOD 時，自動對應到直播中記的那筆（同一個時間軸）
const F = TWE.tsFormat;
const $ = (id) => document.getElementById(id);
let data = {};          // tsData
let settings = null;
let selected = null;    // 目前顯示的紀錄 ID
let currentTabVid = null;   // 目前分頁對應的紀錄 ID
let currentTab = null;      // 目前分頁的 { id, isLive, vodId }
let follow = true;      // 跟隨目前分頁（手動切換到其他紀錄後暫停，回到同一場時恢復）
const pendingNotes = new Map();   // markId → timer（備註輸入延遲儲存）

function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.remove('show'), 1800);
}

async function activeTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab || null;
}

// 這部 VOD 是否為之前直播中記過標記的那場
function mapId(r) {
  if (!r || !r.id) return null;
  if (data[r.id] || r.isLive || !r.vodId) return r.id;
  const live = Object.keys(data).find((k) => data[k].kind === 'live' && data[k].vodId === r.vodId);
  return live || r.id;
}

// 問目前分頁的 content script 正在看哪個直播 / VOD
async function detectCurrentVideo() {
  const tab = await activeTab();
  let r = null;
  if (tab && tab.id !== undefined) {
    try { r = await chrome.tabs.sendMessage(tab.id, { type: 'twe-ts-current' }); } catch (e) { r = null; }   // 非 Twitch 分頁
  }
  currentTab = r && r.id ? r : null;
  const vid = mapId(currentTab);
  currentTabVid = vid;
  if (follow && vid && data[vid]) selected = vid;
  else if (follow && vid && !data[vid]) selected = vid;   // 還沒有紀錄的也顯示（空清單）
  render();
}

function sortedIds() {
  return Object.keys(data).sort((a, b) => (data[b].updated || 0) - (data[a].updated || 0));
}

function renderSelect() {
  const sel = $('videoSelect');
  const ids = sortedIds();
  if (currentTabVid && !data[currentTabVid]) ids.unshift(currentTabVid);
  if (selected && !ids.includes(selected)) ids.unshift(selected);
  const opts = ids.map((id) => {
    const e = data[id];
    const mark = id === currentTabVid ? '▶ ' : '';
    const name = e ? (e.kind === 'live' ? '🔴 ' : '') + (e.title || id) : '（目前分頁，尚無標記）';
    const n = e ? `（${e.marks.length}）` : '';
    return { id, text: mark + name + n };
  });
  const sig = JSON.stringify(opts) + selected;
  if (sel.dataset.sig === sig) return;
  sel.dataset.sig = sig;
  sel.innerHTML = '';
  if (!opts.length) {
    const o = document.createElement('option');
    o.textContent = '（沒有紀錄）';
    sel.appendChild(o);
    sel.disabled = true;
    return;
  }
  sel.disabled = false;
  for (const { id, text } of opts) {
    const o = document.createElement('option');
    o.value = id;
    o.textContent = text;
    sel.appendChild(o);
  }
  if (selected) sel.value = selected;
}

function renderMeta(e) {
  const meta = $('videoMeta');
  meta.textContent = '';
  if (!selected) return;
  const vod = e ? e.vodId : (selected[0] === 'v' ? selected.slice(1) : null);
  const a = document.createElement('a');
  a.href = vod ? TWE.vodUrl(vod) : (e && e.url) || 'https://www.twitch.tv/';
  a.target = '_blank';
  a.textContent = vod ? 'VOD ' + vod : (e && e.login ? e.login + '（尚未找到 VOD）' : selected);
  meta.append(e && e.author ? e.author + '　' : '', a);
  if (e && e.start) meta.append('　開台 ' + F.dateText(Date.parse(e.start)));
}

function renderMarks(e) {
  const list = $('marks');
  const marks = (e && e.marks) || [];
  $('empty').style.display = marks.length ? 'none' : '';
  const sig = marks.map((m) => m.id + '@' + m.t).join(',') + '|' + (settings.tsUtawaku ? 1 : 0);
  if (list.dataset.sig === sig && list.dataset.vid === selected) {
    // 結構沒變：只更新不在輸入中的備註
    list.querySelectorAll('li').forEach((li) => {
      const m = marks.find((x) => x.id === li.dataset.id);
      const input = li.querySelector('.note');
      if (m && document.activeElement !== input && !pendingNotes.has(m.id) && input.value !== (m.note || '')) input.value = m.note || '';
    });
    return;
  }
  list.dataset.sig = sig;
  list.dataset.vid = selected || '';
  list.innerHTML = '';
  marks.forEach((m, i) => {
    const li = document.createElement('li');
    li.dataset.id = m.id;
    const no = document.createElement('span');
    no.className = 'no';
    no.textContent = (i + 1) + '.';
    const time = document.createElement('button');
    time.className = 'time';
    time.textContent = F.comment(m.t, false);
    time.title = '跳到 VOD 的這個時間點\nFFmpeg：' + F.ffmpeg(m.t) + '\n秒數：' + F.seconds(m.t) + '　Twitch：' + F.twitch(m.t) +
      (m.wall ? '\n實際時刻：' + F.dateText(m.wall) : '');
    time.title += '\n\n右鍵：直接輸入時間（例 1:02:03、62:03、3723）';
    time.addEventListener('click', () => seek(m));
    time.addEventListener('contextmenu', (ev) => { ev.preventDefault(); editTime(li, time, m); });
    const nudge = (sign) => {
      const b = document.createElement('button');
      b.className = 'nudge';
      b.textContent = sign < 0 ? '−' : '+';
      b.title = (sign < 0 ? '往前' : '往後') + ' 1 秒（Shift：5 秒）';
      b.addEventListener('click', (ev) => setTime(m.id, m.t + sign * (ev.shiftKey ? 5 : 1)));
      return b;
    };
    const note = document.createElement('input');
    note.className = 'note';
    note.type = 'text';
    note.placeholder = settings.tsUtawaku ? '歌名' : '備註';
    note.value = m.note || '';
    note.addEventListener('input', () => queueNote(m.id, note.value));
    note.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' && !ev.isComposing) {   // Enter 跳到下一筆的備註
        const next = li.nextElementSibling && li.nextElementSibling.querySelector('.note');
        if (next) next.focus(); else note.blur();
      }
    });
    note.addEventListener('blur', () => flushNote(m.id, note.value));
    const del = document.createElement('button');
    del.className = 'del';
    del.textContent = '✕';
    del.title = '刪除這筆';
    del.addEventListener('click', () => deleteMark(m.id));
    li.append(no, nudge(-1), time, nudge(1), note, del);
    list.appendChild(li);
  });
}

function render() {
  if (!settings) return;
  if (!selected) {
    const ids = sortedIds();
    selected = currentTabVid || ids[0] || null;
  }
  renderSelect();
  const e = selected ? data[selected] : null;
  renderMeta(e);
  renderMarks(e);
  $('chkUtawaku').checked = !!settings.tsUtawaku;
  $('hkLabel').textContent = TWE.hotkeyLabel(settings.hkTimestamp) || 'Z';
  const has = !!(e && e.marks.length);
  $('btnCopy').disabled = !has;
  $('btnExport').disabled = !has;
  $('btnDeleteVideo').disabled = !e;
  $('btnExportAll').disabled = !Object.keys(data).length;
  $('btnClearAll').disabled = !Object.keys(data).length;
}

// ===== 寫入 =====
async function update(mutator) {
  const { tsData = {} } = await chrome.storage.local.get('tsData');
  if (mutator(tsData) === false) return;
  await chrome.storage.local.set({ tsData });
}

function queueNote(id, value) {
  clearTimeout(pendingNotes.get(id));
  pendingNotes.set(id, setTimeout(() => flushNote(id, value), 500));
}

async function flushNote(id, value) {
  clearTimeout(pendingNotes.get(id));
  pendingNotes.delete(id);
  const vid = selected;
  await update((d) => {
    const e = d[vid];
    const m = e && e.marks.find((x) => x.id === id);
    if (!m || m.note === value) return false;
    m.note = value;
    e.updated = Date.now();
  });
}

// 調整標記的時間點（秒）；實際時刻跟著位移，清單重新排序
async function setTime(id, t) {
  const vid = selected;
  t = Math.max(0, Math.round(t * 1000) / 1000);
  await update((d) => {
    const e = d[vid];
    const m = e && e.marks.find((x) => x.id === id);
    if (!m || m.t === t) return false;
    if (m.wall) m.wall = Math.round(m.wall + (t - m.t) * 1000);
    m.t = t;
    e.marks.sort((a, b) => a.t - b.t);
    e.updated = Date.now();
  });
}

// 右鍵時間：換成輸入框直接輸入；Enter 確定、Esc 取消
function editTime(li, btn, m) {
  const input = document.createElement('input');
  input.className = 'time-edit';
  input.type = 'text';
  input.value = F.comment(m.t, false);
  input.title = '輸入時間後按 Enter（例 1:02:03、62:03、3723、1h2m3s），Esc 取消';
  let done = false;
  const finish = (save) => {
    if (done) return;
    done = true;
    const t = save ? F.parse(input.value) : null;
    input.replaceWith(btn);
    if (save && t === null) toast('時間格式不正確');
    else if (t !== null && F.seconds(t) !== F.seconds(m.t)) setTime(m.id, t);
  };
  input.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter' && !ev.isComposing) finish(true);
    else if (ev.key === 'Escape') finish(false);
  });
  input.addEventListener('blur', () => finish(true));
  btn.replaceWith(input);
  input.focus();
  input.select();
}

async function deleteMark(id) {
  const vid = selected;
  await update((d) => {
    const e = d[vid];
    if (!e) return false;
    e.marks = e.marks.filter((x) => x.id !== id);
    e.updated = Date.now();
  });
}

// ===== 動作 =====
// 直播的 VOD：錄製中的 VOD（archiveVideo），或開始時間接近開台時間的最新 ARCHIVE
const CLIENT_ID = 'kimne78kx3ncx6brgo4mv6wki5h1ko';
async function resolveVod(e) {
  if (!e || !e.login || !e.start) return null;
  const login = String(e.login).replace(/[^A-Za-z0-9_]/g, '');
  const r = await fetch('https://gql.twitch.tv/gql', {
    method: 'POST',
    headers: { 'Client-Id': CLIENT_ID },
    body: JSON.stringify({ query: `{user(login:"${login}"){stream{id archiveVideo{id}} videos(first:10,type:ARCHIVE,sort:TIME){edges{node{id createdAt}}}}}` })
  });
  const j = await r.json();
  const u = j && j.data && j.data.user;
  if (!u) return null;
  if (u.stream && u.stream.id === e.streamId && u.stream.archiveVideo) return u.stream.archiveVideo.id;
  const t0 = Date.parse(e.start);
  const n = ((u.videos && u.videos.edges) || []).map((x) => x.node).find((v) => v && Math.abs(Date.parse(v.createdAt) - t0) < 10 * 60 * 1000);
  return n ? n.id : null;
}

async function seek(m) {
  const id = selected;
  const e = data[id];
  let vod = e ? e.vodId : (id[0] === 'v' ? id.slice(1) : null);
  if (!vod && e && e.kind === 'live') {
    try { vod = await resolveVod(e); } catch (err) { vod = null; }
    if (vod) await update((d) => { if (!d[id]) return false; d[id].vodId = vod; d[id].url = TWE.vodUrl(vod); });
  }
  if (!vod) { toast('找不到這場直播的 VOD（直播中無法倒轉；實況主可能未保存 VOD）'); return; }
  const tab = await activeTab();
  if (tab && currentTab && currentTab.vodId === vod && !currentTab.isLive) {
    try {
      const r = await chrome.tabs.sendMessage(tab.id, { type: 'twe-ts-seek', vodId: vod, t: m.t });
      if (r && r.ok) return;
    } catch (err) { /* 改開新分頁 */ }
  }
  chrome.tabs.create({ url: TWE.vodUrl(vod, m.t) });
}

async function record() {
  const tab = await activeTab();
  if (!tab || !currentTabVid) { toast('目前分頁不是 Twitch 直播 / VOD'); return; }
  try {
    const r = await chrome.tabs.sendMessage(tab.id, { type: 'twe-ts-record' });
    if (!r || !r.ok) toast('記錄失敗');
  } catch (e) { toast('記錄失敗：請重新整理 Twitch 分頁'); }
  follow = true;
  selected = currentTabVid;
}

async function copyComment() {
  const e = data[selected];
  if (!e || !e.marks.length) return;
  await navigator.clipboard.writeText(F.commentText(e, {
    utawaku: settings.tsUtawaku, formatted: settings.tsUtaFormatted, padLeft: settings.tsUtaPadLeft
  }));
  toast('已複製 ' + e.marks.length + ' 筆' + (settings.tsUtawaku ? '（歌回格式）' : ''));
}

function download(text, name) {
  const url = URL.createObjectURL(new Blob(['﻿' + text.replace(/\n/g, '\r\n')], { type: 'text/plain' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

const stamp = () => {
  const d = new Date(), p = (n) => String(n).padStart(2, '0');
  return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '_' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds());
};
const safe = (s) => String(s).replace(/[\\/:*?"<>|\r\n\t]+/g, '_').trim().slice(0, 80);

function exportOne() {
  const e = data[selected];
  if (!e) return;
  download(F.exportText([e]), `時間標記_${safe(e.title || e.id)}_${e.id}.txt`);
}

function exportAll() {
  const ids = sortedIds();
  if (!ids.length) return;
  download(F.exportText(ids.map((id) => data[id])), `時間標記_全部_${stamp()}.txt`);
}

async function deleteVideo() {
  const e = data[selected];
  if (!e || !confirm(`刪除「${e.title || e.id}」的 ${e.marks.length} 筆時間標記？`)) return;
  const vid = selected;
  await update((d) => { delete d[vid]; });
  selected = currentTabVid;
}

async function clearAll() {
  const n = Object.keys(data).length;
  if (!n || !confirm(`刪除全部 ${n} 筆直播 / VOD 的時間標記？此動作無法復原。`)) return;
  await chrome.storage.local.set({ tsData: {} });
  selected = currentTabVid;
}

// ===== 初始化 =====
(async () => {
  settings = await TWE.loadSettings();
  ({ tsData: data = {} } = await chrome.storage.local.get('tsData'));

  $('videoSelect').addEventListener('change', (ev) => {
    selected = ev.target.value;
    follow = selected === currentTabVid;
    render();
  });
  $('btnRecord').addEventListener('click', record);
  $('btnCopy').addEventListener('click', copyComment);
  $('btnExport').addEventListener('click', exportOne);
  $('btnExportAll').addEventListener('click', exportAll);
  $('btnDeleteVideo').addEventListener('click', deleteVideo);
  $('btnClearAll').addEventListener('click', clearAll);
  $('btnOptions').addEventListener('click', () => chrome.runtime.openOptionsPage());

  // 新版本提示（background 每 6 小時檢查，結果存在 updateInfo）
  const showUpd = async () => {
    const { updateInfo, updateCheck = true } = await chrome.storage.local.get(['updateInfo', 'updateCheck']);
    const cur = chrome.runtime.getManifest().version;
    const x = String(updateInfo && updateInfo.latest).split('.').map(Number), y = cur.split('.').map(Number);
    let newer = false;
    for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) { newer = d > 0; break; } }
    $('updBanner').hidden = !(updateCheck && updateInfo && newer);
    if (!$('updBanner').hidden) $('updVer').textContent = 'v' + updateInfo.latest;
  };
  showUpd();
  chrome.storage.onChanged.addListener((c, area) => { if (area === 'local' && (c.updateInfo || c.updateCheck)) showUpd(); });
  $('btnUpd').addEventListener('click', () => chrome.tabs.create({ url: chrome.runtime.getURL('options/options.html#update') }));
  $('chkUtawaku').addEventListener('change', (ev) => chrome.storage.local.set({ tsUtawaku: ev.target.checked }));

  chrome.storage.onChanged.addListener(async (changes, area) => {
    if (area !== 'local') return;
    if (changes.tsData) {
      data = changes.tsData.newValue || {};
      currentTabVid = mapId(currentTab) || currentTabVid;
      // 新增標記時跟著切到那一場
      if (follow && currentTabVid && data[currentTabVid]) selected = currentTabVid;
    }
    if (Object.keys(changes).some((k) => k !== 'tsData')) settings = await TWE.loadSettings();
    render();
  });
  chrome.tabs.onActivated.addListener(() => { follow = true; detectCurrentVideo(); });
  chrome.tabs.onUpdated.addListener((id, info, tab) => { if (tab.active && (info.url || info.status === 'complete')) detectCurrentVideo(); });
  chrome.windows.onFocusChanged.addListener(() => detectCurrentVideo());
  render();
  detectCurrentVideo();
})();
