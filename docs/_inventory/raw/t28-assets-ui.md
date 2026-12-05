# RO Survivors 功能盤點：UI 元件、資源系統、存檔結構與靜態頁面（t28-assets-ui）

> 盤點對象：`/Users/user/Documents/1-Project/ro-survivors/ro-survivors-frontend-2026-12-02`
> 涵蓋檔案：`build/main-hOcO6pzu.css`、`assets/*`（含 `manifest.json`、`stages`、`str` 等 12 個子資料夾）、`credits.html`、`legal.html`、`talents.html`（含 `build/talents-C3qgea03.js`）、`app-manifest.json`、`status.json`、`sw.js`、`save-transfer.js`，以及 `build/main-B5fPZH1M.js` 與 `build/soul_linker-JI7_ZzFw.js` 中所有 `localStorage` / `sessionStorage` 鍵值與存檔結構。
> 重構目標：Angular + FSD（Feature-Sliced Design：`pages` / `widgets` / `features` / `entities` / `shared`）單機開源版。

---

## 一、UI 元件清單（依 `build/main-hOcO6pzu.css` 前綴與 DOM 識別字分組）

`build/main-hOcO6pzu.css`（約 248 KB）共定義 **1,122 個唯一 CSS class**、**146 個 DOM ID**、**70 個 CSS 變數**、**76 個 `@keyframes` 動畫**。以下依前綴分組歸納為具體 UI 元件與系統功能。

### 1.1 設計系統與共用基礎元件

#### 1. RO 視窗框架與主題設計權杖（Design Tokens）
- **說明**：定義全站淺藍仿 Ragnarok Online 經典視窗風格（漸層標題列、邊框、字級尺度、品質色彩、自訂游標、按鈕、頁籤、Tooltip、彈窗覆蓋層與響應式斷點 `desktop-only` / `touch-only`）。
- **證據**：
  - CSS 變數：`--ro-blue-1`~`--ro-blue-4`、`--ro-panel`、`--ro-panel-2`、`--ro-border`、`--ro-line`、`--ro-hover`、`--ro-muted`、`--fs-xs`~`--fs-display`、`--hud-panel`、`--hud-shadow`
  - CSS class：`ro-window`、`ro-title`、`ro-body`、`ro-btn`、`ro-cursor`、`ro-orig`、`ro-select`、`tab-btn`、`box-title`、`btn-row`、`info-panel`、`panel-window`、`small-window`、`desktop-only`、`touch-only`
  - 動畫：`pop-in`、`fade-in`、`pulse`、`spin`、`toast`
- **相依的其他功能**：選項設定（`uiScale` 介面縮放）、多語系切換
- **建議 FSD 層級**：`shared/ui`、`shared/styles`

#### 2. 共用對話框、提示氣泡與載入遮罩
- **說明**：提供 NPC 對話／通用確認視窗、浮動 Toast 通知、滑鼠懸停 Tooltip（含裝備／卡片／技能／怪物掉落詳情）與全畫面讀取轉圈動畫。`save-transfer.js` 亦復用 `#npc-dialog` 作為匯入／匯出預覽視窗。
- **證據**：
  - DOM ID：`#npc-dialog`、`#npc-name`、`#npc-text`、`#npc-options`、`#toasts`、`#tooltip`、`#skill-tip`、`#loading`、`#announce`
  - CSS class：`npc-window`、`npc-text`、`npc-alert`、`tip-card`、`tip-icon`、`tip-item`、`tip-path`、`tip-price`、`tip-weapon`、`item-tip`、`skill-tip`、`st-head`、`st-tags`、`st-sub`、`st-drops`、`st-drops-sub`、`st-drops-none`、`st-desc`、`st-hist`、`st-item`、`st-rows`、`st-short`、`st-note`、`loading-ring`、`loading-text`
- **相依的其他功能**：資源 manifest（圖示）、多語系系統
- **建議 FSD 層級**：`shared/ui`（對話框／Toast／Loading）、`entities/item` 與 `entities/monster`（詳情 Tooltip）

#### 3. 虛擬搖桿、觸控控制與手把提示
- **說明**：為行動裝置提供虛擬搖桿、暫停與觸控操作鈕，並為遊戲手把提供按鍵提示與導覽高亮。
- **證據**：
  - DOM ID：`#touch-ui`、`#pad-hints`
  - CSS class：`joy-base`、`joy-knob`、`tc-btn`、`tc-pause`、`pad-key`、`pad-nav`
- **相依的其他功能**：輸入系統、設定選項（`gamepad` 開關）
- **建議 FSD 層級**：`widgets/touch-controls`、`shared/ui/gamepad-hints`

---

### 1.2 標題畫面、帳號與角色選單

#### 4. 標題畫面與登入／訪客入口（`sp-`）
- **說明**：遊戲啟動首頁，包含雙層 Canvas 波利遊行背景動畫、Logo 與漂浮粒子、帳號登入／註冊／訪客遊玩頁籤、密碼找回表單、安全問題說明、訪客存檔上傳選項、多語系下拉選單、維護模式公告畫面、PWA 更新進度條，以及前往 Wiki／天賦樹頁面／更新日誌／法律聲明的快捷入口。單機版重構時可精簡移除登入／註冊／維護頁，保留標題動畫、開始遊戲、語系與百科入口。
- **證據**：
  - DOM ID：`#splash`、`#sp-parade`、`#sp-parade-fly`、`#sp-play`、`#sp-leave`、`#sp-login`、`#sp-forgot`、`#sp-recover`、`#sp-reset`、`#sp-register`、`#sp-upload`、`#sp-maint`、`#sp-version`、`#sp-legal-link`、`#sp-top`、`#sp-lang`、`#wiki-btn`、`#talents-btn`、`#news-btn`
  - CSS class（50 個）：`sp-backdrop`、`sp-bg`、`sp-card`、`sp-caret`、`sp-check`、`sp-checking`、`sp-dl-btn`、`sp-error`、`sp-feat`、`sp-field`、`sp-fill`、`sp-foot`、`sp-form`、`sp-lang`、`sp-lang-btn`、`sp-lang-list`、`sp-leave`、`sp-legal`、`sp-link`、`sp-links`、`sp-logo`、`sp-logo-name`、`sp-maint*`、`sp-meta`、`sp-motes`、`sp-news-btn`、`sp-note`、`sp-ok`、`sp-on`、`sp-pane`、`sp-soon`、`sp-status`、`sp-submit`、`sp-swirl`、`sp-tabs`、`sp-tag`、`sp-tags`、`sp-top`、`sp-top-links`、`sp-update`、`sp-updating`、`sp-veil`
  - 動畫：`sp-drift`、`sp-in`、`sp-maint-dot`、`sp-ping`、`sp-rise`
- **相依的其他功能**：`status.json` 狀態輪詢、PWA Service Worker、多語系設定、`legal.html`、`talents.html`、帳號驗證（線上）
- **建議 FSD 層級**：`pages/title`（標題主頁）+ `features/auth`（若單機化則改為本地快速進入）

#### 5. 帳號設定與安全問題彈窗（`acc-`、`rq-`）
- **說明**：無電子郵件帳號系統的 5 題 RO 喜好安全問題設定與密碼重設介面。單機版可直接移除。
- **證據**：
  - DOM ID：`#account-popup`、`#acc-intro`、`#acc-why-none`、`#acc-why-reset`、`#acc-questions`、`#acc-decline`、`#sp-rq-help`、`#sp-rq-declined`
  - CSS class：`acc-intro`、`acc-ok`、`acc-q-buttons`、`acc-section`、`acc-why`、`acc-window`、`rq-declined`、`rq-field`、`rq-head`、`rq-help`、`rq-list`
- **相依的其他功能**：標題畫面（`sp-`）、線上帳號 API
- **建議 FSD 層級**：`features/account-recovery`（單機版標記移除）

#### 6. 角色選擇畫面與個人檔案列（`slots`、`slot-`、`pb-`、`save-`）
- **說明**：管理最多 15 個角色欄位（含角色資訊、裝備分數 `slot-gs`、更名、移動排序、刪除、開始遊玩），頂部／底部顯示個人檔案列（可點擊更換波利系列頭像 `#portrait-picker`、成就進度條、卡普拉點數），並整合 `save-transfer.js` 提供的本機 JSON 存檔匯出／匯入按鈕與預覽清單。
- **證據**：
  - DOM ID：`#charselect`、`#slots`、`#slot-info`、`#btn-delete`、`#btn-rename`、`#btn-move`、`#btn-sort`、`#btn-options`、`#btn-create`、`#btn-play`、`#profile-bar`、`#pb-portrait`、`#pb-name`、`#pb-kind`、`#pb-ach-fill`、`#pb-ach-text`、`#pb-kafra`、`#pb-register`、`#pb-exit`、`#portrait-picker`、`#pb-grid`、`#pb-close`、`#save-transfer-actions`、`#save-export`、`#save-import`、`#save-import-file`
  - CSS class：`select-window`、`slot-gs`、`slot-job`、`slot-name`、`slot-sep`、`slot-side`、`pb-ach`、`pb-edit`、`pb-grid`、`pb-kafra`、`pb-name`、`pb-panel`、`pb-row`、`pb-tile`、`pb-window`、`save-preview-characters`
- **相依的其他功能**：角色資料存檔（`ro-survivors.characters.v1`）、個人頭像存檔（`ro-survivors.profile.v1`）、成就進度、角色建立（`cc-`）、存檔匯入匯出（`save-transfer.js`）
- **建議 FSD 層級**：`pages/character-select`、`widgets/profile-bar`、`features/save-transfer`

#### 7. 角色建立視窗（`cc-`、`create-`）
- **說明**：建立新角色介面，含 Canvas 即時 2D 紙娃娃預覽（旋轉與動作切換）、職業選擇（含開發中職業標示 `dev-jobs`）、性別、髮型前後切換、髮色與服裝染料色票（含鎖定狀態 `swatch-lock`）、初始基本素質配點與隨機外觀按鈕。
- **證據**：
  - DOM ID：`#charcreate`、`#cc-preview`、`#cc-rot-l`、`#cc-anim`、`#cc-rot-r`、`#cc-jobinfo`、`#cc-name`、`#cc-jobs`、`#cc-hair-prev`、`#cc-hair`、`#cc-hair-next`、`#cc-haircolors`、`#cc-clothcolors`、`#cc-stat-left`、`#cc-stats`、`#cc-stat-desc`、`#cc-error`、`#cc-random`、`#cc-cancel`、`#cc-ok`
  - CSS class：`create-window`、`create-body`、`cc-main-note`、`cc-stat`、`cc-stat-cost`、`cc-stat-desc`、`cc-stat-left`、`cc-stats`、`job-btn`、`job-lock`、`dev-jobs`、`swatch-lock`、`dye-av`
- **相依的其他功能**：角色紙娃娃資源（`assets/parts/`、`manifest.json#characters`）、職業定義、染料解鎖成就
- **建議 FSD 層級**：`features/character-create`、`entities/character`

#### 8. 公告／更新日誌與內嵌法律聲明彈窗（`news-`、`tag-`、`legal-`）
- **說明**：`#news-popup` 顯示多語系版本更新日誌並依標籤分類（新增／修復／最佳化／調整），透過 `ro-survivors.news-seen` 追蹤已讀紅點；`#legal-popup` 動態載入 `legal.html` 對應語系段落於遊戲內閱讀。
- **證據**：
  - DOM ID：`#news-popup`、`#news-tabs`、`#news-body`、`#news-close`、`#legal-popup`、`#legal-body`、`#legal-close`
  - CSS class：`news-window`、`news-main`、`news-tabs`、`news-tag`、`news-empty`、`tag-new`、`tag-fix`、`tag-better`、`tag-change`、`tag-other`、`legal-window`、`legal-open`
- **相依的其他功能**：`legal.html`、多語系設定、`ro-survivors.news-seen`
- **建議 FSD 層級**：`widgets/news-modal`、`widgets/legal-modal`

---

### 1.3 角色養成、裝備與天賦介面

#### 9. 角色綜合面板：裝備、背包、卡片、寵物、外觀、素質與天賦（`cp-`、`equip-`、`eq-`、`inv-`、`card-`、`sock-`、`pet-`、`cos-`、`prim-`、`stat-`、`cmp-`、`bon-`、`tree-`、`spec-`）
- **說明**：遊戲內最核心的育成主視窗（`#charpanel`），包含 7 大分頁：
  1. **裝備頁（`#cp-tab-equip`）**：角色紙娃娃預覽、左右裝備欄、裝備比較（`#cp-eq-cmp`、`cmp-*`）、一鍵脫裝、裝備分數（`gs-*`）、候選裝備清單（`cand-*`）。
  2. **背包頁（`#cp-tab-inv`）**：物品篩選、排序、階級篩選、品質色框、物品詳情、不可交易／雙手武器／穿戴中標籤。
  3. **卡片頁（`#cp-tab-cards`）與插卡覆蓋層（`#cp-sock`）**：卡片篩選、卡圖預覽、裝備插槽顯示與鑲嵌／管理介面（`sock-*`、`card-*`、`bon-*`）。
  4. **寵物頁（`#cp-tab-pets`）**：寵物收藏列表、親密度與寵物飾品（`pet-acc`）顯示。
  5. **外觀頁（`#cp-tab-cos`）**：已獲得外觀／頭飾清單、篩選與紙娃娃試穿預覽（`#cp-cos-avatar`）。
  6. **素質頁（`#cp-tab-stats`）**：六維雷達圖（`#cp-radar`）、STR/AGI/VIT/INT/DEX/LUK 配點（`prim-*`）、衍生屬性表（`stat-grid`）與素質重置。
  7. **天賦頁（`#cp-tab-talents`）**：三分支天賦樹面板（`tree-*`）、二轉專精路線選擇鎖定動畫（`spec-*`、`shackle-*`、`chain-*`、`lock-*`）、天賦／專精重置。
- **證據**：
  - DOM ID：`#charpanel`、`#cp-title`、`#cp-level`、`#cp-job-level`、`#cp-gs`、`#cp-tab-equip`、`#cp-avatar`、`#cp-strip-all`、`#cp-eq-cmp`、`#cp-tab-inv`、`#cp-tab-cards`、`#cp-tab-pets`、`#cp-tab-cos`、`#cp-tab-stats`、`#cp-radar`、`#cp-prim`、`#cp-derived`、`#cp-tab-talents`、`#cp-trees`、`#cp-spec-reset`、`#cp-reset`、`#cp-sock`、`#cp-sock-done`
  - CSS class：`cp-*`（6）、`equip-*`（4：`equip-center`/`equip-col`/`equip-layout`/`equip-slot`）、`eq-*`（4）、`inv-*`（7）、`card-*`（5）、`sock-*`（7）、`pet-*`（4）、`cos-*`（4）、`prim-*`（6）、`stat-*`（6）、`cmp-*`（4）、`bon-*`（3：`bon-card`/`bon-jewel`/`bon-list`）、`cand-*`（3）、`gs-*`（4）、`status-*`（3）、`tree-*`（12：`tree-board`/`tree-col`/`tree-desc`/`tree-head`/`tree-icon`/`tree-job`/`tree-jobs`/`tree-lock`/`tree-soon`/`tree-tab`/`tree-tabs`/`tree-wrap`）、`spec-*`（7）、`talent-pop`、`talent-trees`、`off-spec`、`path-closed`、`from-talent`、`two-hand-tag`、`untradable-tag`、`worn-note`、`wpn-tag`
  - 動畫：`talent-on`、`stat-hit`、`spec-btn-in`、`spec-dim`、`spec-gone`、`spec-wake`、`chain-fall-1/2`、`chain-in-1/2`、`lock-drop`、`lock-fall`、`shackle-close/open`
- **相依的其他功能**：角色與帳號存檔（`characters.v1`/`account.v1`/`pets.v1`/`cosmetics.v1`）、紙娃娃渲染器、裝備／卡片／寶石實體定義、天賦樹邏輯
- **建議 FSD 層級**：`widgets/character-panel` + `features/equip-gear`、`features/allocate-stats`、`features/talent-tree`、`features/socket-card`、`features/cosmetics`、`entities/character`、`entities/item`、`entities/pet`

#### 10. 裝備／配裝預設方案（`ps-`）
- **說明**：快速儲存與切換角色的裝備、寵物與相關配置組合。
- **證據**：
  - DOM ID：`#presets`、`#ps-list`、`#ps-note`、`#ps-close`
  - CSS class：`ps-btns`、`ps-count`、`ps-gear`、`ps-pen`、`ps-pet`、`ps-row`
- **相依的其他功能**：角色面板、裝備與寵物系統
- **建議 FSD 層級**：`features/loadout-presets`

---

### 1.4 戰鬥中 HUD、關卡與無盡之塔系統

#### 11. 戰鬥 HUD、Boss 血條、小地圖與劇情對話（`hud-`、`boss-`、`skill-`、`story-`、`rs-`、`dps-`）
- **說明**：戰鬥進行中的即時抬頭顯示：角色頭像／等級／HP／EXP 條、Buff 列、計時器／擊殺數／Zeny／寶箱開銷／倍速按鈕、天氣標示、可展開小地圖（含座標與縮放）、技能快捷列與冷卻動畫、局內道具（Run Items）列、Boss 多段血條、任務目標框、劇情角色對話條、局內詳細屬性面板（`#run-stats`、`rs-*`），以及可收合的即時傷害統計面板（`#dps`、`dps-*`，支援依玩家或技能切換並持久化至 `localStorage`）。
- **證據**：
  - DOM ID：`#hud`、`#basic-info`、`#hud-portrait`、`#hud-name`、`#hp-fill`、`#exp-fill`、`#buffs`、`#timer-box`、`#timer`、`#kills`、`#zeny`、`#chest-cost`、`#speed-btn`、`#weather`、`#finish-btn`、`#bank-btn`、`#minimap`、`#minimap-coords`、`#skillbar`、`#runitems`、`#boss-bar`、`#quest`、`#story`、`#story-face`、`#story-name`、`#story-text`、`#run-stats`、`#dps`、`#dps-toggle`
  - CSS class：`hud-bars`、`hud-chips`、`hud-exp`、`hud-lv`、`hud-name`、`hud-portrait`、`boss-more`、`boss-name`、`boss-row`、`boss-segs`、`skill-slot`、`story-bar`、`story-body`、`story-box`、`story-next`、`rs-base`、`rs-body`、`rs-close`、`rs-gain`、`rs-grid`、`rs-h`、`rs-h2`、`rs-k`、`rs-note`、`rs-total`、`dps-empty`、`dps-fill`、`dps-legend`、`dps-list`、`dps-mode`、`dps-name`、`dps-row`、`dps-total`、`dps-val`、`mm-zoom`、`run-slot`、`run-stats-btn`
  - 動畫：`hp-low`、`buff-end`、`slot-cast`、`bank-glow`、`story-bar`、`story-next`
- **相依的其他功能**：戰鬥核心引擎、技能系統、地圖資料（`minimap.png`）、`ro-survivors.dps-open` / `ro-survivors.dps-mode` / `ro-survivors:tower-speed`
- **建議 FSD 層級**：`pages/battle`、`widgets/battle-hud`、`widgets/dps-meter`、`widgets/run-stats-panel`、`widgets/story-banner`

#### 12. 升級／寶箱卡片三選一選擇器（`pk-`、`lu-sockets`）
- **說明**：角色升級或開啟寶箱時的獎勵卡片選擇覆蓋層，具備 WebGL 靈氣背景（`#pk-aura`）、卡片翻轉／落地／選中／替換動畫、快速鍵標記、鎖定與重抽（Swap）操作、插槽預覽（`#lu-sockets`）、倒數計時器（多人模式）。
- **證據**：
  - DOM ID：`#picker`、`#pk-aura`、`#pk-title`、`#pk-gain`、`#pk-sub`、`#lu-sockets`、`#pk-cards`、`#pk-hint`、`#pk-bar`、`#pk-timer`、`#pk-close`
  - CSS class（25 個，部分與寵物管理員共用前綴）：`pk-act`、`pk-acts`、`pk-art`、`pk-back`、`pk-back-btns`、`pk-back-icons`、`pk-badge`、`pk-card`、`pk-flash`、`pk-head`、`pk-icon`、`pk-inner`、`pk-key`、`pk-landed`、`pk-lines`、`pk-locked`、`pk-mark`、`pk-name`、`pk-pop`、`pk-ribbon`、`pk-slot`、`pk-sub`、`pk-swap`、`pk-swap-ico`、`pk-talent`
  - 動畫：`pk-chosen`、`pk-flash`、`pk-flip`、`pk-float`、`pk-gone`、`pk-land`、`pk-out`、`pk-ribbon`
- **相依的其他功能**：武器／被動／局內道具系統、天賦連動、升級事件
- **建議 FSD 層級**：`widgets/levelup-picker`、`features/pick-upgrade`

#### 13. 關卡選擇與難度詞綴設定（`stg-`、`stages-`、`diff-`）
- **說明**：關卡瀏覽與出征介面，包含關卡橫幅圖片（`assets/stages/*.jpg`）、等級與裝備分數需求檢查（`stg-gs`、`stg-req`）、Boss 與小怪圖示預覽、可掉落裝備／卡片清單、隱藏關卡與新關卡標記、劇情模式／跳過前置按鈕，以及自訂難度滑桿（怪物數量、傷害、血量、速度、事件倍率、獎勵倍率、銀行存檔模式 `diff-bank`、輕鬆模式 `easy`）。
- **證據**：
  - DOM ID：`#stages`、`#stg-gs`、`#stg-list`、`#stg-detail`、`#stg-close`、`#stg-skip`、`#stg-story`、`#stg-go`
  - CSS class（`stg-` 30 個 + `diff-` 9 個）：`stages-window`、`stages-body`、`stg-banner*`、`stg-boss*`、`stg-card*`、`stg-detail`、`stg-empty`、`stg-face`、`stg-go`、`stg-gs`、`stg-list`、`stg-loot`、`stg-loots`、`stg-lv`、`stg-mob`、`stg-mobs`、`stg-new`、`stg-req`、`stg-reqs`、`stg-sec`、`stg-secret`、`stg-side`、`stg-state`、`diff-bank`、`diff-check`、`diff-gs`、`diff-need`、`diff-note`、`diff-reward`、`diff-row`、`diff-sliders`、`diff-t3`
  - 動畫：`stg-new`
- **相依的其他功能**：`assets/stages/*.jpg`、`ro-survivors.difficulty.v1`、`ro-survivors.stages-seen.v1.*`、角色裝備分數
- **建議 FSD 層級**：`widgets/stage-selector`、`features/difficulty-config`、`entities/stage`

#### 14. 無盡之塔管理員、樓層選卡與專屬 HUD（`tk-`、`tkp-`、`tkt-`、`eh-`、`ec-`、`demo-`、`db-`）
- **說明**：完整的無盡之塔（Endless Tower）系統 UI：
  - **管理員介面（`#towerkeeper`、`tk-*`）**：樓層進度、塔內永久強化格（使用 `assets/runitems/*.png`）、分數與重置、各職業排行榜（`tk-ladder-list`、`tk-lrow`）。
  - **樓層卡片挑選器（`tkp-*`、`tkt-mini`）**：橫向捲動挑選樓層卡牌／增益，支援重選卡片或重新開始。
  - **塔內戰鬥 HUD（`#endless-hud`、`eh-*`）與連擊條（`#endless-combo`、`ec-*`）**：顯示當前波次、目標分數配額條（`eh-quota`）、倍率與連擊飄字。
  - **重播檢視器（`#demo-bar`、`demo-*`、`db-*`）**：播放排行榜錄影，支援暫停、進度條拖曳、倍速切換及展開當時角色 Build（裝備／素質／天賦／技能）。單機版可保留無盡之塔本地玩法與個人最佳紀錄，移除線上排行榜驗證與他人重播。
- **證據**：
  - DOM ID：`#towerkeeper`、`#tk-nav`、`#tk-detail`、`#tk-close`、`#tk-ladder`、`#endless-hud`、`#endless-combo`、`#demo-bar`
  - CSS class：`tk-*`（38 個）、`tkp-*`（11 個：`tkp-bar`/`tkp-bg`/`tkp-card`/`tkp-card-art`/`tkp-card-body`/`tkp-corner`/`tkp-help`/`tkp-num`/`tkp-pad`/`tkp-scroll`/`tkp-slot`）、`tkt-mini`、`eh-*`（9 個）、`ec-*`（5 個）、`demo-*`（10 個）、`db-*`（5 個：`db-head`/`db-item`/`db-stats`/`db-tags`/`db-tal`）
  - 動畫：`eh-blink`、`ec-burst`、`ec-fade`、`ec-fly`、`ec-pop`、`ec-shake`、`tkt-glow`
- **相依的其他功能**：`assets/maps/endless/`、`assets/runitems/`、`ro-survivors:tower-speed`、戰鬥引擎
- **建議 FSD 層級**：`widgets/endless-tower`、`widgets/endless-hud`、`features/tower-upgrades`、`features/replay-viewer`（單機版可選）

#### 15. 暫停選單、結算畫面與掉落揭曉（`pause`、`go-`、`dr-`、`gl-`、`lr-`）
- **說明**：
  - **暫停選單（`#pause`）**：繼續遊戲、開啟選項、放棄或提前結束本局（`#btn-endrun`）。
  - **結算畫面（`#gameover`、`go-*`）**：顯示勝敗標題、存活時間／等級／擊殺／DPS 統計、獲得經驗與掉落裝備／卡片列表（含伺服器驗證掉落 `#go-server-loot`）。
  - **稀有掉落揭曉（`#drop-reveal`、`dr-*`）**：全畫面光束與卡片／裝備展示動畫，多人時附帶擲骰按鈕。
  - **隊伍掉落分配（`#loot-rolls`、`lr-*`、`gl-*`）**：多人副本的 Need / Greed / Pass 倒數擲骰與最終分配結果清單（單機版可移除 `lr-*` 與 `gl-*`）。
- **證據**：
  - DOM ID：`#pause`、`#btn-resume`、`#btn-pause-options`、`#btn-quit`、`#btn-endrun`、`#gameover`、`#go-title`、`#go-stats`、`#go-server-loot`、`#btn-restart`、`#drop-reveal`、`#loot-rolls`
  - CSS class：`summary-window`、`go-*`（10 個）、`dr-*`（14 個）、`gl-*`（14 個）、`lr-*`（6 個）、`loot-row`、`pending-loot`
  - 動畫：`dr-burst`、`dr-in`、`dr-pulse`、`dr-shine`、`dr-spin`、`loot-tick`
- **相依的其他功能**：戰利品生成、經驗結算、存檔寫入
- **建議 FSD 層級**：`widgets/pause-menu`、`widgets/run-summary`、`widgets/drop-reveal`、`features/group-loot`（單機移除）

---

### 1.5 城鎮 NPC 功能視窗（商店、鐵匠、珠寶匠、寵物、造型、編年史、節慶、百科）

#### 16. 卡普拉／道具商店（`shop-`、`ore-`）
- **說明**：批量篩選並販賣多餘裝備換取卡普拉點數（依品質與階級快選），以及消耗卡普拉點數購買精煉用礦石（鋁／神之金屬等 `ore-*`）。
- **證據**：
  - DOM ID：`#shop`、`#shop-kafra`、`#shop-sell`、`#shop-filters`、`#shop-tiers`、`#shop-quality`、`#shop-items`、`#shop-info`、`#shop-buy`、`#shop-total`、`#shop-close`、`#shop-sell-btn`
  - CSS class：`shop-window`、`shop-cell`、`shop-grid`、`shop-quality`、`shop-top`、`shop-total`、`ore-buy`、`ore-list`、`ore-row`
- **相依的其他功能**：帳號資產（`kafra`、`materials`、`inventory`）
- **建議 FSD 層級**：`widgets/shop-modal`、`features/trade-npc-shop`

#### 17. 鐵匠精煉系統（`smith-`、`ref-`、`safe-`）
- **說明**：選擇背包或身上裝備進行精煉強化，顯示精煉階梯與屬性增幅（`ref-ladder`、`ref-gain`）、安全精煉門檻提示（`safe-chip`、`safe-tag`、`safe-note`）、礦石需求與爆裝警告（`ref-warn`）。
- **證據**：
  - DOM ID：`#smith`、`#smith-filters`、`#smith-list`、`#smith-detail`、`#smith-close`、`#smith-go`
  - CSS class：`smith-window`、`smith-body`、`smith-detail`、`smith-side`、`ref-gain`、`ref-ladder`、`ref-ore`、`ref-ores`、`ref-result`、`ref-safe`、`ref-warn`、`safe-chip`、`safe-note`、`safe-tag`
- **相依的其他功能**：裝備系統、礦石庫存、音效／動畫回饋
- **建議 FSD 層級**：`widgets/blacksmith-modal`、`features/refine-gear`

#### 18. 珠寶匠系統（`jw-`）
- **說明**：寶石（Jewels）合成、裝備打洞／鑲嵌／替換與粉塵（`dust`）管理介面，具備多分頁（`#jw-tabs`）、寶石與粉塵錢包（`#jw-wallet`）、顏色篩選（`jw-colors`）、孔位預覽（`jw-holes`）、詞綴／機率表（`jw-odds`）與鍛造揭曉動畫（`jw-forge`/`jw-reveal`）。
- **證據**：
  - DOM ID：`#jeweler`、`#jw-tabs`、`#jw-wallet`、`#jw-content`、`#jw-close`、`#jw-total`、`#jw-go`
  - CSS class（27 個）：`jw-window`、`jw-body`、`jw-cell`、`jw-color`、`jw-colors`、`jw-cost`、`jw-dot`、`jw-filters`、`jw-forge`、`jw-got`、`jw-hint`、`jw-hole`、`jw-holes`、`jw-list`、`jw-odd`、`jw-odds`、`jw-piece`、`jw-preview`、`jw-reveal`、`jw-row`、`jw-set`、`jw-short`、`jw-step`、`jw-top`、`jw-total`、`jw-two`、`jw-wallet`
  - 動畫：`jw-forge`、`jw-in`、`jw-pop`、`jw-ring`
- **相依的其他功能**：`ro-survivors.account.v1`（`jewels`、`dust`）、裝備 `jewels` 欄位
- **建議 FSD 層級**：`widgets/jeweler-modal`、`features/jewel-crafting`、`entities/jewel`

#### 19. 寵物管理員（`petkeeper`）
- **說明**：孵化寵物蛋、購買或裝備寵物專屬飾品（消耗卡普拉點數），提升寵物加成倍率。
- **證據**：
  - DOM ID：`#petkeeper`、`#pk-kafra`、`#pk-list`、`#pk-note`、`#pk-close`
  - CSS class：`pk-list`（與 `#picker` 共用 `pk-` 前綴但 DOM 結構獨立）、`pet-acc`、`pet-cell`、`pet-pic`、`pet-portrait`
- **相依的其他功能**：`ro-survivors.pets.v1`、帳號卡普拉點數、寵物精靈圖（`assets/sprites/*_pet.json`）
- **建議 FSD 層級**：`widgets/petkeeper-modal`、`features/manage-pets`、`entities/pet`

#### 20. 造型師（`stylist`）
- **說明**：為既有角色更換髮型、髮色與服裝染料，提供即時旋轉預覽（`#st-preview`）與重置按鈕。
- **證據**：
  - DOM ID：`#stylist`、`#st-preview`、`#st-rot-l`、`#st-rot-r`、`#st-hair-prev`、`#st-hair`、`#st-hair-next`、`#st-haircolors`、`#st-clothcolors`、`#st-note`、`#st-reset`、`#st-close`、`#st-ok`
  - CSS class：`stylist-window`、`swatch-lock`、`dye-av`
- **相依的其他功能**：角色 `look` 資料、`manifest.json#characters.dyes`、成就解鎖染料
- **建議 FSD 層級**：`widgets/stylist-modal`、`features/customize-look`

#### 21. 編年史與成就加成（`chr-`）
- **說明**：瀏覽帳號成就清單與篩選紀錄（`#chr-log-tab`），並消耗成就點數（`#chr-points`）啟用／升級永久帳號被動（`#chr-perks`）。
- **證據**：
  - DOM ID：`#chronicle`、`#chr-points`、`#chr-perks`、`#chr-log-tab`、`#chr-filters`、`#chr-log`、`#chr-close`
  - CSS class（12 個）：`chronicle-window`、`chr-ach`、`chr-bar`、`chr-check`、`chr-info`、`chr-list`、`chr-maxed`、`chr-new`、`chr-perk`、`chr-pips`、`chr-pts`、`chr-reward`、`chr-scroll`
- **相依的其他功能**：`ro-survivors.achievements.v1`（含 `perks`、`perksOff`、`kills`、`stages`、`jobs` 等）
- **建議 FSD 層級**：`widgets/chronicle-modal`、`features/achievement-perks`、`entities/achievement`

#### 22. 節慶活動與轉蛋系統（`fe-`、`gc-`）
- **說明**：節慶活動視窗（`#festival`），整合拉霸捲軸式抽獎（`fe-reel`/`fe-reelbox`/`fe-strip`）、破碎揭曉特效（`fe-break`/`fe-shard`/`fe-gem`）、碎片兌換（`fe-frags`）、三色轉蛋球（`gc-orb`/`gc-balls`）、外觀收藏圖鑑（`gc-cos-grid`/`fe-col`）與節慶專屬關卡入口（`#festival-play`）。
- **證據**：
  - DOM ID：`#festival`、`#festival-close`、`#fe-bar`、`#fe-reveal`、`#fe-gacha`、`#fe-col`、`#fe-inc`、`#festival-inc`、`#festival-play`
  - CSS class：`fe-*`（25 個）+ `gc-*`（10 個：`gc-ball`/`gc-ball-btns`/`gc-ball-info`/`gc-balls`/`gc-col`/`gc-col-head`/`gc-cos`/`gc-cos-grid`/`gc-orb`/`gc-result`）
  - 動畫：`fe-crack`、`fe-gem`、`fe-glow`、`fe-gone`、`fe-in`、`fe-shard`、`fe-show`、`fe-spin`、`gc-shake`
- **相依的其他功能**：`assets/maps/festival/`、外觀系統（`ro-survivors.cosmetics.v1`）、帳號材料庫存
- **建議 FSD 層級**：`widgets/festival-modal`、`features/gacha-draw`

#### 23. 遊戲內百科與公式計算機（`wk-`）
- **說明**：CSS 類別數量最龐大的獨立模組（129 個 class），提供全文搜尋（`#wk-search`）與多分類詳情瀏覽：職業與技能、天賦樹外連（`talents.html`）、怪物與 MVP、裝備與品質、卡片、寵物與蛋、NPC、關卡與掉落表、無盡之塔神祇技能（`wk-deity*`）、公式管線說明（`wk-pipe*`）以及互動式數值／曲線計算機（`wk-calc*`、`wk-chart`、`wk-curve-tabs`、`wk-slider`、`wk-hit*`）。
- **證據**：
  - DOM ID：`#wiki`、`#wk-search`、`#wk-nav`、`#wk-detail`、`#wk-close`
  - CSS class（129 個）：`wiki-window`、`wiki-body`、`wk-axis*`、`wk-banner`、`wk-bar`、`wk-boss`、`wk-build`、`wk-calc*`、`wk-card`、`wk-chance`、`wk-chart`、`wk-curve-tabs`、`wk-deity*`、`wk-egg`、`wk-fest`、`wk-formula`、`wk-gear*`、`wk-hit*`、`wk-item*`、`wk-job*`、`wk-npc*`、`wk-orb`、`wk-pet*`、`wk-pipe*`、`wk-q*`、`wk-skill*`、`wk-stage*`、`wk-stat-*`（str/agi/vit/int/dex/luk）、`wk-table*`、`wk-trio*` 等
  - 動畫：`wk-hit`
- **相依的其他功能**：全遊戲靜態定義資料（職業、技能、怪物、裝備、卡片、寵物、關卡）、`talents.html`、資源 manifest
- **建議 FSD 層級**：`widgets/in-game-wiki`、`features/formula-calculator`

---

### 1.6 廣場多人互動與系統設定 UI

#### 24. 普隆德拉廣場 HUD、分流選單與玩家右鍵選單（`lobby-`、`ch-`、`player-menu`）
- **說明**：城鎮大廳介面，顯示地點與線上人數、快速功能鈕（好友／角色／切換角色／選項）、互動提示按鈕（靠近 NPC 時顯示 `#lobby-prompt`）、大廳／分流切換清單（`#channel-list`、`ch-*`）與點擊其他玩家彈出的操作選單（檢視／密語／交易／組隊／好友／檢舉）。單機版重構時保留城鎮單人探索與 NPC 互動（`#lobby-actions`、`#lobby-prompt`），移除分流、線上人數與他人選單。
- **證據**：
  - DOM ID：`#lobby-ui`、`#lobby-labels`、`#lobby-place`、`#lobby-online`、`#lobby-actions`、`#lobby-friends`、`#lobby-char`、`#lobby-switch`、`#lobby-options`、`#lobby-prompt`、`#channel-list`、`#maint-banner`
  - CSS class：`in-lobby`、`lobby-name`、`ch-bar`、`ch-head`、`ch-lobbies`、`ch-row`、`ch-rows`、`player-menu`、`report-list`、`report-why`
- **相依的其他功能**：`assets/maps/prontera_plaza/`、WebSocket 廣場連線（線上）、`ro-survivors.lobby`
- **建議 FSD 層級**：`pages/plaza`、`widgets/plaza-hud`

#### 25. 多頻道聊天室、表情面板與局內隊伍聊天（`chat-`、`emote-`、`rc-`）
- **說明**：支援本地／一般／交易／中文／印尼／日文／隊伍／密語／公告分頁、裝備物品連結（`chat-item`）、表情與快捷短語面板（`#emote-panel`）、視窗尺寸縮放（`chatSize`）與行動端未讀徽章；另有出征途中的精簡聊天室（`#run-chat`、`rc-*`）。單機版可移除多人聊天，若保留單人自嗨表情僅留 `#emote-panel`。
- **證據**：
  - DOM ID：`#lobby-chat`、`#chat-tabs`、`#chat-log`、`#chat-form`、`#chat-channel`、`#chat-input`、`#chat-emote`、`#chat-smaller`、`#chat-bigger`、`#chat-toggle`、`#chat-unread`、`#emote-panel`、`#run-chat`
  - CSS class：`chat-bubble`、`chat-ch`、`chat-item`、`chat-line`、`chat-link-note`、`chat-name`、`chat-size`、`chat-tab`、`chat-tag`、`emote-cell`、`emote-icon`、`emote-loop`、`emote-phrases`、`rc-form`、`rc-log`
- **相依的其他功能**：WebSocket 聊天服務、設定檔（`profanityFilter`、`chatLocal`/`chatGeneral`/`chatTrade`/`chatCn`/`chatInd`/`chatJp`）、`chatSize`、`ro-survivors:cnInvite`/`indInvite`/`jpInvite`
- **建議 FSD 層級**：`widgets/plaza-chat`（單機版標記移除）

#### 26. 好友、組隊、玩家檢視、玩家交易與信箱（`fr-`、`pf-`、`rp-`、`ins-`、`tr-`、`mb-`）
- **說明**：完整的線上社群互動模組群：
  - **好友（`#friends`、`fr-*`）**：線上點、所在地、好感度進度條（`fr-aff*`）、快速邀組。
  - **組隊（`#party-frame`、`pf-*`、`#party-wait`、`#run-party`、`rp-*`）**：隊伍成員列、裝分、準備勾選、跨分流集結、局內隊友血條。
  - **檢視他人（`#inspect`、`ins-*`）**：查看其他玩家裝備、素質、戰績與天賦樹三分頁。
  - **玩家交易（`#trade`、`tr-*`）**：雙邊裝備欄、卡普拉點數輸入、參考估價、鎖定／最終確認、獨立交易聊天室。
  - **信箱（`#mailbox`、`mb-*`）**：系統／營運郵件清單、閱讀與附件一鍵領取。
  - 單機開源版中，上述五大模組皆高度依賴後端伺服器，建議移除（信箱僅於需要本地系統補償／成就發獎時保留精簡版）。
- **證據**：
  - DOM ID：`#friends`、`#fr-body`、`#fr-form`、`#party-frame`、`#party-wait`、`#run-party`、`#inspect`、`#ins-equip`、`#ins-prim`、`#ins-trees`、`#trade`、`#tr-mine-items`、`#tr-kafra`、`#tr-inv`、`#tr-form`、`#mailbox`、`#mb-list`、`#mb-read`、`#mb-claim`
  - CSS class：`friends-window`、`fr-*`（14）、`pf-*`（12）、`rp-*`（4）、`party-short`、`run-mate`、`inspect-window`、`ins-*`（8）、`trade-window`、`tr-*`（14）、`kafra-trade`、`mb-*`（15）
  - 動畫：`party-wait-pulse`
- **相依的其他功能**：線上帳號與 WebSocket 伺服器
- **建議 FSD 層級**：`widgets/social-*` / `features/multiplayer-*`（單機版標記移除）

#### 27. 系統設定視窗（`opt-`）
- **說明**：多分頁設定面板，控制音量（主音量／BGM／SFX／環境音／UI／靜音／失焦靜音）、語系（ES/EN/zh-TW/pt-BR/ja）、介面縮放、傷害數字與直線顯示、畫面震動、自動暫停、特效透明度與品質、解析度、FPS 上限、天氣特效、髒話過濾、聊天頻道開關、手把支援、鍵位一覽、PWA 安裝按鈕與版本號顯示。
- **證據**：
  - DOM ID：`#options`、`#opt-tabs`、`#opt-body`、`#opt-defaults`、`#opt-install`、`#opt-close`、`#opt-version`
  - CSS class（10 個）：`options-window`、`opt-check`、`opt-keys`、`opt-keys-title`、`opt-note`、`opt-range`、`opt-row`、`opt-section-title`、`opt-seg`、`opt-switch`、`opt-version`
- **相依的其他功能**：`ro-survivors:settings`、PWA 安裝事件（`ro-install`）、`ro-lang` 事件
- **建議 FSD 層級**：`widgets/options-modal`、`features/settings`

#### 28. 反作弊封鎖動畫彩蛋（`bh-` / `banhammer`）
- **說明**：當帳號遭到封鎖時顯示的 MVP 鐵鎚敲擊動畫（「You've been visited by the MVP gang」與 `BONK!` 特效）。單機版可移除。
- **證據**：
  - CSS class（8 個）：`banhammer`、`bh-bonk`、`bh-bottom`、`bh-card`、`bh-hurt`、`bh-idle`、`bh-mallet`、`bh-scene`、`bh-top`
  - 動畫：`bh-bonk`、`bh-card`、`bh-hurt`、`bh-idle`、`bh-squash`、`bh-swing`
- **相依的其他功能**：線上反作弊與帳號停權狀態
- **建議 FSD 層級**：`features/anti-cheat`（單機版標記移除）

---

## 二、資源載入機制與素材分類（`assets/` 與 `sw.js`）

### 2.1 資源總索引與快取載入機制

#### 29. `assets/manifest.json` 資產清單與版本載入器
- **說明**：`assets/manifest.json`（581 KB）為全遊戲核心素材索引，採 `fetch('assets/manifest.json?v=<commit>')` 載入，對應 12 個頂層區段：`sprites`、`icons`、`sounds`、`bgm`、`maps`、`characters`、`items`、`cards`、`equipment`、`carts`、`str`、`fxTextures`。另有 `assets/stages/*.jpg` 與 `assets/runitems/*.png` 以規則路徑直接拼組載入，未收錄於 `manifest.json`。
- **證據**：
  - `assets/manifest.json` 頂層鍵值：`['sprites', 'icons', 'sounds', 'bgm', 'maps', 'characters', 'items', 'cards', 'equipment', 'carts', 'str', 'fxTextures']`
  - `build/soul_linker-JI7_ZzFw.js`：`fetch(\`${Ys}manifest.json${a}\`)`
  - `build/talents-C3qgea03.js`：`fetch(\`assets/manifest.json?v=${ps.commit}\`)`
  - `build/main-B5fPZH1M.js`：`assets/stages/${id}.jpg`、`assets/runitems/${id}.png`
- **相依的其他功能**：Service Worker 快取策略、2D/3D 渲染器、音效播放器
- **建議 FSD 層級**：`shared/assets`、`shared/api/manifest`

#### 30. Service Worker 離線快取與背景預熱（`sw.js`）
- **說明**：由 Vite PWA 外掛產生的 Service Worker，維護 3 個 Cache Storage 空間：
  - `ro-shell-<hash>`：預快取 HTML、JS/CSS bundle、App 圖示與 `save-transfer.js`，並以 `postMessage({ t: 'sw-progress', p })` 回報更新進度。
  - `ro-assets-<hash>`：`assets/manifest.json` 採 **Network-First**；其餘 `assets/*` 採 **Cache-First**（帶 `?v=` 破 CDN 快取）；支援大廳背景低優先權預載關卡地圖檔案（`warm` / `warm-stop` 訊息，避免 iOS Safari 記憶體爆掉）。
  - `ro-fonts`：Google Fonts 採 **Stale-While-Revalidate**。
  - BGM 因 `<audio>` 使用 HTTP `Range` 請求，直接走網路不攔截。
- **證據**：`sw.js`（`SHELL`、`ASSETS`、`FONTS`、`PRECACHE`、`warm`、`warm-stop`、`skip-waiting`、`sw-progress`、`cacheFirst`、`networkFirst`、`staleWhileRevalidate`）
- **相依的其他功能**：`app-manifest.json`、標題畫面更新提示（`ro-update`）、`ro-survivors.sw-repair`
- **建議 FSD 層級**：`app/pwa`、`shared/lib/pwa`

---

### 2.2 `assets/` 各子資料夾素材分類清單

| 子資料夾 | 檔案數 | 大小 | 副檔名 | 內容與格式說明 | 建議 FSD 層級 |
| --- | ---: | ---: | --- | --- | --- |
| `assets/bgm/` | 13 | 23.87 MB | `.mp3` | 背景音樂：`title`、`prontera`、`field`、`boss`、`byalan`、`endless`、`geffen`、`glast`、`louyang`、`payon`、`payon_cave`、`sewer`、`sunken` | `shared/audio` |
| `assets/sounds/` | 366 | 11.87 MB | `.wav` | RO 客戶端技能音效、怪物移動／攻擊／受擊／死亡音效、UI 操作音（如 `poring_move.wav`、`ac_concentration.wav`） | `shared/audio` |
| `assets/maps/` | 2,030 | 137.94 MB | `.bin`(120)、`.json`(56)、`.png`(1,214)、`.jpg`(640) | **19 張 3D 場景地圖**（詳見下方說明），每張含地形高度／碰撞／光影／3D 模型與水面貼圖 | `entities/map`、`shared/engine/map-loader` |
| `assets/parts/` | 3,567 | 28.84 MB | `.json`(1,189)、`.png`(2,378) | 角色紙娃娃組件：身體（29 種職業／坐騎 × 男女，含 `.pal.png` 4 組基礎調色盤與染料表）、髮型（男女各多款 × 9 髮色）、`equip/` 頭飾（144 種）、武器（27 職業）、盾牌（29 職業）、刺客雙持（`dual` 3 種組合），以及 `cart/` 手推車 5 種（`cart0`~`cart4`） | `entities/character`、`shared/engine/sprite-composer` |
| `assets/sprites/` | 504 | 17.89 MB | `.json`(252)、`.png`(252) | 252 組精靈圖集（每組含 `image`、`frames`、`actions`）：含 **27 隻寵物**（`*_pet`）、**38 個 NPC**（`npc_*`，含國王、卡普拉、鐵匠、珠寶匠、圖書館員等）、**187 種怪物／MVP／寶箱**（`chest_wood`/`chest_silver` 等） | `entities/monster`、`entities/npc`、`entities/pet` |
| `assets/cards/` | 110 | 7.77 MB | `.png` | 110 張 RO 卡片立繪圖（如 `4001.png` Poring Card），對應 `manifest.json#cards` 中的名稱與屬性描述 | `entities/card` |
| `assets/str/` | 323 | 5.78 MB | `.json`(43)、`.png`(280) | **43 組 RO `.str` 轉換特效動畫**（每組目錄含 `str.json` 記錄 `fps`/`maxKey`/`layers` 及 `t0.png`~`tN.png` 貼圖），涵蓋隕石術、雷鳴、火牆、爆擊、聖十字、手推車終結技、毒液噴射等 | `shared/engine/vfx-str` |
| `assets/stages/` | 12 | 3.34 MB | `.jpg` | 12 張關卡封面橫幅圖：`prontera`、`payon`、`payon_cave`、`byalan`、`sunken`、`sewer`、`geffen`、`goblin_camp`、`goblin_throne`、`prt_castle`、`pyramid`、`louyang` | `entities/stage` |
| `assets/items/` | 782 | 1.84 MB | `.png` | 物品小圖示與大圖（`*_art.png`），對應 `manifest.json#items` 494 項物品定義（含消耗品、裝備、插槽數、說明文字） | `entities/item` |
| `assets/icons/` | 1,512 | 0.68 MB | `.png` | 1,512 張技能、天賦、職業徽章（`job_*`）與狀態圖示（依職業代碼前綴分組如 `ab_`、`wl_`、`rk_`、`bs_`、`nj_`、`gs_` 等） | `entities/skill`、`shared/assets` |
| `assets/fxtex/` | 52 | 0.58 MB | `.png` | 52 張 3D／粒子特效貼圖（魔法陣、火球序列幀 `tex_firebolt1~6`、火把 `tex_torch1~13`、飛鏢／苦無／風魔手裡劍、鎖定準星、減速／蛛網等） | `shared/engine/vfx` |
| `assets/runitems/` | 32 | 0.01 MB | `.png` | 32 張局內道具／塔內升級圖示，分三類前綴：`b_*`（10 種 Blessing/強化）、`e_*`（10 種 Endless/裝備類）、`p_*`（12 種 Passive/被動類） | `entities/run-item` |

#### 31. 3D 地圖資料結構與特殊無盡之塔多主題地圖（`assets/maps/`）
- **說明**：19 張地圖包含：`prontera`、`prontera_plaza`、`prontera_field`、`prt_fild08`、`prt_sewer`、`prt_throne`、`pay_fild08`、`payon_field`、`payon_cave`、`byalan_field`、`sunken`、`sunken_deck`、`geffen_field`、`gef_fild08`、`gef_fild09_sur`、`goblin_camp`、`goblin_pit`、`festival`、`endless`。
  每張地圖含：`map.json`（網格尺寸、光影圖比例、視距）、`cells.bin`、`heights.bin`、`altitude.bin`、`walls.bin`、`walk.bin`（可行走碰撞格）、`atlas.png`、`light.png`、`shadow.png`、`minimap.png`、`models.json` + `models.bin` + `models/`（Three.js 3D 物件與貼圖）、`ambient.json`（環境音效發射器）、`water/`（水面序列貼圖）。
  其中 `endless/` 內含多組可動態切換的主題地板與水面（`cells_prontera/payon/payon_cave/byalan/sewer/sunken.bin` 與對應 `water_*` 目錄），用於無盡之塔樓層主題切換。
- **證據**：`assets/maps/prontera_plaza/map.json`、`assets/maps/endless/` 目錄清單、`assets/manifest.json#maps`
- **相依的其他功能**：Three.js 場景渲染器、碰撞與尋路系統、小地圖、無盡之塔主題切換
- **建議 FSD 層級**：`entities/map`、`shared/engine/three-map`

#### 32. 根目錄品牌與啟動圖示素材（`app-icons/`、`splash/`、`favicon.ico`）
- **說明**：提供瀏覽器頁籤圖示、PWA 安裝圖示（192/512/maskable/Apple Touch 180）、標題畫面背景與遮罩（`splash/geffen.jpg`、`splash/geffen-mask.svg`）以及社群分享縮圖（`splash/og.jpg`）。
- **證據**：`app-icons/*`、`splash/*`、`app-manifest.json`
- **相依的其他功能**：`app-manifest.json`、標題畫面（`#splash`）
- **建議 FSD 層級**：`shared/assets`、`app/public`

---

## 三、存檔資料結構與 `localStorage` / `sessionStorage` 全鍵值盤點

### 3.1 存檔命名空間與隔離機制

#### 33. 多層級存檔抽象層與帳號隔離（`h1`、`p1`、`bP`）
- **說明**：核心進度（由正則 `bP` 匹配）透過 `soul_linker-JI7_ZzFw.js` 中的儲存包裝器 `h1` 讀寫：
  - **訪客／本機模式**：直接讀寫 `localStorage` 的 `ro-survivors.<key>`。
  - **登入帳號模式**：前綴改為 `ro-survivors.acct.<accountId>.<key>`，實際資料儲存在記憶體 `Map`（`rl`），並透過 AES-GCM（金鑰由 `SHA-256("ro-survivors-vault:" + accountId)` 衍生）加密快取到 `ro-survivors-sync.<accountId>` 與同步至後端伺服器。
  - **開發測試模式**：支援 `ro-survivors.dev.*` 前綴隔離，並在清理時統一清除。
  - 單機開源版重構時，可直接保留乾淨的 `ro-survivors.<key>` 本地儲存層（或改用 IndexedDB + JSON 匯出匯入），移除 `acct.*` 加密同步與線上 session 機制。
- **證據**：
  - `soul_linker-JI7_ZzFw.js`：`Zp="ro-survivors."`、`EO="ro-survivors.dev."`、`bP=/^(characters\.v1|account\.v1|achievements\.v1|pets\.v1|cosmetics\.v1|run\.v1\.[\w-]{1,40}|stages-seen\.v1\.[\w-]{1,40})$/`、`qX=t=>\`${Zp}acct.${t}.\``、事件 `ro-save-replaced`
  - `main-B5fPZH1M.js`：`ro-survivors-vault:${a}`、`ro-survivors-sync.${a}`
- **相依的其他功能**：所有核心遊戲進度模組、存檔匯出匯入（`save-transfer.js`）
- **建議 FSD 層級**：`shared/storage`、`entities/save-game`

#### 34. 本機存檔匯出與匯入（`save-transfer.js`）
- **說明**：獨立 ES 模組 `save-transfer.js`（16 KB），提供不依賴伺服器的 JSON 存檔備份與還原（格式 `{ format: "ro-survivors-save", version: 1, exportedAt, data }`，上限 16 MB）。匯入前會進行嚴格 Schema 驗證（防止 prototype pollution、檢查角色／裝備／進行中關卡欄位合法性），並自動先下載一份目前瀏覽器存檔備份（`ro-survivors-backup-*.json`），失敗時具交易式回滾（`replaceProgress`），完成後派發更新並監聽 `ro-lang` / `ro-local-save-imported`。此模組對單機開源版極具價值，可直接重構為 Angular Feature。
- **證據**：`save-transfer.js`（`installSaveTransfer`、`readSave`、`makeSave`、`replaceProgress`、`validCharacter`、`validAccount`、`validGear`、`validRun`）、事件 `ro-local-save-imported`
- **相依的其他功能**：角色選擇畫面（`#save-transfer-actions`）、通用對話框（`#npc-dialog`）、所有進度類 `localStorage` key
- **建議 FSD 層級**：`features/save-transfer`

---

### 3.2 `localStorage` 與 `sessionStorage` 完整 Key 清單與結構

#### A. 核心遊戲進度（納入存檔匯出／同步，受 `bP` 控管）

| Key | 儲存位置 | 資料結構與欄位說明 | 建議 FSD 層級 | 單機保留 |
| --- | --- | --- | --- | --- |
| `ro-survivors.characters.v1` | localStorage / Vault | 角色陣列（最多 15 隻）。每筆含：`id`、`name`（2~16 字）、`job`、`slot`、`level`、`exp`、`jobLevel`、`jobExp`、`levelRules`（版本遷移標記 1~4）、`look: { gender: 'm'\|'f', hair, hairColor, cloth }`、`stats`（六維配點）、`talents`（`{ [talentId]: rank }`）、`equipped`（部位對應裝備 `uid`）、`stagesCleared: string[]`、`record: { bestTime, bestLevel, bestKills, totalKills, runs, wins }`（舊版曾內嵌 `inventory`/`cards` 並自動遷移至 `account.v1`）。 | `entities/character` | 保留 |
| `ro-survivors.account.v1` | localStorage / Vault | 帳號共享倉庫與資產：`inventory: Gear[]`（每件含 `uid`、`itemId`、`refine`、`cards: (number\|null)[]`、`affixes?`、`jewels?`、`owner?`）、`cards: Record<cardId, count>`、`materials: Record<id, count>`（礦石／轉蛋球等）、`jewels?: Record<id, count>`、`kafra: number`、`dust?: number`、`unlocks: string[]`、`prizeEnd?`。 | `entities/account-stash` | 保留 |
| `ro-survivors.pets.v1` | localStorage / Vault | 寵物收藏：`{ pets: Record<petId, { intimacy, acc?, ... }> }`，管理已孵化寵物、親密度等級倍率與專屬飾品裝備狀態。 | `entities/pet` | 保留 |
| `ro-survivors.achievements.v1` | localStorage / Vault | 編年史與成就進度：`{ kills: Record<mobId, count>, totalKills, runs, wins, stages: string[], promotions: string[], jobs: string[], maxLevel, maxJobLevel, perks: Record<perkId, rank>, perksOff: string[], seen: string[], dyes: number[] }`。 | `entities/achievement` | 保留 |
| `ro-survivors.cosmetics.v1` | localStorage / Vault | 外觀收藏與穿戴：`{ owned: number[], worn: Record<slot, itemId> }`（依頭飾部位套用覆蓋外觀）。 | `entities/cosmetics` | 保留 |
| `ro-survivors.run.v1.<charId>` | localStorage / Vault | 指定角色的中斷關卡暫存（`v: 1`）：`stage`、`time`、`level`、`kills`、`bossKills`、`player: { x, y }`、`charExp: { base, job }`、`slots`、`weapons: [{ id, history, ... }]`、`passives`、`passiveRank`、`runItems: [[id, { vals }]]`、`runLoot`、`runCards`、`runEggs?`、`runJewels?`、`runBalls?`、`bosses`、`pickups`、`mvpsKilled?`、`killsBy`、`dmgLog`、`dmgSince`、`dmgMax`。 | `entities/run-session` | 保留 |
| `ro-survivors.stages-seen.v1.<charId>` | localStorage / Vault | `string[]`，記錄該角色已檢視過的關卡 ID，用於消除關卡列表的 `NEW` 提示標籤。 | `entities/stage` | 保留 |

#### B. 使用者偏好與介面狀態（僅存本機）

| Key | 儲存位置 | 資料結構與用途 | 建議 FSD 層級 | 單機保留 |
| --- | --- | --- | --- | --- |
| `ro-survivors:settings` | localStorage | 全域設定物件（`Vv`）：`master`, `music`, `sfx`, `ambient`, `ui`, `muted`, `muteHidden`, `lang` (`es`/`en`/`zh-TW`/`pt-BR`/`ja`), `uiScale`, `damageNumbers`, `straightNumbers`, `screenShake`, `autoPause`, `fxOpacity`, `fxQuality`, `resolution`, `fpsCap`, `fpsLimit`, `weatherFx`, `profanityFilter`, `chatLocal`, `chatGeneral`, `chatTrade`, `chatCn`, `chatInd`, `chatJp`, `gamepad`。同時被 `credits.html`、`legal.html`、`talents.html` 讀取語系。 | `features/settings` | 保留（移除聊天相關旗標） |
| `ro-survivors.difficulty.v1` | localStorage | 關卡自訂難度滑桿：`{ count, damage, hp, speed, events, pick?, bank?: 0\|1, easy?: 0\|1, pace? }`。 | `features/difficulty-config` | 保留 |
| `ro-survivors.profile.v1` | localStorage | 個人檔案列頭像設定：`{ portrait: "poring" \| "drops" \| "poporing" }`。 | `widgets/profile-bar` | 保留 |
| `ro-survivors.dps-open` | localStorage | `"1"` / `"0"`，記憶局內 DPS 統計面板展開狀態。 | `widgets/dps-meter` | 保留 |
| `ro-survivors.dps-mode` | localStorage | `"players"` / `"skills"`，記憶 DPS 面板統計模式。 | `widgets/dps-meter` | 保留 |
| `ro-survivors:tower-speed` | localStorage | `1` / `2` / `4`，記憶無盡之塔倍速倍率。 | `widgets/endless-hud` | 保留 |
| `ro-survivors.news-seen` | localStorage | 雜湊字串，記錄已讀的更新日誌版本以控制紅點顯示。 | `widgets/news-modal` | 保留 |
| `ro-survivors.perf` | localStorage | `"1"`，效能監控覆蓋開關（可由網址參數 `?perf=1` / `?perf=0` 切換）。 | `shared/debug` | 保留（開發工具） |
| `chatSize` | localStorage | 數字索引（無 `ro-` 前綴），記憶廣場聊天視窗的預設寬高尺寸檔位。 | `widgets/plaza-chat` | 移除 |
| `ro-splash-tab` | localStorage | 記憶標題畫面最後選擇的頁籤（登入／註冊／訪客）。 | `pages/title` | 移除 |
| `ro-survivors.lobby` | localStorage | 數字，記憶上次選擇的廣場大廳編號。 | `pages/plaza` | 移除 |
| `ro-survivors:cnInvite` / `ro-survivors:indInvite` / `ro-survivors:jpInvite` | localStorage | `"1"`，依時區與瀏覽器語系首次彈出區域聊天頻道邀請的已顯示標記。 | `widgets/plaza-chat` | 移除 |

#### C. 線上帳號、同步、診斷與維護用 Key

| Key | 儲存位置 | 用途說明 | 建議 FSD 層級 | 單機保留 |
| --- | --- | --- | --- | --- |
| `ro-survivors-session` | localStorage | 正式帳號登入 Token 與 Session 資訊。 | `features/auth` | 移除 |
| `ro-survivors-guest-session` | localStorage | 訪客帳號由伺服器核發的 Session Token。 | `features/auth` | 移除 |
| `ro-survivors-guest` | localStorage | 32 位十六進位訪客識別碼（Crypto 隨機生成）。 | `features/auth` | 移除 |
| `ro-survivors-sync.<accountId>` | localStorage | 以 `ro-survivors-vault:<accountId>` AES-GCM 加密後的帳號進度本機快取與修訂版號（`rev`）。 | `shared/storage` | 移除 |
| `ro-survivors.acct.<accountId>.*` | 邏輯前綴 | 線上帳號模式存取核心存檔時的命名空間前綴。 | `shared/storage` | 移除 |
| `ro-survivors.dev.*` | localStorage | 開發模式獨立存檔前綴（可一鍵清除）。 | `shared/storage` | 可保留為 Dev 工具 |
| `ro-survivors-maint-key` | localStorage | 維護模式繞過金鑰（由網址 `?acceso=<key>` 寫入，對應 `status.json` 維護狀態）。 | `app/maintenance` | 移除 |
| `ro-survivors.blackbox` / `ro-survivors.blackbox.<tabId>` | localStorage + BroadcastChannel | 遊戲執行期間的黑盒子效能與狀態心跳（FPS、記憶體、GPU、WebGL 貼圖數、關卡、職業），跨分頁存活檢測用於辨識非正常閃退。 | `shared/telemetry` | 移除或改為本地除錯 |
| `ro-survivors.incidents` | localStorage | 記錄近期的異常關閉／WebGL Context Lost 事件，供回報伺服器或顯示除錯紀錄。 | `shared/telemetry` | 移除或改為本地除錯 |
| `ro-survivors.plazareload` / `ro-survivors.plazareload.to` | localStorage | 廣場重整回復狀態與目標時間戳（2 分鐘有效期）。 | `pages/plaza` | 移除 |
| `ro-survivors.visited` | localStorage | `"1"`，判斷是否為首次造訪以統計引薦來源（`?ref=`）。 | `shared/analytics` | 移除 |
| `ro-survivors.visit` | sessionStorage | `"1"`，單次瀏覽工作階段避免重複計算造訪。 | `shared/analytics` | 移除 |
| `ro-survivors.lobby-key` | sessionStorage | 18 字元隨機大廳連線金鑰。 | `pages/plaza` | 移除 |
| `ro-survivors.party-run` | sessionStorage | 多人隊伍遠征重連暫存（`{ char, trip, seen }`，60 秒有效）。 | `features/party` | 移除 |
| `ro-survivors.sw-repair` | sessionStorage | Service Worker 自動修復冷卻時間戳（60 秒節流）。 | `app/pwa` | 可保留 |
| `ro-survivors.gl-reload` | sessionStorage | WebGL Context 遺失自動重整冷卻時間戳（30 秒防迴圈）。 | `shared/engine` | 保留 |

> **註（反作弊探測用唯讀 Key）**：`main-B5fPZH1M.js` 亦會掃描本機是否殘留已知外掛腳本的 `localStorage` 鍵值（`ro_survivors_bot_cfg_v10`、`ro_copilot_license_key`、`ro_copilot_device_id`、`ro_copilot_v2_config`、`ro_copilot_login_user`、`ro-zones`、`ro-bot-tick`、前綴 `robot.` 等）與 DOM ID（`ro-helper-*`、`ro-h-*`、`ro-items-*`、`ro-modal-*`、`ro-diff-*`、`ro-forest-camp`、`ro-loot-journal`、`ro-rogue-loot`）。此類字串屬線上反作弊邏輯，非遊戲存檔，單機開源版可直接移除。

#### D. 自訂 Window 事件（Custom Events）
- `ro-lang`：語系變更廣播（通知遊戲內 UI、`save-transfer.js` 與靜態邏輯重新渲染文字）。
- `ro-pause`：暫停狀態切換廣播（觸控暫停鈕與主迴圈同步）。
- `ro-save-replaced`：存檔整體替換事件（雲端同步或本機匯入後通知角色面板重載）。
- `ro-local-save-imported`：本機 JSON 存檔匯入完成通知（觸發角色選單刷新）。
- `ro-account`：帳號登入／登出狀態變更。
- `ro-update`：Service Worker 新版下載進度／可更新通知。
- `ro-install`：PWA 安裝提示可用狀態更新。

---

## 四、靜態頁面與應用程式中繼設定檔

#### 35. 製作名單靜態頁（`credits.html`）
- **說明**：獨立輕量 HTML 頁面（12 KB，無需主 JS bundle），沿用遊戲淺藍視覺變數與 Nunito 字型，內建三語系（`es`、`en`、`zh-TW`）切換與錨點跨語系跳轉（依序讀取 `?lang=` → `localStorage['ro-survivors:settings'].lang` → `navigator.language`）。列出 AI 協作製作聲明、Ragnarok Online 版權歸屬（Gravity / Lee Myoung-Jin / SoundTeMP）、靈感來源、rAthena / roBrowser / 染料社群致謝與技術棧（PixiJS、Three.js、Vite、TypeScript、Node.js）。
- **證據**：`credits.html`（`[data-lang="es"|"en"|"zh-TW"]`、`ro-survivors:settings` 語系連動腳本、`#ia`/`#ragnarok`/`#inspiracion`/`#comunidad`/`#tecnologia`/`#gracias`）
- **相依的其他功能**：`ro-survivors:settings`（選擇性讀取）、`app-icons/favicon-ro-64.png`
- **建議 FSD 層級**：`pages/credits`（Angular 路由靜態頁，重構後應更新技術棧與開源授權資訊）

#### 36. 法律聲明、使用規範與隱私政策靜態頁（`legal.html`）
- **說明**：獨立三語系文件頁（60 KB，含 ES / EN / zh-TW，支援 `#hash` 對應節點自動轉址與語系自動偵測），並被主遊戲 `#legal-popup` 以 `fetch('legal.html')` 解析 `<article data-lang="...">` 內嵌呈現。涵蓋訪客與帳號差異、交易與綁定規則、反作弊與 RMT 條款、瀏覽器與伺服器儲存項目、普隆德拉廣場聊天留存規範、外部服務（OVHcloud / Cloudflare / Google Fonts）、GDPR 資料權利與版權撤下聯絡方式。單機開源版重構時需改寫為開源專案授權（如 MIT/GPL）與純本機無伺服器隱私聲明。
- **證據**：`legal.html`（11 組跨語系對應錨點：`resumen`/`summary`、`cuentas`/`accounts`、`comercio`/`trading`、`normas`/`rules`、`datos`/`data`、`plaza`/`square`、`terceros`/`third-parties`、`derechos`/`rights`、`proyecto`/`project`、`propiedad`/`ownership`、`retirada`/`takedown`）；`main-B5fPZH1M.js` 中的 `legal.html` 載入器
- **相依的其他功能**：`ro-survivors:settings`、遊戲內 `#legal-popup`
- **建議 FSD 層級**：`pages/legal`（或合併為開源版 `pages/about`）

#### 37. 獨立全職業天賦樹模擬器頁面（`talents.html` + `build/talents-C3qgea03.js`）
- **說明**：獨立路由的互動式天賦模擬器頁面（不載入戰鬥與 3D 引擎，僅載入 9.3 KB 入口腳本與共用資料模組 `soul_linker-JI7_ZzFw.js` + `assets/manifest.json`）。功能包含：
  - 一轉與二轉職業樹狀群組切換（支援 URL `#<jobId>` 或 `?job=<jobId>` 深層連結與 `hashchange` 監聽）。
  - 顯示職業描述、規則說明（一轉 50 點自由分配；二轉保留一轉樹並三選一專精分支投入 50 點）、分支習得技能圖示列。
  - 完整 SVG 前置連線箭頭與階層門檻線（每 N 點開啟下一列）、武器／盾牌限制徽章（⚔／🛡）、互斥路徑標示（`path` 關閉狀態）。
  - 互動式配點計算機（左鍵／「加點」模式增加、右鍵／Shift 點擊／「減點」模式退點、一鍵重置）與浮動詳情卡片（`#tip`，含 1 級與滿級效果、前置條件與武器需求）。
  - 三語系即時切換（直接寫入全域設定 `ro-survivors:settings`）。
  - 主遊戲 Wiki 內亦透過 `<a href="talents.html" target="_blank">` 外連至此頁。
- **證據**：`talents.html`（`#jobs`、`#job`、`#tip`、`.trees`、`.board`、`.talent`、`.calc`、`.legend`）；`build/talents-C3qgea03.js`（從 `soul_linker-JI7_ZzFw.js` 匯入職業／天賦／技能資料與多語系函式，讀取 `assets/manifest.json` 圖示）
- **相依的其他功能**：職業與天賦樹核心規則模組（`entities/talent`）、`assets/manifest.json`、`ro-survivors:settings`
- **建議 FSD 層級**：`pages/talent-calculator`（直接復用 `features/talent-tree` 與 `entities/talent`）

#### 38. PWA Web App Manifest（`app-manifest.json`）
- **說明**：定義漸進式網頁應用程式（PWA）安裝資訊，使遊戲可安裝為獨立視窗 App（`display: "standalone"`、`orientation: "any"`、主題色 `#8fa8de`、分類 `games`、三種尺寸圖示含 `maskable`）。
- **證據**：`app-manifest.json`（`name: "RO Survivors"`、`start_url: "./"`、`app-icons/app-ro-192.png`、`app-ro-512.png`、`app-ro-maskable-512.png`）
- **相依的其他功能**：`sw.js`、選項中的 `#opt-install` 安裝按鈕
- **建議 FSD 層級**：`app/pwa`（Angular `@angular/pwa` 設定）

#### 39. 服務狀態與維護公告端點（`status.json`）
- **說明**：極簡靜態 JSON 檔（目前內容為 `{"state":"ok"}`），由主程式 `main-B5fPZH1M.js` 的 `$m()` 以 `fetch("status.json", { cache: "no-store" })` 定期輪詢及於頁面回到前景（`visibilitychange`）時重新拉取。支援 `ok`、`info`（帶 `message`）、`warn`（帶預告時間 `at`）與 `maintenance`（維護模式封鎖入口，除非具有 `ro-survivors-maint-key`）四種狀態。單機開源版可直接移除。
- **證據**：`status.json`（`{"state":"ok"}`）；`main-B5fPZH1M.js`（`$m()`、`Db=()=>$a.state==="maintenance"&&!Kw`、`#maint-banner`、`.sp-maint*`）
- **相依的其他功能**：標題畫面維護遮罩（`sp-maint`）、大廳維護橫幅（`#maint-banner`）、`ro-survivors-maint-key`
- **建議 FSD 層級**：`shared/api/status`（單機版標記移除）

---

## 五、Angular + FSD 單機開源版重構總結對照

| FSD 層級 | 建議歸屬模組（保留於單機版） | 建議移除／大幅簡化（原線上依賴） |
| --- | --- | --- |
| `app` | 路由設定、PWA（`app-manifest.json` + Service Worker）、全域主題樣式 | 維護模式守衛（`status.json`） |
| `pages` | `title`（標題頁）、`character-select`（選角）、`plaza`（單人城鎮大廳）、`battle`（戰鬥頁）、`talent-calculator`（`talents.html`）、`credits`、`legal`（改為開源聲明） | 廣場多分流大廳切換 |
| `widgets` | `battle-hud`、`dps-meter`、`run-stats-panel`、`levelup-picker`、`pause-menu`、`run-summary`、`drop-reveal`、`story-banner`、`character-panel`、`stage-selector`、`endless-tower`、`endless-hud`、`shop-modal`、`blacksmith-modal`、`jeweler-modal`、`petkeeper-modal`、`stylist-modal`、`chronicle-modal`、`festival-modal`、`in-game-wiki`、`options-modal`、`profile-bar`、`news-modal`、`touch-controls` | `plaza-chat`、`friends-modal`、`party-frame`、`inspect-modal`、`trade-modal`、`mailbox-modal`（可選擇性保留本地版） |
| `features` | `save-transfer`（JSON 匯出匯入）、`character-create`、`equip-gear`、`allocate-stats`、`talent-tree`、`socket-card`、`cosmetics`、`loadout-presets`、`difficulty-config`、`pick-upgrade`、`tower-upgrades`、`trade-npc-shop`、`refine-gear`、`jewel-crafting`、`manage-pets`、`customize-look`、`achievement-perks`、`gacha-draw`、`formula-calculator`、`settings` | `auth`、`account-recovery`、`anti-cheat`（含 `banhammer`）、`group-loot`、`replay-viewer`（伺服器驗證重播） |
| `entities` | `character`、`account-stash`、`item`、`card`、`jewel`、`pet`、`cosmetics`、`achievement`、`stage`、`map`、`monster`、`npc`、`skill`、`talent`、`run-item`、`run-session`、`save-game` | 線上玩家同步實體 |
| `shared` | `ui`（RO 視窗／按鈕／對話框／Toast／Tooltip）、`styles`（CSS Tokens）、`assets`（manifest 載入器）、`audio`（BGM/SFX）、`storage`（本機 localStorage/IndexedDB 封裝）、`engine`（Three.js 地圖／PixiJS 紙娃娃／STR 特效）、`i18n`（5 語系與 `ro-lang`） | 雲端加密同步（`ro-survivors-vault`）、黑盒子遙測與閃退上報（`blackbox`/`incidents`）、訪客統計（`visit`/`visited`） |

DONE
