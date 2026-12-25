# 即時 DPS 與結算傷害（`dps-meter`）

## 1. 目標

讓玩家查看單人戰鬥的傷害來源、最高單擊和 DPS，並在結算時查看相同規則的摘要。

## 2. 範圍

- **包含**　單人傷害紀錄、即時面板、來源提示、開關偏好和結算摘要。
- **不包含**　組隊玩家列表、組隊技能切換與 `dps-mode` 偏好。即時面板不負責計算實際是否命中。

## 3. 原作行為

| 行為 | 證據 |
|---|---|
| 面板按鈕和 `K` 切換展開。讀到 `ro-survivors.dps-open` 為 `"1"` 時預設展開。展開時每 500 ms 至多更新一次。 | `build/main-B5fPZH1M.js:251` 的 `gR`、`dps-toggle`、`px`、`fR=500`、`update()`。 |
| 正傷害依來源與子項累計。記錄來源首次造成傷害的時間，以及來源與子項的最高單擊。未知來源以 `otros` 記錄。 | `build/main-B5fPZH1M.js:1025` 的 `dmgLog`、`dmgSince`、`dmgMax`、`e??"otros"`。 |
| 燃燒與毒傷可聚合，合計低於 1 的列不顯示。傷害列按總傷害降序，百分比相對顯示列合計，條寬相對第一列。 | `build/main-B5fPZH1M.js:261–266` 的 `Dw()`、`fC()`、`filter(t=>t.total>=1)`、`r.total/s`、`r.total/i`。 |
| 單列 DPS 用累計傷害除以 `max(1, 場內時間 - 首次造成傷害時間)`。總 DPS 用總傷害除以 `max(1, 場內時間)`。 | `build/main-B5fPZH1M.js:261–266` 的 `fC()`、`xR()`、`Math.max(1,a.time-r)`。 |
| 結算重用單人傷害列。快照保存三組傷害紀錄且恢復時重建 Map。 | `build/main-B5fPZH1M.js:368,1025,1042` 的 `go-dps`、`fC(a,!0)`、`dmgLog.set(i,new Map(r))`。 |

## 4. FSD 結構

```text
src/pages/expedition/
├── model/combat/damage-ledger.ts
├── model/dps-summary.ts
├── ui/dps-panel.component.ts
├── ui/run-summary.component.ts
└── index.ts
```

- **職責**　DPS 面板與結算摘要同屬遠征頁面。戰鬥模型提供已套用的傷害資料。面板以節流後的摘要更新。
- **公開 API**　遠征頁面公開 `GameComponent`。DPS 彙整及面板維持頁面私有。

## 5. 資料模型

```ts
interface DamageSnapshot {
  dmgLog: Array<[source: string, parts: Array<[part: string, total: number]>]>;
  dmgSince: Array<[source: string, firstSeconds: number]>;
  dmgMax: Array<[sourceAndPart: string, maxHit: number]>;
}
interface DpsRow {
  key: string; total: number; damagePerSecond: number; share: number; maxHit: number;
}
```

- **localStorage**　`ro-survivors.dps-open` 為 `"1"` 或 `"0"`。舊組隊模式值不用在單機版。
- **v1 存檔**　三組陣列位於 `ro-survivors.run.v1.<charId>` 快照內。

## 5.1 與 my-ro-survivors 對照

| 項目 | 內容 |
|---|---|
| 現有位置 | 無已確認的 DPS 面板。可接入 `my-ro-survivors/src/pages/expedition/model/combat/damage-system.ts` 的傷害事件及 `ui/game.component.ts`。 |
| 已完成 | 傷害事件帶 `amount`、`skillId` 和目標。 `my-ro-survivors/docs/戰鬥效果稽核.md:68` 記錄故事生命下限下的實際傷害處理。未找到 DPS 面板驗證。 |
| 與原作的差異 | 參考版可取得傷害事件，但未見按來源累計、500 ms 面板、偏好與結算重用。 |
| 後端依賴 | 參考版可在伺服器推進同一套戰鬥模型。單機版在本機傷害套用點記錄數據，快照使用本機儲存。 |
| 可參考的部分 | 可移植傷害事件及技能識別欄位的設計。新增純彙整、面板與 v1 快照轉接。 |

## 6. 相依

- **依賴**　`battle`、`skills`、`input`、`ui-kit`、`i18n`、`storage`。
- **被依賴**　`battle-hud`、`pause-summary`、`run-snapshot`。三者由遠征頁面內部組合。

## 7. 遷移步驟

1. 在新專案的戰鬥傷害套用點建立紀錄。測試無效傷害和正傷害的累計。
2. 加入純彙整。固定時間與多來源資料測捨入、分母、排序及聚合。
3. 在遠征頁加入面板與偏好。用虛擬時鐘驗證節流和關閉時停止更新。
4. 接入結算及快照。以序列化往返比較重新載入前後的相同摘要。

## 8. 驗收條件

- [ ] 新專案的 `scripts/check-boundaries.mjs` 檢查通過，外部引用使用公開 `index.ts`。
- [ ] 按鈕與 `K` 能切換面板，重開遊戲記得上次狀態。
- [ ] 各來源的 DPS、最高單擊和相對百分比符合測試數值。
- [ ] 開啟時每 500 ms 至多更新一次。關閉後不更新畫面。
- [ ] 恢復快照後保有戰鬥傷害。結算能重現同一組彙整。

## 9. 未解問題

- 神威、燃燒、毒傷及混合分項的完整識別值尚待與技能目錄核對。
- 最終傷害與最高單擊使用的不同輸入值，需用具體命中案例核對。

## 10. 使用者決定與偏離原作

| 日期 | 需求 | 和原作差異 | 實作 commit | 狀態 |
| --- | --- | --- | --- | --- |
| 2026-12-08 | 傷害統計移到小地圖左側，改用藍白面板，避免蓋住 HUD。 | 新版使用與 RO 視窗一致的配色與獨立位置。 | [893553f](https://github.com/sugky7302/ro-survivors/commit/893553fb1469b5fed240728d9b9b54dccc940c50) | 已完成 |
| 2026-12-09 | t24 驗收第 319 批時發現傷害統計上的數值對比不足。一般字級須達 4.5:1。 | 非滿列的藍色長條移至文字下方。深藍滿列維持白字，並限制最亮填色。 | 待提交 | 已實作（第 322 批） |
| 2026-12-09 | 傷害統計顯示在小地圖正下方，兩者等寬。 | 面板隨小地圖調整寬度。小地圖開關和 K 快捷鍵沿用原有功能。 | 待提交 | 已實作（第 333 批） |
| 2026-12-09 | 加寬小地圖下方的傷害統計。 | 桌機寬度 320 CSS px，窄視窗依可用欄寬收窄。直式手機保留第 333 批的位置，右欄供面板使用較寬空間。技能名稱與數值有空間時同列，空間不足時換行。列表可以捲動。 | 待提交 | 已實作（第 345 批） |

### 2026-12-25 本局傷害改版

各來源與總 DPS 都使用本局實際經過時間。零秒顯示零。即時統計依序顯示來源、總傷害、占比及 DPS。列表可捲動，詳情保留首次命中及最高單擊。結算使用相同的計算方式。遊戲模擬、傷害記錄、塔樓回放及基準沿用原本資料。

### 2026-12-25 手機傷害抽屜

標題列同時顯示總傷害與總 DPS。390×844 的列表首屏至少顯示五筆，844×390 至少三筆。每筆至少 32 CSS px，整列可用滑鼠或觸控開啟詳情。鍵盤可使用來源按鈕。
