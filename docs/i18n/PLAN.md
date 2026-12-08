# 介面語系（`i18n`）

## 1. 目標

讓玩家在入口工具列或設定視窗切換五種介面語系。切換後立即更新介面與文件語言，並保留選擇供下次啟動使用。

## 2. 範圍

- **包含**　語系偵測、翻譯表、備援、參數插值、語系通知與區域格式。
- **不包含**　聊天語言分流。新聞與法律內容的翻譯由 `news-legal-credits` 管理。

## 3. 原作行為

| 行為 | 證據 |
|---|---|
| 選單列出 `es`、`en`、`zh-TW`、`pt-BR`、`ja`。首次啟動時依瀏覽器語言前綴選擇。其餘前綴使用英文。 | `build/soul_linker-JI7_ZzFw.js:291,4122` 的 `aD()`、`Vv.lang`、`QY`。 |
| 讀取 `ro-survivors:settings` 後與預設設定合併。切換時更新同一設定物件。 | `build/soul_linker-JI7_ZzFw.js:291` 的 `kA`、`tD()`、`TA()`。 |
| `_a()` 保留未提供的 `{key}` 參數。繁中、巴葡和日文缺詞時使用英文詞條或原始文字，再做各自的詞彙處理。 | `build/soul_linker-JI7_ZzFw.js:4122` 的 `DE`、`_a()`、`Cp()`。 |
| 語系改變時更新文字與 `title`、`aria-label`、`placeholder`，設定根元素的 `lang`，再派發 `ro-lang`。 | `build/soul_linker-JI7_ZzFw.js:4122` 的 `mN`、`pN()`、`tX()`。 |
| 入口與設定共用語系更新。英文格式化有模組差異。核心格式使用 `en-GB`，部分介面格式使用 `en-US`。 | `build/main-B5fPZH1M.js:1140,1455,1655` 的 `Eo({lang:…})`、`qs()`、`data-lang`。另見 `build/soul_linker-JI7_ZzFw.js:4122` 的 `ZY()`。 |

## 4. FSD 結構

```text
src/shared/lib/i18n/
├── catalog.ts
├── translate.service.ts
├── translate.pipe.ts
├── locale-format.ts
└── index.ts
public/assets/locales/<locale>/translate.json
```

- **職責**　沿用共用翻譯服務和 pipe。服務管理 signal 和備援，資料目錄提供字典。個別功能保存翻譯鍵。
- **公開 API**　`Locale`、`locale`、`setLocale()`、`translate()`、`formatLocale()`。入口和設定注入同一個狀態。

## 5. 資料模型

```ts
type Locale = 'es' | 'en' | 'zh-TW' | 'pt-BR' | 'ja';
type TranslationArgs = Readonly<Record<string, string | number>>;
type TranslationCatalog = Readonly<Record<string, string>>;
interface LocalePreference { lang: Locale }
```

- **localStorage**　`ro-survivors:settings.lang`。由共用偏好介面局部更新，保留其他設定欄位。
- **v1 存檔**　無對應欄位。

## 5.1 與 my-ro-survivors 對照

| 項目 | 內容 |
|---|---|
| 現有位置 | `my-ro-survivors/src/shared/lib/i18n/index.ts`、`catalog.ts`、`translate.service.ts`、`translate.pipe.ts`。 |
| 已完成 | 有 signal、JSON 字典、缺詞備援、插值與非同步切換。 `my-ro-survivors/tests/i18n.test.mjs` 涵蓋字典一致性與競態。 `my-ro-survivors/docs/部署驗證.md:93` 記錄兩語切換。 |
| 與原作的差異 | 參考版只有 `zh-TW` 與 `en-US`，預設繁中，存入 `ro-survivor-locale`。原作有五語，使用瀏覽器前綴及 `ro-survivors:settings.lang`。 |
| 後端依賴 | 無。字典維持靜態資源，同一來源的偏好由本機儲存讀寫。 |
| 可參考的部分 | 可移植翻譯服務、pipe 和競態測試。新專案補齊五語、原作儲存鍵、代碼映射及 `ro-lang` 通知。 |

## 6. 相依

- **依賴**　`storage` 的通用偏好讀寫。
- **被依賴**　`title-screen`、`settings`、`character-select`、`save-transfer`、`news-legal-credits` 與各遊戲畫面。

## 7. 遷移步驟

1. 在新專案建立 `shared/lib/i18n`、語系白名單和瀏覽器前綴對照。測試五種已知前綴及一種未知前綴。
2. 建立翻譯與插值函式。測試回退順序、缺少參數及重複參數。
3. 建立語系 signal 和偏好介面。測試更新語系後其他偏好仍可讀取。
4. 接入入口、設定與對話框。測試畫面標籤、根元素 `lang` 與相容事件同步更新。

## 8. 驗收條件

- [ ] 新專案的 `scripts/check-boundaries.mjs` 檢查通過，外部引用使用公開 `index.ts`。
- [ ] 選單提供五種語系，重新載入後沿用已儲存的有效語系。
- [ ] 未知或損壞的偏好觸發瀏覽器偵測。
- [ ] 切換後目前畫面的文字、無障礙標籤及根元素 `lang` 一起更新。
- [ ] 匯出存檔沒有語系偏好。

## 9. 未解問題

- 部分遊戲專有名詞的翻譯覆蓋率尚未逐條核對。
- 英文日期及數字格式是否保留原作各介面的差異，待確認。

## 10. 使用者決定與偏離原作

| 日期 | 需求 | 和原作差異 | 實作 commit | 狀態 |
| --- | --- | --- | --- | --- |
| 2026-12-08 | 補齊一般、擴充、頭目及召喚物在五個語系的名稱。加入翻譯檢查。 | 優先用原作詞彙。原作缺項補 RO 慣用名稱。 | [e95f739](https://github.com/sugky7302/ro-survivors/commit/e95f739ebd7a36a29e5e8eeba16ce51fb74cc918)、[1a64d85](https://github.com/sugky7302/ro-survivors/commit/1a64d8529d02bd7c64bac8feabf5b72de6f5a231) | 已完成 |
| 2026-12-08 | 用玩家易懂的話解釋寵物技能。五個語系都要有名稱、效果、價格和退階條件。 | 新版使用相對比例，並列出必須先退階的技能。 | [58eacb7](https://github.com/sugky7302/ro-survivors/commit/58eacb7c58cb61ea6e5f2f4a7541535c37cf40d4)、[259a21d](https://github.com/sugky7302/ro-survivors/commit/259a21de8288909cb123d9aa9e200bb522bd46a5) | 已完成 |
| 2026-12-08 | 程式使用穩定的語言 key。五語系依領域存入 `public/locales/<語系>/<領域>.json`。繁體中文作為預設和後備。 | 原作以西班牙文原文當 key。新版使用多層 JSON、領域載入及繁中後備。 | [37379a2](https://github.com/sugky7302/ro-survivors/commit/37379a2cfedb47dc50302b15f6250b86cac01723)、[eec7c10](https://github.com/sugky7302/ro-survivors/commit/eec7c10620138a87bc0ac30e8e272af1fb673778)、[259a21d](https://github.com/sugky7302/ro-survivors/commit/259a21de8288909cb123d9aa9e200bb522bd46a5) | 已完成基礎（K0、K1） |
