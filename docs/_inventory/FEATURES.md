# RO Survivors 功能清單（單機版重構用）

[使用者需求總表](USER-REQUESTS.md)

本清單合併三份盤點結果。原始盤點放在 `docs/_inventory/raw/`：

- `t26-ui.md`：介面流程與外圍系統（Codex）
- `t27-gameplay.md`：戰鬥與遊戲玩法（Pi）
- `t28-assets-ui.md`：UI 元件、素材、存檔結構（Antigravity）

來源是 `ro-survivors-frontend-2026-12-02/` 的打包產出（Build `7e733d390`，2026-12-01）。證據都是字串與識別名稱，沒有執行過遊戲。

## 技術基礎

- 2D 渲染使用 PixiJS v8（WebGL、WebGPU、Canvas）。
- 3D 地圖使用 Three.js。
- 原作以 Vite 加 TypeScript 建置。
- 原作支援五種語系：`es`、`en`、`zh-TW`、`pt-BR`、`ja`。

## 合併時的更正

- `t27` 說標準模式沒有難度選項。`t26` 和 `t28` 找到難度滑桿（`ro-survivors.difficulty.v1`）。本清單以後兩者為準。
- `t27` 只寫了 PixiJS。地圖實際上使用 Three.js（見 `t28` 第 31 項與 `credits.html`）。

## 欄位說明

- **slug**：對應 `docs/<slug>/PLAN.md` 的目錄名稱。
- **FSD**：建議的主要層級。
- **單機**：「保留」、「簡化」或「移除」。

## A. 平台與共用基礎

| # | slug | 功能 | FSD | 單機 | 證據來源 |
|---|---|---|---|---|---|
| A1 | `engine` | 遊戲迴圈、PixiJS 與 Three.js 渲染、WebGL context 遺失復原 | `shared/engine` | 保留 | t27 §1、t28 #31、`ro-survivors.gl-reload` |
| A2 | `assets` | `assets/manifest.json` 載入、紙娃娃合成、STR 特效、VFX 貼圖 | `shared/assets` | 保留 | t28 #29、§2.2、t27 §12 |
| A3 | `input` | 鍵盤滑鼠、觸控搖桿、遊戲手把、操作提示 | `shared/input` 加 `widgets/touch-controls` | 保留 | t27 §2、t28 #3 |
| A4 | `audio` | BGM、音效、五組音量、背景靜音 | `shared/audio` | 保留 | t27 §13 |
| A5 | `i18n` | 五種語系、`ro-lang` 事件 | `shared/i18n` | 保留 | t26 #13 |
| A6 | `storage` | 存檔命名空間、進度 key 白名單（`bP`）、`ro-save-replaced` | `shared/storage` 加 `entities/save-game` | 簡化（移除帳號加密同步） | t28 #33、§3.2 |
| A7 | `ui-kit` | RO 視窗、按鈕、頁籤、對話框、Toast、Tooltip、載入遮罩、design token | `shared/ui` | 保留 | t28 #1、#2 |
| A8 | `pwa` | app manifest、Service Worker 快取、更新、安裝、地圖預載 | `app/pwa` | 保留 | t26 #14、#15、t28 #30、#38 |

## B. 遊戲外流程（標題、角色、城鎮）

| # | slug | 功能 | FSD | 單機 | 證據來源 |
|---|---|---|---|---|---|
| B1 | `title-screen` | 標題、波利遊行、開始按鈕、入口工具列、玩法展示 | `pages/title` | 簡化（移除登入、註冊、維護）。寬度至少 821px 且高度大於寬度時，採置中的單欄。 | t26 #1、#16、t28 #4、2026-12-25 |
| B2 | `character-select` | 15 個角色欄位、更名、移動、排序、刪除、個人資料列、頭像 | `pages/character-select` 加 `widgets/profile-bar` | 保留 | t26 #7、#9、t28 #6 |
| B3 | `character-create` | 姓名、性別、職業、髮型、染色、初始素質、預覽 | `features/character-create` | 保留 | t26 #8、t28 #7 |
| B4 | `save-transfer` | JSON 匯出、匯入、驗證、備份、回滾 | `features/save-transfer` | 保留 | t26 #10、#11、t28 #34 |
| B5 | `settings` | 音效、畫面、遊戲、語系、操作分頁 | `widgets/options` 加 `features/settings` | 簡化（移除聊天選項） | t26 #12、t28 #27 |
| B6 | `news-legal-credits` | 更新日誌、已讀紅點、法律聲明、製作名單 | `widgets` 加 `pages` | 簡化（改寫為開源聲明） | t26 #16、t28 #8、#35、#36 |
| B7 | `plaza` | 普隆德拉廣場場景、NPC 互動入口、城鎮服務捷徑、大廳操作列 | `pages/plaza` | 簡化（移除分流與他人選單） | t26 #17、t28 #24 |

## C. 角色養成

| # | slug | 功能 | FSD | 單機 | 證據來源 |
|---|---|---|---|---|---|
| C1 | `jobs` | 9 個一轉、18 個二轉、轉職流程 | `entities/job` 加 `features/job-change` | 保留 | t27 §3 |
| C2 | `skills` | 職業技能資料、冷卻、範圍、投射物、成長曲線 | `entities/skill` | 保留 | t27 §4.1 |
| C3 | `character-panel` | 角色綜合面板的八個分頁、寵物與事蹟服務捷徑、職業配點與天賦配置 | `widgets/character-panel` | 保留 | t28 #9 |
| C4 | `equipment` | 10 個裝備欄位、稀有度、武器類型、裝備比較、裝備分數 | `entities/item` 加 `features/equip-gear` | 保留 | t27 §8.1、§8.2、t28 #9 |
| C5 | `inventory` | 共享倉庫、篩選、排序 | `entities/account-stash` | 保留 | t28 #9、`account.v1` |
| C6 | `cards` | 卡片收藏、插卡、拔卡 | `entities/card` 加 `features/socket-card` | 保留 | t27 §8.3、t28 #9 |
| C7 | `stats` | 六維素質配點、衍生屬性、雷達圖、重置 | `features/allocate-stats` | 保留 | t28 #9 |
| C8 | `talents` | 每職 3 分支天賦樹、二轉專精、重置 | `entities/talent` 加 `features/talent-tree` | 保留 | t27 §9.1、t28 #9 |
| C9 | `talent-calculator` | 獨立天賦試算、職業網址與返回百科（`/talents`） | `pages/talent-calculator` | 保留 | t27 §9.2、t28 #37 |
| C10 | `loadout-presets` | 裝備與寵物配置方案 | `features/loadout-presets` | 保留 | t28 #10 |

## D. 城鎮 NPC 功能

| # | slug | 功能 | FSD | 單機 | 證據來源 |
|---|---|---|---|---|---|
| D1 | `npc-shop` | 篩選並批次出售裝備與卡片換卡普拉點數，以共用報價購買礦石 | `widgets` 加 `features/npc-shop` | 桌面三欄保留商品密度，手機兩欄。明細顯示成交前後餘額，工坊可原位補礦。 | t26 #23、t28 #16、[agy 版交易介面](../npc-shop/PLAN.md#11-agy-版交易介面) |
| D2 | `blacksmith` | 精煉、安全門檻、爆裝警告、原位補礦與缺料來源 | `features/refine-gear` | 保留 | t27 §8.4、t28 #17 |
| D3 | `jeweler` | 寶石合成、打洞、鑲嵌、粉塵 | `entities/jewel` 加 `features/jewel-crafting` | 保留 | t28 #18 |
| D4 | `pets` | 寵物收藏、攜帶、親密度、寵物管理員培育與技能 | `entities/pet` 加 `features/manage-pets` | 保留 | t26 #21、t28 #19 |
| D5 | `cosmetics` | 外觀收藏、穿戴、造型師 | `entities/cosmetics` 加 `features/customize-look` | 保留 | t26 #22、t28 #20 |
| D6 | `achievements` | 事蹟記錄者、成就分類與排序、未完成篩選、點數與永久強化 | `entities/achievement` 加 `features/achievement-perks` | 保留 | t26 #20、t28 #21 |
| D7 | `festival` | 遠征節慶區、指定魔物碎片兌換與區域成就造型 | `game/modes/festival` 與遠征地圖 | 移除轉蛋 | t28 #22 |
| D8 | `wiki` | 23 個百科章節、搜尋定位、寵物與事蹟服務捷徑、職業技能與唯讀天賦、公式計算機 | `widgets/in-game-wiki` | 保留 | t28 #23 |

## E. 關卡與戰鬥

| # | slug | 功能 | FSD | 單機 | 證據來源 |
|---|---|---|---|---|---|
| E1 | `stage-select` | 遠征隊長、世界地圖、關卡清單、入場條件、掉落、難度及出發保護 | `web/pages/plaza/dialogs/stage-select` 與 `game/stages` | 保留 | t26 #3、t28 #13、2026-12-25 遠征隊長改版 |
| E2 | `difficulty` | 難度滑桿（數量、傷害、血量、速度、事件、獎勵、bank、easy） | `features/difficulty-config` | 保留 | t28 #13、`difficulty.v1` |
| E3 | `story` | 故事關卡、任務目標、劇情對話、故事 Boss、跳過故事 | `features/story` 加 `widgets/story-banner` | 保留 | t27 §6.2、§11.2 |
| E4 | `maps` | 19 張 3D 地圖、高度、碰撞、光影、水面、小地圖 | `entities/map` | 保留 | t27 §6.1、t28 #31 |
| E5 | `battle` | 戰鬥場景、移動、鏡頭、碰撞 | `pages/battle` | 保留 | t26 #2、t27 §2 |
| E6 | `monsters` | 怪物資料、普通、精英、mini、MVP、AI | `entities/monster` | 保留 | t27 §5.1 |
| E7 | `waves` | 1 分鐘波次、無盡波次、自由模式、時間到流星雨 | `features/waves` | 保留 | t27 §5.2 |
| E8 | `boss` | MVP 限時登場、Boss 血條、狂暴 | `features/boss` | 保留 | t27 §11.1 |
| E9 | `level-up-picker` | 升級三選一、Reroll、Banish、Focus、累積升級、雙框紋飾 | `widgets/levelup-picker` 加 `features/pick-upgrade` | 保留 | t27 §4.2、t28 #12 |
| E10 | `loot` | 掉落、拾取範圍、限時撿寶、稀有掉落揭曉、zeny、素材 | `features/loot` | 保留 | t27 §7.1、§7.3、t28 #15 |
| E11 | `run-items` | 局內藥水、靈藥、祝福、料理 | `entities/run-item` | 保留 | t27 §7.2 |
| E12 | `combo` | 連擊計分、最佳連擊 | `features/combo` | 保留 | t27 §5.3 |
| E13 | `battle-hud` | HP 與緊接的護盾、EXP、Buff、技能列、計時、小地圖、任務進度、局內素質、窄版抽屜及大直向縮放 | `widgets/battle-hud` | 保留 | t27 §14、t28 #11 |
| E14 | `dps-meter` | 四欄即時傷害、來源詳情、結算傷害摘要、整場時間 DPS | `widgets/dps-meter` | 簡化（移除組隊模式） | t26 #24 |
| E15 | `pause-summary` | 暫停、自動暫停、結算畫面 | `widgets/pause-menu` 加 `widgets/run-summary` | 保留 | t27 §15、t28 #15 |
| E16 | `run-snapshot` | 未完成關卡快照、繼續、捨棄 | `entities/run-session` 加 `features` | 保留 | t26 #4、`run.v1.*` |
| E17 | `endless-tower` | 無盡之塔、樓層、Deity、詛咒、塔內強化、塔 HUD、倍速 | `widgets` 加 `features/tower-*` | 四頁常駐。樓層顯示六區首領與目前配置。強化分組，重置須確認。本機重播時間軸支援鍵盤。 | t27 §6.3、§10、t28 #14、[agy 版樓層介面](../endless-tower/PLAN.md#11-agy-版樓層介面) |
| E18 | `overflow-mechanics` | 暴擊率、普攻速度與雙重詠唱的溢出 | `entities/character` 加 `pages/battle` | 已完成 | [第 229 批計畫](../overflow-mechanics/PLAN.md) |
| E19 | `chat-log` | 廣場與戰鬥的本機訊息、測試指令與作弊局續玩 | `entities/chat-log`、`features/cheat-commands`、`widgets/chat-log` | 本機功能 | [第 239 批計畫](../chat-log/PLAN.md) |
| E20 | `battle-arena` | 戰鬥模擬、戰場畫面與關卡模組，供戰鬥頁和訓練場共用 | `widgets/battle-arena` | 本機重構 | [計畫](../battle-arena/PLAN.md) |
| E21 | `training-ground` | 測試技能、道具、作弊指令與連擊浮字的獨立頁面 | `pages/training-ground` 加 `features/training-tools` | 本機功能 | [計畫](../training-ground/PLAN.md) |

## F. 單機版建議移除

這些功能依賴後端伺服器：

| 功能 | 證據來源 |
|---|---|
| 線上帳號、訪客 session、安全問題、密碼復原 | t26 #5、#6、t28 #5 |
| 大廳分流、線上聊天、表情、好友、組隊、玩家檢視、交易、信箱 | t26 #18、#19、t28 #25、#26 |
| 組隊掉落擲骰（Need、Greed、Pass） | t28 #15 |
| 線上排行榜與他人重播 | t28 #14 |
| 反作弊與 banhammer 動畫 | t28 #28、§3.2 註 |
| 維護狀態（`status.json`） | t28 #39 |
| 遙測與造訪統計（`blackbox`、`incidents`、`visit`） | t28 §3.2 C |

## 已確認的決策（2026-12-06）

1. D7 `festival` 於 2026-12-14 更新。節慶併入遠征，改用[碎片兌換與區域成就](../battle-fsd-split/PLAN.md#遠征特殊區域與洛陽造型)取得造型。
2. E17 的重播檢視器只播放本機紀錄。
3. F 區的功能全部移除。
4. 每個 slug 各建一份 `docs/<slug>/PLAN.md`，共 50 份。
5. 單機版從零建立新專案。`my-ro-survivors/` 只當參考實作。

## 盤點的限制

- 數值公式、怪物 AI、技能曲線只確認了存在，沒有還原細節。撰寫各功能的 PLAN.md 時，要再針對該功能深入分析 bundle。
- 部分行號與縮寫識別名稱（例如 `bP`、`Zc()`）只對這個 build 有效。

## 跨功能的使用者決定

| 日期 | 需求 | 和原作差異 | 實作 commit | 狀態 |
| --- | --- | --- | --- | --- |
| 2026-12-06 | 從零建立 Angular 單機版，舊專案只供參考。 | 原作使用 Vite。新版採 Angular 和 FSD。 | [5933b0c](https://github.com/sugky7302/ro-survivors/commit/5933b0cde0c1cbca985e76f61fa8588d8bf554fa) | 已完成 |
| 2026-12-06 | 為每個功能建立一份 PLAN.md。 | 新版以功能文件追蹤規格與驗收。 | [7025882](https://github.com/sugky7302/ro-survivors/commit/70258823941df1079222404a44a09a8b4294288e) | 已完成 |
| 2026-12-06 | 單機版移除線上帳號、帳號同步、分流、聊天、好友、組隊、交易、信箱、組隊擲骰與伺服器遙測。 | 新版以本機進度為資料來源，省略原作依賴伺服器的功能。 | [eaa67bf](https://github.com/sugky7302/ro-survivors/commit/eaa67bfea2279cb79eac36eb2363744632fa5d9a)、[671de63](https://github.com/sugky7302/ro-survivors/commit/671de631f3a678a1fa5dccacc5b929632019c39c)、[9b7fd61](https://github.com/sugky7302/ro-survivors/commit/9b7fd61e6e206d80a1df56e9846a80c500896231) | 已完成 |
| 2026-12-08 | 列舉改用常數物件加推導型別。加入 JobId，檢查 SkillType、SkillTag 與適用位置。 | 屬於新版架構選擇。保留存檔、字串值及既有行為。 | [8d7cc15](https://github.com/sugky7302/ro-survivors/commit/8d7cc15443227ed471afd06c886400eafb7c2320) | 已完成 |
| 2026-12-08 | 每批補丁同步更新功能 PLAN 的決定表及全域需求索引。 | 新版文件規則。每筆需求須可追到狀態與提交。 | [9ce1652](https://github.com/sugky7302/ro-survivors/commit/9ce1652a0a0003d21af0e1006fe6b7a92a9444f2) | 已完成 |
| 2026-12-08 | 保留玩家的 `127.0.0.1:4300` 試玩服務。驗收另用連接埠，結束只停止本批啟動的程序。 | 新版協作驗收流程。 | 無獨立提交 | 已確認（持續適用） |
