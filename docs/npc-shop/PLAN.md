# NPC 礦物商店（`npc-shop`）

## 1. 目標

讓玩家出售多餘的裝備和卡片取得 Kafra 點數，再用點數購買精煉材料。

## 2. 範圍

- **包含**　出售及購買分頁、篩選、批次選取、價格預覽、確認與本機提交。
- **不包含**　玩家交易、線上交易 API、武器商、實際精煉及卡片鑲嵌操作。

## 3. 原作行為

| 行為 | 證據 |
|---|---|
| 出售分頁按裝備部位與階級篩選，並用品質批次標記。每次點擊卡片加選一張，到持有上限後再點回到零。 | `build/main-B5fPZH1M.js:1322` 的 `KU()`、`T$`、`shop-tiers`、`shop-quality`、`data-card`、`%(F+1)`。 |
| 任何角色穿戴中的裝備及受保護裝備不可出售。出售後，已鑲嵌卡片回到卡冊。寶石會隨裝備移除；高品質裝備與寶石在確認時有提示。 | `build/main-B5fPZH1M.js:137,1322` 的 `Zm()`、`E.safe`、`x.cards[$]`、`pieza épica o legendaria`、`se pierden al venderla`。 |
| 起始裝備基價為 0。普通裝備基價是 20 加每項固有效果 10，稀有款再乘 3。品質倍率為 1、2、4、8、16、24。每項詞綴加 15，每洞加 10。 | `build/main-B5fPZH1M.js:136` 的 `M_()`、`$_()`、`x_`。 |
| 裝備價先乘階級倍率 `1.35^(max(0, floor(tier)-1))`，再乘精煉倍率並四捨五入。其後加上逐級礦石單價的一半，各級向下取整。+5 至 +7 各加 8%，+8 至 +10 各加 20%。 | `build/main-B5fPZH1M.js:136,1322` 的 `q5`、`E_()`、`C_()`、`pb()`、`Kd()`。 |
| 普通、mini、MVP 卡片基價分別為 150、3400、9000，乘相同階級倍率後四捨五入。 | `build/main-B5fPZH1M.js:136,1322` 的 `T_`、`A_()`、`zU()`、`HU()`、`Vd()`。 |
| 四種礦石單價依序為 1010 → 15、1011 → 40、984 → 350、985 → 250 Kafra 點數。提供一次 1 件或 10 件。本機更新扣款和材料後保存共享庫存。 | `build/main-B5fPZH1M.js:136,1322` 的 `Ut`、`hb`、`UU`、`$(1)`、`$(10)`、`Yo()`。 |

## 4. FSD 結構

```text
src/pages/town/
├── ui/ore-shop.component.ts
├── model/shop-selection.ts
└── index.ts
src/entities/character/
├── model/shop-pricing.ts
├── model/inventory-transactions.ts
└── index.ts
```

- **職責**　商店視窗及選取留在廣場頁面。角色實體的共享庫存模型負責純計價、條件檢查與資產更新。
- **公開 API**　`TownComponent` 和庫存交易函式。商店視窗維持頁面私有。

## 5. 資料模型

```ts
interface ShopSellSelection { gearUids: readonly string[]; cards: Readonly<Record<number, number>> }
interface OrePurchase { itemId: 1010 | 1011 | 984 | 985; quantity: 1 | 10 }
interface ShopWallet {
  kafra: number;
  materials: Record<number, number>;
  cards: Record<number, number>;
  inventory: Gear[];
}
```

- **localStorage 與 v1 存檔**　使用 `ro-survivors.account.v1` 的 `inventory`、`materials`、`cards`、`kafra`。比對 `ro-survivors.characters.v1` 的穿戴 UID。選取狀態不儲存。

## 5.1 與 my-ro-survivors 對照

| 項目 | 內容 |
|---|---|
| 現有位置 | `my-ro-survivors/src/pages/town/ui/ore-shop.component.ts`、`my-ro-survivors/src/entities/character/model/inventory.ts`。 |
| 已完成 | 有商店介面、礦石購買、售價、保護和退卡。 `my-ro-survivors/tests/inventory-domain.test.mjs` 涵蓋四種礦石及出售。 `my-ro-survivors/docs/evidence/ore-shop-mobile-360.jpg` 記錄介面。 |
| 與原作的差異 | 參考版同視窗包含裝備、精煉、卡片分頁，購買數量為 1–999。原作礦店分買賣兩頁，購買按鈕為 1 和 10。參考版部分無效商品使整批拒絕；原作本機分支略過不可出售項目。 |
| 後端依賴 | 參考版線上庫存動作經 `server/characters`。新專案以本機共享庫存交易承接同一筆扣款或加款。 |
| 可參考的部分 | 可移植目錄、估價公式、交易測試和頁面私有視窗結構。需將 DTO 轉成原作資產欄位，並依原作設定購買數量。 |

## 6. 相依

- **依賴**　`inventory`、`equipment`、`cards`、`storage`、`i18n`、`ui-kit`。
- **被依賴**　`plaza` 提供入口。`blacksmith`、`pets` 等功能讀取同一份資產，由組合層共用實體。

## 7. 遷移步驟

1. 在新專案建立庫存交易端口與定價純函式。驗證礦石單價、卡片階級及精煉價格。
2. 建立單次本機提交。測試臨時變動、退卡、保護裝備與存檔失敗。
3. 在廣場頁面加入商店分頁、選取和確認。測試切換篩選及選取合計。
4. 將商店接到商人入口。以兩名角色驗證共享餘額與跨角色穿戴保護。

## 8. 驗收條件

- [ ] 新專案的 `scripts/check-boundaries.mjs` 檢查通過，外部引用使用公開 `index.ts`。
- [ ] 使用已核對的價格，1 與 10 顆的總價正確。
- [ ] 餘額不足時不扣款，也不增加礦石。
- [ ] 受保護或他角色穿戴的裝備不會被移除，售出裝備的卡片數回填正確。
- [ ] 取消或寫入失敗時不保留部分交易。

## 9. 未解問題

- `iq`、`rq` 排除的特殊卡片目錄仍需逐項比對。
- 資產在確認期間失效時，需確認維持原作部分成交，或要求玩家重新確認新的合計。

## 10. 已核准的交易介面

[礦石商人設計](https://www.figma.com/design/rihKEPAiciCV7fopqmWpqC?node-id=3-7)以寬版交易視窗呈現。直接交談先開販賣。工坊指定礦石時先開購買，並將該礦石列在首位。

- 販賣保留飾品分類。階級可複選。品質批選與全部選取只操作目前篩選內的可售裝備。
- 裝備呈現名稱、品質、階級、售價和限制。卡片保留逐次點選，也能加減或輸入張數。固定頁尾顯示已選數與報價。
- 確認頁可展開已選明細，分別說明寶石消失與退回鑲嵌卡片。庫存或報價改變時要求重新確認。
- 購買保留四種礦石及 ×1、×10。每筆報價顯示不足的點數。同一報價的重複提交只扣款一次。
- 與工坊共用同一交易視窗。依工坊提供的裝備 UID 排除保留中的裝備。沿用共享庫存和既有存檔格式。

桌面縮小格子以提高可見物品數。手機採兩欄。畫面顯示的價錢與數量來自遊戲存檔和現行規則。

## 11. agy 版交易介面

桌面分為篩選、物品與已選明細三欄。預設展開明細時，1280 × 800 的視口可完整顯示至少 49 個物品格。手機用兩欄商品格，從工具列展開篩選，從固定頁尾展開明細。

已選明細顯示明細、交易收入與成交前後餘額。商品格保留穿戴、保護與工坊預留狀態。販賣仍需確認。直接與商人交談先開販賣，工坊缺礦入口先開購買並在返回時保留原裝備。

[桌面設計](https://www.figma.com/design/KMhqMFT1r2oZwuMitskTPZ?node-id=3-3) · [手機設計](https://www.figma.com/design/KMhqMFT1r2oZwuMitskTPZ?node-id=3-317)
