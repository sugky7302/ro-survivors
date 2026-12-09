# 暫停選單與戰鬥結算畫面（`pause-summary`）

## 1. 目標

提供戰鬥進行中的手動與自動暫停控制，以及戰鬥勝利、陣亡或提早結束後的完整戰績結算畫面，向玩家展示本局存活時間、等級、擊殺數、獲得經驗、掉落裝備與卡片及傷害摘要，並引導安全返回普隆德拉或重啟。

## 2. 範圍

- **包含**：
  - 暫停覆蓋選單（`#pause`）：繼續遊戲（`#btn-resume`）、開啟設定視窗（`#btn-pause-options`）、離開並保存／返回選單（`#btn-quit`）、提早結束本局並結算（`#btn-endrun`，無盡模式適用）。
  - 觸發暫停機制：`Escape` 鍵（及 `P` 鍵）、觸控暫停鈕（`ro-pause` 事件），以及瀏覽器分頁切換／App 進入背景時依 `settings.autoPause` 自動暫停與 `pagehide` 自動保存中斷快照。
  - 結算畫面（`#gameover`）：勝敗標題、本局戰績晶片（職業、時間、局內等級、擊殺怪物數、Boss 數）、角色 Base/Job 經驗進度、獲得裝備與卡片／蛋／寶石／轉蛋球列表、傷害統計摘要與返回按鈕。
- **不包含**：
  - 原作線上結算伺服器等待區（`#go-server-loot`）與組隊戰利品分配（`partyLootOpen`、`gl-*`、`lr-*`）。
  - 多人暫停分支（`partyPaused` 只停個人移動不停世界時鐘，單機版移除）。
  - 暫停快照序列化細節（歸屬 `run-snapshot`）與系統設定分頁內容（歸屬 `settings`）。

## 3. 原作行為

| 行為 | 證據 |
|---|---|
| `_c()` 切換暫停狀態：若目前為重播模式（`Ko`）轉交重播暫停；若處於 `playing` 狀態則切為 `paused` 並顯示 `#pause`；若已為 `paused` 則切回 `playing` 並隱藏 `#pause`。 | `build/main-B5fPZH1M.js`：`function _c()`、`W.state==="playing"`、`gt("pause")`、`ve("pause")` |
| 暫停選單的離開按鈕（`#btn-quit`）文字依模式動態變化：一般關卡顯示「返回選單（保存中斷快照）」；無盡之塔樓層模式顯示「離開（保留目前樓層）」；無盡模式另顯示「提早結算」（`#btn-endrun`）。 | `build/main-B5fPZH1M.js`：`btn-quit`、`btn-endrun`、`Salir (sigues en este piso)`、`Salir al menú` |
| 點擊 `#btn-pause-options` 在不解除暫停的情況下開啟系統設定視窗；頁面觸發 `pagehide` 時自動執行快照儲存（`Ts()`）；當 `settings.autoPause` 為真且分頁隱藏時自動暫停。 | `build/main-B5fPZH1M.js`：`btn-pause-options`、`window.addEventListener("pagehide",...)`、`visibilitychange`、`autoPause:!0` |
| 結算畫面（`#gameover`）將資料分為四個區塊渲染於 `#go-stats`：`Partida`（職業、分:秒時間、局內等級、擊殺數、Boss 數）、`Experiencia`（Base/Job EXP 成長條）、`Botín obtenido`（裝備與卡片清單）與 `Daño de la partida`（各技能傷害條與總 DPS）。 | `build/main-B5fPZH1M.js`：`Te("go-stats").innerHTML`、`go-chips`、`go-exp`、`go-loot`、`go-cards`、`go-dps`、`fC(a,!0)`、`xR(a)` |
| 點擊結算畫面主按鈕（`#btn-restart`）隱藏 `#gameover` 並觸發返回普隆德拉回調。 | `build/main-B5fPZH1M.js`：`Te("btn-restart").onclick=()=>{ve("gameover"),n()}` |

## 4. FSD 結構

沿用 `my-ro-survivors/` 頁面優先慣例：暫停與結算只於戰鬥頁（`pages/expedition`）出現，直接作為 `src/pages/expedition/ui/` 的頁面私有子元件，不建立單頁專用 widget。

```text
src/pages/expedition/
├── ui/
│   ├── game.component.ts           # 戰鬥頁主元件（管理 playing/paused/gameover 狀態與 autoPause）
│   ├── game.component.html
│   ├── pause-overlay.component.ts  # #pause 覆蓋選單（依一般/塔模式動態按鈕與設定疊加）
│   └── run-summary.component.ts    # #gameover 結算畫面（戰績、經驗、本機戰利品與 DPS 摘要）
└── index.ts
```

- **公開 API**：由 `src/pages/expedition/index.ts` 維持對外僅匯出 `GameComponent`；`PauseOverlayComponent` 與 `RunSummaryComponent` 為頁面私有元件。

## 5. 資料模型

本模組不獨立寫入 `localStorage`，唯讀讀取 `ro-survivors:settings` 的 `autoPause`，並在離開／結算時委派 `LocalRunRepository` 與 `LocalCharacterRepository` 寫入存檔。

```ts
export type PauseQuitMode = 'standard-suspend' | 'tower-floor' | 'endless-finish';

export interface RunSummaryVm {
  victory: boolean;
  titleKey: string;
  jobLabel: string;
  elapsedSeconds: number;
  runLevel: number;
  kills: number;
  bossKills: number;
  baseExpGained: number;
  jobExpGained: number;
  baseLevelBefore: number;
  baseLevelAfter: number;
  jobLevelBefore: number;
  jobLevelAfter: number;
  lootGear: GearInstance[];
  lootCards: number[];
  lootEggs: number[];
  lootJewels: string[];
  lootBalls: number[];
  damageEntries: Array<{ id: string; name: string; total: number; dps: number }>;
  totalDps: number;
}
```

## 5.1 與 my-ro-survivors 對照

| 項目 | 內容 |
|---|---|
| 現有位置 | `my-ro-survivors/src/pages/expedition/ui/game.component.ts`、`game.component.html`、`game.css`、`src/pages/expedition/model/battle-engine.ts` |
| 已完成 | 已實作 `togglePause()`、`Escape`/`P` 快捷鍵、暫停時開啟設定／說明／技能面板並在關閉時視 `resumeAfterPanel` 恢復、戰鬥結算展示與本機暫存離開（`LocalRunRepository`）。 |
| 與原作的差異 | 1. `game.component.ts` 包含大量線上與多人邏輯（`onlineAction`、`partyPaused`、`sendOnline([{ type: 'pause', keys: ['suspend'] }])`、`partyLootOpen`），單機版須清除。2. 缺少依據 `settings.autoPause` 監聽 `visibilitychange` 自動暫停與 `pagehide` 自動寫入快照的保護。3. 結算畫面尚未整合 Build `7e733d390` 新增的 `lootJewels`、`lootBalls` 與每技能 DPS 摘要條（`go-dps`）。 |
| 後端依賴 | 原有線上模式透過 `remote-battle-repository.ts` 與 `remote-party-battle-repository.ts` 送出暫停、恢復與結算驗證；單機版移除兩個 remote repository，全程改由本機引擎直接結算並透過 `LocalRunRepository` 與 `LocalCharacterRepository` 持久化。 |
| 可參考的部分 | 可參考 `my-ro-survivors/src/pages/expedition/ui/game.component.ts` 的 `togglePause()`、設定面板疊開回復（`resumeAfterPanel`）與 `LocalRunRepository` 單人暫存離開流程；移植至新專案時，不移植 `online`/`partyPaused`/`partyLootOpen`/`remote-*` 邏輯，改將暫停選單與結算畫面拆成頁面私有子元件，並補上 `visibilitychange`（`autoPause`）、`pagehide` 快照保護、`lootJewels`/`lootBalls` 與每技能 DPS 摘要。 |

## 6. 相依

- **依賴**：`ui-kit`、`i18n`、`assets`、`settings`、`input`、`dps-meter`、`run-snapshot`、`equipment`、`cards`、`jeweler`。
- **被依賴**：`battle`、`endless-tower`。

## 7. 遷移步驟

1. 在新專案的 `src/pages/expedition/ui/game.component.ts` 實作單機暫停狀態機（參考 `my-ro-survivors` 的 `togglePause()` 與 `resumeAfterPanel`，不納入線上與多人分支），並掛載 `visibilitychange`（受 `settings.autoPause` 控制）與 `pagehide` 自動暫存。
2. 在新專案建立 `src/pages/expedition/ui/pause-overlay.component.ts`，依一般關卡／無盡之塔樓層／無盡模式動態切換離開文字與 `#btn-endrun`，支援暫停中疊開 `GameSettingsComponent`。
3. 在新專案建立 `src/pages/expedition/ui/run-summary.component.ts`，立即呈現戰績晶片、Base/Job 經驗進度、裝備／卡片／蛋／寶石／轉蛋球戰利品與 `dps-meter` 摘要。
4. 驗證勝利、陣亡、提早結算與離開暫存四種結束路徑皆正確停止遊戲迴圈並寫入本機存檔。

## 8. 驗收條件

- [ ] 戰鬥中按 `Escape`（或觸控暫停鈕）立即凍結遊戲迴圈並顯示暫停選單，再按一次立即恢復。
- [ ] 開啟 `autoPause` 時切換分頁自動進入暫停；關閉時不自動暫停。
- [ ] 從暫停選單開啟系統設定後關閉，遊戲保持暫停直到玩家點擊繼續。
- [ ] 一般關卡點選離開會先保存本機快照再返回主城；無盡模式點選提早結束直接進入結算畫面。
- [ ] 結算畫面立即列出本局時間、擊殺、經驗成長、全部本機戰利品與各技能 DPS，無任何伺服器等待訊息。

## 9. 未解問題

- 當「升級三選一」或「稀有掉落揭曉」面板開啟時按 `Escape`，是否禁止疊開暫停選單，須核對 `main-B5fPZH1M.js` 的鍵盤優先權與 `my-ro-survivors` 的 `canOpenPanel()` 行為。

## 10. 使用者決定與偏離原作

| 日期 | 需求 | 和原作差異 | 實作 commit | 狀態 |
| --- | --- | --- | --- | --- |
| 2026-12-08 | 暫停和結算視窗移除局內道具區塊。 | 原作含局內道具。新版在戰鬥 HUD 保留局內道具列。 | [c3d99e0](https://github.com/sugky7302/ro-survivors/commit/c3d99e0c4905eea5fcea51357ca092396fff0ae3) | 已完成 |
| 2026-12-08 | 暫停和結算可查看已取得的戰利品。圖示用懸浮視窗顯示裝備、卡片、蛋與寶石詳情。 | 新版暫停也顯示當局戰利品。詳情採藍白樣式、品質色、鍵盤與觸控操作。 | [c3d99e0](https://github.com/sugky7302/ro-survivors/commit/c3d99e0c4905eea5fcea51357ca092396fff0ae3) | 已完成 |
| 2026-12-08 | 遷移戰鬥 HUD、升級選單、暫停、結算、公告、提示及聊天紀錄。 | 使用領域語言 key，五語系顯示沿用原值。靜態資料與舊快照的既有名稱在顯示時轉為 key。 | 第 243 批補丁 | 已交件（K5） |
| 2026-12-09 | 結算視窗列出本局獲得的金幣。 | 原作未列；新版加一顆金幣晶片，數字與入帳一致。 | 待提交 | 已交件（第 280 批） |
| 2026-12-09 | 可續玩時顯示「暫停並離開（可續玩）」。 | 五語系依實際退出動作區分續玩和結束。塔樓樓層模式保留目前樓層的提示。 | 待提交 | 已實作（第 290 批） |
| 2026-12-09 | 說明結算時職業經驗為零的原因。 | 結算列出職業滿級、關卡衰減、四捨五入或轉職重置。當局達到職業上限時只顯示實際用於升級的經驗。 | 待提交 | 第 295 批 |
| 2026-12-09 | 結算的總傷害、技能傷害和 DPS 達 1,000 時以 K／M／B 顯示。小數最多兩位，原始數字設定優先。 | 本局傷害使用較低縮寫門檻。金幣與戰績數值沿用全域門檻。 | 待提交 | 已實作（第 319 批） |
| 2026-12-09 | t24 驗收第 319 批時發現結算「本局傷害」的數值對比不足。一般字級須達 4.5:1。 | 非滿列的數值使用固定淺色背景。深藍滿列維持白字，DPS 數字以完整不透明度顯示。 | 待提交 | 已實作（第 322 批） |
