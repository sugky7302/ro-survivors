# 開發規則

本專案是 RO Survivors 的單機版 Angular 重寫。實作前核對 [架構](docs/architecture.md)、對應的 `../docs/<slug>/PLAN.md` 與[功能相依](../docs/_inventory/FEATURES.md)。純查詢只需查閱相關內容。

## 參考來源

- 已核准的差異依最新設計決策與對應計畫。其餘行為以 `../ro-survivors-frontend-2026-12-02/` 的 bundle 為準。大於 1 MB 的檔案不得整份讀入，只讀相關片段。
- 若 `../my-ro-survivors/` 存在，只作參考。移植程式碼須符合本專案結構與 `docs/architecture.md`。
- 禁止直接讀取或透過工具自動載入任何 `.env` 檔案。

## 工作規則

- 只修改你被指派的 slice 與檔案。需要修改共用檔案（`package.json`、`angular.json`、`tsconfig.json`、`src/app/*`）時，在回報中說明，不要自行修改。
- 不要執行 `git add`、`git commit`、`git checkout` 或任何改變分支的指令。版本控制由本次指定且獲授權的整合者處理。
- 不要新增套件。需要套件時，在回報中說明理由。
- 每個 slice 都要有 `index.ts` 公開 API。
- 純規則與資料轉換要有 `*.spec.ts` 單元測試。
- 完成前執行 `pnpm run check`，並確認全部通過。
- 程式碼註解用正體中文，識別名稱用英文。介面文字使用[語系鍵](../docs/i18n-keys/PLAN.md)，以正體中文（`zh-tw`）為預設與回退語系。

## 回報

若有指定回報檔，請列出完成的 slug、新增或修改的檔案、`pnpm run check` 結果、與 PLAN.md 的差異及理由、未解決的問題。檢查未通過時不得宣稱完成。交付檔最後一行寫 `DONE`。
