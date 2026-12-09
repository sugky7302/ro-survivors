# 未完成關卡快照（`run-snapshot`）

## 1. 目標

讓玩家回到未完成的一般關卡，也能捨棄場次並結算已取得的成果。

## 2. 範圍

- **包含**　每角色快照、存檔時機、v1 轉接、繼續、捨棄、結算去重與損壞資料處理。
- **不包含**　組隊重連、伺服器場次 Token、一般快照中的故事及無盡之塔。無盡之塔走其專用暫存。

## 3. 原作行為

| 行為 | 證據 |
|---|---|
| 每名角色以 `ro-survivors.run.v1.<charId>` 保存。讀取時檢查 `v===1`。一般本機暫存排除開發角色、已結算、死亡、故事、塔和隊伍場次。 | `build/main-B5fPZH1M.js:136,5435` 的 `Sw`、`kI()`、`Ah()`、`td()`、`Ts()`。 |
| 離開戰鬥、頁面隱藏及 `pagehide` 時嘗試保存。若存在未完成場次，關卡入口顯示關卡、分秒與等級並提供繼續或捨棄。 | `build/main-B5fPZH1M.js:5435,5441` 的 `pagehide`、`visibilitychange`、`Ts()`、`j3()`、`Partida a medias`。 |
| 快照保存時間、生命、經驗、玩家位置、難度、武器、槽位、被動、戰利品、首領、部分拾取物、待選卡和傷害紀錄。未能保存的開箱狀態會退回消耗並調整開箱次數。 | `build/main-B5fPZH1M.js:1025–1031` 的 `snapshot()`、`openingCost`、`chestsOpened-n`、`hand`、`pickups.flatMap`。 |
| 恢復時重建 Map，還原節慶球和稀有首領的已知狀態。`restore()` 接收快照資料。 | `build/main-B5fPZH1M.js:1031–1046,5451` 的 `restore(e)`、`festivalBallsFromSave()`、`festivalRare`、`dmgLog.set`。 |
| 捨棄先移除快照並以未通關結果結算。一般結算也移除快照。 | `build/main-B5fPZH1M.js:136,5441,5451` 的 `xI()`、`win:!1`、`V1()`、`Rw()`、`td(Ht.id)`。 |
| 匯入可接受合法的一般關卡 v1 快照。驗證玩家位置、時間、武器歷史及重要陣列。 | `save-transfer.js:64–76,105` 的 `validRun()`；`build/main-B5fPZH1M.js:5430–5432` 的 `isStage`。 |

## 4. FSD 結構

```text
src/pages/expedition/
├── api/local-run-repository.ts
├── model/run-snapshot.ts
├── model/run-resume.ts
├── ui/resume-run-dialog.component.ts
└── index.ts
src/entities/save-game/
├── model/run-v1-wire.ts
└── index.ts
```

- **職責**　遠征頁面擁有執行狀態、還原及結算。共有實體描述匯入匯出使用的 v1 契約。`app` 在廣場出發後組合恢復流程。
- **公開 API**　`GameComponent` 及必要的進入參數。存檔實體另公開 v1 形狀驗證。廣場不用匯入遠征頁面。

## 5. 資料模型

```ts
interface RunSnapshotV1 {
  v: 1; stage: string; savedAt?: number; time: number; level: number;
  player: { x: number; y: number };
  charExp: { base: number; job: number; level?: number; exp?: number };
  slots: unknown[]; weapons: Array<{ id: string; history: unknown[] }>;
  passives: unknown[][]; passiveRank: unknown[][];
  runItems: Array<[string, { vals: unknown[] }]>;
  runLoot: object[]; runCards: unknown[]; bosses: object[]; pickups: object[];
  runEggs?: unknown[]; runJewels?: unknown[]; runBalls?: unknown[];
  dmgLog?: Array<[string, Array<[string, number]>]>;
  dmgSince?: Array<[string, number]>; dmgMax?: Array<[string, number]>;
}
```

- **localStorage 與 v1 存檔**　`ro-survivors.run.v1.<charId>` 指向快照。上列是相容形狀的摘要，編解碼器需保留 `gate`、`difficulty`、`hand` 等已知附加欄位。

## 5.1 與 my-ro-survivors 對照

| 項目 | 內容 |
|---|---|
| 現有位置 | `my-ro-survivors/src/pages/expedition/model/run-snapshot.ts`、`api/local-run-repository.ts`、`api/remote-battle-repository.ts`。 |
| 已完成 | 可保存完整技能、詠唱與魔物狀態，預覽不消耗快照。 `my-ro-survivors/tests/run-repository.test.mjs` 驗證恢復、容量失敗及角色隔離。 `my-ro-survivors/docs/late-cycles-engine-validation.md:26` 記錄 111 次暫存恢復與 1592 次 JSON 往返。 |
| 與原作的差異 | 參考版使用 `ro-survivor-angular:suspended-run:v1:`、只允許暫停時存一次，且儲存長度上限為 4,000,000 個字元。原作一般關卡可在隱藏或離開時暫存，v1 快照列出首領及部分拾取物。 |
| 後端依賴 | 參考版另有遠端戰鬥恢復與伺服器去重。新專案將結算和移除快照設為同一筆本機進度提交，避免中斷後重複給獎。 |
| 可參考的部分 | 可移植儲存 port、純 JSON 驗證、恢復及容量測試。新專案需加原作 v1 對應、原作保存時機與捨棄結算。 |

## 6. 相依

- **依賴**　`storage`、`battle`、`difficulty`、`loot`、`run-items`、`level-up-picker`、`dps-meter`、`ui-kit`。
- **被依賴**　`stage-select`、`pause-summary`、`save-transfer`。跨頁流程由 `app` 接線。

## 7. 遷移步驟

1. 在新專案建立 v1 快照類型和欄位映射。以原作樣本及空選用欄位測試編解碼。
2. 加入本機儲存庫和保存時機。測試純單人、死亡、故事、塔與頁面隱藏分支。
3. 恢復角色、計時、武器、選卡、首領及拾取物。測試傷害與掉落在恢復前後一致。
4. 加入繼續及捨棄。用錯誤注入驗證結算、刪除快照與重複提交一致。

## 8. 驗收條件

- [ ] 新專案的 `scripts/check-boundaries.mjs` 檢查通過，外部引用使用公開 `index.ts`。
- [ ] 一般關卡離開後可找到該角色未完成快照，其他角色不受影響。
- [ ] 恢復後保留時間、位置、武器歷史、戰利品、待選卡及 DPS。
- [ ] 捨棄只結算已取得的成果，且不增加通關紀錄。
- [ ] 任何一個寫入失敗時皆可重試，沒有重複發獎或無法恢復的部分更新。

## 9. 未解問題

- 程式中使用的場次附加欄位、門與選卡時間還需用不同狀態的原作存檔樣本核對。
- 原作手動離開、隱藏頁面及關閉瀏覽器在不同裝置的寫入時序尚未執行驗證。

## 10. 使用者決定與偏離原作

| 日期 | 需求 | 和原作差異 | 實作 commit | 狀態 |
| --- | --- | --- | --- | --- |
| 2026-12-08 | 同步金字塔的牆面阻擋與續玩資料。 | 依原作阻擋隔牆近戰、位移與斜角。保存地面資源、詠唱、圖騰、頭目和倒數狀態。 | [0b5d0e9](https://github.com/sugky7302/ro-survivors/commit/0b5d0e91ff3a05a84216271092438460ecde0809) | 已完成（U2、U3） |
| 2026-12-09 | 深潮裂口支援續玩。 | 續玩保留波次、頭目生命與 MVP 倒數。潮柱與進行中的預警依頭目招式重新產生。 | 待提交 | 已交件（第 278 批） |
| 2026-12-09 | 續玩按「繼續」沒有反應。舊快照不能被無聲丟棄，驗證失敗時要提示玩家。 | `read()` 只回傳快照或 `null`，呼叫端無法分辨「沒有資料」與「資料讀不回來」。新增 `inspectRunSnapshot()`／`RunProgress.inspect()`，回報 `ok`／`empty`／`invalid`；廣場與戰鬥頁依狀態提示玩家，不再無聲開新局或回到廣場。舊快照缺少新增旗標（含 `deityCombatRules`、`soulCharge`、`damagePotionRules`、`earlyExpRules`、`meatPickupRules`）時仍判定為可用。 | 待提交 | 已交件（第 312 批） |
