# 關卡選擇與解鎖系統（`stage-select`）

## 1. 目標

讓玩家透過普隆德拉探險隊長瀏覽全部 12 個常駐與節慶關卡，檢視等級建議、裝備分數（Gearscore）與前置條件、怪物與 MVP 資訊及可掉落裝備／卡片，並選擇以標準模式、故事模式或跨角色跳過故事的方式出發。

## 2. 範圍

- **包含**：
  - 12 個關卡定義（`We`）：Tier 1（`prontera`、`sewer`、`sunken`）、Tier 2（`byalan`、`payon`、`payon_cave`、`prt_castle`、`louyang`）、Tier 3（`geffen`、`goblin_camp`、`goblin_throne`、`pyramid`）。
  - 關卡解鎖規則（`Ym`）：前置非節慶關卡 MVP 擊敗（含替代認定 `mI`）、最低 Gearscore（`gsMin`）、最低 Job Lv（`jobLvMin`，普隆德拉城堡為 50）、前置故事通關（`story`）。
  - 關卡選擇元件（`SelectExpeditionComponent`）：角色 Gearscore 顯示、關卡清單與橫幅（`assets/stages/<id>.jpg`）、條件檢核標籤、小怪／Mini／MVP 懸停掉落 Tooltip、可掉裝備與卡片預覽。
  - 故事入口與跨角色「跳過故事」（`features/skip-story`）：帳號內他角已通關故事時可直接領獎並跳過（不含 EXP）。
  - 新解鎖關卡 `NEW` 標記與每角色已讀紀錄（`ro-survivors.stages-seen.v1.<charId>`）。
- **不包含**：
  - 難度滑桿計算公式（歸屬 `difficulty`，由同一個 `entities/expedition` 與 `features/select-expedition` 協作呈現）。
  - 故事劇情演出腳本（歸屬 `story`）。
  - 組隊集結提案、準備鎖與遠端組隊出征（單機版已移除）。

## 3. 原作行為

| 行為 | 證據 |
|---|---|
| `We` 陣列定義 12 個關卡：Tier 1 `prontera`(Lv 1–8, GS 0)、`sewer`(9–12, GS 20)、`sunken`(13–15, GS 40, `story:"sunken_story"`)；Tier 2 `byalan`(16–20, GS 110)、`payon`(21–25, GS 135)、`payon_cave`(26–30, GS 165)、`prt_castle`(31–35, GS 185, `jobLvMin:50`)、`louyang`(26–30, GS 0, 節慶)；Tier 3 `geffen`(31–34, GS 280)、`goblin_camp`(34–37, GS 310)、`goblin_throne`(37–40, GS 340)、`pyramid`(41–50, GS 1200)。 | `build/main-B5fPZH1M.js`：`const We=[{id:"prontera",...},...,{id:"louyang",...}]`；`assets/stages/*.jpg`（12 張） |
| 解鎖函式 `Ym(char, idx, gs)` 檢查 4 項條件：(1) 前一非節慶關卡 MVP 已擊敗（含舊版替代 `mI={mastering:["golden_thief_bug"],kraken:["eddga","moonlight"]}`）；(2) `gs >= stage.gsMin`；(3) `!stage.jobLvMin || char.jobLevel >= stage.jobLvMin`；(4) `!stage.story || char.stagesCleared.includes(stage.story)`。 | `build/main-B5fPZH1M.js`：`function Ym(a,e,t=hl(a))`、`const mI={...}`、`function Xm(a,e)` |
| 每名角色已看過的關卡儲存在 `ro-survivors.stages-seen.v1.<charId>`（字串陣列），首次解鎖但未點閱的關卡顯示 `.stg-new` 徽章。 | `build/main-B5fPZH1M.js`：`const BA=a=>xa(\`ro-survivors.stages-seen.v1.${a}\`)`、`function MG(a)` |
| 關卡詳情區顯示怪物與 Boss 頭像（`[data-mob]`），懸停於 `#skill-tip` 顯示等級、HP、標籤與掉落清單（`SG`、`st-drops`）。 | `build/main-B5fPZH1M.js`：`p.target.closest("[data-mob]")`、`SG(b.dataset.mob)`、`st-drops` |
| 若關卡含故事且帳號內其他角色已完成該故事（`canSkip(storyId)`），顯示「跳過故事」（`#stg-skip`）按鈕，領取故事獎勵而不重打（不給 EXP）。 | `build/main-B5fPZH1M.js`：`stg-skip`、`canSkip(T)`、`Saltar historia` |
| 點擊出發（`#stg-go`）時，若該角色尚有未完成快照（`ro-survivors.run.v1.<charId>`），先詢問繼續或捨棄；否則開啟難度設定並啟動戰鬥。 | `build/main-B5fPZH1M.js`：`EG()`、`stg-go`、`stg-story` |

## 4. FSD 結構

沿用 `my-ro-survivors/` 既有的 `entities/expedition`、`features/select-expedition` 與 `features/skip-story` 邊界。

```text
src/entities/expedition/
├── model/
│   ├── stage-guide.ts            # ExpeditionStageInfo、12 關卡定義、Ym/Xm 解鎖規則
│   └── stages-seen.repository.ts # ro-survivors.stages-seen.v1.<charId> 讀寫
└── index.ts

src/features/select-expedition/
├── model/
│   └── selection.ts              # 選中關卡、未讀清除與出發前置檢查
├── ui/
│   ├── select-expedition.component.ts  # #stages 雙欄選擇視窗、怪物懸停卡與難度入口
│   ├── select-expedition.component.html
│   └── select-expedition.css
└── index.ts

src/features/skip-story/
├── ui/
│   ├── skip-story.component.ts         # 跨角色跳過故事選擇獎勵與二轉介面（本機直接執行）
│   └── story-skip-actions.component.ts
└── index.ts
```

- **公開 API**：
  - `entities/expedition`：`ExpeditionStageInfo`、`STAGE_CATALOG`、`evaluateStageUnlock`、`StagesSeenRepository`。
  - `features/select-expedition`：`SelectExpeditionComponent`。
  - `features/skip-story`：`SkipStoryComponent`、`StorySkipActionsComponent`。

## 5. 資料模型

對應 `localStorage` key：`ro-survivors.stages-seen.v1.<charId>`（`string[]`）與 `ro-survivors.characters.v1`（唯讀讀取 `stagesCleared`、`mvpsDefeated`、`jobLevel` 與 `equipped`）。相容 `save-transfer.js` 的 `seenPrefix`。

```ts
export type StageTier = 1 | 2 | 3;

export interface ExpeditionStageInfo {
  id: string;
  nameKey: string;
  placeKey: string;
  levels: string;
  tier: StageTier;
  gsMin: number;
  jobLvMin?: number;
  story?: string;
  storyOnly?: boolean;
  season?: boolean;
  mapId: string;
  bgmId: string;
  monsters: StageGuideMonster[];
  minis: StageGuideMonster[];
  mvp: StageGuideMonster;
  lootItems: StageGuideItem[];
}

export interface StageUnlockStatus {
  unlocked: boolean;
  needMvp: string | null;
  mvpOk: boolean;
  gsOk: boolean;
  jobOk: boolean;
  storyOk: boolean;
}
```

## 5.1 與 my-ro-survivors 對照

| 項目 | 內容 |
|---|---|
| 現有位置 | `my-ro-survivors/src/entities/expedition/model/stage-guide.ts`、`lap-labels.ts`、`my-ro-survivors/src/features/select-expedition/`、`my-ro-survivors/src/features/skip-story/`、`my-ro-survivors/src/pages/expedition/model/stage-guide.ts` |
| 已完成 | 已實作關卡選擇、攻略詳情（怪物／頭目／裝備／卡片／GS 與 Job 條件藍紅框標籤）、跨角色故事跳過與桌面／390px 手機驗證（見 `docs/關卡介紹與角色標示.md`）。 |
| 與原作的差異 | 1. `my-ro-survivors` 的關卡清單是 9 張一般關卡（含獸人村、迷宮森林）+ 聖誕節／元宵節 × 1~6 周目（`roLap`），與 Build `7e733d390` 的 12 張單周目關卡（含 `geffen`、`goblin_camp`、`goblin_throne`、`pyramid`、`louyang`）有顯著差異。2. `my-ro-survivors` 缺少 `ro-survivors.stages-seen.v1.<charId>` 的每角色 `NEW` 標記紀錄。 |
| 後端依賴 | `features/skip-story/api/story-skip-api.ts` 原本呼叫 `server/characters/application/story-service.mjs` 執行跨角跳過並檢查滿包寄信；單機版移除 `story-skip-api.ts`，改為直接在本機檢查同存檔其他角色進度並寫入 `LocalCharacterRepository`。 |
| 可參考的部分 | 可移植 `my-ro-survivors/src/entities/expedition/model/stage-guide.ts` 的攻略 DTO 型別、`src/features/select-expedition/` 的雙欄版面與藍紅框條件呈現，以及 `src/features/skip-story/` 的跳過獎勵選擇邏輯；移植至新專案時，須將關卡目錄改為 Build `7e733d390` 的 12 關卡與 `Ym`/`Xm` 解鎖規則，補上 `ro-survivors.stages-seen.v1.<charId>` 未讀紀錄，並跳過 `story-skip-api.ts` 與組隊分支改在本機讀取同存檔他角進度。 |

## 6. 相依

- **依賴**：`assets`、`ui-kit`、`i18n`、`storage`、`equipment`、`monsters`、`cards`、`difficulty`、`story`、`run-snapshot`。
- **被依賴**：`plaza`、`battle`、`festival`、`wiki`。

## 7. 遷移步驟

1. 在新專案建立 `src/entities/expedition/model/stage-guide.ts`，參考 `my-ro-survivors` 的 DTO 型別，依 Build `7e733d390` 填入 12 關卡定義與 `Ym`/`Xm` 解鎖規則並撰寫單元測試。
2. 在新專案建立 `src/entities/expedition/model/stages-seen.repository.ts`，實作 `ro-survivors.stages-seen.v1.<charId>` 讀寫以驅動 `.stg-new` 徽章。
3. 在新專案建立 `src/features/skip-story/`，參考 `my-ro-survivors` 的跳過介面與獎勵選擇（不移植 `story-skip-api.ts`），改由本機檢查同存檔其他角色通關紀錄並直接發獎。
4. 在新專案建立 `src/features/select-expedition/`，參考 `my-ro-survivors` 的雙欄攻略版面與條件標籤，串接 `assets/stages/<id>.jpg` 橫幅、怪物懸停掉落 Tooltip 與 `run-snapshot` 未完成關卡偵測。

## 8. 驗收條件

- [ ] 關卡列表正確呈現 12 個關卡與對應橫幅圖，未滿足條件項目明確標示（紅框 / `✗`）並停用出發按鈕。
- [ ] 點閱帶有 `NEW` 標記的新解鎖關卡後立即寫入 `ro-survivors.stages-seen.v1.<charId>` 並消除標記。
- [ ] 帳號內其他角色已完成故事時，本機模式下顯示「跳過故事」並可不經伺服器領取獎勵。
- [ ] 懸停任一怪物／Mini／MVP 頭像正確顯示數值與掉落清單。
- [ ] 關卡列表與已讀鍵格式完全相容 `ro-survivors-save` v1。

## 9. 未解問題

- 使用者是否要嚴格以 Build `7e733d390` 的 12 張單周目關卡（含 `goblin_camp`/`goblin_throne`/`louyang`）取代 `my-ro-survivors` 的「9 關 + 聖誕/元宵 × 1~6 周目」，須在實作前確認。
- `pyramid`（GS 1200）在 Build `7e733d390` 是否為即將推出占位關卡，以及擴充職業 `ox(job)` 特殊條件須進一步核對 `main-B5fPZH1M.js`。
