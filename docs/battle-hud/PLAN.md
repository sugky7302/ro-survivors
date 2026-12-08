# 戰鬥 HUD（`battle-hud`）

## 1. 目標

顯示戰鬥中的角色狀態、技能列、計時、小地圖、任務框與局內屬性面板。

## 2. 範圍

- **包含**：HP／EXP 條、等級、Buff 列、計時器／擊殺數／zeny／寶箱開銷、技能快捷列與冷卻、小地圖與縮放、任務框、局內屬性面板、Boss 血條容器。
- **不包含**：DPS 面板（`dps-meter`）、暫停選單（`pause-summary`）、結算畫面（`run-summary`）、塔專屬 HUD（`endless-tower`）。

## 3. 原作行為

| 行為 | 證據 |
|---|---|
| HUD 容器與角色資訊 | `index.html`：`#hud`、`#basic-info`、`#hud-portrait`、`#hud-name`、`#hp-fill`、`#exp-fill`、`#buffs` |
| 計時／擊殺／zeny／寶箱／倍速 | `index.html`：`#timer-box`、`#timer`、`#kills`、`#zeny`、`#chest-cost`、`#speed-btn`、`#weather` |
| 技能快捷列與冷卻 | `index.html`：`#skillbar`、CSS `skill-slot`、`slot-cast` |
| 小地圖與縮放 | `index.html`：`#minimap`、`#minimap-coords`、CSS `mm-zoom`；`"Acercar minimapa"`、`"Alejar minimapa"` |
| 任務框與劇情對話 | `index.html`：`#quest`、`#story`、`#story-face`、`#story-name`、`#story-text`、CSS `story-bar` |
| 局內屬性面板 | `index.html`：`#run-stats`、CSS `rs-base`、`rs-grid`、`rs-total`、`rs-gain` |
| Boss 血條 | `index.html`：`#boss-bar`、CSS `boss-more`、`boss-segs` |
| 低血量警示與 Buff 結束動畫 | CSS：`hp-low`、`buff-end` |
| 局內道具列 | `index.html`：`#runitems`、CSS `run-slot` |

## 4. FSD 結構

沿用 `my-ro-survivors` 慣例：戰鬥 HUD 全部留在 `pages/expedition/ui`（僅單頁使用，不建 widget）。

src/pages/expedition/ui/
├── game.component.ts       # HUD 狀態聚合（HP/EXP/Buff/計時/擊殺/zeny/座標）
├── game.component.html     # 血條、升級佇列、暫停／選項／技能視窗、結算
└── game.css

- **公開 API**：`GameComponent`（不跨 slice 公開內部 HUD 狀態）。

## 5. 資料模型

```ts
interface HudState {
  hp: number; maxHp: number;
  exp: number; expToNext: number;
  level: number; jobLevel: number;
  buffs: Array<{ id: string; remainingMs: number }>;
  timerSec: number;
  kills: number;
  zeny: number;
  chestCost: number;
  skillSlots: Array<{ id: string; cooldownRemaining: number; max: number }>;
  quest: string | null;
}
```

對應 localStorage：`ro-survivors.run.v1.<charId>`（`time`、`kills`、`level`）。

## 5.1 與 my-ro-survivors 對照

| 項目 | 內容 |
|---|---|
| 現有位置 | `src/pages/expedition/ui/game.component.ts/html/css`（血條、計時、擊殺、zeny、座標、升級佇列、暫停／選項／技能視窗、結算） |
| 已完成 | HP/XP/等級/擊殺/zeny/座標/掉落倍率顯示、升級佇列快捷（U/Esc）、暫停／選項／技能視窗、結算與結果畫面 |
| 與原作的差異 | 原作有小地圖（`#minimap`）、任務框（`#quest`）、局內屬性面板（`#run-stats`）、Boss 多段血條；my-ro-survivors 需確認這些 HUD 區塊是否已完整 |
| 後端依賴 | 多人 HUD 狀態經 `server` 推送——單機版只用本機快照 |
| 可參考的部分 | 可移植 `game.component.ts/html/css` 的 HUD 狀態聚合（HP/XP/等級/擊殺/zeny/座標/掉落倍率）與升級佇列／暫停／選項／技能視窗；移植時補小地圖、任務框、局內屬性面板與 Boss 多段血條 |

## 6. 相依

- **依賴**：`battle`、`skills`、`waves`（計時）、`boss`（血條）、`combo`（連擊顯示）、`run-items`（道具列）、`maps`（小地圖）。
- **被依賴**：`pause-summary`（結算顯示來源）、`dps-meter`（同容器）。

## 7. 遷移步驟

1. 以 Angular CLI 建立新專案。
2. 建立 `src/pages/expedition/ui/` 目錄。
3. 參考 `my-ro-survivors` 的 `game.component.ts/html/css`，移植 HUD 狀態聚合與血條／計時／擊殺／zeny。
4. 補小地圖與縮放。
5. 補任務框與局內屬性面板。
6. 補 Boss 多段血條。

## 8. 驗收條件

- [ ] HP／EXP／等級即時更新，低血量警示觸發。
- [ ] 技能冷卻動畫正確。
- [ ] 小地圖可縮放並顯示座標。
- [ ] 任務框顯示當前目標，局內屬性面板可展開。

## 9. 未解問題

- HUD 的響應式佈局（桌面／觸控）細節未還原。
- 倍速按鈕在一般模式是否可用未確認。

## 10. 使用者決定與偏離原作

| 日期 | 需求 | 和原作差異 | 狀態 |
| --- | --- | --- | --- |
| 2026-12-08 | 消除戰鬥 HUD 的元件樣式預算警告。在 1280×800、1216×650、390×680 維持逐像素相同。 | Angular 版依 8 kB 元件樣式預算精簡 CSS。保留既有 HUD 版面。 | 已落實（第 219 批） |
