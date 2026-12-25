# 鐵匠精煉系統（`blacksmith`）

## 1. 目標

讓玩家在普隆德拉向鐵匠 NPC（Hollgrehenn）消耗精煉礦石提升裝備精煉等級（`+1` 至 `+10`），以階梯式倍率放大裝備屬性；同時清楚呈現安全精煉值、成功率與失敗爆裝風險。

## 2. 範圍

- **包含**：
  - 鐵匠精煉對話框（`#smith`）：可精煉裝備篩選與候選清單、精煉詳情面板、精煉階梯（`+1`～`+10`）與執行按鈕。
  - 可精煉部位規則（排除初始裝備、`acc`、`head_mid`、`head_low`；分為 `weapon` 與 `armor` 兩類）。
  - 精煉機率表（`+1`～`+10`）、安全門檻（`+4`）、各階礦石需求（Phracon、Emveretarcon、Oridecon、Elunium）與屬性成長倍率表。
  - 本機精煉判定：消耗 1 顆對應礦石，成功則 `refine + 1`，失敗（`+5` 以上）則摧毀裝備並一併銷毀已鑲嵌的卡片（不退回帳號卡片冊）。
  - 精煉成功／失敗音效（`bs_refinesuccess`、`bs_refinefailed`）與結果提示。
- **不包含**：
  - 原作線上伺服器精煉 API（`jB(uid)`）與伺服端經濟驗證回滾邏輯。
  - 礦石購買介面（歸屬 `npc-shop`）。
  - 已廢棄的高濃縮礦石使用流程（`enrichedOridecon` 7620、`enrichedElunium` 7619 原作註記鐵匠不再使用）。

## 3. 原作行為

| 行為 | 證據 |
|---|---|
| 精煉上限為 `+10`（`zs = 10`），各階成功率陣列為 `I5 = [100, 100, 100, 100, 90, 80, 60, 40, 30, 20]`；安全精煉門檻由 `I5.lastIndexOf(100) + 1` 算出，即 `+4`。 | `build/main-B5fPZH1M.js`：`zs=10,I5=[100,100,100,100,90,80,60,40,30,20]`、`function ic(a)`、`function j_()` |
| 可精煉檢查函式 `R5(def)` 排除初始裝備（`starter`）、飾品（`acc`）、頭中（`head_mid`）與頭下（`head_low`）；其餘部位分為 `"weapon"`（武器）與 `"armor"`（鎧甲、盾牌、披肩、鞋子、頭上）。 | `build/main-B5fPZH1M.js`：`function R5(a){return!a||a.starter||a.slot==="acc"||a.slot==="head_mid"||a.slot==="head_low"?null:a.slot==="weapon"?"weapon":"armor"}` |
| 礦石需求函式 `pb(kind, targetLv)`：`+1`～`+4` 消耗 Phracon（1010）；`+5`～`+7` 消耗 Emveretarcon（1011）；`+8`～`+10` 武器消耗 Oridecon（984），防具消耗 Elunium（985）。 | `build/main-B5fPZH1M.js`：`function pb(a,e)`、`Ut={phracon:1010,emveretarcon:1011,oridecon:984,elunium:985,...}` |
| 每階精煉增幅陣列 `P_ = [0.04, 0.04, 0.04, 0.04, 0.06, 0.06, 0.06, 0.12, 0.12, 0.12]`（+1～+4 各 +4%，+5～+7 各 +6%，+8～+10 各 +12%）。 | `build/main-B5fPZH1M.js`：`P_=[.04,.04,.04,.04,.06,.06,.06,.12,.12,.12]` |
| 本機精煉函式 `D_(gear)` 扣除 1 個對應礦石後以 `Math.random() * 100 < ic(refine + 1)` 判定；成功時 `refine` 加 1 並播放 `bs_refinesuccess`，失敗時先清空 `E.cards = E.cards.map(() => null)` 再以 `J5(t, E.uid)` 移除裝備（卡片連同裝備一併銷毀，不退回卡冊）並播放 `bs_refinefailed`。 | `build/main-B5fPZH1M.js`：`function D_(a)`、`E.cards=E.cards.map(()=>null),J5(t,E.uid)`、`bs_refinesuccess`、`bs_refinefailed`、`El refine ha fallado: {what} se ha roto.` |
| 精煉介面渲染 `+1`～`+10` 階梯條（`ref-ladder`）、安全區標示（`safe-chip`）、所需礦石持有數與機率、以及超過安全值時的爆裝警告（`ref-warn`）。 | `build/main-B5fPZH1M.js`：`ref-ladder`、`ref-ore`、`smith-detail`、`smith-go` |

## 4. FSD 結構

沿用 `my-ro-survivors/` 頁面優先慣例：精煉純規則留在 `src/entities/character/model/inventory.ts`（與裝備和礦石同 slice，亦供 `features/read-wiki` 引用）；鐵匠 NPC 介面只在主城使用，放在 `src/pages/town/ui/`，不額外建立單頁 feature。

```text
src/entities/character/
├── model/
│   ├── inventory-rules.data.ts        # MAX_REFINE=10、I5 機率表、P_ 增幅表、礦石 ID 對照
│   └── inventory.ts                   # refinementFor / refineItem（含扣礦、爆裝與連同卡片銷毀）
└── index.ts

src/pages/town/ui/
├── blacksmith-dialog.component.ts     # #smith 精煉視窗、部位篩選、+1~+10 階梯與爆裝警告（頁面私有）
├── blacksmith-dialog.component.html
└── blacksmith-dialog.css
```

- **公開 API**：由 `src/entities/character/index.ts` 匯出 `refinementFor`、`refineItem`、`REFINE_ORE_IDS`。

## 5. 資料模型

直接讀寫 `ro-survivors.account.v1`（`inventory[i].refine`、`materials[oreId]`）與 `ro-survivors.characters.v1`（若穿戴中裝備爆裝，清除 `equipped[slot]` 引用；已插卡片隨裝備一併銷毀，不回補 `cards`）。

```ts
export type RefineCategory = 'weapon' | 'armor';

export const REFINE_ORE_IDS = {
  phracon: 1010,
  emveretarcon: 1011,
  oridecon: 984,
  elunium: 985,
} as const;

export interface RefinePreview {
  category: RefineCategory;
  currentLevel: number;
  nextLevel: number;
  maxLevel: 10;
  safeLevel: 4;
  successRate: number;
  oreId: number;
  oreOwned: number;
  canBreak: boolean;
}

export interface RefineOutcome {
  success: boolean;
  itemName: string;
  previousRefine: number;
  newRefine: number;
  destroyed: boolean;
  destroyedCards: number[];
}
```

## 5.1 與 my-ro-survivors 對照

| 項目 | 內容 |
|---|---|
| 現有位置 | 純規則在 `my-ro-survivors/src/entities/character/model/inventory.ts`（`refinementFor`、`refineItem`）；介面目前整合在 `my-ro-survivors/src/pages/town/ui/ore-shop.component.ts`；Wiki 表格引用於 `my-ro-survivors/src/features/read-wiki/model/wiki-catalog.ts` |
| 已完成 | 已實作 `refinementFor` 與 `refineItem` 精煉邏輯、礦石消耗、爆裝處理與領域測試，並由 Wiki 直接呼叫同一份規則表。 |
| 與原作的差異 | 1. `my-ro-survivors` 將鐵匠精煉與礦石購買、插卡合併在 `ore-shop.component.ts`，原作中礦石商店（`#shop`）與鐵匠（`#smith`）為兩位獨立 NPC 與獨立視窗。2. 須逐項核對 `my-ro-survivors` 的 `refinementFor` 機率與礦石分界是否完全符合 Build `7e733d390`（`+1~+4` Phracon 100%、`+5~+7` Emveretarcon 90/80/60%、`+8~+10` Oridecon/Elunium 40/30/20%，不含高濃縮礦石）。 |
| 後端依賴 | 原有線上模式由 `server/characters/infrastructure/character-acl.mjs` 與 `character-service.mjs` 在伺服器決定精煉結果；單機版改直接呼叫 `entities/character` 的 `refineItem` 並寫入 `LocalCharacterRepository`。 |
| 可參考的部分 | 可移植 `my-ro-survivors/src/entities/character/model/inventory.ts` 的 `refinementFor` 與 `refineItem` 純規則及測試結構；移植至新專案時，須對齊 Build `7e733d390` 機率與礦石表（`+1~+4` Phracon 100%、`+5~+7` Emveretarcon 90/80/60%、`+8~+10` Oridecon/Elunium 40/30/20%，不含高濃縮礦石），並於新專案將鐵匠介面獨立建立在 `src/pages/town/ui/blacksmith-dialog.component.ts`，不與礦石商店混在同一個元件。 |

## 6. 相依

- **依賴**：`assets`、`audio`、`ui-kit`、`i18n`、`storage`、`equipment`、`inventory`、`cards`。
- **被依賴**：`plaza`、`wiki`。

## 7. 遷移步驟

1. 在新專案的 `src/entities/character/model/inventory-rules.data.ts` 與 `inventory.ts` 中，參考並移植 `my-ro-survivors` 的 `refinementFor` 與 `refineItem`，對齊 Build `7e733d390` 的 `I5`、`P_`、`R5`、`pb` 與 `Ut` 常數並撰寫單元測試。
2. 設計 `refineItem` 支援注入可控亂數來源以便測試，確保失敗爆裝時連同已插卡片一併銷毀（不退回 `account.v1.cards`）並清除所有角色對該 `uid` 的 `equipped` 引用。
3. 在新專案建立 `src/pages/town/ui/blacksmith-dialog.component.ts`，實作可精煉部位篩選、`+1`～`+10` 階梯條、安全標記、爆裝警告與 `bs_refinesuccess`/`bs_refinefailed` 音效。
4. 在新專案的 `TownComponent` 綁定鐵匠 NPC 互動開啟 `BlacksmithDialogComponent`，維持與 `ore-shop` 獨立分工。

## 8. 驗收條件

- [ ] 初始裝備、飾品、頭中與頭下不出現在可精煉清單中。
- [ ] `+1`～`+4` 消耗 Phracon 且 100% 成功；`+5`～`+7` 消耗 Emveretarcon；`+8`～`+10` 武器耗 Oridecon、防具耗 Elunium。
- [ ] 目標精煉超過 `+4` 時介面明確顯示爆裝風險警告與當前成功率（90%→20%）。
- [ ] 精煉失敗爆裝時，該裝備從 `account.v1.inventory` 與角色 `equipped` 移除，原本鑲嵌的卡片隨裝備一併銷毀（不退回 `account.v1.cards`）。
- [ ] 精煉至 `+10` 時精煉按鈕停用。

## 9. 未解問題

- 裝備鑲嵌寶石（`jewels`）時，精煉失敗爆裝會一併銷毀寶石還是退回 `account.v1.jewels`，須比對 `main-B5fPZH1M.js` 精煉失敗處理確認。
- 精煉對裝備基礎屬性與詞綴採累加（`1 + Σ P_[0..refine-1]`）或累乘（`Π (1 + P_[i])`），須核對 `main-B5fPZH1M.js` 的 `En(a)` 與 `my-ro-survivors` 現有計算是否一致。

## 10. 使用者決定與偏離原作

| 日期 | 需求 | 和原作差異 | 實作 commit | 狀態 |
| --- | --- | --- | --- | --- |
| 2026-12-08 | 精煉上限 +15。在 +4／+7／+10／+12／+14／+15 各升一階。新增隨機槽時選擇已保存的候選。 | 新版升階加入三選一、保底和失敗保留裝備。先在指定測試裝備開放。 | [3f76064](https://github.com/sugky7302/ro-survivors/commit/3f76064f944a4ba2477a659e0c8ed9d5f764ef2b) | 已完成（第 222 批，測試圓盾） |
| 2026-12-08 | 讓玩家能重擲單一詞條、鎖定詞條、開孔和拆卸。較弱的裝備也能逐步鑄造變強。 | 新增裝備客製化與品質資格。成本、限制及存檔相容依方案 C。 | [201b871](https://github.com/sugky7302/ro-survivors/commit/201b8716a3f6183b1c56b8e97c8620feae08373a) | 已完成重擲與鎖定。開孔與拆卸待辦 |
| 2026-12-08 | 新版精煉與詞綴盡量使用整數。護甲可保留一位小數。 | 第 222 批的新制護甲規則可顯示一位小數。 | [3f76064](https://github.com/sugky7302/ro-survivors/commit/3f76064f944a4ba2477a659e0c8ed9d5f764ef2b) | 已完成（第 222 批，測試圓盾） |
| 2026-12-09 | 精煉資料改用 JSON。 | 新版在建置時驗證機率、礦石與屬性步進。 | 待提交 | 已交件（D6、第 256 批） |
| 2026-12-09 | 精煉預覽的詞綴最多顯示一位小數。 | 精煉前後共用裝備詞綴格式。 | 待提交 | 第 326 批 |
| 2026-12-10 | 以精煉、鑄造、開孔、符文四個頁籤分開鐵匠功能。 | 各頁籤只列可操作裝備並同步顯示篩選數量。精煉觸發升階選詞時切到鑄造。上次使用的頁籤記在本機。 | 待提交 | 已實作（第 360 批） |
| 2026-12-10 | 依使用者的 Figma 設計重排精煉、開孔、鑄造與合成符文。 | 裝備與篩選靠左。右欄集中材料、費用及預覽，底部顯示狀態與主要操作。窄視窗改為上方橫向清單。鑄造按鈕使用固定欄位，合成符文改用可用鍵盤操作的卡片清單。 | 待提交 | 已實作（第 363 批） |
| 2026-12-10 | 資源不足時，提示、圖示及相關費用與持有數用紅色。 | 精煉、開孔、鑄造與合成符文使用淺色及深色共用語意色。 | 待提交 | 已實作（第 381 批） |
| 2026-12-25 | 依已核准的 Figma「鐵匠工坊」審核稿 v1 重排鑄造、逐條重擲、品質升階與基底升階。 | 精煉已滿時，精煉分頁直接改為基底升階，未滿時可由按鈕開啟。品質升階完成後停在結果畫面，按「繼續升階其他裝備」才離開。單欄畫面把裝備清單收成一列，按「更換」才展開。主要操作固定在底部。扣款規則不變。 | 待提交 | 已實作 |
| 2026-12-25 | 在工坊原位補礦，依不足的資源提供對應來源。 | 四種可購礦石使用[礦石商人](../npc-shop/PLAN.md#10-已核准的交易介面)的報價與交易。濃縮礦顯示野外掉落條件，鑄造粉塵可前往分解預覽，缺點數可販賣。保留原裝備、操作與草稿。返回時重讀庫存及角色；玩家仍須自行提交精煉或升階。 | 待提交 | 已實作 |
