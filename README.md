# Twitch 介面增強（twitch-enhancer）v0.1.3

Chrome / Edge / Brave 與 Firefox 用的 Twitch 增強擴充功能（Manifest V3），操作方式與 [YouTube 介面增強（yt-enhancer）](https://github.com/kaminomono/yt-enhancer) 相同：網頁內滿版、截圖、GIF／APNG／WebP 動圖與 MP4 片段錄製、固定畫質、直播實際時刻與觀看人數、時間標記（側邊欄清單、歌回模式）、延遲過大自動追上、自動領取頻道點數、自動略過成熟內容提示、聊天室表情名稱複製。所有功能都能在設定頁個別開關。

完整功能說明請看 [說明書.txt](說明書.txt)。

## 截圖

**直播畫面**：網頁內滿版、控制列的截圖／GIF／REC／標記按鈕、已開台時長與目前畫面的實際時刻、觀看人數

![直播畫面](docs/screenshots/live-fullpage.webp)

**時間標記側邊欄**：自動切到目前分頁的直播，每筆可打備註（歌名）、用 −／＋ 微調時間，點時間跳到 VOD 的該時間點

![時間標記側邊欄](docs/screenshots/sidepanel-timestamps.png)

**VOD 播放**：控制列顯示錄影當下的實際時刻

![VOD 實際時刻](docs/screenshots/vod-realtime.png)

**設定頁**：所有功能都能個別開關（圖為「直播」分頁）

![設定頁](docs/screenshots/options-live.png)

## 安裝：Chrome / Edge / Brave
1. 下載本專案（`git clone` 或 GitHub 上的 Code → Download ZIP 後解壓縮）
2. 開啟擴充功能頁：Chrome `chrome://extensions`／Edge `edge://extensions`／Brave `brave://extensions`
3. 開啟右上角「開發人員模式」→「載入未封裝項目」→ 選擇 `twitch-enhancer` 資料夾
4. 更新後：在擴充功能卡片上按「重新載入」（↻），**再重新整理已開啟的 Twitch 分頁**
5. 點工具列上的擴充圖示開啟時間標記側邊欄；設定頁在擴充圖示的右鍵選單「選項」

## 更新
有新版本時，工具列擴充圖示會顯示 **NEW**，設定頁與側邊欄上方也會出現「⬆ 有新版本」提示（每 6 小時檢查一次 GitHub，可在設定頁「更新」分頁關閉或立即檢查；只提示，不會自動安裝）。

1. 雙擊擴充功能資料夾裡的 **`更新.bat`**
   - 用 `git clone` 下載的資料夾：自動執行 `git pull`
   - 下載 ZIP 解壓縮的資料夾：自動下載最新 ZIP 覆蓋程式檔
   - 有建置過 Firefox 版（`dist/firefox`）時會一併重新建置
2. 完成後在設定頁「更新」分頁按「重新載入擴充功能」，或到 `chrome://extensions` 按 ↻（Firefox：`about:debugging` →「此 Firefox」→「重新載入」）
3. 重新整理已開啟的 Twitch 分頁

設定與時間標記存在瀏覽器裡，更新後都會保留。

## 安裝：Firefox（128 以上）
Firefox 版與 Chromium 版共用同一份程式碼，只有 manifest 不同（`firefox/manifest.json`）。
1. 雙擊 `firefox/build.bat`（或在 PowerShell 執行 `powershell -ExecutionPolicy Bypass -File firefox/build.ps1`），會輸出到 `dist/firefox`
2. 測試：Firefox 開啟 `about:debugging` →「此 Firefox」→「載入暫用附加元件」→ 選 `dist/firefox/manifest.json`
3. 打包：`cd dist/firefox` 後執行 `web-ext build`（或 `web-ext sign`；AMO 的 JWT 金鑰請勿提交到 repo）
4. 修改版本號、權限或 content_scripts 時，`manifest.json` 與 `firefox/manifest.json` 兩邊都要改

Firefox 版的差異：
- 動圖（GIF / APNG / WebP）直接在背景頁編碼（Firefox 沒有 offscreen document）
- 不支援「暫停瀏覽器下載提示」
- 片段錄製：Firefox 不支援錄製 MP4，改錄 WebM（VP8 + Opus），存檔前自動補上影片長度
- 時間標記清單使用 Firefox 的側邊欄（`sidebar_action`），點工具列擴充圖示切換；設定頁從 `about:addons` 開啟

## 預設熱鍵
與 yt-enhancer 相同，設定頁「熱鍵」分頁可自訂（Backspace / Delete 清除）。

| 熱鍵 | 功能 |
|---|---|
| F2 | 切換網頁內滿版 / 一般顯示 |
| H | 顯示 / 隱藏聊天室（僅滿版時） |
| F4 | 截圖 |
| F8 | 開始 / 停止錄製 GIF（或 APNG / WebP） |
| F9 | 開始 / 停止錄製 MP4 片段 |
| Z | 記錄時間標記 |
| F | 真全螢幕（Twitch 原生） |
| Alt+T | 劇院模式（Twitch 原生） |

在聊天室輸入框打字時只有 F1～F12 會觸發。

瀏覽器全域快速鍵（Chrome：`chrome://extensions/shortcuts`；Firefox：`about:addons` → 齒輪 → 管理擴充套件快速鍵）：`Alt+Shift+Z` 記錄時間標記、`Alt+Shift+X` 開啟時間標記側邊欄。

## 功能一覽
- **網頁內滿版**：播放器填滿視窗、聊天室固定右側並可拖曳調整寬度（視窗寬度比例＋最小／最大寬度）；直播中／VOD 可自動進入，支援頻道白名單
- **截圖**：原生解析度，PNG / JPG / WebP，存檔或複製到剪貼簿，可自訂子資料夾與檔名範本（`{date}_{time}_{channel}` 等）
- **動圖錄製**：GIF（256 色）／APNG（全彩無損）／WebP，可設幀率、尺寸、時間上限與調色盤模式
- **MP4 片段錄製**：含聲音，跟隨播放畫質；存檔前自動轉成一般 MP4（不重新編碼）
- **時間標記**：直播中記錄「已開台時長」（已扣掉直播延遲），對應這場直播的 VOD；側邊欄可打備註／歌名、微調或直接輸入時間、點時間開啟 VOD 的該時間點、複製、匯出 txt
- **固定畫質**：最高（來源）／1080p／720p／480p／360p／160p；切到背景被降畫質時回來自動恢復
- **直播時間**：控制列顯示已開台時長與目前畫面的實際時刻；VOD 顯示錄影當下的實際時刻
- **觀看人數**：控制列與滿版時的影片角落
- **延遲過大自動追上**：延遲超過門檻時，在已下載的緩衝範圍內往前跳（Twitch 直播播放器不允許改變播放速度）
- **自動領取頻道點數**、**自動略過成熟內容提示**
- **聊天室**：點擊表情複製表情名稱；選取文字複製時表情轉成名稱

## 技術說明
- Twitch 播放器實體：從 `[data-a-target="video-player"]` 的 React fiber 找到 `mediaPlayerInstance`（畫質、延遲、播放速度）
- 頻道 / VOD 資訊：`gql.twitch.tv`（使用 Twitch 網頁本身的公開 Client-Id，只查詢公開資料：開台時間、直播 ID、VOD ID、觀看人數）
- 動圖編碼：[gifenc](https://github.com/mattdesl/gifenc)（MIT）；APNG / WebP 由瀏覽器內建編碼後自行組裝

## 授權
本專案以 [MIT License](LICENSE) 授權。

第三方元件：
- [gifenc](https://github.com/mattdesl/gifenc)（`lib/gifenc.js`）© 2017 Matt DesLauriers，MIT License，授權全文見 [lib/gifenc-LICENSE.md](lib/gifenc-LICENSE.md)

本擴充功能為非官方的個人專案，與 Twitch Interactive, Inc. 無任何關聯，亦未獲其認可或贊助。Twitch 為 Twitch Interactive, Inc. 的商標。
