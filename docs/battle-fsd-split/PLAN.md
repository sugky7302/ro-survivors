# RO Survivors 遊戲架構遷移（`battle-fsd-split`）

**架構已定案，遷移尚未開始。** 2026-12-12 更新。執行順序、負責人、檔案範圍與交付條件見 [TASK.md](TASK.md)。[第 10 至 12 節](#10-跨頁需求出現時的分層條件)保留舊計畫的決策與實作紀錄。

## 架構決定

以 `ro-survivors-ng/` 為唯一開發、測試、建置與發布根目錄。把現有 `src/` 分成四個邏輯模組。**一份 `package.json`、一份 `pnpm-lock.yaml`、一次 Angular 建置、一份靜態網站。** 不建立子套件，不合併 manifest，不發布 npm 套件。

- 保留 [package.json](../../ro-survivors-ng/package.json) 的私有專案設定與根目錄指令。保留 [pnpm-workspace.yaml](../../ro-survivors-ng/pnpm-workspace.yaml) 的 `packages: ['.']`、`allowBuilds`、`storeDir`、`verifyDepsBeforeRun`。不新增工作區成員。
- Angular 只負責網頁介面與瀏覽器整合。遊戲可在 Node 中執行。移除畫面與音效後，同樣的輸入仍須產生相同戰鬥結果。
- 以功能名稱查找檔案。現行 [AD-2](../../ro-survivors-ng/docs/architecture.md#ad-2-feature-sliced-design) 在遷移期間繼續約束舊目錄。新模組採第 3 節的規則。完成遷移時以新規則取代原本全專案的六層 FSD。
- 外層 `ro-survivors/` 的其他專案、歷史資料及 Git 結構不變。現有 `game-assets`、`game-splash` 是外層素材的符號連結，`../.pnpm-store` 是共用快取。專案獨立建置前須提供素材來源。

以下程式路徑相對於 `ro-survivors-ng/`。本文件與 [TASK.md](TASK.md) 保留在外層既有的 `docs/battle-fsd-split/`。


## 1. 從哪裡開始找

下表是**目前的查找入口**。路徑以 `ro-survivors-ng/src/` 為基準。方法名稱可直接搜尋。每批搬移時，同步更新本表的連結。

| 要修改的內容 | 先找這裡 | 相關責任 |
| --- | --- | --- |
| 進場條件與角色設定 | [battle-entry.ts](../../ro-survivors-ng/src/pages/battle/model/battle-entry.ts) 的 `battleConfig` | [BattlePage](../../ro-survivors-ng/src/pages/battle/ui/battle.page.ts) 負責讀取路由與啟動戰場。 |
| 戰鬥步進、技能、生成 | [戰場模擬](../../ro-survivors-ng/src/widgets/battle-arena/model/) | 關卡專屬機制先查 [stages](../../ro-survivors-ng/src/widgets/battle-arena/stages/)。 |
| 浮字顏色、動畫與貼圖 | [頁面浮字](../../ro-survivors-ng/src/pages/battle/lib/damage-numbers/) | [戰場浮字](../../ro-survivors-ng/src/widgets/battle-arena/lib/damage-numbers/) 已持有貼圖、字形與物件池。 |
| 小地圖的標記、座標與排版 | `BattlePage.buildMinimapView`、[座標規則](../../ro-survivors-ng/src/pages/battle/model/minimap.rules.ts) | 區域資料在關卡模組。畫面在 [battle-hud](../../ro-survivors-ng/src/widgets/battle-hud/)。 |
| 倍速與自動選擇 | [快捷操作元件](../../ro-survivors-ng/src/pages/battle/ui/battle-shortcuts.component.ts)、[快捷操作規則](../../ro-survivors-ng/src/pages/battle/model/battle-shortcuts.ts) | `cycleBattleSpeed` 和 `toggleBattleShortcut` 將操作送進本局。 |
| 選卡圖示、等級與寶箱欄位 | [選卡資料](../../ro-survivors-ng/src/pages/battle/model/progression/)、`BattlePage.pickerView` | [level-up-picker](../../ro-survivors-ng/src/widgets/level-up-picker/) 負責畫面。 |
| 掉落通知、暫停摘要與結算清單 | [battle-view-builders.ts](../../ro-survivors-ng/src/pages/battle/model/battle-view-builders.ts) | [drop-reveal](../../ro-survivors-ng/src/widgets/drop-reveal/) 與 [pause-summary](../../ro-survivors-ng/src/widgets/pause-summary/) 分別顯示。 |
| 存檔、續玩、重試與發獎 | `BattlePage.checkpoint`、`shouldConsumeSnapshot`、`commitResults` | [run-session](../../ro-survivors-ng/src/entities/run-session/) 定義快照。[RunProgress](../../ro-survivors-ng/src/features/run-progress/model/run-progress.ts) 執行結算。 |
| 塔樓重播與劇情對話 | [DemoBarComponent](../../ro-survivors-ng/src/pages/battle/ui/demo-bar.component.ts)、[StoryDialogueComponent](../../ro-survivors-ng/src/pages/battle/ui/story-dialogue.component.ts) | 頁面控制播放、換句與獎勵時機。 |

## 2. 遷移基準與風險

2026-12-12 以 `0d9ae0ae` 加當時工作樹盤點。`node scripts/check-boundaries.mjs` 掃描 1,170 個來源檔、4,786 條本機依賴。`node scripts/battle-arena-baseline.mjs` 的 7 組事件與快照指紋通過。這兩項是規劃基準，正式開工前要重跑完整檢查。

| 已確認的問題 | 遷移要求 |
| --- | --- |
| [battle-arena](../../ro-survivors-ng/src/widgets/battle-arena/) 內，排除測試後，`model → stages` 有 46 條依賴，`stages → model` 有 80 條。 | 先分開關卡註冊、共用契約與具體實作。不可直接整包搬到 `game`。 |
| [關卡介面](../../ro-survivors-ng/src/widgets/battle-arena/stages/stage-module.ts) 同時引用戰鬥狀態、Three.js、角色外觀。[城堡入口](../../ro-survivors-ng/src/widgets/battle-arena/stages/prt_castle/index.ts) 同時註冊劇情與畫面。 | 先分開純規則與特效。以城堡和沉船驗證劇情、別名、快照、演出。 |
| [回歸工具](../../ro-survivors-ng/scripts/battle-arena-baseline.mjs) 會載入 `@angular/compiler`，執行時也載入 Three.js。 | 先保留原工具作比對。最終使用正式遊戲入口，在沒有 DOM、Angular 編譯器或 Three.js 的環境驗證。 |
| [邊界檢查器](../../ro-survivors-ng/scripts/check-boundaries.mjs) 以舊 FSD 路徑分類，依賴圖只收錄 `src/` 內的目標。 | 在過濾外部套件前判斷禁用匯入。保留舊路徑檢查，新增四模組檢查與反例測試。 |
| `BattlePage` 同時處理模板、生命週期、HUD、選卡、快照、結算與重播。訓練場目前仍有待接入的操作。 | 共用遊戲介面與 Web 畫面轉換。兩個頁面各自組裝。訓練場新玩法由[訓練場計畫](../training-ground/PLAN.md)追蹤。 |

**範圍**涵蓋整個 `src/`，優先用戰鬥驗證。保留玩法、數值、素材網址、語系鍵、路由、存檔鍵、快照版本與重播相容性。禁止為通過搬移測試改寫期望值。重構與新增玩法分批進行。

## 3. 目標結構與相依規則

```text
ro-survivors-ng/
├── src/
│   ├── engine/                 # 通用運算
│   │   ├── runtime/            # 固定步進與排程
│   │   ├── random/             # 可擷取狀態的亂數
│   │   ├── navigation/         # 格網、尋路、碰撞查詢
│   │   ├── ai/                 # 通用行為樹執行機制
│   │   └── index.ts
│   ├── game/                   # 遊戲規則與內容
│   │   ├── runtime/            # 建立單局、組合系統與步進順序
│   │   ├── modes/              # expedition、training、endless-tower、replay
│   │   ├── combat/             # 命中、傷害、投射物與狀態
│   │   ├── characters/         # 角色、屬性與成長
│   │   ├── skills/
│   │   ├── monsters/
│   │   ├── bosses/
│   │   ├── stages/             # 每個關卡一個目錄
│   │   ├── story/              # 共用劇情執行規則
│   │   ├── loot/
│   │   ├── progression/
│   │   ├── saves/
│   │   ├── replay/
│   │   └── index.ts
│   ├── renderer/               # Three.js 與視覺資源
│   │   ├── scene/
│   │   ├── camera/
│   │   ├── sprites/
│   │   ├── effects/
│   │   ├── damage-numbers/
│   │   ├── stages/             # 依同一關卡 ID 查找演出
│   │   └── index.ts
│   └── web/                    # Angular 應用
│       ├── app/                # 啟動設定、路由、全域 provider
│       ├── pages/              # 各路由的流程與私有 UI
│       ├── ui/                 # HUD、DPS、選卡、對話、角色面板
│       ├── adapters/           # 單局連接、輸入、音效、儲存、資源載入
│       ├── shared/             # 通用控制項、語系與樣式
│       ├── index.html
│       ├── main.ts
│       └── styles.css
├── public/                     # 靜態資源、語系、Service Worker
├── game-assets                 # 素材連結
├── game-splash                 # 啟動畫面連結
├── scripts/                    # 建置、驗證與發布
├── qa/
├── docs/
├── angular.json
├── tsconfig*.json
├── package.json
├── pnpm-lock.yaml
└── pnpm-workspace.yaml
```

只建立有實作的目錄。第 4 節補充其他遊戲領域。單元測試跟隨實作。外部透過明確入口使用模組，模組內以相對路徑引用。入口不要一次匯出全部內容，避免 Web 首頁載入所有關卡或 Three.js。

| 匯入方 | 允許的本機目標 | 禁止事項 |
| --- | --- | --- |
| `engine` | 自身 | 遊戲 ID、遊戲資料、上層、Angular、Three.js、DOM、瀏覽器儲存 |
| `game` | 自身、`@engine` | Web、Renderer、Angular、Three.js、DOM、瀏覽器 I/O、直接讀取真實時鐘推進模擬 |
| `renderer` | 自身、`@engine`、`@game` 的唯讀畫面契約 | Angular、Web、遊戲命令、修改模擬狀態 |
| `web` | 自身、`@game`、`@renderer`，需要通用運算時才引用 `@engine` | 直接操作 Three.js 場景、跨頁面匯入、複製戰鬥公式 |

在 `tsconfig.json` 加入 `@engine`、`@game`、`@renderer` 對應各自的 `index.ts`，`@web/*` 對應 `src/web/*`。若讀取型別會連帶引入整個遊戲，可建立只含型別的 `@game/presentation` 明確入口。同一模組內避免透過自己的根入口回引。禁止任意深層別名。

Web 內由 `app` 組裝路由，`pages` 組合 UI 與轉接器。共用 UI 使用輸入與事件，不引用頁面。轉接器不引用 UI。`web/shared` 不依賴具體頁面。延遲路由、型別、轉匯、測試與 DI 都要符合方向。跨模組整合測試放在合法的上層使用端或 `qa/`。

## 4. 現有程式如何移動

下表的新舊路徑都相對於 `src/`。按責任拆檔。每次移動一組正式程式、測試、公開介面與使用端。

| 現有入口 | 目標與分界 |
| --- | --- |
| `shared/lib/game-loop`、`walk-grid`、`combat-action`、`battle-arena/model/deterministic-rng.ts` | 純步進、格網、行為節點及亂數演算法進 `engine`。塔樓種子組合留在 `game/modes`。瀏覽器排程進 `web/adapters`。 |
| `entities/character、job、difficulty、talent、pet、cosmetics、achievement` | 分別進 `game/characters、jobs、difficulty、talents、pets、cosmetics、achievements`。名稱、規則與資料同組。注入服務、翻譯與素材載入分出。 |
| `entities/item、card、jewel、run-item、account-stash` | 物品資料、裝備公式、卡片、寶石、局內道具、倉庫進 `game/items、equipment、cards、jewels、run-items、inventory`。 |
| `entities/skill、monster、map、stage、status-effect、tower` | 進 `game/skills、monsters、maps、stages、combat/status-effects、modes/endless-tower`。通用首領行為進 `game/bosses`。 |
| `entities/run-session、save-game、player-settings、chat-log` | 純編解碼、快照與資料修補進 `game/saves`。聊天事件及設定規則歸遊戲或對應 Web 畫面。儲存與通知由 `web/adapters` 執行。 |
| `features/run-progress、settle-run、save-transfer、auto-backup` | 續玩資格、發獎、重複結算防護與資料格式進 `game/progression、saves`。批次寫入、失敗處理與檔案下載進 Web。保留同一筆交易的寫入順序。 |
| 其餘 `features/*` 與非戰場 `widgets/*` | 角色建立、商店、裝備、寵物、天賦、配裝等純規則進對應遊戲領域。表單、設定、圖鑑、公告、法律資訊與面板進 `web/ui` 或所屬頁面。訓練工具和指令解析輸出遊戲命令。 |
| `widgets/battle-arena/model、data` | `runtime` 只組合與排程。將傷害、技能、怪物、生成、掉落、成長、劇情、快照分給 `game` 對應目錄。靜態資料與 schema 跟隨擁有者。 |
| `widgets/battle-arena/stages` | 劇情、機制、生成、首領特例、快照進 `game/stages/<id>`。演出與資源進 `renderer/stages/<id>`。 |
| `widgets/battle-arena/lib`、`pages/battle/lib`、`shared/lib/world-renderer` | Three.js 場景、地形、角色、技能特效、浮字與物件池進 `renderer`。保留原有排序與清理。使用端切換後移除浮字的暫時轉匯。 |
| `widgets/battle-arena/ui`、`shared/lib/input、audio、assets、storage` | Canvas 宿主進 `web/ui/game-canvas`。單局連接、裝置、音訊、網路與儲存進 `web/adapters`。貼圖與材質快取歸 Renderer。 |
| `pages/battle/model`、`ui/battle.page.ts` | `battleConfig` 分為路由輸入與遊戲開局規則。`battleRewards` 歸遊戲。拆開 `battle-view-builders.ts`，HUD、統計、選卡、道具與結算畫面依使用端分組。頁面只保留組裝和導向。 |
| `app、pages、shared/ui、shared/styles` 與其他瀏覽器工具 | 分別進 `web/app、web/pages、web/shared` 和對應轉接器。保留 8 個既有路由頁面、延遲載入、PWA、語系與焦點管理。 |

例如修改沉船劇情先找 `game/stages/sunken/index.ts`。若要改演出，找 `renderer/stages/sunken/`。修改浮字顏色找 `renderer/damage-numbers/`。修改 HUD 佈局找 `web/ui/battle-hud/`。修改傷害公式找 `game/combat/`。

## 5. 遊戲、畫面與關卡的契約

### 5.1 單局資料流

1. Web 讀取路由、角色、偏好與快照。將種子、地圖邊界、可走資料、局別和玩家輸入轉為普通資料。遊戲不透過場景物件查詢碰撞。
2. 以現有 [ArenaConfig、ArenaInput、ArenaUpdate](../../ro-survivors-ng/src/widgets/battle-arena/model/arena.types.ts) 為起點。遊戲建立單局，持有狀態、模擬時鐘、亂數與事件順序。保留現行 `expedition` 和 `training` 的外部相容性。塔樓與重播可共用內部模式，無須改寫既有快照判別欄位。
3. Web 將裝置輸入轉成命令。單局每個固定步只推進一次。遊戲交付同一步的唯讀畫面與有序事件。由單一使用端取出事件後分送畫面、音效與聊天，避免多次消耗。每幀插值不得推進模擬。
4. Web 依局別執行持久化。正式局保留暫停、續玩、獎勵及回城。訓練局使用角色複本與記憶體狀態，不修改正式存檔。重播只讀取已錄製輸入，不結算。
5. 離場時先停止輸入和排程。依局別完成必要存檔。取消訂閱與未完成工作，釋放畫面與單局。延遲完成的素材不可寫回舊場景或新局。

### 5.2 關卡與共用引擎

- 將 `StageModule` 分成遊戲規則和獨立的場景註冊。共用契約只含必要欄位、回呼和事件。`game/runtime` 建立單局時從註冊表取得關卡。關卡依賴契約，共用模擬不反查個別關卡。
- 先以 `prt_castle` 驗證劇情、首領演出、存檔還原，再以 `sunken` 和 `sunken_story` 驗證共用地圖與獨立入口。保留找不到模組時的共用行為及重複 ID 檢查。
- 逐一解除 `wave-spawner.ts`、`boss-runtime/controller.ts`、掉落與節慶對特定關卡的直接匯入。共用招式跟隨首領，特殊出場條件跟隨關卡。使用既有機制新增關卡時，只修改關卡、註冊、資料與必要演出。
- 分離舊 `battle-state.ts` 的必要讀取與操作。子系統只取得所需欄位與能力。禁止以全域服務或單一大型 `index.ts` 重新公開所有內部狀態。

## 6. 遷移順序與回復方式

| 批次 | 工作 | 進入下一批的條件 |
| --- | --- | --- |
| M0 | 盤點基準與所有來源路徑。凍結回歸樣本。 | 任務清單、舊入口、受影響工具、現有失敗與進行中修改已記錄。 |
| M1 | 先建立新舊路徑並存的檢查器、型別設定與測試入口。 | 反例可攔下越界。舊程式仍可運行。 |
| M2 | 抽取通用純函式、遊戲契約與資料。分開 Angular 服務和純規則。 | 新程式不回引舊目錄。舊使用端可透過受控轉接呼叫新入口。 |
| M3 | 分開關卡與演出，抽出單局和模式。遷移其餘系統、資料及關卡。 | 無畫面模擬、續玩與重播通過。關卡不再依賴 Three.js。 |
| M4 | 接入 Renderer 與 Web。讓正式戰鬥和訓練場共用單局介面、畫布及 HUD。完成其餘頁面。 | 有畫面與無畫面輸出相同。使用端不依賴舊私有實作。 |
| M5 | 切換 Angular 入口、移除舊目錄與轉接，完成發布驗證。 | 第 8、9 節通過。四個模組以一份建置交付。 |

**並存規則**。舊 Web 使用端可透過列管的舊入口轉匯新實作。每個轉接都記錄使用端、負責人與移除任務。新模組禁止反向依賴舊 FSD 目錄。若一組檔案互相引用，先抽出純契約，或按最小不可拆群組同批搬移。資料與遊戲邏輯各保留一份。

**回復方式**。先保留原入口，逐個切換使用端。驗證失敗時停止相依任務，由整合負責人將該批使用端與對應實作一起回復至最近通過的版本。保留他人的工作樹修改。禁止為了通過檢查直接重錄樣本、忽略依賴或修改存檔格式。

## 7. 根目錄指令與單一發布流程

- 保留 `pnpm install`、`pnpm start`、`pnpm run build`、`pnpm run check`。規劃新增 `pnpm run test:core` 與 `pnpm run release`。新增指令在實作前不可視為已有功能。
- `test:core` 使用既有測試工具在 Node 執行 `engine` 與 `game` 測試。另以純 TypeScript 設定檢查不含 DOM 的編譯環境。Angular 測試涵蓋 Web 與需要瀏覽器的呈現。`check` 納入兩者、架構、資料、工具測試、回歸樣本與正式建置。核對測試清單，避免漏跑或重複執行。
- 保持 `angular.json` 的 `sourceRoot` 涵蓋四模組。將 `browser`、`index`、`styles` 指到 `src/web/main.ts`、`src/web/index.html`、`src/web/styles.css`。同步校正 tsconfig、產生檔、路徑別名、忽略清單、語系掃描、schema、資料指紋來源及 QA 工具。
- `release` 先檢查素材來源，沿用正式 Angular 建置。把產物與 `game-assets → assets/`、`game-splash → splash/` 的實際內容整合到乾淨的發布暫存目錄。只在完整驗證後產出單一靜態網站。避免輸出指向本機的符號連結、相依套件目錄或原始碼。缺少素材時明確失敗，不覆蓋上一次成功的發布目錄。
- 本機用靜態伺服器驗證入口、深層路由回退、素材、語系、PWA 更新與快取。交付靜態目錄即可。此計畫不執行對外部署。


## 8. 測試與行為驗收

遊戲套件須能在無瀏覽器環境執行固定步進、快照還原與重播測試。訓練場離場後，比對角色、倉庫、成就與塔樓紀錄，確認內容未變。

每批由整合負責人在 `ro-survivors-ng/` 執行 `pnpm run check`。核對架構邊界、靜態資料、正式建置與單元測試。新增或修改的具名宣告依 [AGENTS.md](../../AGENTS.md) 補齊中文文件註解。

| 情境 | 必須保留的結果 |
| --- | --- |
| 新局、續玩與塔樓下一層 | 新局與下一層取得新識別碼。有 `runId` 的續玩沿用原值。重試使用同一結算識別碼，不重複發獎。 |
| 劇情快照 | 新開劇情不清除其他快照。續玩先比對 `stage`。有 `runId` 時比對識別碼。舊版雙方均無識別碼時比對 `savedAt` 與 `time`。快照已被替換時保留新快照。 |
| 結算失敗與重播 | 保留非劇情局既有清除條件。寫入失敗時可重試。播放重播時不結算。重播保存失敗不撤銷已完成的結算。 |
| HUD、選卡與暫停 | DPS 一般更新間隔為 500 ms，保留立即更新例外。一般寶箱 6 格，塔樓 5 格。核對連升、對話焦點、手動暫停、背景自動暫停與快捷鍵。 |
| 浮字與場景 | 核對暴擊、累計、遮蔽、透明排序、減少動態效果、倒轉與離場清理。相同種子與輸入在相同模擬步的事件、快照及掉落一致。 |
| 重載與離場 | 舊局的非同步回呼不更新新局。重複進出不增加計時器、事件監聽或場景資源。 |
| 訓練場 | 正式戰鬥和訓練場共用相同唯讀輸出與呈現。訓練局不得發獎或寫入正式進度。 |
| 遊戲模擬 | 比對 7 組樣本的事件與快照 SHA-256。固定步數相同時，1× 與 4× 結果相同。舊版快照與塔樓重播可讀取。 |

## 9. 完成與查找驗收

- `src/` 僅保留 `engine/`、`game/`、`renderer/`、`web/` 四個來源目錄。舊別名、臨時轉接與舊 FSD 規則的例外清單均已清除。四個模組沒有自己的 `package.json` 或鎖檔。
- 根目錄的架構檢查、純核心測試、全量檢查及靜態發布均通過。從乾淨安裝驗證，確認工具實際收錄搬移後的測試、資料表與語系來源。


- 單元測試緊鄰實作。拆開 `battle-shortcuts.spec.ts` 的倍速、固定步進與偏好案例。將 `battle-view-builders.spec.ts` 內的控制列測試移至控制列旁。
- 僅驗證開局與獎勵的規則測試移入遊戲。涉及路由、倉庫寫入或圖鑑畫面的整合測試留在 Web。單獨驗證戰場核心的案例隨核心放置。保留消費端的公開介面測試。
- 搬移 `picker-view.rules.ts` 時，同批更新 [check-static-data.test.mjs](../../ro-survivors-ng/scripts/check-static-data.test.mjs) 載入 `resolvePickerCardIcon` 的固定路徑。搜尋測試、QA 腳本、語系檔相對路徑與文件連結。
- 從第 1 節分別查找「小地圖座標」「倍速循環」「寶箱容量」「浮字顏色」「續玩快照比對」。每項都要能直接定位主要實作及對應測試，無須沿轉匯檔追查。
- `battle.page.ts` 以 300～500 行作為本期估算。若仍超出，記錄剩餘職責與保留原因。避免為達行數拆出沒有獨立責任的檔案。

## 10. 跨頁需求出現時的分層條件

第一階段先保留戰鬥頁私有的模擬與場景。當第二個頁面需要同一套模擬與畫面時，再評估共用介面。2026-12-10 決定將訓練場做成獨立頁面，後續由[戰場核心下移與關卡分組](../battle-arena/PLAN.md)承接。該計畫的實作紀錄可用來追查場景和關卡的搬移。

## 11. 使用者決定與偏離原作

| 日期 | 決定 | 狀態 |
| --- | --- | --- |
| 2026-12-10 | 戰鬥頁依 FSD 拆分。先分組頁面私有模組。 | 第一階段已完成 |
| 2026-12-10 | `battle-simulator.ts` 與拆出的每個實作檔以約 500 行為目標。 | 第一階段已完成 |
| 2026-12-10 | 將 `model/boss-attacks/` 改名為 `model/bosses/`，同步更新文件連結。 | 第一階段已完成 |
| 2026-12-12 | 重寫本計畫。重新評估頁面模型與 UI 的分層，改善檔案查找。 | 第二階段規劃。 |
| 2026-12-12 | 使用 `ro-survivors-ng/` 作為工作區根目錄。外層既有專案與資料維持原位。 | 根目錄已確定，尚未搬移。 |
| 2026-12-12 | 共用一份 `package.json`，採用 `src/engine`、`src/game`、`src/renderer`、`src/web`。保留根目錄 pnpm 設定。 | 已定案，取代先前的多套件提案。 |

本期只調整內部結構，不新增玩法或變更原作行為。

## 12. 實作紀錄

第一階段以 `d7fd956e` 為拆分前基準。以下是當時的結果，不代表第二階段已通過驗收。

- 完成 `lib/` 與 `model/` 分組。拆分場景、掉落物、鏡頭、角色、首領預警、技能特效與浮字呈現。精靈批次、浮字池與光柱仍含戰鬥規則，未移入 `shared`。
- 模擬器主檔從 6,714 行降到 409 行。讀檔模組約 510 行。完成首領目錄改名，保留 `63b2f045` 的第 12 版首領行為樹快照。
- 當時 `pnpm run check` 通過。架構檢查掃描 1,025 個來源檔及 4,271 條本機依賴。正式建置、17 項工具測試與 5,181 項 Angular 測試通過。

第二階段尚未實作。每批完成後在此記錄變更、驗證結果與未解決事項。
