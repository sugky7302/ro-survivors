# 翻譯 key 與語系 JSON（i18n-keys）

## 1. 目標

- 程式與樣板只使用語言 key，不再使用某一種語言的原文當作 key。
  例如 `{{ 'global.version' | translate }}`，不是 `{{ 'Versión nueva' | translate }}`。
- 每個語系的文字依領域分成多份 JSON：`ro-survivors-ng/public/locales/<語系>/<領域>.json`，例如 `equipment.json`、`attribute.json`、`skill.json`、`pet.json`。不集中在單一檔案，避免檔案過大。
- key 的第一段就是領域，也就是檔名；其餘各段是檔內的多層結構。
- 預設語系與缺字時的後備語系都是繁體中文（`zh-tw`）。

這是使用者的決定（2026-12-08），取代原本「以西班牙文原文為 key、缺字時顯示西班牙文」的做法。

## 2. 範圍

- 包含：介面文字、資料中需要翻譯的文字（技能、怪物、道具、關卡、天賦等）、提示與錯誤訊息。
- 不包含：存檔格式、原作素材檔名、程式識別名稱。

## 3. 語系

| 語系資料夾 | 顯示名稱 | 現在的 Locale id |
|---|---|---|
| `zh-tw` | 繁體中文（預設） | `zh-TW` |
| `en-us` | English | `en` |
| `es-es` | Español | `es` |
| `pt-br` | Português (BR) | `pt-BR` |
| `ja-jp` | 日本語 | `ja` |

設定中儲存的舊 Locale id 要能自動對應到新的語系資料夾，玩家不需要重新選語言。

## 4. JSON 格式與領域檔

key `pet.training.title` 放在 `public/locales/zh-tw/pet.json`，檔內省略第一段 `pet`：

```json
{
  "training": {
    "title": "寵物技能",
    "refund": "退回 {n} Zeny"
  }
}
```

領域檔（第一段 key）：

| 領域檔 | 內容 |
|---|---|
| `global.json` | 共用按鈕、通用詞、PWA 提示、錯誤訊息 |
| `app.json`、`title.json`、`settings.json` | 外層介面、標題畫面、設定 |
| `plaza.json`、`npc.json` | 廣場與 NPC 對話 |
| `character.json` | 角色視窗各分頁 |
| `attribute.json` | 素質（STR、AGI…）、屬性、種族、體型等詞彙 |
| `equipment.json` | 裝備、道具、精煉、插卡相關 |
| `card.json` | 卡片 |
| `skill.json` | 技能名稱、說明、升級文字 |
| `talent.json`、`job.json` | 天賦、職業 |
| `pet.json` | 寵物、寵物技能 |
| `monster.json` | 怪物名稱與分類 |
| `battle.json`、`hud.json` | 戰鬥、HUD、升級選單、暫停結算 |
| `stage.json`、`map.json` | 選關、地圖、關卡 |
| `wiki.json`、`achievement.json`、`festival.json`、`tower.json` | 百科、成就、節慶、無盡之塔 |

- 單一領域檔超過約 200 KB 時，再依第二段拆成子檔（例如 `skill.json` 拆成 `skill/swordman.json`），key 不變。
- key 全部使用小寫英文與數字，單字之間用 camelCase，例如 `pet.training.needPet`。
- 資料類 key 使用 `<分類>.<id>.<欄位>`，例如 `skill.firebolt.name`、`monster.poring.name`。
- 變數用 `{名稱}`。複數與數字格式沿用現有的 `locale-format` 規則。

## 5. 載入與後備

- 啟動時（`provideAppInitializer`）載入目前語系與 `zh-tw` 的 `global.json`。
- 其他領域檔依路由需求預先載入：每個路由宣告需要的領域（例如戰鬥頁需要 `battle`、`hud`、`skill`、`monster`），在進入路由前以 resolver 平行載入目前語系與 `zh-tw`，載入完才顯示畫面，避免閃爍。已載入的領域留在記憶體。
- 查找順序：目前語系 → `zh-tw` → key 本身。開發模式在 console 警告缺字。
- 切換語言時載入新語系，不重新整理頁面。
- Service worker 要把 `locales/**` 加入預先快取，離線也能使用。
- `TranslatePipe` 與 `TranslateService.t()` 接收 key 與參數。

## 6. 驗證

- 檢查腳本（加入 `scripts/check-boundaries.mjs` 或獨立腳本，由 `pnpm run check` 執行）：
  - 程式與樣板中用到的每個 key，在 `zh-tw` 都存在。
  - 五個語系的 key 結構與 `zh-tw` 相同；缺字列出清單（`zh-tw` 缺字視為錯誤，其他語系缺字先列為警告）。
  - 禁止在 `| translate`、`t()` 傳入不符合 key 格式的字串（例如含空白、標點或非 ASCII 字元）。
- 遷移前先擷取每個畫面與資料在五種語系下的顯示文字，遷移後必須完全相同（快照比對）。

## 7. 遷移步驟

| 階段 | 內容 |
|---|---|
| K0 | 基礎建設：JSON 載入器、多層 key 查找、後備 `zh-tw`、pipe／service 支援 key、service worker 快取、檢查腳本、快照工具。暫時保留舊的原文 key 查找作為相容層，讓後續可以分批遷移。 |
| K1 | 產生器：把現有 TS 字典（`shared/lib/i18n/data/*.ts`）依領域轉成各語系的領域檔，依呼叫位置自動命名 key，並產生「原文 → key」對照表。 |
| K2 | `app`、`title`、`settings`、`global` 等外層介面改用 key。 |
| K3 | 廣場與 NPC 對話（plaza、petkeeper、商店、鐵匠、珠寶商）。 |
| K4 | 角色視窗（裝備、背包、卡片、寵物、外觀、狀態、職業、天賦）。 |
| K5 | 戰鬥（HUD、升級選單、暫停結算、公告、提示）。 |
| K6 | 選關、百科、成就、節慶、無盡之塔。 |
| K7 | 資料類文字（技能、怪物、道具、卡片、天賦、職業、地圖），與 `docs/data-json/PLAN.md` 的 D1～D8 合併執行。 |
| K8 | 移除相容層與舊 TS 字典；檢查腳本改為「不符合 key 格式即錯誤」。 |

每個階段各自 commit。每個階段完成時，快照比對必須相同。

## 8. 驗收條件

- 程式中沒有以任何語言原文當作翻譯 key 的呼叫。
- `public/locales/` 下五個語系都有相同的領域檔，結構一致。
- 預設語系是繁體中文；缺字時顯示繁體中文。
- 離線可以切換語言。
- 五個語系的畫面文字與遷移前相同（使用者另外要求修改的文字除外）。

## 9. 未解問題

- 原作 `save-transfer.js` 與存檔內容不含翻譯文字，不受影響；若發現例外，再補充。

## 使用者決定與偏離原作

| 日期 | 需求 | 和原作差異 | 狀態 |
|---|---|---|---|
| 2026-12-08 | 第 221 批以多層 key 遷移角色視窗、素質、天賦及配裝預設。五語系的顯示文字與無障礙名稱維持遷移前結果。 | 以領域 JSON 與穩定 ID 查找文字。資料的數值、流程及靜態 TypeScript 資料結構沿用現行版本。 | K4 已完成。五語系的字典與瀏覽器快照比對通過。 |
