# RO Survivors 介面流程與外圍系統盤點

本盤點以 `ro-survivors-frontend-2026-12-02` 的 `index.html`、`build/main-B5fPZH1M.js`、`save-transfer.js` 和 `sw.js` 為限。以 `rg -o` 擷取打包檔中的短片段，並比對 DOM、事件、儲存鍵與分支條件。以下行號以這份打包產出為準。尚未執行瀏覽器操作或連線測試。

`index.html:2` 指定 `data-game-mode="standalone"`。`main-B5fPZH1M.js:5417–5435` 將此屬性或主機名 `127.0.0.1` 判定為單機模式。單機模式安裝存檔轉移、停用帳號操作並跳過線上工作階段恢復。`Zc()` 在單機模式回傳 `false`，帳號 API 和大廳 WebSocket 都有此檢查。以下保留連線功能的證據，供確認移植範圍。

「相依」列的是使用流程或資料相依。建議由 `pages` 或 `widgets` 組合多個功能。`features` 不直接匯入其他同層功能。`entities` 放領域狀態和規則，`shared` 放通用瀏覽器介面與語系支援。

## 進入遊戲與場景

### 1. 標題與啟動畫面

- **說明**　顯示標題、背景、角色遊行、版本和開始按鈕。載入期間以按鈕顯示進度。開啟減少動態效果偏好時，停用額外的背景動態效果。
- **證據**　`index.html:740–834` 的 `#splash`、`.sp-logo`、`#sp-parade`、`#sp-parade-fly`、`#sp-play`、`#sp-version`。`main-B5fPZH1M.js:1655` 的 `ZK()`、`sp-on`、`prefers-reduced-motion` 與 `ready` 狀態。
- **相依**　場景切換、資源載入、語系、新聞與入口工具列、PWA 更新呈現。
- **建議 FSD 層級**　`pages` 放遊戲入口。遊行畫布與載入按鈕可留在頁面私有 `ui`。

### 2. 畫面與場景切換

- **說明**　啟動後進入角色選擇，選定角色後載入普隆德拉。從大廳的探險隊長進入關卡。戰鬥中可暫停、繼續或離開。結算後提供返回角色的動作。大廳可開角色面板或切回角色選擇。
- **證據**　`index.html:47–118,217–254,462–475,697–716` 的 `#stage`、`#hud`、`#story`、`#lobby-ui`、`#charselect`、`#stages`、`#pause`、`#gameover`。`main-B5fPZH1M.js:5435–5451` 的 `Gt.ready()`、`jc()`、`os()`、`OV()`、`Zi()`、`Ws()`、`in-lobby` 和 `ro-pause`。
- **相依**　啟動畫面、角色選擇、普隆德拉大廳、關卡出發、戰鬥狀態、進度存檔、DPS 面板。
- **建議 FSD 層級**　`pages` 放可獨立進入的入口、角色選擇、大廳與戰鬥畫面。`widgets` 放 HUD、暫停和結算。打包版可確認 DOM 顯示狀態切換，Angular 路由是移植建議。

### 3. 關卡出發與故事入口

- **說明**　從探險隊長開啟關卡選擇。顯示裝備分數、解鎖狀態、關卡詳情和前置條件。依關卡和進度提供出發、進入故事或跳過故事。出發流程另處理難度及未完成關卡。
- **證據**　`index.html:462–475` 的 `#stg-list`、`#stg-detail`、`#stg-gs`、`#stg-go`、`#stg-story`、`#stg-skip`。`main-B5fPZH1M.js:1222–1244,5435–5441` 的 `EG()`、`npc_knight`、`canSkip`、`ro-survivors.difficulty.v1`、`ro-survivors.stages-seen.v1.`。
- **相依**　普隆德拉大廳、角色和裝備、關卡進度、未完成關卡、戰鬥場景。連線分支可交由組隊出發流程。
- **建議 FSD 層級**　`widgets` 放關卡選擇視窗。`features` 放確認出發。`entities` 放關卡解鎖與進度規則。

### 4. 未完成關卡

- **說明**　一般關卡可保存每名角色的進度快照。再次出發時顯示關卡、時間與等級，並詢問繼續或捨棄。捨棄流程會結算當時已取得的經驗與戰利品。快照寫入有角色、模式與戰鬥狀態條件。
- **證據**　`main-B5fPZH1M.js:136,5435,5441` 的 `ro-survivors.run.v1.`、`kI()`、`Ah()`、`W.snapshot()`、`Partida a medias`、`Continuar`、`Descartar`。`save-transfer.js:64–76` 的 `validRun()`。
- **相依**　角色選擇、戰鬥狀態、獎勵結算、關卡出發、存檔匯入匯出。
- **建議 FSD 層級**　`features` 放繼續與捨棄操作。`entities` 放關卡快照與有效性規則。

## 帳號、角色與存檔

### 5. 本機訪客與線上帳號

- **說明**　單機模式直接進入本機角色選擇。線上分支提供以使用者名稱和密碼登入、建立帳號、恢復工作階段及登出。線上介面有停止訪客遊玩的門檻，也保留舊訪客建立帳號時的進度移轉。註冊提示說明可上傳角色、裝備和卡片。提示也說明 Kafra 點數、礦石及交易限制。
- **證據**　`index.html:755–824` 的 `data-sp-tab="guest"`、`#sp-login`、`#sp-register`、`#sp-leave`、`#sp-guest-note`、`#sp-upload`、`#sp-upload-note`。`main-B5fPZH1M.js:368,1655,5435` 的 `ro-survivors-session`、`ro-survivors-guest-session`、`ro-survivors-guest`、`ro-survivors-sync.${a}`、`ro-account`、`at.enabled=!offline` 與 `Ov()`。
- **相依**　標題與啟動畫面、角色選擇、本機進度、線上帳號 API、安全問題和帳號復原。
- **建議 FSD 層級**　`entities` 放本機玩家身分及進度擁有關係。若移植線上分支，`features` 放登入、註冊和訪客移轉。帳號 API 屬帳號能力，與本機共享庫存區分。

### 6. 安全問題和帳號復原

- **說明**　線上註冊可選擇設定五道安全問題。部分既有帳號於登入後可收到設定提示。忘記密碼時，先驗證使用者名稱與五組答案，再輸入並確認新密碼。每週三次嘗試來自介面文字，未驗證伺服器限制。
- **證據**　`index.html:280–309,776–824` 的 `#account-popup`、`#acc-questions`、`#acc-decline`、`#sp-forgot`、`#sp-recover`、`#sp-reset`。`main-B5fPZH1M.js:368,1655` 的 `recover/check`、`at.checkRecovery()`、`at.recover()`、`ro-account`。
- **相依**　線上帳號、帳號 API、共用表單與對話框、語系。單機啟動流程不需要此功能。
- **建議 FSD 層級**　`features` 放安全問題設定與密碼復原，各自擁有表單和送出狀態。

### 7. 角色選擇與欄位管理

- **說明**　顯示最多 15 個角色欄位及所選角色資訊。可選擇遊玩、建立、重新命名、移動、排序及確認刪除。空欄位提供建立入口。排序介面描述依職業和等級排列。
- **證據**　`index.html:217–239` 的 `#slots`、`#slot-info`、`#btn-play`、`#btn-create`、`#btn-rename`、`#btn-move`、`#btn-sort`、`#btn-delete`。`main-B5fPZH1M.js:136,1143–1157` 的 `bg=15`、`ro-survivors.characters.v1`、`Mover aquí`、`Borrar personaje`。
- **相依**　本機訪客、角色建立、場景切換、角色資料、個人資料列、設定、存檔匯入匯出。
- **建議 FSD 層級**　`pages` 放角色選擇。`features` 可承接角色欄位操作。`entities` 放角色與欄位規則。

### 8. 角色建立與預覽

- **說明**　設定姓名、性別、職業、髮型、髮色、服裝顏色與初始能力點。預覽支援旋轉、動畫和隨機外觀。部分職業有解鎖條件。確認建立前先驗證名稱，再建立角色資料。
- **證據**　`index.html:318–350` 的 `#cc-preview`、`#cc-name`、`#cc-jobs`、`#cc-stat-left`、`#cc-random`、`#cc-ok`。`main-B5fPZH1M.js:1158–1162` 的 `Mb()`、`job-lock`、`hC()`、`OI()` 及 `look`。
- **相依**　角色選擇、職業和初始屬性規則、角色外觀畫布、語系、本機角色儲存。
- **建議 FSD 層級**　`features` 放角色建立表單與預覽互動，由角色選擇頁面開啟。`entities` 放職業門檻和初始角色規則。

### 9. 個人資料列與頭像

- **說明**　顯示玩家名稱、角色數量、成就進度與 Kafra 點數。可切換頭像或返回標題畫面。打包版另保留建立帳號入口及登入狀態呈現。
- **證據**　`index.html:240–253,309–316` 的 `#profile-bar`、`#pb-portrait`、`#pb-ach-fill`、`#pb-kafra`、`#pb-register`、`#pb-exit`、`#portrait-picker`。`main-B5fPZH1M.js:1655` 的 `uV()`、`ro-survivors.profile.v1`、`poring`、`drops`、`poporing`。
- **相依**　角色選擇、玩家身分、成就、Kafra 點數、語系。
- **建議 FSD 層級**　`widgets` 放個人資料列。若只在角色選擇使用，頭像選擇可留在此區塊的 `ui`。

### 10. 本機進度匯出

- **說明**　在單機角色選擇頁面預覽並下載 JSON。預覽顯示匯出時間、角色與未完成關卡數、裝備和收藏數量，以及各角色的等級和穿戴裝備。匯出範圍由進度鍵白名單決定，涵蓋角色、共享庫存、寵物、成就、外觀、關卡快照與關卡瀏覽紀錄。帳號憑證、語系偏好、DPS 偏好和新聞已讀狀態不在白名單。
- **證據**　`index.html:221–224` 的 `#save-export`。`save-transfer.js:1–31,130–147,210–284` 的 `ro-survivors-save`、`version = 1`、`isProgressKey`、`makeSave()`、`prepareDownload()`、`preview()`。`main-B5fPZH1M.js:5422–5432` 的 `installSaveTransfer()`。
- **相依**　角色選擇、本機進度、角色與裝備摘要、寵物、成就、外觀、對話框、語系。
- **建議 FSD 層級**　`features` 放預覽與匯出。`entities` 放進度格式。`shared` 放通用檔案下載介面。

### 11. 本機進度匯入與備份

- **說明**　在角色選擇頁面匯入最多 16 MiB 的相容 JSON。先驗證格式、版本、進度鍵、角色內容、重複角色 ID 和重複欄位。玩家確認後先觸發既有存檔備份下載，再取代白名單內的本機進度。寫入失敗時嘗試還原舊值。成功後刷新角色選擇。
- **證據**　`index.html:221–224` 的 `#save-import`、`#save-import-file`。`save-transfer.js:1–18,79–127,160–192,319–338` 的 `readSave()`、`replaceProgress()`、`Back up and import`。`main-B5fPZH1M.js:1154–1157,5422–5432` 的 `ro-local-save-imported` 與 `isStage`，其中匯入檢查排除 `endless`。
- **相依**　本機進度匯出所用的格式和備份下載、角色與關卡規則、對話框、語系、角色清單刷新。
- **建議 FSD 層級**　`features` 放選檔、預覽、確認與結果。`entities` 放格式和驗證規則。`shared` 放通用檔案讀取及瀏覽器儲存介面。

## 設定與網站支援

### 12. 遊戲設定

- **說明**　角色選擇、大廳和暫停選單皆可開啟設定。分頁提供音效、畫面、遊戲、語系和操作。涵蓋各類音量、切到背景時靜音、特效透明度與品質、解析度、FPS 上限、天氣特效、傷害數字、畫面震動、自動暫停、聊天過濾、介面比例、聊天頻道和手把。支援重設目前分頁的選項。
- **證據**　`index.html:234,102,697–731` 的 `#btn-options`、`#lobby-options`、`#btn-pause-options`、`#opt-tabs`、`#opt-defaults`。`main-B5fPZH1M.js:1130–1140` 的 `G7`、`LA`、`Be`、`Eo()`、`RP()`、`fpsLimit`、`autoPause`、`uiScale`、`gamepad`。指定檔案內未確認設定的實際儲存鍵。
- **相依**　音效、渲染、輸入、語系、聊天、PWA 安裝提示與場景切換。
- **建議 FSD 層級**　`widgets` 放跨場景共用的設定視窗。`features` 放玩家偏好調整。`shared` 放通用瀏覽器偏好與輸入介面。

### 13. 介面語系

- **說明**　可從入口工具列或設定切換語系。辨識到西班牙文、英文、繁體中文、巴西葡萄牙文和日文。`ro-lang` 通知個人資料、存檔、新聞及大廳等介面更新。遊戲文字由自己的翻譯機制處理。
- **證據**　`index.html:2–7,835–847` 的 `translate="no"`、`#sp-lang`、`.sp-lang-list`。`main-B5fPZH1M.js:1137–1140,1455,1655,5435` 的 `Be.lang`、`QE`、`Eo({lang:...})`、`ro-lang`、`es`、`en`、`zh-TW`、`pt-BR`、`ja`。`save-transfer.js:158–161,304–310` 有五語標籤。
- **相依**　設定、入口工具列、可更新介面的頁面和區塊。遊戲領域文字由各功能提供。
- **建議 FSD 層級**　`shared` 放語系識別、文字選擇與格式化。`features` 放玩家主動切換語系的控制項。

### 14. PWA 安裝與更新呈現

- **說明**　網頁宣告 manifest、圖示和行動應用程式中繼資料。設定視窗依瀏覽器狀態提供安裝按鈕。能使用安裝提示時呼叫瀏覽器提示，否則顯示 Safari 加入主畫面的說明。一般啟動註冊 Service Worker，標題畫面接收更新進度。更新流程可要求等候中的 Worker 接管，接管後重新載入。
- **證據**　`index.html:8–18,728` 的 `app-manifest.json`、`apple-touch-icon`、`#opt-install`。`main-B5fPZH1M.js:368,1655,5435` 的 `beforeinstallprompt`、`appinstalled`、`ro-install`、`register("sw.js")`、`updatefound`、`controllerchange`、`ro-update`、`ro-survivors.sw-repair`、`ec||v4()`。
- **相依**　設定、標題與啟動畫面、Service Worker、瀏覽器安裝能力及戰鬥狀態。
- **建議 FSD 層級**　`features` 放安裝提示及更新確認。`shared` 放 Service Worker 註冊、瀏覽器事件與更新狀態介面。

### 15. Service Worker 快取與地圖預載

- **說明**　安裝時預快取 HTML、打包資源、圖示與存檔模組，並依下載位元組回報進度。啟用時清理舊 `ro-` 快取。入口使用外殼快取，資源索引優先走網路，遊戲資源優先走快取，Google Fonts 採背景更新。非 GET 和 Range 請求交由網路層。大廳可要求低優先序預載地圖資源，離開時停止。
- **證據**　`sw.js:2–54,58–168` 的 `SHELL`、`ASSETS`、`FONTS`、`PRECACHE`、`sw-progress`、`skip-waiting`、`warm`、`warm-stop`、`networkFirst()`、`cacheFirst()`、`staleWhileRevalidate()`。`main-B5fPZH1M.js:368,5416` 的更新監聽與預載訊息。
- **相依**　PWA 更新、啟動載入、普隆德拉大廳、關卡資源索引和部署資源。快取程式碼不足以確認所有地圖與音樂皆可離線使用。
- **建議 FSD 層級**　`shared` 放快取註冊與訊息介面。地圖清單由大廳或關卡組合層供應。

### 16. 入口工具列、公告與新聞

- **說明**　入口工具列提供 Wiki、天賦、Discord、新聞及語系入口。工具列跨標題、角色選擇與建立畫面。另有遊戲內法律與隱私視窗。新聞內容隨打包檔提供，按發布版本分頁，開啟後記錄已讀版本。新聞依西班牙文、繁體中文和英文選擇內容，其他介面語系使用英文新聞。標題亦保留維護提示與重新檢查介面。
- **證據**　`index.html:256–277,825–848` 的 `#legal-popup`、`#sp-legal-link`、`#news-popup`、`#news-tabs`、`#news-btn`、`#sp-top`、`#wiki-btn`、`#talents-btn`。`main-B5fPZH1M.js:1655,1660,2966,4261,5416` 的 `sp-maint-retry`、內嵌 changelog、`bV()`、`v3()`、`ro-survivors.news-seen`、`fresh`。
- **相依**　標題與選角介面、語系、對話框、本機已讀狀態。法律內容、天賦頁與 Discord 為獨立資源或外部連結，維護狀態另有連線分支。
- **建議 FSD 層級**　`widgets` 放入口工具列與新聞視窗。`features` 可放新聞已讀操作。各公告入口由頁面組合。

## 大廳、收藏與戰鬥資訊

### 17. 普隆德拉大廳與 NPC 入口

- **說明**　遊玩角色後載入普隆德拉場景。可開角色面板、切換角色、開設定或靠近 NPC 使用功能。探險隊長、商店、成就紀錄員、寵物管理員和造型師從此進入。切換角色或出發時卸除大廳並關閉相關視窗。
- **證據**　`index.html:95–124,432` 的 `#lobby-ui`、`#lobby-place`、`#lobby-char`、`#lobby-switch`、`#lobby-prompt`、`#npc-dialog`。`main-B5fPZH1M.js:5435` 的 `os()`、`mU`、`addNpc()`、`npc_knight`、`npc_vendor`、`npc_petkeeper`、`npc_stylist`、`Ws()`。
- **相依**　場景切換、角色選擇、角色面板、關卡出發、設定、大廳 NPC 各功能、資源預載。
- **建議 FSD 層級**　`pages` 放大廳。`widgets` 放大廳操作列和 NPC 互動視窗。NPC 入口由大廳頁面組合。

### 18. 多人分流、好友、聊天與玩家交易

- **說明**　連線分支支援大廳分流、線上狀態、容量提示及單人大廳選項。提供好友、聊天頻道、表情、私訊、檢視其他角色和玩家交易。交易視窗顯示雙方報價，並提供鎖定、確認和取消。單機大廳保有 NPC 與本機角色操作，網路功能受 `Zc()` 限制。
- **證據**　`index.html:95–212` 的 `#lobby-online`、`#lobby-chat`、`#friends`、`#inspect`、`#trade`。`main-B5fPZH1M.js:1162,1311–1322` 的 `ro-survivors.lobby`、`ro-survivors.lobby-key`、`switchLobby()`、`Solo lobby`、`new WebSocket`、`friendRemove`、`tradeReq`、`tradeOffer`、`tradeLock`、`tradeConfirm`。
- **相依**　普隆德拉大廳、網路工作階段、玩家身分、語系與聊天偏好、交易庫存。單人大廳可獨立使用。
- **建議 FSD 層級**　若移植連線分支，`widgets` 放聊天與好友視窗，`features` 放切換分流、好友和玩家交易，`shared` 放通用 WebSocket 介面。

### 19. 組隊與共同出發

- **說明**　連線分支提供同大廳與跨大廳邀請、離隊、踢出成員、移交隊長、出發準備確認和共同進場。大廳隊伍框顯示隊伍狀態，戰鬥場景另有等待區。工作階段儲存保留短期隊伍關卡資料。故事入口有組隊限制提示。
- **證據**　`index.html:49,105` 的 `#party-wait`、`#party-frame`。`main-B5fPZH1M.js:1311–1322,1609,5416,5441` 的 `partyInvite`、`partyInviteFar`、`partyLeave`、`partyKick`、`partyLead`、`partyCheck`、`partyReady`、`partyStart`、`ro-survivors.party-run`。
- **相依**　多人分流、網路工作階段、關卡出發、戰鬥同步、DPS 組隊模式。
- **建議 FSD 層級**　若移植連線分支，`entities` 放隊伍及成員狀態，`features` 放邀請與出發確認，`widgets` 放隊伍框和等待面板。

### 20. 成就與成就點數

- **說明**　成就紀錄員顯示成就分類、完成狀態、進度、獎勵與點數。未查看的成就有新項目提示。改善分頁以成就點數解鎖或升級效果，部分效果可切換。角色選擇的個人資料列顯示整體完成進度。
- **證據**　`index.html:243–248,504–522` 的 `#pb-ach-fill`、`#chronicle`、`data-chr="perks"`、`#chr-log`、`#chr-points`。`main-B5fPZH1M.js:136,1307–1311,5435` 的 `ro-survivors.achievements.v1`、`AI()`、`RG()`、`Puntos de hazaña`、`.chr-new`、`data-perk`、`data-toggle`、`setNpcAlert("chronicle",...)`。
- **相依**　角色和戰鬥統計、寵物等成就條件、獎勵、普隆德拉大廳、個人資料列、存檔匯入匯出。
- **建議 FSD 層級**　`entities` 放成就、進度及點數。`features` 放購買或切換效果。`widgets` 放成就紀錄員視窗。

### 21. 寵物收藏、攜帶及培育

- **說明**　角色面板顯示寵物收藏、取得方式、親密度、加成和配件。每名角色可選擇攜帶寵物或留在家中。寵物管理員提供配件購買與進化。配件須達指定親密度並支付 Kafra 點數。進化須達指定親密度與首領擊敗次數。
- **證據**　`index.html:373,407–412,541–556` 的 `#cp-pets`、`#cp-pet-detail`、`#petkeeper`、`data-pk="acc"`、`data-pk="evo"`。`main-B5fPZH1M.js:136,1286–1298,1437,5435` 的 `ro-survivors.pets.v1`、`data-pet-use`、`Llevar`、`Dejar en casa`、`Cordial`、`Leal`、`Evolucionar`、`setPet()`。
- **相依**　角色面板、戰鬥掉落及首領統計、普隆德拉大廳、Kafra 點數、成就、存檔匯入匯出。
- **建議 FSD 層級**　`entities` 放寵物、收藏與親密度。`features` 放選用、配件購買及進化。`widgets` 放寵物管理員視窗。

### 22. 外觀收藏、穿戴與造型師

- **說明**　外觀分頁顯示收藏、篩選、未取得項目、穿戴狀態與角色預覽。收藏供帳號下的角色使用，穿戴套用於所選角色。另可經造型師調整髮型、髮色和服裝染色，並預覽、重設未套用的變更或套用。
- **證據**　`index.html:374,413–419,609–635` 的 `#cp-cos`、`#cp-cos-filters`、`#cp-cos-avatar`、`#stylist`、`#st-ok`。`main-B5fPZH1M.js:1298–1306,1437,1594,5435` 的 `data-cos-use`、`Ponérselo`、`VP()`、`st-reset`、`npc_stylist`。`save-transfer.js:8,101–104` 的 `ro-survivors.cosmetics.v1`、`owned`、`worn`。
- **相依**　角色面板、角色外觀及畫布、普隆德拉大廳、收藏解鎖、存檔匯入匯出。
- **建議 FSD 層級**　`entities` 放外觀和收藏狀態。`features` 放穿戴及造型變更。`widgets` 放造型師視窗，角色面板保有自己的外觀分頁。

### 23. 礦物商店與 Kafra 點數

- **說明**　NPC 商店有出售和購買分頁。出售支援裝備與卡片，可依類別、階級和品質篩選或標記，並在確認前顯示合計。已穿戴或受保護的裝備不能出售。出售裝備時，已鑲嵌的卡片退回收藏。購買以 Kafra 點數換礦物，提供一次 1 個或 10 個。本機分支直接更新共享庫存與餘額，線上分支使用交易 API。
- **證據**　`index.html:479–502` 的 `#shop`、`data-shop="sell"`、`data-shop="buy"`、`#shop-quality`、`#shop-total`、`#shop-kafra`。`main-B5fPZH1M.js:1322,5435` 的 `KU()`、`npc_vendor`、`data-ore`、`Las cartas encajadas vuelven a tu álbum al venderla.`、`x.kafra`、`$.materials`、`Yo()`。
- **相依**　普隆德拉大廳、共享庫存、裝備、卡片、礦物、Kafra 點數。點數也用於寵物配件等消費。
- **建議 FSD 層級**　`widgets` 放商店視窗。`features` 放買入與出售。`entities` 放共享庫存和餘額規則。

### 24. 即時 DPS 與結算傷害

- **說明**　戰鬥中可按面板按鈕或 `K` 鍵查看傷害。單人顯示各傷害來源、傷害與 DPS。組隊時可切換按玩家或按技能彙整，並顯示隊伍總值。面板開關與模式存在 `localStorage`。結算畫面重用傷害摘要。暫停快照包含已累積的傷害統計。
- **證據**　`main-B5fPZH1M.js:251–266,368,1025,1042` 的 `#dps-toggle`、`.dps-list`、`.dps-mode`、`players`、`skills`、`ro-survivors.dps-open`、`ro-survivors.dps-mode`、`dmgLog`、`dmgSince`、`dmgMax`、`go-dps`、`Total del grupo`。`index.html:709–716` 的 `#gameover` 與 `#go-stats`。
- **相依**　戰鬥傷害統計、戰鬥時間、戰鬥 HUD、組隊狀態、未完成關卡快照、結算畫面。
- **建議 FSD 層級**　`widgets` 放即時面板與結算摘要。`entities` 放傷害統計與 DPS 計算。介面偏好留在面板或由其公開介面管理。

DONE
