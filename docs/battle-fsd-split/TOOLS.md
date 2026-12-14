# T00 唯讀盤點｜T10–T12 工具、建置、資料與 QA

[T44](T44.md) 已調整版本讀取、主題、語系、PWA 離線 API、資料來源與測試路徑。靜態資料工具只接受遊戲領域和核定的 Web 目錄。[T50](T50.md) 已將開發、正式建置、密度測試與版本產生器切至 `src/web/`。[T51](T51.md) 已移除舊架構規則，並更新語系掃描、存檔樣本與步進量測入口。以下保留各批盤點基準。

盤點基準為 `ea693a5b`。任務依外層 `docs/battle-fsd-split/TASK.md` 第 2、3、5 節及 `PLAN.md` 第 2、3、6、7、9 節。下文的程式路徑以 `ro-survivors-ng/` 為根目錄。開工時工作樹已有外層 `docs/battle-fsd-split/PLAN.md` 修改及未追蹤的 `TASK.md`。本報告採用這兩份工作樹文件。交件前唯讀狀態檢查另列出未追蹤的 `docs/battle-fsd-split/BASELINE.md`。該檔未納入本輪資料來源。

## T41 非戰鬥規則

`scripts/measure-gear-score.mjs` 從 `src/game/equipment/index.ts` 取得 `canJobEquipItem`。裝備分數及效果量測均已移除 Angular 編譯器預載。跨層測試 `scripts/combat-stats.test.mjs` 保留原使用端，核對面板、圖鑑、戰鬥和訓練的數值。執行方式及結果見 [T41](T41.md)。

## T36 無畫面整合

1. 在 `ro-survivors-ng/` 執行 `node scripts/check-headless-battle.mjs`。工具在載入基準前檢查 ESM 與 CommonJS 的套件名稱和解析路徑。載入 Angular 或 Three.js 時，工具回報來源並失敗。`pnpm run check` 會在獨立行程執行同一檢查。
2. 若需查看各樣本的 SHA-256，執行 `node scripts/battle-arena-baseline.mjs`。驗證時保留既有 JSON。兩份塔樓錄製另測所有播放倍率與倒轉。
3. 執行 `node qa/battle-step-profile.mjs` 比對固定步。執行 `node qa/battle-story-profile.mjs` 比對劇情時序。後者會另載入 Angular 場次以測試宿主回呼。詳見 [T36](T36.md)。

## T35 單局與存檔

在 `ro-survivors-ng/` 執行 `pnpm exec vitest run --config vitest.core.config.mjs src/game/modes/run-modes.spec.ts`，可單獨驗證版本、續玩、亂數、錄製、倒轉與持久化條件。`pnpm run check` 另含 Angular 結算交易失敗與重試測試。

正式建置完成後，以 `python3 qa/serve.py dist/ro-survivors-ng/browser 0 --personal-cosmetics-dir game-assets/personal-cosmetics` 啟動本機伺服器。以輸出的連接埠執行 `node qa/battle-modes-smoke.mjs <port>`。腳本在隔離 Chrome 建立角色，依序驗證正常離場、續玩、自動存檔、舊重播操作及訓練場進出。結束後關閉伺服器。舊重播省略 `tickRate`，首領版本固定為 16。

## T33 戰鬥核心

[逐檔對照](T33-FILES.md)列出模擬器與各領域檔案。`battle-arena-baseline.mjs`、`combat-stats.test.mjs` 和 `measure-gear-effects.mjs` 改載入 `src/game/runtime/battle-simulator.ts`。`measure-gear-score.mjs` 改載入 `src/game/loot/loot-system.ts`。`check-static-data.test.mjs` 直接驗證遊戲的技能與選卡，並檢查共用戰鬥流程的關卡依賴。[T36](T36.md) 已將基準工具改接正式模式入口並移除 Angular 編譯器預載。

## T30 關卡與劇情

- `node qa/battle-story-profile.mjs` 會讀取 T04 同步繪製基準，核對兩關各三種排程。輸出格式和 T04 不同，請使用腳本內的斷言。詳見[步序紀錄](STORY.md)。
- `node scripts/battle-arena-baseline.mjs` 透過遊戲的關卡入口取得劇情能力。模擬器與劇情規則載入關卡畫面的情形由 `scripts/check-static-data.test.mjs` 檢查。
- 對本機 QA 伺服器執行 `node qa/battle-page-smoke.mjs <port>`。隔離的測試角色會依序進入沉船與城堡，核對焦點、Escape 及換句。

## T25 公開入口與資料工具

[整合驗收](T25.md)核對 67 組轉接來源與目標。`pnpm run check:architecture` 會以 `STALE_BRIDGE` 回報失效登記。`node --test scripts/*.test.mjs` 包含完整工具測試。

- 戰鬥基準由 `src/engine/index.ts` 取得 `createLcg`。裝備效果與評分工具由同一入口取得 `createMulberry32`。評分工具使用 `src/game/equipment/index.ts` 匯出的 `FORGE_PILOT`。
- 在 `ro-survivors-ng/` 執行 `node scripts/boss-audit/extract-boss-attacks.cjs`。工具讀取本機原作的指定區段及現行怪物資料。若宣告缺失或語法不完整，工具會停止。成功時輸出 JSON 到標準輸出。實測取得 232 筆，含歷史清冊全部 220 筆。未覆寫歷史檔案。

## T26 屬性與戰鬥公式

在 `ro-survivors-ng/` 執行 `node --test scripts/combat-stats.test.mjs`。測試透過現行載入器，在同一組配裝上呼叫角色面板、圖鑑、正式模擬器與訓練複本。它也檢查複本修改不影響原角色。`pnpm run check` 會執行核心測試與轉接邊界測試。上述跨使用端測試由 `node --test scripts/*.test.mjs` 另跑。詳見 [T26](T26.md)。

## T23 轉職試煉與收尾

[第八批](T23-CLOSEOUT.md)在 `docs/data-baseline.json` 與 `scripts/required-baseline-ids.json` 加入 `progression.promotionTrial`，保留前 96 組指紋。`scripts/required-data-tables.json` 已含此表，維持 63 份。`scripts/check-static-data.test.mjs` 核對資料位置、遊戲程式讀取入口和試煉轉接。T44 搬移百科與更新紀錄後移除三個舊路徑例外。

## T23 戰鬥資料、深潮攻擊與天賦效果

[第七批](T23-BATTLE-DATA.md)將 `required-data-tables.json` 的 `battle-tables` 拆成 `monster-drops` 與 `run-item-specs`。`data-localization-exceptions.json` 的天賦武器類別改用新路徑。`required-baseline-ids.json` 新增掉落別名、追加裝備及深潮招式指紋。共驗證 63 份資料與 96 組指紋。`check-static-data.test.mjs` 核對四個戰場轉接檔各自允許的別名。

## T23 地圖、無盡塔與單局存檔

[第六批搬移清單](T23-RUNS.md)列出六份資料及舊入口。`scripts/battle-arena-baseline.mjs` 直接使用無盡塔與單局存檔的遊戲入口。`scripts/boss-audit/extract-boss-attacks.cjs` 改讀 `src/game/modes/endless-tower/data/tower-catalog.data.json`。`docs/data-baseline.json` 只變更六筆來源路徑。架構測試涵蓋遊戲與 Web 儲存入口，拒絕舊入口使用相對路徑或直接執行匯入。

## T23 寵物、外觀與成就

[第五批搬移清單](T23-COLLECTIONS.md)記錄四份既有資料、兩份新增資料及公開入口。`scripts/required-data-tables.json` 與 `scripts/required-baseline-ids.json` 已登記寵物訓練設定與塔樓染色。`scripts/data-localization-exceptions.json` 的外觀路徑同步更新。現有 62 份資料與 93 組指紋。

## T23 天賦、難度與狀態效果

[第四批搬移清單](T23-TALENTS.md)列出六份資料和三個舊入口。`scripts/battle-arena-baseline.mjs` 與 `scripts/measure-gear-effects.mjs` 從 `src/game/difficulty/index.ts` 讀取預設難度。`scripts/data-localization-exceptions.json` 的天賦路徑已更新。九筆指紋只調整來源路徑。資料總數維持 60 份，指紋維持 91 組。

## T23 卡片、寶石與局內道具

[第三批搬移清單](T23-CARDS.md)列出三個領域及其舊入口。`scripts/required-data-tables.json` 登記搬移後的五份資料和新增的寶箱目錄。`scripts/required-baseline-ids.json` 加入 `run-items.chest`。目前共驗證 60 份 JSON 與 91 組指紋。

## T23 物品、裝備與倉庫

[第二批搬移清單](T23-INVENTORY.md)列出三個領域的目錄、儲存責任和匯出名稱。戰鬥基準與裝備效果量測透過 `src/game/inventory/index.ts` 載入倉庫。裝備效果與分數量測使用 `src/game/items/index.ts` 和 `src/game/equipment/index.ts`。移除兩個跨實體的 `@x` 例外。更新資料語系清單與五筆指紋來源。

## T23 五個領域的資料與工具

[領域入口與匯出清單](T23.md)列出搬移後的查找位置。選卡測試、戰鬥基準、裝備效果與分數量測改讀對應的 `src/game/<領域>/index.ts`。同步更新首領攻擊擷取工具、技能等級擷取說明與語系例外清單。90 組指紋只更新 29 筆 `source`。下方先前各批的數字保留當時的基準。

[邊界測試](../../ro-survivors-ng/scripts/check-static-data.test.mjs)核對共用設定中的八個精確別名、遊戲根入口與畫面型別入口。測試使用 TypeScript 解析合法轉匯和 Web 匯入，並拒絕錯誤目標、未登記轉匯、跨模組相對路徑及深層匯入。Renderer 仍限用 `@game/presentation` 型別。

## T23 裝備資料切換

裝備資料切換時，正式資料有 59 份 JSON，來源樹的 `*.data.ts` 已清空。下方 T12 與 T00 數字保留當時的基準。架構檢查以 `LEGACY_DATA_FILE` 拒絕舊命名。語系檢查直接探索資料檔。新增資料表時同步登記 `scripts/required-data-tables.json`。

- `FORGE_QUALITIES` 指紋讀取 `src/game/equipment/data/forge-qualities.data.json`。七個存檔值與品質名稱由 `forge-qualities.schema.ts` 配對驗證。
- `FORGE_SHIELD_EFFECTS` 指紋讀取 `src/game/equipment/forge-shield.rules.ts` 的衍生結果。裝備量測工具從 `src/game/equipment/forge.catalog.ts` 讀取試行設定。
- 精煉表的八組指紋改讀 `src/game/equipment/data/forge-tables.data.json`。原本的部位詞綴資料與 Schema 已遷入 `src/game/items/`。90 組基準只改十個來源路徑。

## T12 更新與切換清單

在 `ro-survivors-ng/` 先執行 `node --test scripts/*.test.mjs`，再執行 `pnpm run check`。前者涵蓋 48 項工具測試，包括語系、量測與指紋反例。後者包含正式建置與 Angular 測試。下方唯讀基準保留搬移前的數據。

| 批次 | 路徑及驗證 |
| --- | --- |
| T12 | `check-data-localization.mjs` 獨立探索 58 份 JSON 及 2 份 TypeScript 資料。根層來源與編輯器欄位不顯示。[T41](T41-WEAPON-TYPES.md) 已清空 `data-localization-exceptions.json`。現行檢查涵蓋 63 份資料，並拒絕 JSON 的韓文鍵與遊戲規則內的韓文識別碼。 |
| T20、T35 | `load-static-module.mjs` 依 TypeScript 設定解析，無效本機別名直接失敗。T25 已將戰鬥基準及兩支裝備量測工具改接引擎亂數公開入口。[T36](T36.md) 已改接正式單局入口。 |
| T23、T33、T41、T44 | 同批搬移 `data/*.data.json`、`data/*.schema.json` 和 `*.schema.ts`。新領域的 TypeScript Schema 放在 data 目錄的上一層。依 `required-data-tables.json` 檢查 58 個表名。拆表必須同步更新必要表名及對應測試。 |
| 每批資料切換 | `docs/data-baseline.json` 只改來源路徑。以 `required-baseline-ids.json` 核對 90 個必要識別碼，禁止重複或缺漏。執行 `pnpm run check:data`，保留既有數值指紋。 |
| T22、T40 | 重播元件測試已移至 `pages/battle/ui/demo-bar/`。以 `qa/battle-page-smoke.mjs` 核對正式建置。切換頁面時保留路由與 DOM 操作契約。 |

## 唯讀基準

| 檢查 | 本輪結果 |
| --- | --- |
| `node scripts/check-boundaries.mjs` | 通過。掃描 1,170 個來源檔、4,786 條本機依賴。單機 API 掃描 1,202 份來源，介面文字掃描 839 份來源，翻譯目錄有 14,452 個 key。資料語系檢查掃描 0 份，不能當作資料語系已覆蓋的證據。 |
| `node scripts/generate-data-schemas.mjs --check` | 通過。58 份資料與 schema 相符。來源樹有 58 個 `.data.json`、58 個 `.schema.ts`、58 個 `.schema.json`。 |
| `node scripts/check-data-baseline.mjs` | 通過。90 組唯一指紋 ID，涵蓋 48 個來源。兩組從同一支 `forge.data.ts` 取匯出值。其餘來源為 JSON。 |
| `node scripts/battle-arena-baseline.mjs` | 通過。`prontera`、`mvp_arena`、`endless`、`prt_castle`、續玩、60 Hz 塔樓重播、30 Hz 塔樓重播的事件與快照 SHA-256 均相符。T00 當時的工具仍預載 `@angular/compiler`，並出現 Three.js CommonJS 棄用警告。 |
| 建置與測試輸入 | Node 26.13.0。已安裝 Angular builder 22.3.0、TypeScript 6.0.3、Vitest 5.1.2、jsdom 31.0.1。來源有 354 個 `*.spec.ts`、0 個 `*.test.ts`。另有 8 支 Node 工具測試檔，合計 40 個頂層 `test()` 宣告。這些是唯讀計數，未執行測試。現有 `dist/ro-survivors-ng/browser/index.html` 可定位。 |
| 素材與路由 | `game-assets`、`game-splash` 連到外層原作的 `assets/`、`splash/`，兩個目標可讀，素材索引存在。八個延遲路由為 `/`、`/characters`、`/battle`、`/town`、`/training-ground`、`/talents`、`/credits`、`/legal`。萬用路由導回首頁。 |

此工具清單由唯讀盤點產生。整合端另行完成[建置與測試](BASELINE.md)及[瀏覽器量測](PERFORMANCE.md)。程式圖索引仍在 `be472dbc`，依目前工作樹、TypeScript 解析器與程式碼查核。現行 FSD 檢查通過。四模組方向和公開入口仍缺自動檢查，遷移驗證狀態為待實作。

## T10｜架構規則與過渡檢查

### 具體變更點

1. 在 `docs/architecture.md:12` 的 AD-2 記錄雙軌規則。舊 FSD 照常檢查層級、slice、公開入口、資料私有性和兩個 `@x` 例外。新目錄依 PLAN 第 3 節檢查。資料路徑連帶更新 AD-4（`docs/architecture.md:30`）。過渡清單逐筆記載舊公開入口、可轉匯的新公開入口、允許使用端、負責人及移除任務。待使用端切換後在 T51 核對並移除。只在搬移批次新增實際需要的紀錄。
2. 在 `scripts/check-boundaries.mjs:22` 依專案相對路徑分辨舊 FSD、`engine`、`game`、`renderer`、`web` 和啟動入口。在 `validateGraph`（第 46 行）加入四模組方向矩陣、Web 同層頁面隔離及公開入口檢查。舊入口可按清單轉匯新公開入口。新模組不得直接或經轉匯回到舊 FSD。檢查 `src/main.ts` 維持原有啟動限制，T50 再接 `src/web/main.ts → src/web/app`。保留循環檢查。
3. 在 `collectSourceGraph`（第 171 行）保留原始 specifier、型別或執行期種類、實際目標與行號。現在第 208 行排除所有 `src/` 外的目標，會讓套件依賴離開依賴圖。外部禁用判定須在排除前處理。針對 `@angular/*`、`three` 與 `three/*` 等套件根判定。現有 AST 能取得型別匯出、`import('…')` 型別、`import =` 和字面動態匯入。補測副作用匯入及 CommonJS `require`。非字面動態匯入維持診斷。即使新別名還未加入 tsconfig，也應把 `@engine`、`@game`、`@renderer`、`@web/` 和已退場的本機別名識別為本機，避免拼錯時被視為外部套件。維持相對路徑和別名的同一目標解析規則。
4. 跨模組只從登錄的入口取用。`engine` 只依賴自身。`game` 只依賴自身及 `engine`。`renderer` 可讀 `engine` 與遊戲唯讀畫面契約。優先以 `import type` 從明確的 `@game/presentation` 匯入，並檢查該入口的轉匯也遵守契約。`web` 以公開入口使用 Renderer 與遊戲，所需通用運算可呼叫 Engine。Web 的 `app` 可組裝頁面，頁面不能互引。轉接器不引用 UI，共用 UI 不引用具體頁面。Web 透過 Renderer 操作場景。
5. 核心的 DOM、瀏覽器儲存和真實時鐘依賴需另驗證。T10 使用 AST 或可辨識的純契約測試攔下核心對 `window`、`document`、`localStorage`、網路 I/O 及直接以真實時鐘推進模擬的例子。T11 用無 DOM 型別檢查補上漏網案例。以注入的時間戳和種子作正例。保留 `check-boundaries.mjs:230` 後的資料語系、單機 API、介面文字和翻譯檢查。這些工具可使用 Angular 樣板解析器，其依賴與正式核心的依賴分開檢查。
6. `scripts/check-static-data.test.mjs:66` 及第 224 行已有邊界測試。建議將新規則案例集中於 `scripts/check-boundaries.test.mjs`，並明確納入整合入口。抽驗組合輸出時保留現有資料、語系與 UI 測試。以記憶體 graph 快速測方向，再以最小目錄 fixture 測 AST、tsconfig 解析與實檔路徑，確保測的是 CLI 的實際依賴。

目前對 `engine/runtime/a.ts → game/index.ts` 餵入記憶體 graph，只回報兩個 `UNCLASSIFIED_FILE`，沒有方向診斷。排除測試後，舊戰場 `model → stages` 仍有 46 條依賴，`stages → model` 有 80 條。具體例子是 `battle-audio.ts:9` 讀取關卡 registry，以及 `stages/byalan/kraken-encounter.ts:2` 以型別讀取 `battle-state`。T21、T30、T33 須拆開契約與關卡組裝，再切換依賴。

### 測試案例

| 案例 | 預期 |
| --- | --- |
| `engine → game`、`game → renderer/web`、`renderer → web` | 分別以相對路徑、別名及字面動態匯入建例。每一例指出來源、行號及違規目標。 |
| `game` 型別匯入 `three`，`engine` 再匯出 `@angular/core`，核心匯入 `three/addons/…` 或使用 `require('three')` | 即使外部套件未裝、僅匯入型別或使用子路徑，仍有明確禁用診斷。 |
| `renderer` 型別匯入 `@game/presentation`，另測匯入 `@game` 的單局建立器、契約入口轉匯可變執行期 | 第一例通過。後兩例失敗。以 TypeScript fixture 驗證畫面、陣列和事件的可變寫入失敗。 |
| `web/pages/battle → web/pages/training-ground`、`web/adapters → web/ui`、`web/shared → web/pages`、繞過 `@renderer` 深層相對匯入 | 各例失敗。Web app 以字面 `loadComponent` 延遲匯入公開頁面，以及同頁私有檔相對匯入均通過。 |
| 列管的舊 barrel、未列管的舊轉匯、從新目錄回引 `@widgets/*`、拼錯 `@game/presentaton` | 僅第一例通過。過渡項目過期或目標消失時失敗。 |
| 既有 `@entities/job/@x/skill`、合法舊頁至 widget 公開入口、跨 slice 讀 `data/`、schema 執行期匯入 | 前兩例通過，後兩例仍失敗。再測註解和一般字串不形成依賴。 |

## T11｜別名、型別檢查與測試入口

在 `ro-survivors-ng/` 執行 `pnpm run test:core`，可獨立驗證遊戲核心。整合時執行 `pnpm run check`。GitHub Actions 的 [ng-check.yml](../../.github/workflows/ng-check.yml) 使用相同指令。沿用原有的套件與鎖檔。

| 位置 | 用途 |
| --- | --- |
| `tsconfig.json` | `@engine`、`@game` 指向公開入口。T21 啟用 `@game/presentation`。T23 啟用[前五個領域](T23.md)和[物品、裝備與倉庫](T23-INVENTORY.md)的精確別名。T31 啟用 `@renderer`。T42 加入 `@renderer/preview`。兩者均為精確別名。測試遞迴檢查預覽的執行期依賴，避免帶入 Three.js。T32 透過既有 `@web/*` 接入[瀏覽器轉接器](T32.md)。檢查禁止從舊入口深層匯入或透過語系預載塔樓。保留舊別名及 `@app/build-info` 的 generated → fallback 順序。根設定參照兩份核心設定，讓 Vitest 能從核心測試解析別名。 |
| `tsconfig.core.json`、`tsconfig.core.spec.json` | 先檢查正式程式，再檢查測試。兩者使用 ES2022、strict、空的全域型別清單，不載入 DOM，不輸出檔案。 |
| `vitest.core.config.mjs` | Vitest 在 Node 收錄 `src/engine` 與 `src/game` 的 `*.spec.ts` 和 `*.test.ts`。沿用 TypeScript 路徑。找不到測試檔時回傳失敗。 |
| `angular.json`、`tsconfig.spec.json`、`tsconfig.app.json` | Angular 測試排除核心目錄。Angular builder 以 `src/` 為基準，TypeScript 以專案根目錄為基準。正式建置排除兩種測試副檔名。 |
| `scripts/check-boundaries.mjs`、`scripts/check-static-data.test.mjs` | T11 的 12 個過渡入口與後續新增的入口只可透過公開別名轉匯或匯入型別。反例涵蓋已登記入口使用相對路徑的情況。 |
| `package.json`、`scripts/check-test-discovery.test.mjs` | `check` 先執行架構檢查及 `test:core`，再執行指定的工具測試、正式建置與 Angular 測試。清單測試比對兩套工具的實際輸出與來源樹，逐檔檢查歸屬及數量。 |

### 2026-12-13 本機驗證

- 拆分前 Angular 收錄 360 個測試檔。拆分後 Node 收錄 11 個，Angular 收錄 349 個。兩份清單沒有交集，合併後與原清單相同。
- 使用 TypeScript 解析正式與測試設定。兩者都能解析八個延遲載入的頁面、`@engine` 和 `@game`。`@app/build-info` 優先選取產生檔。模擬產生檔不存在時，兩者都選取備援檔。
- [塔樓抽卡測試](../../ro-survivors-ng/src/game/modes/endless-tower/tower-seed.spec.ts) 從 `@engine` 載入亂數函式，驗證重進樓層的抽卡順序。核心共 43 項測試通過。
- 暫時案例確認 Node 沒有 `window` 和 `document`。核心引用 DOM 時，型別檢查失敗。沒有測試檔或只有空測試套件時，Vitest 回傳失敗。故意讓一項核心測試失敗時，`pnpm run check` 回傳 1。驗證後已移除暫時案例。
- `node --test scripts/*.test.mjs` 執行全部 51 項工具測試。`pnpm run check` 只執行其中 28 項。遠端 CI 尚未執行。
- 首次完整檢查時，`meteor_storm` 種子 402 的一項測試逾時。以 `pnpm exec ng test --watch=false --include src/widgets/battle-arena/model/skill-atoms.integration.spec.ts --filter 'meteor_storm.*402'` 重跑，四種組合皆通過。保留原有的 5 秒限制。

## T20 與 T21｜整合驗證

- `pnpm run test:core` 收錄 15 個測試檔。原本的九項戰鬥點擊移動測試已從 Angular 移入 Node。加入合成時間戳、按住跟隨、方位角、格網平手與事件交付測試。
- `pnpm exec tsc --noEmit -p tsconfig.spec.json` 驗證 Web 與 Renderer 樣本。Web 只需提供實際使用的畫面欄位。Renderer 透過 `@game/presentation` 取得唯讀型別。
- 以 TypeScript 編譯器載入 `ea693a5b` 的四份舊宣告，在記憶體中與目前的宣告雙向賦值。14 個型別皆通過，涵蓋 `BattleInput`、`BattleMapBounds`、`BattleEvent`、`BattleState`、`BattleSimulator`、`ArenaInput`、`ArenaConfig`、`ArenaUpdate`、`ArenaHandle`、`RunSnapshotV1`、`RunCheatState`、`StageModule`、`StageSpawningHooks` 與 `StageEncounterHooks`。此項為本機比對。
- `node qa/battle-step-profile.mjs` 的 [36 組樣本](measurements/steps-t20.json) 涵蓋合成時間戳、暫停與長幀。另核對[劇情](STORY.md)與[密度](STRESS.md#t20-與-t21-整合複測)。保留原始基準。

## T12｜固定路徑與逐批切換

每筆切換紀錄使用穩定的用途 ID，列出目前路徑、目標、使用端、切換批次及驗收。搬移原始檔時一併更新使用端。當資料、公開入口或 alias 缺失時，診斷須指出用途 ID、舊路徑或實際解析目標。保留單份正式資料。

| 現行工具路徑 | 具體依賴及應同步改動 | 切換時機 |
| --- | --- | --- |
| `scripts/load-static-module.mjs:8,16,26,33` | 工具共用根 `tsconfig.json` 的解析選項。將 TS 轉成 CommonJS，在記憶體載入 TS／JSON，外部依賴交給 `createRequire`。直接輸入路徑不走 alias。統一正規化專案根。針對本機別名解析失敗、目標不存在及解析到專案外回報來源及 specifier。工具入口用明確的路徑或別名映射，留存 Node 套件載入行為。避免把混合 Web／Renderer barrel 引入純資料載入。 | T12 建驗證；T20、T23、T25、T33 隨身分切換。 |
| `scripts/generate-data-schemas.mjs:9–11,27–66` | 只接受 `src/{entities,features,widgets,pages}/<slice>/data/*.data.json`、`model/*.schema.ts` 及同目錄產物。新 `game/<領域>` 和嵌套關卡的資料會被拒絕，孤立的新 schema 又可能未被辨識。先依核定擁有者配對 `data/`、zod schema 和產物。需要保留在 Web 的更新日誌或圖鑑文字資料，明確列為 Web 擁有者。只接受單一來源、有效 `$schema` 相對路徑、`$source` 與語系 key。保留 `--check` 不寫檔，以及有診斷時不覆寫任何產物。 | T12 建新舊 fixture。T23、T30、T33、T41、T44 與各組資料一起切換。 |
| `scripts/check-data-baseline.mjs:27–58`、`docs/data-baseline.json` | 每筆以 `source + field` 取值，90 筆有 48 個來源。搬移時只改來源欄。保留 ID、模式、count 與 SHA-256。現行依基準本身跑 map，從清單刪一筆仍可能全綠。以遷移清單追蹤 90 個受保護 ID、去重與筆數。資料表來源數和每份表的列數另查核。`numbers` 的 count 為數值葉節點數，不能保證含 ID 的列未減少。 | T12 建完整性斷言；T23、T33、T41 更新來源。 |
| `scripts/check-static-data.test.mjs:125–136` | 選卡使用 `game-assets/manifest.json`、`entities/job/index.ts`、`entities/skill/index.ts`、戰場 `progression/picker-system.ts`、`skills/skill-executor.ts` 及 `pages/battle/model/progression/picker-view.rules.ts`。純選卡查詢與圖示呈現各跟隨擁有者。搬 `resolvePickerCardIcon` 的同批更新工具，不只更新 TS 匯入。 | T21、T23、T33、T40。 |
| `scripts/check-static-data.test.mjs:195–255`、`check-theme-contrast.test.mjs:11,88,101` | 文字比對固定 `features/inspect-gear/model/gear-tooltip.ts`、`shared/ui/overlay/tooltip-content.component.ts`、`widgets/pause-summary/ui/pause-summary.component.ts`、`shared/styles/base.css`、`tokens.css`、`quality-colors.css`、選卡 CSS、兩個正式頁與戰場公開入口及 registry。整體掃描須持續報出唯一組裝者和唯一渲染者，既有 UI zoom、稀有度配色與首領相容測試跟著搬。 | T25、T36、T40、T43、T44、T50。 |
| `scripts/i18n-key-usage.mjs:7–19,22–30,68–73`、`check-i18n-keys.mjs:7`、`i18n-locales.mjs:23` | TS/HTML 已全樹掃描，裸 key 的 K2–K6 判斷及 i18n 設施排除仍硬編舊目錄。移到新目錄時更新適用群組。保留 `public/locales/index.json`、`zh-tw` 後備、五語系的公開目錄和領域。直接呼叫與模板 pipe 應維持掃描。避免新 Web 或純遊戲資料字串落入分類缺口。 | 各搬移批次同步，T44 核對全表。 |
| `scripts/check-data-localization.mjs:7–9,27–44`、`check-ui-text.mjs:8–12,118–154` | 資料語系仍只掃 `model/data/*.ts`。該位置已沒有檔案，兩筆舊資料例外未進入驗證。介面文字有七筆檔案例外，含 `src/index.html`。把應受檢的資料種類與已退場的舊 TS 規則分清楚。更新現行檔案例外或移除已消失項目。讓例外目標消失能被判定，避免只看成功訊息。 | T12 核定涵蓋範圍，T23、T40、T44、T50 同步移轉。 |
| `scripts/check-offline-api.mjs:14–41,127–150`、`check-offline-api.test.mjs:36` | 同源例外以檔案路徑、呼叫式與次數管制。涉及語系 loader、PWA worker-channel、素材 manifest、STR 動畫、調色盤、音效、戰場 session 及地形。搬移時以對應新 owner 更新舊條目。保留同形態只有指定檔案與次數可通過，避免泛化允許動態 fetch。 | T31、T32、T34、T37、T42、T44、T50。 |
| `scripts/check-ui-click-audio.mjs:6`、`extract-name-dictionaries.mjs:72–76`、`extract-skill-levels.mjs:2,63`、`wiki-coverage.py:2–4` | 介面音效讀 `click-tick-rules.ts`；名稱字典寫 `shared/lib/i18n/data/recovered-names.ts`；技能等級工具輸出要與日後 skill data 目錄一致；圖鑑覆蓋文件範例指舊 `src/widgets/wiki`。連同使用說明、輸出預設及對應的擁有者一起搬。 | T23、T32、T41、T44。 |
| `scripts/battle-arena-baseline.mjs` | 只載入 `game`、`game/stages`、`game/characters` 和 `game/inventory` 的公開入口。`scripts/check-headless-battle.mjs` 檢查七組指紋與執行期依賴。 | [T36 已切換](T36.md)。 |
| `scripts/measure-gear-effects.mjs:31–39`、`measure-gear-score.mjs:103–111,285` | 兩者預載 Angular 編譯器。效果量測載入角色、難度、道具、倉庫、亂數和 simulator。分數量測還讀 stage、掉落、forge 及 `character-panel.rules.ts`。分數工具另以外層裝備計畫作曲線輸入。將戰鬥和數值查詢接到純入口，同步維持現行固定種子、參數、輸出欄位及量測測試。T04／T45／T53 的效能負載另按 PLAN 第 8.1 節維持固定樣本。 | T20、T23、T26、T33、T36、T41。 |
| `angular.json:14,20–30,56–75`、`src/main.ts`、`src/index.html`、`src/styles.css` | `sourceRoot: "src"` 可涵蓋四模組。現在 `browser` 和 style 指舊路徑，`index` 和產物路徑未顯式設定。T50 同時指定 `src/web/main.ts`、`src/web/index.html`、`src/web/styles.css`。保持公開 `index.html`、根 base href、開發與正式資產差異、樣式相對 import、正式輸出 `dist/ro-survivors-ng/browser`。開發 `game-assets` 設 `followSymlinks`，`game-splash` 是獨立輸入。正式只複製 `public/`。 | T11 保持；T50 切換。 |
| `scripts/write-build-info.mjs:12–48`、`tsconfig.json:18`、`.gitignore:45–47`、`public/sw.js:7–13` | prestart、prebuild、pretest 會寫 `src/app/build-info.generated.ts` 與 `public/build-info.json`。產生 TS 型別引用舊 `@shared/ui`。淺層或缺 Git 歷史時用更新日誌 JSON。T50 同步更新 generated／fallback、型別入口、gitignore、更新日誌來源與 PWA 消費端。維持 `public/build-info.json`、`index.html`、`assets/`、`locales/` 及 SW 範圍的公開契約。 | T44 更新日誌擁有者先交接；T50 同批切換。 |
| `qa/serve.py:20–23,110–133,164–235`、`qa/serve-original.py:134`、`qa/README.md:7,31–39` | QA 預設建置目錄為 `dist/ro-survivors-ng/browser`，素材預設直接取外層原作。傳 `--assets-dir` 時，`/splash/` 取其父層的 splash。伺服器現已包含 training-ground，README 路由列表漏寫。保留 dev 掛載與 8 路由重整。T52 另在只含 release 產物的環境啟動服務，直接讀產物內的 `assets/` 及 `splash/`，避免外層掛載掩蓋發行缺檔。本機造型維持顯式選用 `catalog.json`。 | T12 固定參數、補 QA 路徑測試；T50 複核；T52 驗證獨立產物。 |
| `qa/compare-battle.mjs:19–21,44–47`、`compare-screens.mjs:18–20,54–57`、`tower-continue-floor.mjs:15–16`、`play-through-expansion.mjs:32–33`、`zoom-audit.mjs:4–5` | 五支工具共同讀舊 `src/features/save-transfer/test-data/original-browser-export.json`。另有 Angular 匯入整合測試用相對路徑讀相同 fixture。建議先固定 fixture 的單一歸屬並讓兩種 runner 共用。比較腳本保留 `QA_DIST`／`--dist`、`QA_SAVE`／`--save`，其餘入口用同一專案根解析預設值。URL 型 QA（play-through、i18n-screens、picker-card-layout、wiki-audit）應維持現有路由、選擇器與開發測試介面。 | T35、T41、T44 隨存檔工具切換；T50 驗路由；T52 核對正式輸出。 |

### 測試案例

| 案例 | 預期 |
| --- | --- |
| 同一 schema fixture 同時含合法舊 slice 和新 `game/skills` 三件組；另建嵌套關卡及 Web 資料 | 每份恰檢查一次。缺 zod schema、缺產物、過期產物、錯 `$schema`、缺 `$source` 或缺繁中 key 均失敗。`--check` 執行前後文件位元組相同。 |
| 保留舊 schema 或產物，移走資料；同一資料 ID 在新舊路徑各佔一份 | 孤立檔與重複登錄均報錯。清除資料三件組時，應由盤點清單筆數或必要來源斷言偵測缺漏。 |
| 本機別名不存在、映射到已刪檔、映射到另一個深層路徑和有效資料 alias | 前三例列出來源及 specifier 並失敗。有效 alias 往返 TS／JSON 成功。不同執行目錄下解析同一工具入口結果一致。 |
| 單純搬移 `docs/data-baseline.json` 的 `source`；刪掉一筆清單、複製 ID、刪資料列、改列序或數值 | 僅搬移路徑時維持 90 ID、count 和 SHA。其他情境依 ID 集合、資料列數或指紋不符失敗。翻譯欄位搬移仍按既有 numbers／values 模式驗收。 |
| 將 K5 戰鬥 key 與 K6 圖鑑 key 各搬一份到新目錄，刪掉繁中譯文；搬移外部模板、資料例外及可用同源素材請求 | 缺 key 與過期例外被報出。新舊掃描提供受檢筆數或案例證據。有效的同源 fetch 可通過。把同一呼叫搬到未列管檔、增加一次或改成遠端時應失敗。 |
| 選卡基準逐職業檢查圖示存在，已保存手牌的過期圖示可修復；戰場七組摘要與量測固定種子重跑 | 圖示及技能候選數可對照。搬移不改既有事件、快照或指紋。T36 另由無 Angular 編譯器、Three.js 的依賴檢查驗證入口。 |
| 用合成建置樹和合成 fixture 驗 `qa/serve.py` 與共用路徑 | 缺 `index.html`、缺素材 manifest 及不存在的 fixture 立即失敗。正例涵蓋八條路由重整、素材及 splash、五語系、PWA 回退和本機造型索引。不存在的素材／靜態檔應回傳 404。檢查輸出沒有指回原工作樹的符號連結。 |
| 淺層 Git 歷史執行版本資訊產生器的隔離 fixture，再用 T50 新入口讀生成物與 fallback | TS 與公開 JSON 的 commit 和 version 相符。保留更新日誌備援，勿產生兩份有作用的啟動檔。缺素材的 T52 隔離發布要失敗並保留上一次成功產物。 |

此段保留 T00 的唯讀盤點結果。後續驗證見上方 T11 與 [TASK 第 6 節](TASK.md)。
