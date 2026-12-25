# 獨立天賦樹模擬器頁面（`talent-calculator`）

## 1. 目標

提供不進入戰鬥與 3D 場景的獨立全職業天賦樹查詢與模擬頁面（對應原作 `talents.html`）。讓玩家自由瀏覽所有一轉與二轉職業的天賦樹、模擬 50 點配點並透過網址分享指定職業視圖。

## 2. 範圍

- **包含**：
  - 獨立 Angular 懶載入路由頁面（`/talents` 與 `/talents/:jobId`，相容 `#<jobId>` 與 `?job=<jobId>` 查詢參數）。
  - 一轉職業與其下屬二轉職業的兩層分組切換清單（`#jobs`、`.line`、`.seconds`）。
  - 職業摘要區：職業名稱（含男女異名如 Bard / Dancer）、1st / 2nd job 標籤、職業敘述、點數規則說明、分支習得技能列。
  - 純記憶體內模擬計算機：每職業獨立 50 點上限、「加點／減點」模式切換（支援右鍵與 Shift 快捷退點）、一鍵重置按鈕與圖例說明。
  - 復用 `features/talent-tree` 的天賦棋盤與浮動詳情卡（`#tip`），以及多語系切換按鈕（同步寫入 `ro-survivors:settings`）。
  - 返回主遊戲首頁連結。
- **不包含**：
  - 修改實際角色存檔（模擬器結果不寫入 `ro-survivors.characters.v1`）。
  - 角色裝備／素質實戰數值模擬（公式模擬歸屬 `wiki`）。
  - 獨立 Vite 多入口 HTML 打包（改採 Angular SPA 懶載入路由）。

## 3. 原作行為

| 行為 | 證據 |
|---|---|
| `talents.html` 為獨立入口頁，僅載入 `build/talents-C3qgea03.js` 並預載共用資料模組 `build/soul_linker-JI7_ZzFw.js`，不啟動 PixiJS／Three.js 渲染引擎。 | `talents.html`：`<script type="module" src="./build/talents-C3qgea03.js">`、`modulepreload` `soul_linker-JI7_ZzFw.js` |
| 頁面啟動時抓取 `assets/manifest.json?v=<commit>` 僅建立 `icons` 路徑對照表，用於顯示職業、技能與天賦圖示。 | `build/talents-C3qgea03.js`：`fetch(\`assets/manifest.json?v=${ps.commit}\`)`、`D.set(n,"assets/"+i)` |
| 支援依 `location.hash` 或 `?job=` 參數指定預設開啟職業，切換職業時以 `history.replaceState` 更新 `#<jobId>` 並監聽 `hashchange`。 | `build/talents-C3qgea03.js`：`location.hash.slice(1)||new URLSearchParams(location.search).get("job")`、`history.replaceState(null,"",\`#${s}\`)` |
| 每個職業在記憶體 `Map`（`B`）獨立暫存模擬配點，固定以 `z = 50` 作為 Job Lv 上限；二轉職業在投入任一分支第 1 點後即自動鎖定其餘兩分支（`K(job, alloc)`），退回 0 點後解除鎖定。 | `build/talents-C3qgea03.js`：`const z=50,B=new Map`、`function K(s,a)`、`class="tree off"` |
| 支援點擊加點、切換 `add`／`remove` 模式、Shift+點擊或右鍵點擊（`contextmenu`）退點，以及 `data-reset` 清空當前職業配點。 | `build/talents-C3qgea03.js`：`data-mode="add"`、`data-mode="remove"`、`data-reset`、`contextmenu`、`E||a.shiftKey` |
| 懸停或點觸天賦節點（`[data-t]`）與技能圖示（`[data-s]`）時，於對應元件下方或上方動態定位顯示 `#tip` 詳情浮卡，捲動時自動隱藏。 | `build/talents-C3qgea03.js`：`function A(s)`、`us($[s.dataset.t])`、`ms(s.dataset.s)`、`window.addEventListener("scroll",M)` |
| 頁首提供語系按鈕，點擊後呼叫共用設定寫入函式 `G({ lang })` 更新全域設定並即時重繪。 | `talents.html`：`<button data-l="es">ES</button>`；`build/talents-C3qgea03.js`：`G({lang:o.dataset.l})` |

## 4. FSD 結構

沿用 `my-ro-survivors/` 頁面優先慣例：整個模擬器收斂於 `src/pages/talent-calculator/`，僅引用 `entities/character` 公開 API 與雙頁共用的 `features/talent-tree`。

```text
src/pages/talent-calculator/
├── model/
│   └── talent-calculator.store.ts           # 各職業暫存配點 Map、選中職業與加/減模式 signal
├── ui/
│   ├── talent-calculator-page.component.ts  # 獨立懶載入路由主頁（standalone）
│   ├── talent-calculator-page.component.html
│   └── talent-calculator-page.css
└── index.ts
```

- **公開 API**：`TALENT_CALCULATOR_ROUTES`、`TalentCalculatorPageComponent`。

## 5. 資料模型

本頁面不寫入角色進度，僅透過 `settings` 同步讀寫 `ro-survivors:settings` 的 `lang` 欄位。

```ts
export type CalculatorMode = 'add' | 'remove';

export interface TalentCalculatorState {
  selectedJobId: string;
  mode: CalculatorMode;
  maxJobLevel: 50;
  allocationsByJob: Record<string, Record<string, number>>;
}
```

## 5.1 與 my-ro-survivors 對照

| 項目 | 內容 |
|---|---|
| 現有位置 | 無（`my-ro-survivors` 僅參考 `ro-survivors.com/talents.html#sage` 抽取天賦資料，並未在 `src/pages/` 實作獨立的天賦模擬器頁面）。 |
| 已完成 | 底層資料與規則已於 `my-ro-survivors/src/entities/character/model/talent-*.ts` 與 `advancement.ts` 完成並通過 1,492 節點測試。 |
| 與原作的差異 | `my-ro-survivors` 缺少獨立 `/talents` 模擬器頁面、URL `#job` 深層連結與純記憶體 50 點試算操作。 |
| 後端依賴 | 無（純前端靜態頁面與本機規則運算）。 |
| 可參考的部分 | 頁面本身無現成程式碼可移植；可直接複用新專案由 `my-ro-survivors` 移植而來的 `entities/character` 天賦資料與純規則（1,492 節點與退點／互斥檢查），並共用 `features/talent-tree` 棋盤與 Tooltip 元件。 |

## 6. 相依

- **依賴**：`assets`、`i18n`、`ui-kit`、`settings`、`jobs`、`skills`、`talents`。
- **被依賴**：`title-screen`、`wiki`。

## 7. 遷移步驟

1. 在新專案的 `src/app/` 路由表註冊懶載入路徑 `/talents`（與 `/talents/:jobId`），並解析 `#<jobId>` 與 `?job=<jobId>` 以相容舊書籤。
2. 在新專案建立 `src/pages/talent-calculator/model/talent-calculator.store.ts`，以 Angular signals 管理選中職業、加減點模式與各職業 50 點記憶體配點，直接呼叫 `entities/character` 純規則驗證加退點與二轉自動鎖定。
3. 在新專案建立 `src/pages/talent-calculator/ui/talent-calculator-page.component.ts`，組合兩層職業按鈕網格、職業摘要、技能列、計算機工具列與 `features/talent-tree` 共用元件。
4. 驗證從 `title-screen` 與 `wiki` 開啟 `/talents` 時不載入 Three.js／PixiJS 引擎 chunk，並通過 `scripts/check-boundaries.mjs`。

## 8. 驗收條件

- [ ] 透過 `/talents#sage` 或 `/talents?job=sage` 開啟頁面時自動選中賢者並顯示其三分支天賦樹。
- [ ] 各職業保留獨立的 50 點暫存。可用天賦和配點限制依現行天賦池規則。
- [ ] 左鍵加點、切換減點模式、Shift+點擊、右鍵退點與一鍵重置皆正常運作，且完全不改動角色真實存檔。
- [ ] 切換語言時頁面標題、規則說明、天賦名稱與浮動詳情卡即時更新並寫入 `ro-survivors:settings`。
- [ ] 進入此頁不載入 3D 地圖與戰鬥引擎 chunk。

## 9. 未解問題

- 模擬配點已依職業暫存。是否支援將配點編碼到分享網址仍待決定。

## 10. 使用者決定與偏離原作

| 日期 | 需求 | 和原作差異 | 實作 commit | 狀態 |
| --- | --- | --- | --- | --- |
| 2026-12-25 | 標題頁入口改稱「天賦試算」。由百科以選定職業開啟並可返回。 | 手機版以職業選單切換職業。頁面說明試算不會更改角色。保留 `/talents#職業` 與 `/talents?job=職業` 的選職方式。 | `change/wiki-job-reference` | 已實作 |
