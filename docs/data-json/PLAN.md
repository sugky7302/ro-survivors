# 靜態資料改用 JSON 計畫

> 2026-12-08 更新：語系檔的位置、key 格式與後備語系改依 `docs/i18n-keys/PLAN.md`：`public/locales/<語系>/translate.json`、多層結構、預設與後備語系為繁體中文。本文件中與此衝突的描述以 `docs/i18n-keys/PLAN.md` 為準。

## 1. 目標

- 把 `ro-survivors-ng/src/**/model/data/*.ts` 的靜態資料改存成 JSON，讓資料和邏輯分開。
- 資料中需要翻譯的文字改存成翻譯 key。系統依目前語系，把 key 渲染成文字。
- 語系文字改成依語言分開的 JSON，放在 `public/` 按需載入。

## 2. 已確認的決策（2026-12-08，使用者選擇方案 1）

1. JSON 放在各 slice 的 `data/` segment，例如 `src/entities/monster/data/monsters.json`。不放在 `model/` 裡面。
2. JSON 用 `import` 靜態匯入，載入方式維持同步。不用 fetch 讀取。
3. 需要翻譯的文字一律存成翻譯 key，不存文字本身。
4. 語系文字依語言分開，放在 `public/i18n/<locale>.json`，啟動時只載入目前的語言。
5. 每一類資料都有 zod schema（2026-12-08 使用者同意）。zod schema 是唯一來源：TypeScript 型別用 `z.infer` 產生，JSON Schema 檔用 `z.toJSONSchema` 產生。測試時用 zod 驗證所有 JSON。
6. 原作來源註解改放在 `"$source"` 欄位。

## 3. 規格

### 3.1 目錄

| 位置 | 內容 |
|---|---|
| `src/<layer>/<slice>/data/*.json` | 靜態資料。`entities` 以外的 slice（例如 `pages/battle`）也用相同規則 |
| `src/<layer>/<slice>/model/*.schema.ts` | 該資料的 zod schema，同時匯出 `z.infer` 型別 |
| `src/<layer>/<slice>/data/*.schema.json` | 由 zod schema 產生的 JSON Schema，讓 JSON 檔用 `$schema` 指向它，編輯時有自動完成與錯誤提示。不可手動修改 |
| `src/<layer>/<slice>/model/` | 型別、讀取資料的函式與邏輯。資料檔中的邏輯要移到這裡 |
| `public/i18n/<locale>.json` | 語系文字，格式為 `{ "<key>": "<文字>" }` |

`scripts/check-boundaries.mjs` 要允許 `data` segment。`data` 只能被同一個 slice 的 `model` 匯入，不能從 slice 的 `index.ts` 直接匯出。

### 3.2 翻譯 key

- 格式：`<分類>.<id>.<欄位>`，例如 `skill.fire_bolt.name`、`skill.fire_bolt.desc`、`monster.poring.name`。
- 文字中的變數用 `{名稱}` 佔位，例如 `skill.fire_bolt.rank`：`"+{n}% 傷害"`。
- 西班牙文是原作的來源語言。`es.json` 必須包含所有 key。其他語言缺少 key 時，改用西班牙文顯示。
- 介面上固定的文字（不在資料檔裡的）不在這次範圍內，仍沿用現有的翻譯方式。

### 3.3 驗證

- 靜態資料只在測試與建置時驗證，執行時不驗證，以免拖慢啟動。
- 產生 JSON Schema 的腳本要有檢查模式：產生的結果和 repo 中的檔案不同時，測試失敗。
- 存檔驗證（`isCharacterRosterV1` 等）維持現狀，不換成 zod。存檔格式改版時再一起更換。

- 每一類資料的 schema 測試：讀取 JSON，用 schema 驗證，錯誤時列出檔案與欄位。
- 翻譯 key 測試：資料中每個 key 都必須存在於 `es.json`。
- 渲染回歸測試：遷移前先記錄每筆資料在 5 種語言下的顯示文字。遷移後顯示文字必須完全相同。

## 4. 階段

| 階段 | 內容 |
|---|---|
| D0 | 基礎建設：由 t24 執行 `pnpm add zod`、JSON 匯入設定、zod 驗證與 JSON Schema 產生腳本、`data` segment 的邊界規則、渲染回歸測試的基準 |
| D1 | 翻譯 key 系統：`public/i18n/<locale>.json` 按需載入、key 查詢與後備語言 |
| D2 | 怪物（`monsters`、`monster-attributes`、`monster-cards` 等） |
| D3 | 技能（`skills`、`skill-levels`、`skill-pools`、`skill-wiki-meta`） |
| D4 | 天賦、職業 |
| D5 | 關卡、波次、難度、無盡之塔 |
| D6 | 道具、卡片、珠寶、裝備、寵物、外觀、成就 |
| D7 | `pages/battle` 的戰鬥表格與技能規格 |
| D8 | 更新紀錄與其餘語系文字移到 `public/i18n/` |

每個階段各自 commit。每次 commit 前，完整測試和渲染回歸測試都必須通過。

## 5. 時機

目前的第 167 到 169 批（金字塔、升級選單、人物動畫與技能特效）會修改資料檔。這些批次完成後才開始 D0，以免互相衝突。
