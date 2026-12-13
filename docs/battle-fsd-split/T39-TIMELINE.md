# T39.1 動作接續與 T39.2 海怪第一招

2026-12-13　`battle-fsd-split/T39.1`、`battle-fsd-split/T39.2` 第一批

## 如何修改招式

範例見 [Kraken 的 inner-wave](../../ro-survivors-ng/src/game/monsters/data/boss-trees.data.json#L2588)。同一個招式只能有一種根節點。舊招式沿用原本的同步登記。需要等待或依事件決定下一步時，選用 `Timeline`。

1. 在招式的 `root` 指定 `type: "Timeline"` 與具版本的穩定 ID。
2. 在 `steps` 中列出動作。未指定 `after` 的動作會在施放時依陣列順序啟動。
3. 如果動作要等待通知，將 `after.nodeId` 指向先前的來源節點，再指定 `after.signal`。同一事件可以喚醒多個分支，依資料順序執行。每個節點只有一個來源，無需建立常駐監聽器。
4. 如果變更已存檔接續點的語意，請更換時間軸 ID 並提供舊檔轉換。只支援一般攻擊程式的根節點。階段程式與既有技能修飾器沿用原契約。

| 來源 | 通知 | 觸發條件 |
| --- | --- | --- |
| `Wait` | `OnExpire` | 從工作佇列取出自然到期的計時器。零毫秒仍遵守同時刻的登記順序。 |
| `Telegraph` | `OnResolve` | 預警仍有效，開始結算。先登記後續效果，再處理本次傷害。即使玩家已經離開範圍也會觸發。 |
| `Telegraph` | `OnHit` | 玩家實際扣血或消耗護盾。被閃避、格擋或無敵抵銷時不觸發。 |
| `Telegraph` | `OnKill` | 本次傷害成立且復活判定後玩家死亡。先觸發 `OnHit`。 |

`Pose`、`FaceTarget`、`RingEffect` 是立即動作。資料驗證拒絕重複 ID、前向參照、循環、無法發出的事件、超過 128 個節點及超過 16 層的接續鏈。引擎只建立一次節點索引，時間由首領佇列負責。

## 施放與續玩

- 以原有的 `handle` 隔離每次施放。黑板只保存本批用到的鎖定中心。每個待續工作攜帶 `programId`、`timelineId`、`nodeId` 與 `target`。末段預警不需額外欄位。取消時沿用佇列清理路徑。首領死亡時停止登記後續工作。
- 以工作原本的 `at` 推算接續時間。跨步追趕時保留同時刻順序。施放仍消耗原本的一次場次亂數。這批動作不需要額外的亂數游標。
- Kraken 外圈預警 1,300 ms。結算時發出十個環形排列的觸手特效，再於施放時鎖定的中心登記內圈。900 ms 後結算內圈。舊版只有外圈預警的快照會在還原時補上接續點。舊版內圈直接結算。沒有改寫舊存檔或更新基準。
- `impactTreeAtom()` 已移除 `krakenOuter` 分支。舊版效果名稱的轉換只在讀檔時執行。

## 修改檔案

程式路徑以 `ro-survivors-ng/src/` 為根目錄。

| 範圍 | 檔案 |
| --- | --- |
| `engine/ai/combat-action/` | `index.ts`、`events.ts`、[timeline.ts](../../ro-survivors-ng/src/engine/ai/combat-action/timeline.ts)、`timeline.spec.ts` |
| `game/monsters/` | `boss-timeline.ts`、`boss-trees.schema.ts`、`data/boss-trees.data.json`、`data/boss-trees.schema.json` |
| `game/bosses/` | `boss-atom-queue.ts`、`boss-brain.ts`、`boss-state.ts`、`boss-tree-snapshot.ts`、`controller.ts`、`controller.spec.ts`、`byalan/kraken-encounter.ts`、`byalan-boss-attacks.integration.spec.ts` |
| `game/bosses/resolution/` | [timeline.ts](../../ro-survivors-ng/src/game/bosses/resolution/timeline.ts)、`timeline.spec.ts`、`scheduler.ts`、`warnings.ts`、`impacts.ts`、`damage.ts` |
| `game/runtime/` | `battle-player-damage.ts`、`battle-simulation-context.ts`、`battle-step.ts` |
| `docs/battle-fsd-split/` | [PLAN.md](PLAN.md#57-資料驅動的首領行為樹與動作樹)、[TASK.md](TASK.md#t38-與-t39-首領系統)、本報告 |

## 驗證

- `pnpm exec vitest run --config vitest.core.config.mjs timeline.spec.ts byalan-boss-attacks.integration.spec.ts` 共 37 項通過。涵蓋等候與預警中讀檔、同時施放、搶占、反傷死亡、擊殺、無效資料、固定輸入重播、舊外圈與新內圈還原。
- 遷移前後以 48 個種子各跑 50 ms 與 373 ms 兩種更新間隔，每場 60 秒。共 345 次施放，事件、傷害、位置、朝向、畫面查詢與場次亂數的 SHA-256 均為 `d0c4e2653bbf77558ee1769776bfd4e4c41014252b5f293159b34a4ba422e337`。
- 52 筆首領樹的原始快照比對中，僅 Kraken 不同。排除新增的 `continuation` 欄位並固定物件鍵順序後，52 筆的事件與快照均相符。
- `node scripts/battle-arena-baseline.mjs` 七組指紋相符。`pnpm run check:data` 驗證 63 份資料與 97 組靜態快照。
- `pnpm run check` 通過。核心 4,103 項、工具 46 項、Angular 1,437 項，共 5,586 項。初始檔案 927.20 kB，比 T38 增加 0.99 kB。Angular 測試環境仍提示缺少原生 Canvas `getContext()`。

## 差異與未完成項目

採用可選的時間軸根節點，保留同步動作樹的既有契約。施放資料跟著尚未結算的工作保存，無需另外維護全域黑板。既有規則版號不變。新版可讀取舊版外圈與內圈預警。舊版程式無法讀取包含新接續欄位或新計時工作的存檔。

第一批留下的五種 Kraken 腳本由 [T39.2 第二批](T39-KRAKEN.md) 接手。其餘首領與 20 倍密度複測留在 T39.3、T39.4。本批不宣告整個 T39 完成。

DONE
