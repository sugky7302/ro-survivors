# 架構決策

本文件記錄 `ro-survivors-ng` 的架構決策。各功能的需求見 `../docs/<slug>/PLAN.md`。功能清單見 `../docs/_inventory/FEATURES.md`。

## AD-1 框架與工具

- 使用 Angular 22（standalone 元件、signals、zoneless、OnPush）。
- 使用 pnpm。套件版本以 `pnpm-lock.yaml` 為準。
- `pnpm run test:core` 分別檢查核心程式與測試的型別，再用 Vitest 在 Node 執行 `src/engine`、`src/game` 的測試。`pnpm test` 用 Angular 執行其餘測試。
- 本機與 CI 都執行 `pnpm run check`。依序檢查模組邊界、執行核心測試、執行工具測試、正式建置及執行 Angular 測試。工具測試比對兩套測試清單。建置與 Angular 測試前會驗證資料、JSON Schema 和回歸快照。

## AD-2 遷移期間的模組邊界

依[遊戲架構計畫](../../docs/battle-fsd-split/PLAN.md)分批搬移。全專案沿用同一份套件、鎖檔與建置流程。新舊路徑都由 `scripts/check-boundaries.mjs` 檢查。下表列出公開入口。別名統一由 `tsconfig.json` 定義。

| 模組 | 允許的跨模組引用 |
| --- | --- |
| `engine` | 無。只提供通用演算法。 |
| `game` | `@engine` |
| `renderer` | `@engine` 及 `import type` 引用的 `@game/presentation` |
| `web` | `@engine`、`@game`、八個遊戲領域別名、`@renderer`、`@renderer/preview` 及唯讀畫面型別 |

前三個模組的根入口為 `src/<模組>/index.ts`。模組內使用相對路徑。畫面型別入口為 `src/game/presentation/index.ts`。只有 renderer 可引用 Three.js。只有 web 可引用 Angular。新模組的正式程式不得匯入 Node 內建模組。

`@web/*` 對應 `src/web/*`。由 main 和 app 組裝路由。路由只引用各頁的 `index.ts`。頁面之間不得互相引用。app 與 pages 可引用 ui、adapters 和 shared。ui 與 adapters 都可引用 shared。shared 不引用上層。adapters 不引用 ui。T40、T44 允許部分共用元件直接匯入指定 Angular 服務。每個例外由 [UI_SERVICES](../scripts/check-boundaries.mjs) 核對 UI 目錄、公開別名與解析後的檔案。限定的測試替身與儲存型別見 `isUiService`。禁止藉此轉匯、動態載入或引用內部檔案。只有頁面能組裝戰鬥場次和畫布。

過渡清單 [`LEGACY_BRIDGES`](../scripts/check-boundaries.mjs) 登記每個舊入口與允許的目標。[T25 整合清單](../../docs/battle-fsd-split/T25.md)記錄 M2 基準。[T35](../../docs/battle-fsd-split/T35.md) 後共 72 個轉接檔、79 組來源與目標。若移除引用，須同步清除對應登記。架構檢查會以 `STALE_BRIDGE` 回報失效登記。舊入口只能轉匯公開介面或匯入型別。根入口使用 `@engine`、`@game` 或 `@renderer`。

Web 可透過 `@game/jobs`、`@game/skills`、`@game/monsters`、`@game/stages`、`@game/characters`、`@game/items`、`@game/equipment`、`@game/inventory` 分開載入[第一批](../../docs/battle-fsd-split/T23.md)和[第二批](../../docs/battle-fsd-split/T23-INVENTORY.md)資料。每個別名只指向對應的 `src/game/<領域>/index.ts`。禁止設定 `@game/*`。跨模組引用不得使用相對路徑或深層匯入。

仍有使用端的資料轉接檔與戰鬥公式轉接檔只能透過對應的精確別名轉匯公開介面或引用型別。若舊版入口需要轉匯新模組，先登記完整的來源檔和公開入口檔。最後一個使用端切換後，移除該筆登記。新模組不得回引舊路徑。

### Web 入口與路由

[T44](../../docs/battle-fsd-split/T44.md) 將八個頁面統一放在 [web/pages](../src/web/pages)。[T50](../../docs/battle-fsd-split/T50.md) 將開發與正式建置統一到 [web/main.ts](../src/web/main.ts) 和 [web/index.html](../src/web/index.html)。[根注入器](../src/web/app/app.config.ts) 透過 `APP_BUILD_INFO` 提供介面與 PWA 使用的版本。

- `pnpm start`、`pnpm run build` 和 `pnpm test` 都會先執行 [版本產生器](../scripts/write-build-info.mjs)。`@web/app/build-info` 優先載入 `src/web/app/build-info.generated.ts`。若缺少產生檔，則載入 [開發備援](../src/web/app/build-info.fallback.ts)。`public/build-info.json` 供本機試玩版與 PWA 核對版本。

- [路由](../src/web/app/app.routes.ts)透過頁面公開入口延遲載入元件。選角專用面板在 `pages/character-select/panels`。廣場專用對話框在 `pages/plaza/dialogs`。
- 跨頁共用元件在 `web/ui`。跨目錄引用限用元件的 `index.ts`。共用面板的測試替身由 `@web/ui/arena-panels/testing` 提供。全域主題在 `web/shared/styles`，由 [web/styles.css](../src/web/styles.css) 載入。
- 離線更新服務在 `@web/adapters/pwa`。語系與設定分別由 `@web/adapters/locale` 和 `@web/adapters/settings` 提供。配裝方案與已讀關卡由 `@web/adapters/loadout-presets` 和 `@web/adapters/stages-seen` 管理。

### 瀏覽器與單局

- [GameSessionDriver](../src/web/adapters/game-session/driver.ts) 管理本局的排程、瀏覽器監聽與輸入掛載。[SessionEvents](../src/web/adapters/game-session/events.ts) 依步序合併劇情事件。一般戰鬥只在呈現時取出模擬器事件。重播跳過戰鬥紀錄，跳轉不補播歷史效果。
- [T37](../../docs/battle-fsd-split/T37.md) 由 `BattleArenaSession` 交付當前戰況與同一批事件。只有 Renderer 使用插值。[T40](../../docs/battle-fsd-split/T40.md) 由頁面範圍的 `BattleSessionHost` 在換局時替換場次 Signal。`BattlePage` 只讀取這個 Signal。一般 HUD 和塔樓計分板每 100 ms 更新，開啟中的能力值與 DPS 面板一般每 500 ms 更新。
- `web/adapters/input` 將鍵鼠、觸控和手把轉成意圖。戰鬥由 Renderer 進行地面投影。`web/adapters/audio` 負責播放，戰鬥曲目與音效批次從 `web/adapters/audio/battle` 載入。
- 素材索引由 `web/adapters/assets` 提供。`web/adapters/locale` 透過 `web/adapters/storage` 讀寫語系。塔樓倍速與重播使用獨立的 `@web/adapters/storage/tower` 入口，避免首頁提前載入戰鬥資料。

### 場景與畫布

[`@renderer`](../src/renderer/index.ts) 提供 `BattleViewport`。宿主傳入畫布與地圖設定，等待 `ready`，依 CSS 尺寸呼叫 `resize`，再逐幀呼叫 `render`。`BattleInterpolation` 只取樣位置與動畫。`BattleViewport` 接收已插值的畫面與當幀事件，更新相機後同步呼叫圖層，最後排序精靈並提交畫面。它不啟動遊戲迴圈。

[戰鬥場景](../src/renderer/scene/battle-scene.ts)使用 [bindBattleRenderer](../src/renderer/scene/battle-renderer.ts) 組合演員、關卡與特效。宿主在 [battle-visuals.ts](../src/web/adapters/battle/lib/battle-visuals.ts) 提供素材載入、遊戲查詢、偏好與翻譯。Renderer 僅透過 `import type` 取得 `@game/presentation` 的戰況型別。先清理圖層，再呼叫 `viewport.dispose()`。只有畫布退役時才傳入 `{ releaseContext: true }`。詳見[資源所有權](../../docs/battle-fsd-split/RENDERING.md#t31-資源生命週期)。

[廣場和南門](../src/renderer/scene/plaza/plaza-viewport.ts)使用 `@renderer` 的 `PlazaViewport`。Web 提供素材、據點設定和寵物巡邏。Renderer 從 `@engine` 取得軌道鏡頭運算與網格型別。換場時，宿主先停止舊場景的更新，再釋放畫布。詳見[據點資源](../../docs/battle-fsd-split/RENDERING.md#t42-據點與角色預覽)。

若只需 2D 預覽、角色圖層或動作影格，從 [`@renderer/preview`](../src/renderer/preview/index.ts) 匯入。這個入口不得載入 Three.js。禁止新增 `@renderer/*` 萬用別名，也不得經由相對路徑跨模組取用實作。

### 時間、事件與關卡

- [模擬器](../src/game/runtime/battle-simulator.ts)組合單局。技能、波次、首領、掉落與選卡各自引用所需契約。共用流程從註冊表取得關卡能力。金字塔只在註冊時提供圖騰脈衝。跨關卡招式由 `game/bosses` 持有。
- [戰鬥公開介面](../src/game/battle/index.ts)由 `@game/stages` 轉匯。舊戰場使用 [model/game.ts](../src/widgets/battle-arena/model/game.ts) 接入。`@game/presentation` 仍只供 Renderer 讀取型別。

- 瀏覽器負責排程與分頁狀態。`engine/runtime/frame-clock.ts` 只接收時間戳。固定步消耗餘數。渲染限頻只影響渲染間隔。暫停時保留固定步餘數，停止時捨棄。
- `game/runtime` 定義固定步輸入與移動規則。`game/events` 定義戰鬥、技能、掉落及劇情事件。單局每次交付都替換原事件陣列，保留連擊群組身分。過場事件排在戰鬥事件之後。
- Renderer 僅以 `import type` 讀取 `@game/presentation`。Web 可由 `@game` 取得完整的命令與快照型別。兩者的可編譯樣本分別在 [Renderer](../src/renderer/presentation.spec.ts) 與 [Web](../src/web/adapters/game-session.spec.ts)。
- 關卡模擬能力見 [rules.ts](../src/game/stages/rules.ts)。[純關卡註冊](../src/game/stages/registry.ts)管理城堡、沉船與劇情別名。[單局註冊表](../src/game/stages/gameplay-registry.ts)合併其餘關卡與特殊模式。只有[場景入口](../src/web/adapters/battle/stages/registry.ts)掛載畫面。[stage-view.ts](../src/renderer/stages/stage-view.ts) 保存 Three.js 介面。
- [共用劇情](../src/game/story/index.ts)定義控制器、地圖和指令。每局獨立建立控制器。死亡結算在當步通知劇情，繪製只讀取結果。

### 尚未搬移的 Feature-Sliced Design 目錄

- 分層由低到高：`shared`、`entities`、`features`、`widgets`、`pages`、`app`。
- 上層可以引用下層。下層不可引用上層。
- 同層的 slice 不互相引用。需要組合時，由較高層組合。
- 外部只透過 slice 的 `index.ts` 引用。
- 頁面優先。只有一處使用的流程留在該頁面，不建立空的 feature 或 widget。
- 使用路徑別名：`@app/*`、`@pages/*`、`@widgets/*`、`@features/*`、`@entities/*`、`@shared/*`。
- Slice 的 `data/` segment 只供同一 slice 的 `model/` 匯入。外部透過公開介面使用資料規則或型別。
- `scripts/check-boundaries.mjs` 檢查以上規則。

## AD-3 渲染

- 3D 場景與戰鬥只使用 Three.js。精靈以面向鏡頭的平面呈現。
- 不使用 PixiJS。原作用 PixiJS 處理的 2D 疊層，改用 Angular DOM 介面或 Canvas 2D。
- 渲染器與遊戲迴圈是一般 TypeScript 類別，不依賴 Angular。
- 遊戲迴圈在 Angular change detection 之外執行。介面以節流方式從遊戲狀態更新 signals。

## AD-4 遊戲資料

- 職業、技能、怪物、物品、卡片、關卡與天賦等靜態資料，由原作 bundle 擷取。
- 職業、技能、怪物、關卡、角色、物品、裝備、倉庫、卡片、寶石、局內道具、天賦、難度、狀態效果、寵物、外觀與成就的資料已移到 `src/game/`。禁止在 `src/` 建立 `*.data.ts`。
- JSON 資料存於各領域的 `data/*.data.json`。在 `$source` 記錄來源 bundle 和識別名稱。在 `$schema` 指向同目錄的 JSON Schema。
- Zod Schema 放在 `data/` 上一層的 `*.schema.ts`。以 `z.infer` 匯出資料型別，由 `pnpm run generate:data-schemas` 產生 JSON Schema。
- 新領域由 `*.catalog.ts` 靜態讀取 JSON。固定識別碼放在 `*.constants.ts`，衍生效果放在 `*.rules.ts`。正式程式以 `import type` 取用型別。資料驗證在建置和測試時執行。
- 依語系顯示的資料欄位保存語言 key。語系文字放在 `public/locales/`。
- `docs/data-baseline.json` 記錄各遷移階段的資料指紋。D2～D7 遷移時比對原數值。
- 數值規則寫成純函式，並附上單元測試。

### 列舉型別

- 具名字串列舉使用 `as const` 物件與同名型別。由常數推導所有合法值。公開入口需同時提供值與型別，`@game/presentation` 仍然只提供型別。
- 以 [ActionEvent](../src/engine/ai/combat-action/index.ts) 為例，宣告 `export type ActionEvent = (typeof ActionEvent)[keyof typeof ActionEvent]`。程式可使用 `ActionEvent.OnHit`。欄位選取、物件聯集和數字倍率維持原本型別。
- 常數物件的 key 使用 PascalCase。value 沿用存檔及靜態資料使用的值。
- 正式程式以常數比較。靜態資料可保留原值，由 TypeScript 驗證。
- 職業識別碼由 `game/jobs` 持有。未搬移的同層實體僅透過已登記的 `entities/job/@x/<slice>` 引用職業識別碼。其他職業資料由上層使用公開介面組合。
- [卡片、寶石與局內道具](../../docs/battle-fsd-split/T23-CARDS.md)各自維護規則和測試。Web 與已登記的轉接檔從 `@game/items` 引用這三個領域。寶石顯示格式與道具提示文字留在 Angular。
- [天賦、難度與狀態效果](../../docs/battle-fsd-split/T23-TALENTS.md)各有獨立入口。舊版轉接檔依序由 `@game/skills`、`@game/stages`、`@game/monsters` 轉匯。`web/adapters/difficulty` 負責讀寫難度偏好。
- [T26 共用屬性與戰鬥公式](../../docs/battle-fsd-split/T26.md)由 `game/characters/stats` 和 `game/combat` 維護。圖鑑使用輕量的素質換算。角色面板、正式戰鬥與訓練場複本經 `@game/stages` 取得完整計算。[T43](../../docs/battle-fsd-split/T43.md) 讓兩頁透過 `BattleSessionHost` 建立各自的單局。兩頁共用 `@web/ui/game-canvas` 與 `@web/ui/arena-panels`。訓練摘要保留開局數值。HUD、DPS 與能力值視窗使用當局狀態。
- [轉職試煉與 T23 盤點](../../docs/battle-fsd-split/T23-CLOSEOUT.md)列出 60 份遊戲資料與三份顯示資料。T44 已將這三份資料移到 `web/ui/wiki` 與 `web/ui/read-changelog`。`game/progression` 維護城堡試煉，從 `@game/stages` 轉匯以免首頁提前載入技能與裝備。[T35](../../docs/battle-fsd-split/T35.md) 將入場、訓練與播放放入 `game/modes`。`game/progression` 計算結算資料，`game/saves/run-session` 判斷快照資格與身分。`web/ui/run-progress` 與 `web/adapters/run-progress` 負責視窗、批次寫入與重試。
- [T36 無畫面驗證](../../docs/battle-fsd-split/T36.md)從公開遊戲入口建立模擬。`pnpm run check` 會在獨立行程驗證七組事件和快照指紋，禁止載入 Angular 或 Three.js。塔樓首次播放與倒轉共用錄製版本設定。
- [戰鬥資料](../../docs/battle-fsd-split/T23-BATTLE-DATA.md)依用途拆分。`game/loot` 依單局規則組合掉落表。`game/run-items` 分開維護基礎目錄與實戰規格。`game/stages/deep_tide_rift` 提供招式設定與落點。`game/talents` 保存逐階效果和觸發順序。
- [地圖、無盡塔與單局存檔](../../docs/battle-fsd-split/T23-RUNS.md)分別在 `game/maps`、`game/modes/endless-tower` 與 `game/saves/run-session` 維護。地圖與無盡塔使用 `@game/stages`。單局存檔與入場裝備驗證使用 `@game`。
- `@web/adapters/storage` 提供 `StoragePort` 和塔內倍速與重播讀寫。`entities/tower/index.ts` 轉匯六個函式。`shared/lib/storage/browser-storage.ts` 沿用瀏覽器實作並轉匯介面。遊戲核心只處理重播內容及保留規則。
- [寵物、外觀與成就](../../docs/battle-fsd-split/T23-COLLECTIONS.md)分別在 `game/pets`、`game/cosmetics` 與 `game/achievements` 維護。Web 與舊入口透過 `@game/inventory` 取得帳號收藏及成就規則。瀏覽器負責存檔讀寫與素材載入。
- `game/inventory` 透過 `game/equipment` 的公開入口修補零值詞條。舊版 `entities/account-stash/api` 負責讀寫。詳見[搬移清單](../../docs/battle-fsd-split/T23-INVENTORY.md)。

## AD-5 素材

- 素材不複製進本專案。`game-assets` 是指向 `../ro-survivors-frontend-2026-12-02/assets` 的符號連結。
- 標題背景在原作的 `splash/`，不在 `assets/`。`game-splash` 是指向它的符號連結，處理方式與 `game-assets` 相同。
- 開發建置把素材複製到 `assets/`。正式建置不含素材，部署時另外合併。
- 程式以 `assets/manifest.json` 為素材索引。

## AD-6 存檔

- 進度鍵與原作相同：`ro-survivors.characters.v1`、`account.v1`、`achievements.v1`、`pets.v1`、`cosmetics.v1`、`run.v1.<id>`、`stages-seen.v1.<id>`。
- 設定鍵是 `ro-survivors:settings`。
- 匯出匯入格式與原作 `save-transfer.js` 相容（`ro-survivors-save` v1）。
- `web/adapters/storage/browser-storage.ts` 在操作時取得 `localStorage`。舊 `shared/lib/storage` 只保留轉接。

## AD-7 語系

- 支援原作的五種語系：`es`、`en`、`zh-TW`、`pt-BR`、`ja`。
- 語系服務先讀取玩家設定。繁體中文是預設與多層 key 的後備語系。
- `public/locales/<語系>/<領域>.json` 保存多層 key。啟動載入全域領域。路由 resolver 在進入頁面前載入頁面所需的領域。
- 遷移期間，原文呼叫沿用從原作 bundle 擷取的字典。各階段見 [翻譯計畫](../../docs/i18n-keys/PLAN.md)。

## AD-8 單機範圍

- 沒有後端。
- 不實作線上帳號、聊天、好友、組隊、交易、郵件、排行榜、反作弊、維護公告與遙測。
- 無盡之塔的重播只播放本機紀錄。

## AD-9 單機版新增的儲存鍵

- 原作的配裝方案只存在伺服器。單機版改存本機鍵 `ro-survivors.presets.v1`。
- 這個鍵不屬於原作的進度白名單。匯出檔不包含它，以免原作拒絕匯入。
- 節慶轉蛋的本機紀錄存在 `ro-survivors.festival.v1`（最多 50 筆）。原作沒有這個鍵，所以它同樣不在匯出檔中。
- 無盡之塔的本機重播存在 `ro-survivors.tower-replays.v1`（每個角色最多 5 筆）。原作的重播來自伺服器，沒有這個本機鍵，所以它也不在匯出檔中。塔內倍速沿用原作的 `ro-survivors:tower-speed`。
