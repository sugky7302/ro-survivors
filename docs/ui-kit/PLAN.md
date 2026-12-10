# 共用介面元件（`ui-kit`）

## 1. 目標

讓玩家在不同功能中使用一致的視窗、按鈕、頁籤和回饋訊息。提供鍵盤、手把及觸控都可操作的共用基礎。

## 2. 範圍

- **包含**　視覺權杖、視窗、按鈕、頁籤、對話框、Toast、Tooltip、載入遮罩和介面比例支援。
- **不包含**　裝備、技能、怪物等領域提示內容。手把映射由 `input` 管理。

## 3. 原作行為

| 行為 | 證據 |
|---|---|
| 共用視窗使用 12 px 圓角，按鈕使用 10 px 圓角。字級權杖從 10 px 到 40 px。 | `build/main-hOcO6pzu.css` 的 `.ro-window`、`.ro-btn`、`--fs-xs`、`--fs-display`。 |
| 覆蓋層置中，使用安全區內距及 `100dvh` 高度限制。視窗與覆蓋層分別使用 220 ms 和 180 ms 入場動畫。 | `build/main-hOcO6pzu.css` 的 `.overlay`、`env(safe-area-inset-*)`、`pop-in .22s`、`fade-in .18s`。 |
| 通用對話框接受標題、內容與動作，開啟後聚焦最後一個項目。確認視窗組合取消與主要動作。 | `build/main-B5fPZH1M.js:343` 的 `qe()`、`ga()`、`od()`、`npc-options`、`lastElementChild.focus()`。 |
| 戰鬥 Toast 可依品質套用樣式。技能提示由 HUD 呼叫。載入遮罩使用 42 px 轉圈。 | `build/main-B5fPZH1M.js:366` 的 `toast()`、`t4()`；`build/main-hOcO6pzu.css` 的 `.loading-ring`、`spin .9s`。 |
| 桌面與觸控提示有不同顯示條件。設定可寫入根元素的 `--ui`。 | `build/main-hOcO6pzu.css` 的 `.desktop-only`、`.touch-only`、`--ui`；`build/main-B5fPZH1M.js:1140` 的 `m0()`。 |

## 4. FSD 結構

```text
src/shared/ui/
├── brand/brand.css
├── ro-window/index.ts
├── ro-button/index.ts
├── ro-tabs/index.ts
└── overlay/
    ├── overlay-host.component.ts
    ├── overlay-state.ts
    └── index.ts
```

- **職責**　權杖定義主題與尺寸。視窗投影呼叫者內容。覆蓋層管理焦點、關閉及暫態狀態。
- **公開 API**　視窗、按鈕、頁籤、`openDialog()`、`showToast()`、`showTooltip()`、載入遮罩。呼叫端傳入純文字或 Angular 樣板。

## 5. 資料模型

```ts
interface DialogAction {
  id: string;
  label: string;
  primary?: boolean;
  disabled?: boolean;
}
interface DialogRequest { title: string; actions: readonly DialogAction[] }
interface ToastRequest { text: string; tone?: string; durationMs?: number }
interface LoadingState { label: string; progress?: number }
```

- **localStorage**　無專屬鍵。`settings` 提供 `uiScale`。
- **v1 存檔**　無對應欄位。

## 5.1 與 my-ro-survivors 對照

| 項目 | 內容 |
|---|---|
| 現有位置 | `my-ro-survivors/src/shared/ui/brand/brand.css`；共用圖像元件位於 `my-ro-survivors/src/shared/ui/character-sprite/` 和 `sprite-preview/`。角色與礦物商店的對話框留在各頁面。 |
| 已完成 | 標題、選角、商店使用 RO 視窗樣式。 `my-ro-survivors/docs/evidence/characters-mobile-360.jpg` 與 `ore-shop-mobile-360.jpg` 記錄窄螢幕呈現。 `my-ro-survivors/docs/部署驗證.md:80,93` 記錄尺寸檢查。 |
| 與原作的差異 | 參考版已有共享樣式與圖像元件。通用對話框、Toast 及 Tooltip 的集中主持介面未找到。 |
| 後端依賴 | 無。實際業務資料由頁面或功能注入。 |
| 可參考的部分 | 可參考權杖與投影樣式，可移植通用圖像元件。新專案將單頁視窗內容留在頁面。 |

## 6. 相依

- **依賴**　`i18n` 的共用標籤可由上層傳入。`input` 的焦點語意由上層接線。
- **被依賴**　`title-screen`、`character-select`、`character-create`、`save-transfer`、`settings`、各 NPC 視窗與戰鬥 HUD。

## 7. 遷移步驟

1. 在新專案建立共用主題權杖與基礎元件。用元件樣例核對尺寸、狀態與安全區。
2. 建立對話框與頁籤互動。測試鍵盤到達、焦點回復及關閉。
3. 建立 Toast、Tooltip 和載入遮罩。測試離開畫面時清理畫面與計時器。
4. 接入介面比例與觸控樣式。測試窄視窗下內容可捲動且主要按鈕可用。

## 8. 驗收條件

- [ ] 新專案的 `scripts/check-boundaries.mjs` 檢查通過，外部引用使用公開 `index.ts`。
- [ ] 遊戲通用對話框可由鍵盤開啟、執行和取消。
- [ ] 關閉最上層覆蓋層後焦點返回觸發控制項。
- [ ] 窄螢幕與高介面比例下，標題和主要動作仍可操作。
- [ ] Toast、Tooltip 和載入遮罩可獨立顯示及清理。

## 9. 未解問題

- 各種 Tooltip 觸控關閉時機及全部覆蓋層的堆疊優先序尚未逐一核對。
- 開源版可重用的字型、游標及主題素材範圍待確認。

## 10. 使用者決定與偏離原作

| 日期 | 需求 | 和原作差異 | 實作 commit | 狀態 |
| --- | --- | --- | --- | --- |
| 2026-12-08 | 技能圖示提供藍白說明視窗。支援滑鼠、鍵盤和 Escape。 | 沿用原作的技能提示內容，並共用定位與鍵盤操作。 | [893e07e](https://github.com/sugky7302/ro-survivors/commit/893e07ee66d3ed5f1a3ec594e6656f54fd3246e9) | 已完成 |
| 2026-12-08 | 按鈕、頁籤、開關和卡片使用登入畫面的同一聲 tick。 | 沿用原作合成音，套用到共用互動元件。戰鬥技能列和觸控操作區保持靜音。 | [3015a6d](https://github.com/sugky7302/ro-survivors/commit/3015a6d8a2fb98e144efd778324a718dac16d8d0)、[893e07e](https://github.com/sugky7302/ro-survivors/commit/893e07ee66d3ed5f1a3ec594e6656f54fd3246e9) | 已完成 |
| 2026-12-08 | 移除已選頁籤和按鈕滑過時的重複高亮、外框與文字重影。 | 調整共用選中與滑過狀態。鍵盤仍可辨識焦點。 | [893e07e](https://github.com/sugky7302/ro-survivors/commit/893e07ee66d3ed5f1a3ec594e6656f54fd3246e9) | 已完成 |
| 2026-12-08 | 怪物資料改成圖示旁的懸浮視窗，包含能力、弱點與掉落。 | 原作有懸浮視窗。新版加入鍵盤和觸控操作，移除下方詳細區。 | [1a64d85](https://github.com/sugky7302/ro-survivors/commit/1a64d8529d02bd7c64bac8feabf5b72de6f5a231) | 已完成 |
| 2026-12-08 | 暫停和結算可查看已取得的戰利品。圖示用懸浮視窗顯示裝備、卡片、蛋與寶石詳情。 | 新版暫停也顯示當局戰利品。詳情採藍白樣式、品質色、鍵盤與觸控操作。 | [c3d99e0](https://github.com/sugky7302/ro-survivors/commit/c3d99e0c4905eea5fcea51357ca092396fff0ae3) | 已完成 |
| 2026-12-08 | 使用指定的初版八階品質色票，統一掉落光柱、選卡外框、標籤與提示名稱。 | 依序採粗糙 #9D9D9D、普通 #FFFFFF、優秀 #1EFF00、稀有 #0070DD、史詩 #A335EE、傳說 #FF8000、神兵 #E6CC80、傳家寶 #00CCFF。淺底維持文字對比。 | [8722be0](https://github.com/sugky7302/ro-survivors/commit/8722be08358145fe86dd59ff8227723811a736d4)、[be8b17b](https://github.com/sugky7302/ro-survivors/commit/be8b17b4ca3714e8bc267933fb2c4632055d2c5c) | 已由雙色票取代 |
| 2026-12-08 | 讓局內道具、增益及寶箱卡提供說明。顯示名稱、品質、類型、數值、時間、層數和冷卻。 | 新版共用藍白提示。支援滑鼠、鍵盤及觸控，提示限制在視窗內。 | [3ddd4ec](https://github.com/sugky7302/ro-survivors/commit/3ddd4ec847286eea0fc90d34d3b1766f6edc3fba) | 已完成 |
| 2026-12-08 | 品質顏色改用使用者指定的兩套色票：淺色色票用在淺底面板（#f0f3fa），深色色票用在深底面板、掉落揭示與 3D 光柱（#151c2d）。卡片與標籤的邊框取階級色 30%，底色取 12%。 | 原作使用魔獸世界的品質色（#9D9D9D、#FFFFFF、#1EFF00 等），而且直接以實色當邊框。 | [be8b17b](https://github.com/sugky7302/ro-survivors/commit/be8b17b4ca3714e8bc267933fb2c4632055d2c5c) | 已完成 |
| 2026-12-08 | 品質標籤壓在卡片邊緣時，底色混入面板底色，不使用透明底，避免文字落在深色戰鬥場景上看不見。 | 使用者範例使用透明底；這是落地時的必要調整。 | [be8b17b](https://github.com/sugky7302/ro-survivors/commit/be8b17b4ca3714e8bc267933fb2c4632055d2c5c) | 已完成 |
| 2026-12-09 | 名稱與詳細說明都貼近觸發元素，縮放及捲動後仍留在畫面內。 | 新版共用提示的頂層顯示、錨點定位、翻轉與邊界計算。 | 待提交 | 已實作（第 293 批） |
| 2026-12-10 | 深色模式的按鈕看不出來（底色與面板幾乎相同，只剩細框）。 | 新增按鈕與膠囊的深色權杖：一般鈕底比面板亮一階、邊框對面板 ≥ 3:1、文字 ≥ 4.5:1；主要鈕以強調色填滿且白字 ≥ 4.5:1；hover 更亮、停用改為固定暗底＋灰字；GS／篩選膠囊與遠征狀態徽章改用同一組膠囊權杖，升級選單的 `.pk-act` 一併改接。淺色值全部維持原樣。對比由 `scripts/check-theme-contrast.test.mjs` 驗證（列入 `pnpm run check`）。 | 待提交 | 已交件（第 384 批） |
