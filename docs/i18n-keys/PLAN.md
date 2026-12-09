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
| `changelog/standalone.json`、`changelog/archive.json` | 單機版公告與歷史更新紀錄 |

- 單一領域檔超過約 200 KB 時，再依第二段拆成子檔（例如 `skill.json` 拆成 `skill/swordman.json`），key 不變。
- key 全部使用小寫英文與數字，單字之間用 camelCase，例如 `pet.training.needPet`。
- 資料類 key 使用 `<分類>.<id>.<欄位>`，例如 `skill.firebolt.name`、`monster.poring.name`。
- 變數用 `{名稱}`。複數與數字格式沿用現有的 `locale-format` 規則。

## 5. 載入與後備

- 啟動時（`provideAppInitializer`）載入目前語系與 `zh-tw` 的 `global.json`。
- 其他領域檔依路由需求預先載入：每個路由宣告需要的領域（例如戰鬥頁需要 `battle`、`hud`、`skill`、`monster`），在進入路由前以 resolver 平行載入目前語系與 `zh-tw`，載入完才顯示畫面，避免閃爍。已載入的領域留在記憶體。
- 查找順序：目前語系 → `zh-tw` → key 本身。開發模式在 console 警告缺字。
- 切換語言時載入新語系，不重新整理頁面。
- 公告沿用發布語系。日文和巴葡使用英文原稿。
- 標題同步讀取小型的 `changelog/standalone.json`。開啟完整紀錄時，以領域載入器取得公告和歷史版本。
- Service worker 要把 `locales/**` 加入預先快取，離線也能使用。
- `TranslatePipe` 與 `TranslateService.t()` 接收 key 與參數。

## 6. 驗證

- 檢查腳本（加入 `scripts/check-boundaries.mjs` 或獨立腳本，由 `pnpm run check` 執行）：
  - 程式與樣板中用到的每個 key，在 `zh-tw` 都存在。
  - 五個語系的 key 結構與 `zh-tw` 相同；缺字列出清單（`zh-tw` 缺字視為錯誤，其他語系缺字先列為警告）。
  - 禁止在 `| translate`、`t()` 傳入不符合 key 格式的字串（例如含空白、標點或非 ASCII 字元）。
- 遷移前先擷取每個畫面與資料在五種語系下的顯示文字，遷移後必須完全相同（快照比對）。
- 第 264 批加入無頭 Chrome 畫面掃描。掃描繁中與英文的主要畫面、NPC 視窗、頁籤及選卡內容。
  執行方式見 [瀏覽器 QA](../../ro-survivors-ng/qa/README.md)。五語系 key 結構仍由架構檢查驗證。

## 7. 遷移步驟

| 階段 | 內容 |
|---|---|
| K0 | 基礎建設：JSON 載入器、多層 key 查找、後備 `zh-tw`、pipe／service 支援 key、service worker 快取、檢查腳本、快照工具。暫時保留舊的原文 key 查找作為相容層，讓後續可以分批遷移。 |
| K1 | 產生器：把現有 TS 字典（`shared/lib/i18n/data/*.ts`）依領域轉成各語系的領域檔，依呼叫位置自動命名 key，並產生「原文 → key」對照表。 |
| K2 | `app`、`title`、`settings`、`global` 等外層介面改用 key。 |
| K3 | 廣場與 NPC 對話（plaza、petkeeper、商店、鐵匠、珠寶商）。 |
| K4 | 角色視窗（裝備、背包、卡片、寵物、外觀、狀態、職業、天賦）。 |
| K5 | 戰鬥（HUD、升級選單、暫停結算、公告、提示、聊天紀錄）。 |
| K6 | 選關、百科、成就、節慶、無盡之塔。 |
| K7 | 資料類文字與 `docs/data-json/PLAN.md` 合併執行。怪物由第 252 批 D2 交件。天賦與職業由第 253 批 D4 交件。技能目錄與百科由第 254 批 D3 交件。關卡、地圖、難度與塔樓由第 255 批 D5 交件。道具、裝備、卡片、珠寶、寵物、外觀與成就由第 256 批 D6 交件。戰鬥道具、技能規格及異常狀態文字由第 257 批 D7 交件。更新紀錄與百科品質詞綴由第 258 批 D8 交件。符文與符文之語另案處理。 |
| K8 | 第 268 批交件。移除 TS 字典、原文查找、來源對照及舊領域分檔。所有靜態翻譯呼叫都檢查 key 格式。讀取 v1 續玩時將既有手牌與強化說明轉換為 key 與參數。 |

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

| 日期 | 需求 | 和原作差異 | 實作 commit | 狀態 |
| --- | --- | --- | --- | --- |
| 2026-12-08 | 程式使用穩定的語言 key。五語系依領域存入 `public/locales/<語系>/<領域>.json`。繁體中文作為預設和後備。 | 原作以西班牙文原文當 key。新版使用多層 JSON、領域載入及繁中後備。 | [37379a2](https://github.com/sugky7302/ro-survivors/commit/37379a2cfedb47dc50302b15f6250b86cac01723)、[eec7c10](https://github.com/sugky7302/ro-survivors/commit/eec7c10620138a87bc0ac30e8e272af1fb673778)、[259a21d](https://github.com/sugky7302/ro-survivors/commit/259a21de8288909cb123d9aa9e200bb522bd46a5) | 已完成基礎（K0、K1） |
| 2026-12-08 | 外層介面使用語言 key，維持原有五語系文字。 | 把標題、設定與共用介面文字移至領域檔。 | [723128a](https://github.com/sugky7302/ro-survivors/commit/723128a8724ad4c5706f09c63814dbf1664e9cde) | 已完成（K2） |
| 2026-12-08 | 廣場與 NPC 使用語言 key，維持原有五語系文字。 | 把廣場、商店、寵物管理員、鐵匠與珠寶匠遷移至領域檔。 | [7e8b0d0](https://github.com/sugky7302/ro-survivors/commit/7e8b0d0cacb94b6cf0add5016040d86eb3bb868f) | 已完成（K3） |
| 2026-12-08 | 第 221 批以多層 key 遷移角色視窗、素質、天賦及配裝預設。五語系的顯示文字與無障礙名稱維持遷移前結果。 | 以領域 JSON 與穩定 ID 查找文字。資料的數值、流程及靜態 TypeScript 資料結構沿用現行版本。 | [476c0e5](https://github.com/sugky7302/ro-survivors/commit/476c0e57db102a2113f60dbacee61a51542c989f) | 已完成（K4、第 221 批） |
| 2026-12-08 | 遷移戰鬥 HUD、升級選單、暫停、結算、公告、提示及聊天紀錄。 | 使用領域語言 key，五語系顯示沿用原值。靜態資料與舊快照的既有名稱在顯示時轉為 key。 | 第 243 批補丁 | 已交件（K5） |
| 2026-12-08 | 遷移選關、百科、成就、節慶與無盡之塔。 | 將相關介面文字移到領域檔，維持五語系顯示。 | 待提交 | 已交件（第 244 批） |
| 2026-12-08 | 技能、怪物、道具等資料只保存穩定的翻譯 key。 | 依資料 ID 組合多層 key，與靜態 JSON 遷移一起執行。 | 待實作 | D2～D8 的資料文字已交件（K7）。符文另案 |
| 2026-12-08 | 完成遷移後移除舊原文 key、TS 字典及相容層。 | 新版依領域 key 與繁中後備查找。所有靜態翻譯呼叫驗證 key 格式。v1 續玩於讀取時轉換舊手牌與強化說明。 | 第 268 批補丁 | 已交件（K8） |
| 2026-12-08 | 靜態資料遷移共用語言 key 載入與驗證機制。 | D1 由 K0、K1 提供。同一套目錄供介面和資料使用。 | [259a21d](https://github.com/sugky7302/ro-survivors/commit/259a21de8288909cb123d9aa9e200bb522bd46a5) | 已完成（D1） |
| 2026-12-08 | 先為每個語系使用一份 `translate.json` 並採多層 key。 | 原作使用內建字典。設計後續改成按領域分檔。 | [37379a2](https://github.com/sugky7302/ro-survivors/commit/37379a2cfedb47dc50302b15f6250b86cac01723)、[eec7c10](https://github.com/sugky7302/ro-survivors/commit/eec7c10620138a87bc0ac30e8e272af1fb673778) | 已被領域分檔取代 |
| 2026-12-09 | 怪物目錄的名稱與公告值使用 `monster` 領域的語言 key。 | 一般名稱沿用 K1 的既有譯名。聊天公告保留所插入的名稱及台詞原稿。K0／K1 快照驗證五語系。 | 待提交 | 已交件（第 252 批） |
| 2026-12-09 | 天賦名稱、各等級說明、分支及職業資料只保存語言 key。 | 沿用 K1 的既有譯文。戰鬥素質視窗使用獨立 key 保留原先顯示的職業原名。 | 待提交 | 已交件（第 253 批） |
| 2026-12-09 | 技能名稱、說明、類型與效果標籤只保存 skill 領域的語言 key。 | 沿用原有翻譯。技能副標題及戰鬥普攻提示各用專屬的 key 保存原有文字。 | 待提交 | 已交件（第 254 批） |
| 2026-12-09 | 關卡名稱、地點、地圖、難度與無盡之塔顯示文字改用語言 key。 | 沿用五語系顯示。塔內管理與重播分別保留原有的強化名稱。 | 待提交 | 已交件（第 255 批） |
| 2026-12-09 | 道具、卡片、珠寶、裝備、寵物、外觀與成就資料只保存語言 key。 | 五個語系沿用原先顯示。語系目錄保留相容來源，供既有物品查找與語境比對使用。 | 待提交 | 已交件（第 256 批） |
| 2026-12-09 | 戰鬥道具名稱、技能名稱及異常狀態標籤以語言 key 儲存。 | 新版沿用原有語境及五語系結果。舊版顯示與快照相容介面從語系目錄讀取來源。 | 待提交 | 已交件（第 257 批） |
| 2026-12-09 | 將完整更新紀錄與標題公告改存語系 JSON。 | 依版本索引維持公告分頁、原稿 HTML 及版本已讀值。日文與巴葡沿用英文發布內容。 | 待提交 | 已交件（第 258 批） |
| 2026-12-09 | 掃描繁中及英文主要畫面，補譯未翻譯的文字。 | 技能神祇效果由百科、戰鬥選卡及 HUD 共用 `skill.deity`。修正殘留西文、怪物公告與介面標籤。 | 待提交 | 已交件（第 264 批） |
