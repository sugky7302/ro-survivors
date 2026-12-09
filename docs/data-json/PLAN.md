# 靜態資料改用 JSON 計畫

## 1. 目標

- 把 `ro-survivors-ng/src/**/model/data/*.ts` 的靜態資料改存成 JSON，讓資料和邏輯分開。
- 資料中需要翻譯的文字改存成翻譯 key。系統依目前語系，把 key 渲染成文字。
- 語系文字改成依語言分開的 JSON，放在 `public/` 按需載入。

## 2. 已確認的決策（2026-12-08，使用者選擇方案 1）

1. 每個 `*.data.ts` 改成同名的 `*.data.json`，放在各 slice 的 `data/` segment，例如 `src/entities/monster/model/data/monsters.data.ts` → `src/entities/monster/data/monsters.data.json`。不放在 `model/` 裡面。
2. JSON 用 `import` 靜態匯入，載入方式維持同步。不用 fetch 讀取。
3. 需要翻譯的文字一律存成翻譯 key，不存文字本身。
4. 資料中需要依語系顯示的文字，一律存成新的翻譯 key（例如 `skill.firebolt.name`），不存任何語言的原文。語系文字依語言與領域分檔，放在 `public/locales/<語系>/<領域>.json`，格式與載入方式見 `docs/i18n-keys/PLAN.md`。
5. 每一類資料都有 zod schema（2026-12-08 使用者同意）。zod schema 是唯一來源：TypeScript 型別用 `z.infer` 產生，JSON Schema 檔用 `z.toJSONSchema` 產生。測試時用 zod 驗證所有 JSON。
6. 原作來源註解改放在 `"$source"` 欄位。

## 3. 規格

### 3.1 目錄

| 位置 | 內容 |
|---|---|
| `src/<layer>/<slice>/data/*.data.json` | 靜態資料。`entities` 以外的 slice（例如 `pages/battle`）也用相同規則 |
| `src/<layer>/<slice>/model/*.schema.ts` | 該資料的 zod schema，同時匯出 `z.infer` 型別 |
| `src/<layer>/<slice>/data/*.schema.json` | 由 zod schema 產生的 JSON Schema，讓 JSON 檔用 `$schema` 指向它，編輯時有自動完成與錯誤提示。不可手動修改 |
| `src/<layer>/<slice>/model/` | 型別、讀取資料的函式與邏輯。資料檔中的邏輯要移到這裡 |
| `public/locales/<語系>/<領域>.json` | 語系文字，依領域分檔（例如 `skill.json`、`equipment.json`），檔內為多層 JSON |

`scripts/check-boundaries.mjs` 要允許 `data` segment。`data` 只能被同一個 slice 的 `model` 匯入，不能從 slice 的 `index.ts` 直接匯出。

### 3.2 翻譯 key

- 格式：`<分類>.<id>.<欄位>`，例如 `skill.firebolt.name`、`skill.firebolt.desc`、`monster.poring.name`。
- 文字中的變數用 `{名稱}` 佔位，例如 `skill.firebolt.rank`：`"+{n}% 傷害"`。
- 繁體中文是預設與後備語系。`zh-tw/` 下的領域檔必須包含所有 key。其他語言缺少 key 時，改用繁體中文顯示。
- 介面上固定的文字（不在資料檔裡的）不在這次範圍內，仍沿用現有的翻譯方式。

### 3.3 驗證

- 靜態資料只在測試與建置時驗證，執行時不驗證，以免拖慢啟動。
- 產生 JSON Schema 的腳本要有檢查模式：產生的結果和 repo 中的檔案不同時，測試失敗。
- 存檔驗證（`isCharacterRosterV1` 等）維持現狀，不換成 zod。存檔格式改版時再一起更換。

- 每一類資料的 schema 測試：讀取 JSON，用 schema 驗證，錯誤時列出檔案與欄位。
- 翻譯 key 測試：資料中每個 key 都必須存在於 `zh-tw/` 對應的領域檔。
- 渲染回歸測試：遷移前先記錄每筆資料在 5 種語言下的顯示文字。遷移後顯示文字必須完全相同。

## 4. 階段

| 階段 | 內容 |
|---|---|
| D0 | 第 245 批交件。完成靜態 JSON 匯入、zod 驗證、JSON Schema 產生、`data` 邊界及回歸快照。以 `skill-pools` 示範。 |
| D1 | 翻譯 key 系統：由 `docs/i18n-keys/PLAN.md` 的 K0、K1 完成，這裡不重複實作 |
| D2 | 第 252 批交件。怪物目錄、屬性、卡片掉落、金字塔與擴充資料改用 JSON，並同步遷移 K7 的怪物文字。 |
| D3 | 第 254 批交件。技能目錄、等級表、百科後設與註冊表改用 JSON，技能池由 D0 交件。同步遷移 K7 的技能文字。 |
| D4 | 第 253 批交件。天賦節點、分支、職業與角色職業參照改用 JSON。同步遷移 K7 的天賦與職業文字。 |
| D5 | 第 255 批交件。關卡、波次、難度、無盡之塔、地圖和快照關卡清單改用 JSON，並遷移 K7 的顯示文字。 |
| D6 | 第 256 批交件。道具、卡片、珠寶、裝備、寵物、外觀、成就及背包目錄改用 JSON。符文與符文之語由第 251 批處理。 |
| D7 | 第 257 批交件。戰鬥掉落、局內道具、進階天賦鉤子、技能規格與擴充異常狀態改用 JSON。 |
| D8 | 第 258 批交件。角色名稱過濾、節慶頭目快照、兩份百科表格及鑄造的精煉與詞綴表改用 JSON。更新紀錄分兩份語系片段。品質表連同符文孔位留給第 251 批後處理。第 268 批移除 `catalogSource`，顯示名稱與說明直接使用領域 key。 |

每個階段各自 commit。每次 commit 前，完整測試和渲染回歸測試都必須通過。

## 5. 使用方式

1. 遷移一份資料時，先將該資料的來源和匯出欄位登錄到 `ro-survivors-ng/docs/data-baseline.json`。用 `node scripts/check-data-baseline.mjs --write` 擷取遷移前的基準。
2. 在 slice 的 `model/<名稱>.schema.ts` 預設匯出 zod schema。由 `z.infer` 匯出型別。在 `data/<名稱>.data.json` 保存資料、`$source` 及 `"$schema": "./<名稱>.schema.json"`。
3. 從同 slice 的 `model/` 靜態匯入資料。用 `import type` 引入 schema 推導的型別。執行期間直接查讀資料。
4. 在 `ro-survivors-ng/` 執行 `pnpm run generate:data-schemas`。將產生檔和資料提交在同一份變更。
5. 將快照的來源和欄位指向遷移後的資料。以 `pnpm run check:data` 確認 JSON、JSON Schema 和原資料指紋都相符。

數值快照保存每個欄位的路徑和數值。完整值快照也保留 ID 和陣列順序。`skill-pools` 用完整值快照確認九個職業的選卡順序一致。其他已登錄表格涵蓋怪物、技能、職業、天賦、關卡、無盡之塔、裝備、卡片、寵物、成就和戰鬥資料。含語系文字的後續遷移另用 K0／K1 比對五語系顯示。

## 6. 使用者決定與偏離原作

| 日期 | 需求 | 和原作差異 | 實作 commit | 狀態 |
| --- | --- | --- | --- | --- |
| 2026-12-08 | 技能、怪物、道具等資料只保存穩定的翻譯 key。 | 依資料 ID 組合多層 key，與靜態 JSON 遷移一起執行。 | 待實作 | D2～D8 已交件。第 268 批完成 K8 |
| 2026-12-08 | 靜態資料改用 slice 下的 `*.data.json`，以靜態 import 讀取。原作來源寫入 `$source`。 | 新版將資料與規則分開。語系文字另存領域檔。 | [01724d3](https://github.com/sugky7302/ro-survivors/commit/01724d33f57c12a85b366cb83402e53d39bf1a70)、[eec7c10](https://github.com/sugky7302/ro-survivors/commit/eec7c10620138a87bc0ac30e8e272af1fb673778)、[e7431e2](https://github.com/sugky7302/ro-survivors/commit/e7431e203b3170967ca61f7e7149a625c8b832c5)（規格） | D0、D2～D8 已交件。符文及含符文孔位的品質表另案 |
| 2026-12-08 | 以 zod schema 驗證各類資料並產生 TypeScript 型別與 JSON Schema。 | 新版以同一份 schema 為來源。測試和建置驗證資料。 | [1c31c47](https://github.com/sugky7302/ro-survivors/commit/1c31c47dcb6eb813680c509247c83e85c4469efa)（規格） | 已交件（第 245 批） |
| 2026-12-08 | 靜態資料遷移共用語言 key 載入與驗證機制。 | D1 由 K0、K1 提供。同一套目錄供介面和資料使用。 | [259a21d](https://github.com/sugky7302/ro-survivors/commit/259a21de8288909cb123d9aa9e200bb522bd46a5) | 已完成（D1） |
| 2026-12-08 | 以靜態 JSON 遷移怪物、技能、天賦、職業、關卡、波次、難度及無盡之塔。 | 依 slice 分批驗證資料和五語系顯示。 | 待實作 | D2～D5 已交件 |
| 2026-12-08 | 以靜態 JSON 遷移道具、卡片、珠寶、裝備、寵物、外觀、成就及戰鬥表格。 | 在資料檔保留穩定 ID 與來源欄位。 | 待實作 | D6、D7 已交件；符文另案 |
| 2026-12-08 | 把更新紀錄及其餘語系文字移入 public/locales/。 | 公告原稿與百科表格文字依領域儲存。舊字典由 K8 處理。 | 待提交 | D8 已交件。第 268 批完成 K8 |
| 2026-12-09 | 建立靜態資料驗證、JSON Schema 和遷移前回歸基準。 | 新版以建置和測試驗證靜態資料。以技能池示範同步載入。 | 待提交 | 已交件（第 245 批） |
| 2026-12-09 | D2 將五個怪物資料表改用 JSON，並遷移 K7 的怪物名稱與公告文字。 | 在既有同步查找流程讀取 JSON。以語言 key 保留五語系顯示，以回歸快照驗證數值、體型、掉落與音效。 | 待提交 | 已交件（第 252 批） |
| 2026-12-09 | D4 將天賦節點、天賦分支、職業與角色職業參照改成 JSON。 | 新版同步讀取靜態資料。保留天賦的位置、數值、前置、初始裝備與職業技能池關聯。 | 待提交 | 已交件（第 253 批） |
| 2026-12-09 | D3 將技能目錄、等級表、百科後設與註冊表改用 JSON。 | 新版以 Schema 驗證資料並同步讀取，保留技能數值、標籤與五語系顯示。戰鬥主被動規格屬於 D7。 | 待提交 | 已交件（第 254 批） |
| 2026-12-09 | D5 將關卡、波次、難度及無盡之塔資料改用 JSON。 | 新版同步讀取資料並在建置時驗證。保留波次、難度、塔樓設定與 v1 存檔的關卡相容性。 | 待提交 | 已交件（第 255 批） |
| 2026-12-09 | D6 將裝備、道具、卡片、珠寶、寵物、外觀及成就資料改用 JSON。 | 新版以語言 key 儲存文字，沿用既有數值與物品名稱查找語境。符文與符文之語由第 251 批處理。 | 待提交 | 已交件（第 256 批） |
| 2026-12-09 | D7 將戰鬥表格與技能規格改成 JSON。 | 新版以建置時 Schema 驗證資料。保留原有掉落、命中、狀態與鉤子順序，並逐筆比對固定種子模擬。 | 待提交 | 已交件（第 257 批） |
| 2026-12-09 | D8 遷移角色名稱過濾、節慶頭目、百科、鑄造的獨立資料表及公告。 | 新版驗證資料指紋及五語系顯示，逐篇核對公告 HTML，維持既有公告順序與語系後備。含符文孔位的品質表由後續批次處理。 | 待提交 | 已交件（第 258 批） |
| 2026-12-09 | 移除靜態資料的原文來源還原。 | 新版依資料 ID 與領域 key 取得顯示名稱。既有 v1 手牌及強化說明在載入時轉換。 | 第 268 批補丁 | 已交件（K8） |
