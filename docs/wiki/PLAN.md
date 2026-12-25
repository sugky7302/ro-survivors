# 遊戲內百科與公式計算機（`wiki`）

## 1. 目標

提供內建於遊戲中的完整百科全書與即時數值試算工具，涵蓋新手入門、素質與傷害公式、曲線圖表、職業與技能、裝備品質與精煉、卡片、寶石、寵物、關卡掉落與無盡之塔說明，並支援多語系全文檢索與條目關聯跳轉。

## 2. 範圍

- **包含**：
  - 百科遮罩視窗（`ro-read-wiki`）：左側搜尋欄（支援多關鍵字交集、不分大小寫與全形字元）與章節導覽、右側詳情區與關聯跳轉（裝備↔怪物↔關卡↔卡片、技能↔職業↔神威、天賦↔前置）。
  - 20 個單機適用章節：`start`、`stats`、`damage`、`curves`、`survival`、`skills`、`quality`、`run`、`deity`、`jobs`、`progress`、`gear`、`equip`、`cards`、`jewels`、`stages`、`plaza`、`pets`、`more`、`tower`（移除純線上說明章節 `online`）。
  - 唯讀互動式素質與傷害計算機（`WikiCalculatorComponent`），共用 `entities/character` 的 `finalizeCombatStats`、`combatPower` 與 `statBudgetAtLevel`。
  - 成長曲線圖表與精靈預覽（`WikiSpriteComponent`），並提供外連按鈕直達 `/talents` 模擬器頁面。
- **不包含**：
  - 原作 `online` 章節（`W9`，線上帳號、交易、聊天與組隊說明，單機版移除）。
  - 直接匯入 `pages/expedition` 或其他同層 feature（嚴格維持只引用 `entities` 公開 API）。

## 3. 原作行為

| 行為 | 證據 |
|---|---|
| 百科導覽函式 `D0()` 註冊 21 個章節：`start`、`stats`、`damage`、`curves`、`survival`、`skills`、`quality`、`run`、`deity`、`jobs`、`progress`、`gear`、`equip`、`cards`、`jewels`、`stages`、`plaza`、`pets`、`more`、`online`、`tower`，預設選中 `start`。 | `build/main-B5fPZH1M.js`：`function D0(){return[a3,P9,...,W9,X9]}`、`nm="start"` |
| 標題畫面按鈕 `#wiki-btn` 與普隆德拉圖書館員 NPC 皆可開啟 `#wiki`，支援五語系切換與搜尋欄（`#wk-search`）即時過濾高亮（`wk-mark`）。 | `index.html`：`#wiki`、`#wk-search`、`#wk-nav`、`#wk-detail`、`#wiki-btn`；`build/main-B5fPZH1M.js`：`i3()` |
| `stats`/`damage` 章節內嵌互動式素質計算機（`wk-calc`），含 6 項素質滑桿（1~99）、裝備 ATK（0~400）、裝備 MATK（0~400）與 1st / 2nd job 切換。 | `build/main-B5fPZH1M.js`：`wk-calc`、`wk-s-${s.id}`、`wk-eqatk`、`wk-eqmatk`、`data-rank="1"` |
| 樣式表定義 129 個 `wk-*` 類別，涵蓋公式管線（`wk-pipe*`）、SVG 曲線圖（`wk-chart`/`wk-curve-tabs`）、職業挑選器、技能／裝備／卡片／寶石／寵物／NPC／關卡／神祇清單。 | `build/main-hOcO6pzu.css`：`wk-pipe`、`wk-chart`、`wk-deity`、`wk-stage`、`wk-pet`、`wk-npc`、`wk-mark` |
| 職業與天賦章節提供超連結按鈕（`.wk-link`）開啟獨立天賦樹頁 `talents.html`。 | `build/main-B5fPZH1M.js`：`<a class="ro-btn wk-link" href="talents.html" target="_blank">` |

## 4. FSD 結構

直接沿用 `my-ro-survivors/src/features/read-wiki/`（因同時供 `pages/title` 與 `pages/town` 跨頁共用，故列為 `features` slice，且僅引用 `entities` 與 `shared` 公開 API）。

```text
src/features/read-wiki/
├── model/
│   ├── wiki-types.ts             # WikiSectionId, WikiArticle, WikiSearchHit
│   ├── wiki-world.data.ts        # 關卡、怪物、NPC、場內物品與神威純索引資料
│   ├── wiki-catalog.ts           # 20 個單機章節（含 jewels、移除 online）與關聯建立
│   ├── wiki-search.ts            # 多語系全文搜尋、多關鍵字交集與全形正規化
│   └── wiki-calculations.ts      # 共用 entities/character 規則的計算機封裝
├── ui/
│   ├── read-wiki.component.ts    # ro-read-wiki 獨立遮罩、Escape 與焦點回復
│   ├── read-wiki.component.html
│   ├── read-wiki.css
│   ├── wiki-calculator.component.ts
│   └── wiki-sprite.component.ts
└── index.ts
```

- **公開 API**：`ReadWikiComponent`（selector `ro-read-wiki`，支援 `initialArticleId` input 與 `close` output）。

## 5. 資料模型

本模組為唯讀知識檢索視窗，不寫入 `localStorage`。

```ts
export type WikiSectionId =
  | 'start'
  | 'stats'
  | 'damage'
  | 'curves'
  | 'survival'
  | 'skills'
  | 'quality'
  | 'run'
  | 'deity'
  | 'jobs'
  | 'progress'
  | 'gear'
  | 'equip'
  | 'cards'
  | 'jewels'
  | 'stages'
  | 'plaza'
  | 'pets'
  | 'more'
  | 'tower';

export interface WikiCalcInput {
  stats: CharacterStats;
  gearAtk: number;
  gearMatk: number;
  jobRank: 1 | 2;
}
```

## 5.1 與 my-ro-survivors 對照

| 項目 | 內容 |
|---|---|
| 現有位置 | `my-ro-survivors/src/features/read-wiki/`（含 `model/wiki-*.ts`、`ui/read-wiki.component.*`、`wiki-calculator.component.ts`、`wiki-sprite.component.ts`）；說明見 `my-ro-survivors/docs/wiki-catalog.md` |
| 已完成 | 已實作 20 章、2,685 筆資料索引、跨條目雙向關聯連結、不分大小寫／全形多字交集搜尋、共用 `finalizeCombatStats` 之計算機、焦點陷阱與 ESC 關閉，並通過 `tests/wiki-domain.test.mjs` 與 9,064 個翻譯鍵檢查。 |
| 與原作的差異 | 1. `my-ro-survivors` 包含 `online` 章節且缺少 Build `7e733d390` 新增的 `jewels`（寶石）章節。2. 語系目前僅兩語（`zh-TW`/`en-US`），原作支援 5 語（`es`/`en`/`zh-TW`/`pt-BR`/`ja`）。3. 尚未接上連往 Angular `/talents` 模擬器頁面的按鈕。 |
| 後端依賴 | 無（純前端讀取 `entities` 公開 API 與純資料表）。 |
| 可參考的部分 | 可移植 `my-ro-survivors/src/features/read-wiki/` 的 20 章資料索引架構、跨條目雙向連結、多關鍵字全形正規化搜尋（`wiki-search.ts`）、共用 `finalizeCombatStats` 之計算機（`wiki-calculations.ts`）、焦點陷阱與 `tests/wiki-domain.test.mjs`；移植至新專案時，須移除 `online` 章節、新增 `jewels` 章節、改寫單機文案、擴充為 5 語系索引、補上 `/talents` 連結並全面轉用 signals。 |

## 6. 相依

- **依賴**：`assets`、`ui-kit`、`i18n`、`jobs`、`skills`、`equipment`、`cards`、`stats`、`talents`、`blacksmith`、`jeweler`、`pets`、`festival`、`stage-select`、`monsters`、`run-items`、`endless-tower`。
- **被依賴**：`title-screen`、`plaza`。

## 7. 遷移步驟

1. 在新專案建立 `src/features/read-wiki/`，參考並移植 `my-ro-survivors` 的 `wiki-types.ts`、`wiki-search.ts`、`wiki-calculations.ts` 與 `wiki-catalog.ts` 核心架構，並同步建立領域測試。
2. 在新專案的 `wiki-catalog.ts` 中跳過 `online` 章節，改寫 `plaza`／`more` 為純單機說明（含 JSON 存檔匯出匯入指引），並新增 `jewels` 章節直接讀取 `entities/character` 寶石常數。
3. 擴充搜尋索引支援 5 語系（`es`/`en`/`zh-TW`/`pt-BR`/`ja`）與全形正規化，並在職業／天賦章節補上前往 `/talents` 的連結。
4. 以 Angular standalone 元件與 signals 實作 `ReadWikiComponent`、`WikiCalculatorComponent` 與 `WikiSpriteComponent`，掛載於 `title` 與 `town` 頁面。
5. 執行 `scripts/check-boundaries.mjs` 驗證 `features/read-wiki` 未匯入任何 `pages` 或同層 `features`。

## 8. 驗收條件

- [ ] 以 [agy Figma](https://www.figma.com/design/KMhqMFT1r2oZwuMitskTPZ?node-id=5-460) 驗證桌面與手機的職業摘要、技能、天賦清單及轉職條件。

- [ ] 從搜尋結果開啟技能時，完整展開說明，將條目捲到內容區頂端，並標示鍵盤焦點。

- [ ] 可從標題畫面與普隆德拉大廳開啟 `ro-read-wiki`，20 個單機章節（含 `jewels`、無 `online`）皆正常切換。
- [ ] 多關鍵字交集與全形字元搜尋正確命中並支援點擊跨條目跳轉。
- [ ] 素質計算機拖曳滑桿即時重算，與 `entities/character` 的 `finalizeCombatStats` 完全一致。
- [ ] 裝備精煉表、寶石規則、卡片與關卡掉落皆直接衍生自領域資料，無硬編碼脫節。
- [ ] `scripts/check-boundaries.mjs` 驗證 `features/read-wiki` 未匯入任何 `pages` 或同層 `features`。

## 9. 未解問題

- `curves` 章節是否要補回原作 `I9` 的互動式 SVG 曲線頁籤（`wk-chart` / `wk-curve-tabs`），以及需要對齊哪幾條曲線，須比對 `my-ro-survivors` 現有 `curves` 呈現與 `main-B5fPZH1M.js` 後確認。

## 10. 使用者決定與偏離原作

| 日期 | 需求 | 和原作差異 | 實作 commit | 狀態 |
| --- | --- | --- | --- | --- |
| 2026-12-08 | 角色、倉庫與插卡介面只列已獲得的卡片。百科完整列出。移除「擴充」標記。 | 保留原作百科的圖鑑用途。持有介面只列持有卡片。 | [2c63229](https://github.com/sugky7302/ro-survivors/commit/2c632290734b6c93ce8a19166679ca012aae77aa) | 已完成 |
| 2026-12-08 | 遷移選關、百科、成就、節慶與無盡之塔。 | 將相關介面文字移到領域檔，維持五語系顯示。 | 待提交 | 已交件（第 244 批） |
| 2026-12-08 | 各職業神祇與本局章的神器和道具效果使用目前語系。 | 新版由共用語言 key 與數值資料顯示原作區間。小數依目前語系格式化。 | [a775742](https://github.com/sugky7302/ro-survivors/commit/a7757422357c2c5d2902e376586adad76e08899b) | 已完成 |
| 2026-12-09 | 將素質、傷害、生存、局內事件與裝備詞綴表改用 JSON。 | 表格資料存於百科 slice。詞綴說明改用 `wiki` 語言 key，沿用各語系譯文。 | 待提交 | 已交件（第 258 批） |
| 2026-12-09 | 在巫師與賢者分頁補上新增二轉技能。 | 火之獵殺使用技能的詠唱數值，地屬性附加顯示瞬發。 | 待提交 | 第 283 批 |
| 2026-12-09 | 百科神祇依階級顯示專屬效果。 | 與 HUD、升級卡共用語言 key、參數與效果來源。 | 待提交 | 已交件（第 292 批） |
| 2026-12-10 | 顯示武器商人收藏商店專屬裝備。 | 依部位與可裝備職業列出無關卡掉落的收藏品。已新增怪物掉落的拳套及拳刃顯示於掉落目錄。 | 待提交 | 已實作 |
| 2026-12-25 | 整合職業、技能與天賦查詢，保留 23 個章節。搜尋顯示結果數並定位條目。 | 職業、技能與天賦共用選擇。技能標示繼承、本職及天賦習得。天賦圖鑑唯讀，分開顯示點數花費與最高階。開放狀態依創角及城堡轉職的職業資料判定。 | `change/wiki-job-reference` | 已實作 |
| 2026-12-25 | 角色職業與百科可以來回開啟。百科可帶入職業啟動試算。 | 城鎮的角色與百科保留原視窗狀態。從試算返回時恢復百科的職業、章節、查詢、定位條目及捲動位置。 | `change/wiki-job-reference` | 已實作 |
| 2026-12-25 | 從百科的寵物與成就說明開啟對應 NPC 服務。 | 寵物章節開啟寵物管理員，其他章節的成就區塊開啟事蹟記錄者。標題頁及其他城鎮外來源顯示停用原因。關閉服務後回到原章節、查詢和捲動位置。 | 此變更 | 已實作，待擁有者審核。 |
