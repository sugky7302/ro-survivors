# PLAN.md 範本

每個功能的 `docs/<slug>/PLAN.md` 都依這個範本撰寫。`<slug>` 與 `docs/_inventory/FEATURES.md` 中的 slug 相同。

## 寫作規則

- 使用正體中文。保留檔案路徑、識別名稱與必要的技術用語。
- 使用短句與主動語態。每句只寫一項指令。
- 同一個概念使用同一個用語。
- 把條件寫在動作之前。
- 操作步驟依執行順序排列。
- 每項關於原作行為的敘述，都要附上證據（bundle 檔名加字串或識別名稱）。
- 無法從 bundle 確認的內容，寫在「未解問題」，不要猜測。

## 全域決策

- 目標框架是最新穩定版 Angular：standalone 元件、signals、zoneless change detection。
- 架構遵循 Feature-Sliced Design：`app`、`pages`、`widgets`、`features`、`entities`、`shared`。
- 同層的 slice 不互相匯入。每個 slice 只透過 `index.ts` 公開 API。
- 遊戲迴圈與渲染（PixiJS、Three.js）在 Angular change detection 之外執行。
- 單機版沒有後端。移除線上帳號、多人、排行榜、反作弊、維護公告與遙測。
- 存檔格式要與原作的 `save-transfer.js` 格式（`ro-survivors-save` v1）相容。

## 參考實作：`my-ro-survivors/`

`my-ro-survivors/` 是使用者先前的實作：Angular 22、FSD、Three.js、Node.js 後端與 SQLite。

單機版從零建立新專案。`my-ro-survivors/` 只當參考，不直接在它上面修改。可以參考它的設計、規則與驗證紀錄，也可以移植個別程式碼，但移植後的程式碼要符合新專案的結構。

- 撰寫每份計畫前，先讀 `my-ro-survivors/docs/architecture.md`。
- 再用 grep 找出該功能在 `my-ro-survivors/src/` 與 `my-ro-survivors/docs/` 中已有的實作與驗證紀錄。
- FSD 結構沿用它的慣例：頁面優先；只有一處使用的流程留在頁面，不建立空的 feature 或 widget；外部只使用 slice 的 `index.ts`；邊界由 `scripts/check-boundaries.mjs` 檢查。
- 它的後端功能（`server/`）在單機版要改成本機儲存。
- 不要讀取 `.env`。

## 範本

```markdown
# <功能名稱>（`<slug>`）

## 1. 目標

用 1 到 3 句說明這個功能為玩家做什麼。

## 2. 範圍

- **包含**：……
- **不包含**：……（包括單機版移除的部分）

## 3. 原作行為

逐項說明原作的行為。每項附上證據。

| 行為 | 證據 |
|---|---|
| …… | `build/<檔名>`：`<字串或識別名稱>` |

## 4. FSD 結構

列出建議的目錄與檔案，並說明各自的職責。

src/<layer>/<slice>/
├── ui/
├── model/
├── lib/
└── index.ts

- **公開 API**：`index.ts` 匯出的項目。

## 5. 資料模型

TypeScript 介面。註明對應的 localStorage key 與存檔欄位。

## 5.1 與 my-ro-survivors 對照

| 項目 | 內容 |
|---|---|
| 現有位置 | `my-ro-survivors/src/...` 的路徑，沒有就寫「無」 |
| 已完成 | 已實作且有驗證紀錄的部分 |
| 與原作的差異 | 對照第 3 節找出的差異 |
| 後端依賴 | 用到 `server/` 的部分，以及改為本機儲存的方式 |
| 可參考的部分 | 可移植的規則、資料或程式碼，以及移植時要修改的地方 |

## 6. 相依

- **依賴**：此功能使用的其他 slug。
- **被依賴**：使用此功能的其他 slug。

## 7. 遷移步驟

依執行順序列出步驟。每步都要能單獨驗證。

## 8. 驗收條件

- [ ] 可觀察、可測試的條件。

## 9. 未解問題

- 尚未從 bundle 確認的行為，以及需要使用者決定的事項。
```
