# 本機存檔匯入匯出（`save-transfer`）

## 1. 目標

讓玩家備份或轉移本機進度。匯入前可預覽內容，替換前先下載舊進度備份。

## 2. 範圍

- **包含**　`ro-survivors-save` v1 JSON、預覽、結構驗證、備份、替換、回滾與刷新。
- **不包含**　帳號上傳、線上合併及偏好轉移。儲存寫入由 `storage` 提供。

## 3. 原作行為

| 行為 | 證據 |
|---|---|
| 單機啟動時安裝模組，傳入 15 欄位與職業、關卡驗證。匯入關卡檢查排除 `endless`。舊 `novice` 可通過職業檢查。 | `build/main-B5fPZH1M.js:136,5417–5433` 的 `bg`、`installSaveTransfer()`、`isJob`、`isStage`。 |
| 格式包含 `format`、`version`、`exportedAt`、`data`。匯入上限 16 MiB，允許前導 BOM。拒絕未知進度鍵及保留的物件鍵。 | `save-transfer.js:1–18,79–110,319–338` 的 `maxFileBytes`、`readSave()`、`unsafeKeys`。 |
| 驗證角色 ID、欄位、職業、外觀與裝備基本形狀。重複角色 ID 或欄位無效。未完成關卡檢查版本、時間、位置、武器及戰鬥陣列。 | `save-transfer.js:33–110` 的 `validGear()`、`validAccount()`、`validCharacter()`、`validRun()`。 |
| 預覽依欄位排序。匯出另顯示收藏數與穿戴裝備。以 `ro-survivors-save-<時間>.json` 和 `ro-survivors-backup-<時間>.json` 命名。 | `save-transfer.js:130–147,210–300` 的 `prepareDownload()`、`preview()`。 |
| 匯入先觸發舊資料下載，再替換有差異的進度鍵。失敗時嘗試寫回舊值。成功後刷新選角並顯示結果。 | `save-transfer.js:113–127,175–193` 的 `replaceProgress()`、`importSave()`；`build/main-B5fPZH1M.js:1154–1157,5429` 的 `ro-local-save-imported`。 |

## 4. FSD 結構

```text
src/pages/character-select/
├── ui/save-transfer-actions.component.ts
├── ui/save-preview.component.ts
├── model/save-transfer-state.ts
└── index.ts
src/entities/save-game/
├── model/save-v1.ts
├── lib/save-v1-codec.ts
└── index.ts
```

- **職責**　匯入匯出的互動留在角色選擇頁面。領域模組處理封套驗證。頁面在確認後呼叫進度替換 API，並負責檔案物件 URL 的生命週期。
- **公開 API**　存檔實體公開 `parseSaveV1()`、`serializeSaveV1()`。匯入匯出控制項不從選角頁面公開。頁面傳入領域驗證配接。

## 5. 資料模型

```ts
interface SaveV1 {
  format: 'ro-survivors-save';
  version: 1;
  exportedAt: string;
  data: Record<string, unknown>;
}
interface SavePreview {
  exportedAt: Date;
  characterCount: number;
  suspendedRunCount: number;
  intent: 'export' | 'import';
}
```

- **localStorage**　依 `storage` 白名單讀取及替換進度。設定、頭像、新聞及 DPS 偏好留在瀏覽器。
- **v1 存檔**　保留同名鍵與舊版可選欄位。空進度仍匯出角色空陣列。

## 5.1 與 my-ro-survivors 對照

| 項目 | 內容 |
|---|---|
| 現有位置 | 無同等的檔案功能。近似資料轉換在 `my-ro-survivors/src/entities/character/api/local-character-repository.ts` 和 `my-ro-survivors/src/app/app.component.ts`。 |
| 已完成 | 有本機角色陣列驗證與舊陣列兼容，見 `my-ro-survivors/tests/character-domain.test.mjs`。未找到 v1 JSON 上下載、預覽或整批備份驗證紀錄。 |
| 與原作的差異 | 參考版角色儲存及登入後匯入本機角色不等同原作 v1 封套和整體進度替換。 |
| 後端依賴 | 參考版遠端匯入交給 `server/characters`。此次只以本機儲存處理檔案和替換。 |
| 可參考的部分 | 可移植可注入的儲存測試方式。新專案按原作建立 v1 編解碼器和選角頁面私有匯入匯出。 |

## 6. 相依

- **依賴**　`storage`、`i18n`、`ui-kit`、`jobs`、`stage-select`、`equipment`、`inventory`。跨角色與關卡驗證由低層資料接口提供。
- **被依賴**　`character-select`。進度替換後由 `storage` 通知各領域刷新。

## 7. 遷移步驟

1. 在新專案的存檔實體建立 v1 編解碼器。用原作匯出樣本、舊 `novice`、重複欄位與錯誤鍵驗證。
2. 加入純預覽與檔案下載。測試日期、收藏數、檔名和網址釋放。
3. 接入備份和替換。用測試替身驗證下載觸發順序及寫入中斷回滾。
4. 掛到角色選擇。測試切頁後停止未完成讀檔，成功時刷新角色與收藏。

## 8. 驗收條件

- [ ] 新專案的 `scripts/check-boundaries.mjs` 檢查通過，外部引用使用公開 `index.ts`。
- [ ] 原作 v1 樣本可匯入，重新匯出仍符合原作封套與白名單。
- [ ] 大於 16 MiB、格式錯誤、重複角色或重複欄位時不寫入。
- [ ] 確認匯入前無寫入。確認後先觸發備份再替換。
- [ ] 替換若失敗則回報錯誤；若回滾成功，重讀可取得原有全部舊值。
- [ ] 匯入成功通知一次，並保留既有偏好。

## 9. 未解問題

- 原作驗證未明示動態進度鍵是否必須對應本檔角色 ID。跨欄位加嚴前需比對既有存檔。
- 瀏覽器封鎖自動下載時，需驗證備份連結的操作方式。
