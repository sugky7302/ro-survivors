# 本機資料儲存（`storage`）

## 1. 目標

讓單機版在同一來源下讀取既有進度與偏好。儲存錯誤時保留可診斷的結果，整體替換後通知已開啟的介面刷新。

## 2. 範圍

- **包含**　瀏覽器儲存介面、進度鍵白名單、偏好讀寫、進度替換和刷新通知。
- **不包含**　線上帳號命名空間、加密快取、雲端同步、遙測。JSON 檔案操作由 `save-transfer` 負責。

## 3. 原作行為

| 行為 | 證據 |
|---|---|
| 本機鍵使用 `ro-survivors.` 前綴。無帳號命名空間時，儲存介面直接讀寫 `localStorage`。線上帳號分支使用記憶體 Map。 | `build/soul_linker-JI7_ZzFw.js:4951` 的 `Zp`、`h1`、`p1()`、`qX()`。 |
| 白名單收錄五種全域進度鍵和兩種角色動態鍵。動態尾碼允許 1–40 個 `[\w-]` 字元。 | `build/soul_linker-JI7_ZzFw.js:4951` 的 `bP`；`save-transfer.js:1–18` 的 `progressKeys`、`characterKey`。 |
| 角色與共享庫存分別存放。舊版角色可帶內嵌庫存及卡片。 | `build/main-B5fPZH1M.js:136` 的 `Cw`、`Ir`、`BI()`；`save-transfer.js:246–251` 的匯出摘要備援。 |
| 既有替換通知有兩種。批量資料替換派發 `ro-save-replaced`，本機檔案匯入完成另派發 `ro-local-save-imported`。 | `build/soul_linker-JI7_ZzFw.js:4951` 的 `yP++`、`ro-save-replaced`；`build/main-B5fPZH1M.js:1154–1157,5423–5429` 的匯入通知。 |
| 偏好獨立使用設定、頭像、新聞及 DPS 鍵。 | `build/soul_linker-JI7_ZzFw.js:291` 的 `kA`；`build/main-B5fPZH1M.js:251,1655,5416` 的 `px`、`mx`、`f3`、`y3`。 |

## 4. FSD 結構

```text
src/shared/lib/storage/
├── browser-storage.ts
└── index.ts
src/entities/save-game/
├── model/progress-keys.ts
├── model/progress-revision.ts
├── lib/replace-progress.ts
└── index.ts
```

- **職責**　共用模組封裝技術介面。 `entities/save-game` 擁有多頁共用的進度白名單、替換和修訂通知。現有角色儲存庫留在 `entities/character/api/`，單局儲存庫留在 `pages/expedition/api/`。由 `app` 注入或組合資料端口。
- **公開 API**　`StoragePort`、`isProgressKey()`、`readProgressEntries()`、`replaceProgressEntries()`、`progressRevision`。

## 5. 資料模型

```ts
interface StoragePort {
  keys(): readonly string[];
  read(key: string): string | null;
  write(key: string, value: string): void;
  remove(key: string): void;
}
type ProgressKey =
  | `ro-survivors.${'characters' | 'account' | 'achievements' | 'pets' | 'cosmetics'}.v1`
  | `ro-survivors.${'run' | 'stages-seen'}.v1.${string}`;
type ProgressEntries = ReadonlyMap<ProgressKey, string>;
```

- **localStorage**　保留模型中的鍵。執行期另外驗證角色尾碼。偏好鍵獨立於進度白名單。
- **v1 存檔**　`data` 使用相同的進度鍵。匯出時將原始 JSON 字串解碼為值。

## 5.1 與 my-ro-survivors 對照

| 項目 | 內容 |
|---|---|
| 現有位置 | `my-ro-survivors/src/entities/character/api/local-character-repository.ts`、`remote-character-repository.ts`；`my-ro-survivors/src/pages/expedition/api/local-run-repository.ts`。 |
| 已完成 | 本機儲存庫支援可注入儲存、資料驗證和角色隔離。 `my-ro-survivors/tests/character-domain.test.mjs` 與 `run-repository.test.mjs` 涵蓋損壞資料和儲存錯誤。 |
| 與原作的差異 | 參考版角色和單局分別使用 `ro-survivor-angular:characters:v1` 和 `ro-survivor-angular:suspended-run:v1:`。原作使用 `ro-survivors.` 進度鍵，另有可整批替換的白名單。 |
| 後端依賴 | 遠端角色、共享錢包及場次依賴 `server/characters` 的 SQLite。單機版將其改為本機儲存庫與版本一致的多鍵提交。 |
| 可參考的部分 | 可移植注入式 port、錯誤傳遞與領域驗證。新專案建立原作鍵與資料形狀的本機映射。 |

## 6. 相依

- **依賴**　無其他遊戲 slug。使用瀏覽器儲存介面。
- **被依賴**　`save-transfer`、`character-select`、`inventory`、`pets`、`cosmetics`、`achievements`、`run-snapshot`、`stage-select` 及本機偏好。

## 7. 遷移步驟

1. 在新專案建立瀏覽器介面與記憶體測試替身。注入讀寫失敗以核對錯誤傳遞。
2. 移植進度白名單。測試五個固定鍵、兩個動態前綴及尾碼邊界。
3. 移植差異替換與回滾。驗證移除的進度鍵和未變動的偏好鍵。
4. 在成功提交後發布一次修訂通知。驗證讀取端在通知後取得一致資料。

## 8. 驗收條件

- [ ] 新專案的 `scripts/check-boundaries.mjs` 檢查通過，外部引用使用公開 `index.ts`。
- [ ] 同來源的原版單機進度可用原鍵讀取。
- [ ] `acct.*`、`dev.*`、工作階段、偏好和遙測鍵不進入進度替換。
- [ ] 如果寫入中途失敗，在儲存可恢復時重建舊值。若回滾也失敗，傳回明確錯誤。
- [ ] 成功替換才發布修訂通知。

## 9. 未解問題

- 舊版角色內嵌庫存的完整版本遷移順序尚未逐支追蹤。
- 跨分頁同時寫入的原作仲裁行為尚未確認。

## 10. 使用者決定與偏離原作

| 日期 | 需求 | 和原作差異 | 實作 commit | 狀態 |
| --- | --- | --- | --- | --- |
| 2026-12-06 | 單機版移除線上帳號、帳號同步、分流、聊天、好友、組隊、交易、信箱、組隊擲骰與伺服器遙測。 | 新版以本機進度為資料來源，省略原作依賴伺服器的功能。 | [eaa67bf](https://github.com/sugky7302/ro-survivors/commit/eaa67bfea2279cb79eac36eb2363744632fa5d9a)、[671de63](https://github.com/sugky7302/ro-survivors/commit/671de631f3a678a1fa5dccacc5b929632019c39c)、[9b7fd61](https://github.com/sugky7302/ro-survivors/commit/9b7fd61e6e206d80a1df56e9846a80c500896231) | 已完成 |
| 2026-12-08 | 補齊單機關卡與元宵節獎勵，依進度解鎖，沿用原作存檔鍵。 | 依原作 1.2.0 補齊缺少的掉落、活動獎勵和解鎖條件。 | [aaae1c9](https://github.com/sugky7302/ro-survivors/commit/aaae1c94829f9b39c8315dfdc22b78fabff37303) | 已完成（U12） |
| 2026-12-08 | 啟動時請求瀏覽器的永久儲存權限。 | 新增 `navigator.storage.persist()`。瀏覽器可決定是否核准。 | [663ef1a](https://github.com/sugky7302/ro-survivors/commit/663ef1a061b449f8491e162aa892828b3477a93e) | 已完成 |
| 2026-12-08 | 選擇資料夾後自動備份 JSON。保留最新檔及最近七天的每日檔，可用既有匯入還原。 | 新增同格式自動備份、寫入排程與重新授權。 | [663ef1a](https://github.com/sugky7302/ro-survivors/commit/663ef1a061b449f8491e162aa892828b3477a93e) | 已完成 |
| 2026-12-08 | 城堡二轉後正常取得職業經驗並升級。遷移舊轉職存檔並保留一轉進度。 | 依原作二轉欄位與 Job Lv 上限。舊格式在讀取時轉換。 | [42e8638](https://github.com/sugky7302/ro-survivors/commit/42e8638fe141cd1cc2e91d960d0d962dd593c1c0) | 已完成 |
| 2026-12-08 | 加入可升降階的拾取訓練與每種寵物的專屬技能。在本機存檔保存。 | 新增帳號 Zeny 錢包、技能價格、前置條件、退費與重置。 | [aa27330](https://github.com/sugky7302/ro-survivors/commit/aa2733074fcc8281f6ed7afdbba80a88d4afe842) | 已完成 |
| 2026-12-08 | 保留舊裝備與存檔。新欄位能續玩，原作 v1 匯出採相容投影。 | 新版保存規則版本、候選與保底。原作匯出依 v1 欄位限制處理新制內容。 | [3f76064](https://github.com/sugky7302/ro-survivors/commit/3f76064f944a4ba2477a659e0c8ed9d5f764ef2b)、[201b871](https://github.com/sugky7302/ro-survivors/commit/201b8716a3f6183b1c56b8e97c8620feae08373a) | 已完成 |
