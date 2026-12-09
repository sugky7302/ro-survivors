# 天賦樹與二轉專精系統（`talents`）

## 1. 目標

管理所有一轉與二轉職業的三分支天賦樹、前置解鎖規則、互斥路線與二轉專精鎖定。讓玩家消耗隨 Job Lv 獲得的天賦點數學習主動技能、強化傷害或改變技能機制，並支援天賦與專精重置。

## 2. 範圍

- **包含**：
  - 全職業天賦樹靜態資料（每職 3 分支，包含節點座標 `row`/`col`、`maxRank`、`learn`、`req`/`req2`、`weapons`、`needsShield`、`path`、每階效果操作與描述）。
  - 天賦配點規則：每列解鎖門檻（`5` 點，受較低列容量上限保護）、前置滿級檢查、互斥路徑（`path`）封鎖、退點合法性模擬驗證。
  - 二轉專精機制：一轉保留原有 3 分支 50 點；二轉從 3 個新分支中擇一鎖定為 `spec` 並投入 50 點，未選分支呈鎖鏈封鎖狀態。
  - 角色詳情頁天賦分頁（`job`）：一轉／二轉切換、SVG 前置箭頭、節點選取與加減點、一轉免費重置（`#cp-reset`）與二轉專精重置（`#cp-spec-reset`，消耗 `200` Kafra 點數）。
- **不包含**：
  - 獨立天賦模擬器頁面（歸屬 `talent-calculator`，但共用本功能的領域規則與天賦棋盤元件）。
  - 轉職觸發流程與普隆德拉城堡劇情（歸屬 `jobs`）。
  - 開發模式快速滿 Job Lv 除錯按鈕（`data-devjob`）。

## 3. 原作行為

| 行為 | 證據 |
|---|---|
| 每個職業皆有 3 條天賦分支（`h[jobId]`），每條分支每投入 `5` 點（`JT = 5`）開啟下一列（`row * JT`）；棋盤基礎欄數為 `4`（`cK = 4`）。 | `build/soul_linker-JI7_ZzFw.js`：`JT=5,cK=4`、`o5(t,e)` 檢查 `>= t.row * JT`、`BQ(t)` |
| 天賦點數隨 Job Lv 取得，一轉最高 50 點自由分配於三分支；二轉保留一轉樹 50 點，並於二轉樹中選定單一專精分支（`char.spec`）投入 50 點，其餘兩分支鎖定。 | `build/talents-C3qgea03.js`：`50 puntos de talento`、`eliges una sola de estas tres ramas`；`build/soul_linker-JI7_ZzFw.js`：`UK(t,e)` |
| 節點前置需求檢查 `req` 與 `req2` 皆須達 `maxRank`（`K1`）；同分支中具有相同前綴的互斥路線 `path`（如 `a.1` 與 `a.2`）投入任一路線後，另一路線標記封鎖（`WK`、`s5`）。 | `build/soul_linker-JI7_ZzFw.js`：`VK(t)=[t.req,t.req2].filter(...)`、`K1(t,e)`、`WK(t,e)`、`s5(t,e)` |
| 節點可標示 `learn: true`（學會主動技能）、`weapons`（限定武器類型）或 `needsShield`（必須持盾）。 | `build/talents-C3qgea03.js`：`s.learn`、`s.weapons`、`s.needsShield` |
| 角色面板內的一轉天賦重置（`#cp-reset`）免費執行，確認後清空該職業全部已投天賦點數。 | `build/main-B5fPZH1M.js`：`Se("cp-reset").onclick`、`Reiniciar talentos` |
| 二轉專精重置（`#cp-spec-reset`）消耗 `200` 卡普拉點數（`Sb = 200`）；點數不足時提示錯誤，足夠時扣款並清空該二轉職業天賦與 `spec` 欄位以重新選擇分支。 | `build/main-B5fPZH1M.js`：`const Sb=200`、`Se("cp-spec-reset").onclick`、`Reiniciar especialización`、`qw(-X)` |
| 選擇二轉專精分支時觸發 `.spec-btn` 鎖定演出動畫（鎖鏈與封鎖樣式 `spec-*`、`shackle-*`、`chain-*`）。 | `build/main-B5fPZH1M.js`：`.spec-btn`、`D3(Number(X.dataset.spec))`；`build/main-hOcO6pzu.css`：`spec-btn-in`、`shackle-close` |

## 4. FSD 結構

沿用 `my-ro-survivors/` 慣例：天賦資料與純規則留在 `src/entities/character/model/`；因天賦棋盤與詳情卡同時被 `pages/character-details` 與 `pages/talent-calculator` 兩頁共用，抽至 `src/features/talent-tree/`，頁面內僅保留組裝與重置確認。

```text
src/entities/character/
├── model/
│   ├── talent-types.ts         # TalentNode, TalentJobTree, TalentEffect, TalentStatOperation
│   ├── talent-catalog.ts       # 全職業分支與節點純資料表
│   ├── talent-rules.ts         # 低列門檻、前置、互斥路徑、退點模擬與版本修復規則
│   ├── talents.ts              # 1st job 天賦聚合與查詢 API
│   ├── advancement.ts          # 2nd job 專精鎖定、點數預算與專精重置（200 Kafra）
│   └── progression.ts          # allocateTalent / resetTalents / talentTreeFor
└── index.ts

src/features/talent-tree/
├── ui/
│   ├── talent-board.component.ts    # 單分支格線、SVG 前置箭頭與節點渲染（兩頁共用）
│   └── talent-tooltip.component.ts  # 節點 1 級／滿級效果、武器與需求提示卡（兩頁共用）
└── index.ts

src/pages/character-details/ui/
└── talents-tab.component.ts         # 一轉／二轉頁籤、點數操作、免費重置與 200 Kafra 專精重置
```

- **公開 API**：
  - `entities/character`：`TALENT_CATALOG`、`talentTreeFor`、`allocateTalent`、`spendTalent`、`resetTalents`、`advancedTalentTreeFor`、`allocateAdvancedTalent`、`resetAdvancedTalents`、`resetAdvancedSpecialization`、`talentBonusesFor`。
  - `features/talent-tree`：`TalentBoardComponent`、`TalentTooltipComponent`。

## 5. 資料模型

對應 `localStorage` key：`ro-survivors.characters.v1`（角色物件的 `talents` 與 `spec` 欄位）與 `ro-survivors.account.v1`（重置專精扣除 `kafra`）。

```ts
export interface TalentNode {
  id: string;
  job: string;
  branch: 0 | 1 | 2;
  row: number;
  col: number;
  nameKey: string;
  icon: string;
  maxRank: number;
  learn?: boolean;
  req?: string;
  req2?: string;
  path?: string;
  weapons?: string[];
  needsShield?: boolean;
}

export type TalentAllocation = Record<string, number>;

export const TALENT_POINTS_PER_ROW = 5;
export const SPEC_RESET_KAFRA_COST = 200;
```

## 5.1 與 my-ro-survivors 對照

| 項目 | 內容 |
|---|---|
| 現有位置 | 規則與資料在 `my-ro-survivors/src/entities/character/model/talent-catalog.ts`、`talent-rules.ts`、`talent-types.ts`、`talents.ts`、`advancement.ts`、`progression.ts`；UI 在 `my-ro-survivors/src/pages/character-details/ui/character-details.component.ts`；驗證文件在 `my-ro-survivors/docs/talents-source.md` |
| 已完成 | 已完整實作 23 職（9 一轉 + 14 二轉）、69 分支、1,492 節點資料表、每列 5 點門檻與容量上限保護、前置與互斥檢查、安全退點、版本修復與全節點滿級領域測試。 |
| 與原作的差異 | 1. `my-ro-survivors` 的 `resetAdvancedTalents` 重置點數時「保留已選專精」，缺少原作消耗 `200` 卡普拉點數解除並重選二轉專精（`#cp-spec-reset`）的動作與鎖鏈鎖定動畫。2. 須比對 Build `7e733d390` 是否新增額外二轉（`my-ro-survivors` 為 14 個二轉，`assets/manifest.json` 另有 `paladin`/`professor`/`high_priest`/`sniper` 身體素材）。3. 棋盤渲染目前寫死在 `character-details.component.ts`，尚未抽成可供 `talent-calculator` 共用的 `features/talent-tree`。 |
| 後端依賴 | 原有天賦點數分配與重置在線上模式送至 `server/characters/application/character-service.mjs`；單機版改直接呼叫 `entities/character` 純函式並寫入 `LocalCharacterRepository`。 |
| 可參考的部分 | 可移植 `my-ro-survivors/src/entities/character/model/talent-catalog.ts`、`talent-rules.ts`、`talent-types.ts`、`talents.ts`、`advancement.ts` 的 23 職 1,492 節點資料表與完整配點／退點／互斥／低列容量保護規則；移植至新專案時，須核對 Build `7e733d390` 新增節點差異、補上消耗 200 卡普拉點數解除二轉專精的 `resetAdvancedSpecialization`，並將棋盤與 Tooltip 抽成獨立 `src/features/talent-tree/` 訊號元件供雙頁共用。 |

## 6. 相依

- **依賴**：`assets`、`ui-kit`、`i18n`、`storage`、`jobs`、`skills`、`inventory`。
- **被依賴**：`character-panel`、`talent-calculator`、`stats`、`loadout-presets`、`battle`、`wiki`。

## 7. 遷移步驟

1. 在新專案建立 `src/entities/character/model/talent-types.ts`、`talent-catalog.ts`、`talent-rules.ts`、`talents.ts` 與 `advancement.ts`，參考並移植 `my-ro-survivors` 的 1,492 節點資料與配點／退點規則，並與 Build `7e733d390` 的 `soul_linker-JI7_ZzFw.js` 核對新增節點。
2. 在 `advancement.ts` 實作 `resetAdvancedSpecialization(char, wallet)`（檢查 `kafra >= 200` 並清空 `spec` 與該二轉天賦），撰寫全節點滿級、退點與專精重置單元測試。
3. 在新專案建立 `src/features/talent-tree/`，以 Angular signals 實作可供雙頁共用的 `TalentBoardComponent`（SVG 前置連線與階層線）與 `TalentTooltipComponent`。
4. 在新專案建立 `src/pages/character-details/ui/talents-tab.component.ts`，串接一轉／二轉分頁切換、專精鎖定演出、免費天賦重置與 200 Kafra 專精重置確認。
5. 驗證寫入 `ro-survivors.characters.v1` 的 `talents` 與 `spec` 欄位完全相容 `ro-survivors-save` v1 匯入匯出。

## 8. 驗收條件

- [ ] 每投入 5 點於單一分支即可開啟該分支下一列節點（並受較低列容量上限保護）。
- [ ] 前置節點未滿級或同組互斥路徑已投點時，目標節點呈鎖定狀態並於 Tooltip 顯示原因。
- [ ] 退點操作不可破壞高列門檻或依賴節點前置，否則操作被拒絕。
- [ ] 二轉角色選擇其中 1 條分支為專精後，其餘 2 條分支立即鎖定。
- [ ] 一轉天賦重置免費；二轉專精重置檢查 `kafra >= 200`，成功後扣除 200 點並解除 `spec`。
- [ ] 存檔中的 `talents` 與 `spec` 欄位與 `ro-survivors-save` v1 格式完全相容。

## 9. 未解問題

- Build `7e733d390` 中 `paladin`、`professor`、`high_priest`、`sniper` 雖有身體圖資，是否已開放對應天賦樹節點或仍為占位，須在遷移步驟 2 核對 `soul_linker-JI7_ZzFw.js` 的天賦表確認。
- 確認 `ro-survivors-save` v1 匯入舊存檔時，一轉與二轉天賦合併存於單一 `talents` 物件（以 `talent.job` 區分）如何與 `my-ro-survivors` 的 `talents`/`advancedTalents` 欄位做無損轉換。

## 10. 使用者決定與偏離原作

| 日期 | 需求 | 和原作差異 | 實作 commit | 狀態 |
| --- | --- | --- | --- | --- |
| 2026-12-08 | 同步騎士和十字軍騎乘分支的天賦列需求。 | 依原作 1.2.0 降低對應列門檻。 | [db78201](https://github.com/sugky7302/ro-survivors/commit/db78201e3edc03571cdb56d7d2549b48ff97360b) | 已完成（U8） |
| 2026-12-08 | 有未分配點數時，在 Base EXP 和 Job EXP 條後固定顯示。切換分頁也能看見。 | 原作依目前分頁顯示部分提示。新版標頭跨分頁顯示非零點數。 | [5990db4](https://github.com/sugky7302/ro-survivors/commit/5990db459b0201c2709570ab468200fe49bc4746) | 已完成 |
| 2026-12-08 | 角色視窗、天賦及配裝提示遷移語言 key。 | 保留各處既有譯文和無障礙標籤。 | [476c0e5](https://github.com/sugky7302/ro-survivors/commit/476c0e57db102a2113f60dbacee61a51542c989f) | 已完成（K4、第 221 批） |
| 2026-12-09 | 將全部職業的天賦節點、分支與階級資料改存 JSON。 | 新版沿用各階說明的語言 key。保留原先的配點門檻、前置條件、數值與樹狀位置。 | 待提交 | 已交件（D4、第 253 批） |
| 2026-12-09 | 巫師與賢者各加一個原創專精被動。 | 焰勢外推擴大火之獵殺，地脈傳導延長地屬性附加。兩個一階節點使用原棋盤空格。 | 待提交 | 第 283 批 |
| 2026-12-09 | 同步上游 1.3.0 的獵人獵鷹。 | 獵人的閃電衝擊天賦說明補上獲得獵鷹，並以五語系顯示。 | 待提交 | 已實作（第 297 批） |
| 2026-12-09 | 同步上游 1.3.0 的坐騎修正。 | 身體素材鍵改讀第 0 列 p0 天賦。騎士與十字軍點出坐騎天賦後，廣場、戰鬥與選角預覽都改騎大嘴鳥；未點天賦前維持原本職業身體。 | 待提交 | 已實作（第 299 批） |
