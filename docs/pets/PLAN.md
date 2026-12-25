# 寵物收藏與培育（`pets`）

## 1. 目標

讓玩家收集、攜帶及培育寵物，並可在城鎮購買配件或進化。

## 2. 範圍

- **包含**　共享收藏、每角色攜帶、戰鬥結算、親密度、配件、進化與精靈圖更新。
- **不包含**　多人外觀同步及線上錢包動作。

## 3. 原作行為

| 行為 | 證據 |
|---|---|
| 結算時將取得的蛋轉成未持有寵物。已持有的蛋不重置親密度。新寵物親密度為 250。 | `build/main-B5fPZH1M.js:136,164` 的 `D5=250`、`B5`、`z_()`、`Rw()`。 |
| 隨行寵物在結算時增加 `floor(場內秒數/5)` 親密度，上限 1000。中立從 0 開始，倍率 0.5；親近從 750 開始，倍率 0.75；忠誠從 910 開始，倍率 1。 | `build/main-B5fPZH1M.js:136` 的 `O_=5`、`fb=1000`、`tl`、`O5()`、`z_()`。 |
| 角色面板可攜帶或卸下已持有寵物。角色只保存目前寵物 ID。 | `build/main-B5fPZH1M.js:1286–1298` 的 `data-pet-use`、`t.pet`、`Llevar`、`Dejar en casa`。 |
| 在親密度滿 750、寵物有配件定義且未購買時，支付 200 Kafra 點數取得配件。配件把加成再乘 1.5。部分寵物使用 `_acc` 圖層變體。 | `build/main-B5fPZH1M.js:136,1437` 的 `yb()`、`H_()`、`Wn=200`、`gn=1.5`、`oo()`、`qw(-Wn)`。 |
| 若親代達忠誠且目標首領累計擊敗至少五次，可新增進化寵物。親代保留。已取得的進化寵物不重複發放。 | `build/main-B5fPZH1M.js:136,1437` 的 `kw()`、`Si=5`、`G_()`、`data-evo`。 |

## 4. FSD 結構

```text
src/entities/character/
├── model/pet-catalog.data.ts
├── model/pet-state.ts
└── index.ts
src/features/manage-pets/
├── ui/manage-pets.component.ts
├── ui/pet-preview.component.ts
└── index.ts
```

- **職責**　領域層擁有目錄、親密度、配件和進化規則。保留跨角色整備頁與廣場共用的寵物功能。 `app` 組合本機結算。
- **公開 API**　寵物純規則、`ManagePetsComponent` 與結果事件。

## 5. 資料模型

```ts
interface PetEntry { intimacy: number; at?: number; acc?: boolean }
interface PetCollection { pets: Record<string, PetEntry> }
interface PetDefinition { id: string; egg?: number; acc?: number; from?: string }
interface EquippedPet { pet?: string }
```

- **localStorage 與 v1 存檔**　`ro-survivors.pets.v1` 保存收藏。角色紀錄的 `pet` 保存攜帶。配件成本讀寫 `ro-survivors.account.v1.kafra`。

## 5.1 與 my-ro-survivors 對照

| 項目 | 內容 |
|---|---|
| 現有位置 | `my-ro-survivors/src/entities/character/model/pet-state.ts`、`pet-catalog.data.ts`、`my-ro-survivors/src/features/manage-pets/`。 |
| 已完成 | 有 24 隻寵物的目錄、親密度、配件與進化。 `my-ro-survivors/tests/pets-domain.test.mjs` 涵蓋 200 點、五次擊殺、每五秒加一點和重複蛋。 `my-ro-survivors/docs/外觀衣櫥規則.md:31,49` 記錄跨角色擊殺驗證。 |
| 與原作的差異 | 參考版使用共享錢包的寵物欄位和角色 `petId`。原作分開保存 `pets.v1`，角色欄位為 `pet`。 |
| 後端依賴 | 參考版線上購買與結算經 `server/characters`。新專案用本機提交同步更新點數、寵物與場次結算紀錄。 |
| 可參考的部分 | 可移植目錄、純規則、預覽元件和領域測試。需改寫儲存映射與遠端操作分支。 |

## 6. 相依

- **依賴**　`storage`、`inventory`、`assets`、`ui-kit`、`i18n`。讀取 `achievements` 使用的累計擊殺，由上層供應資料。
- **被依賴**　`character-panel`、`plaza`、`battle`、`pause-summary`、`save-transfer`。成就讀取收藏摘要。

## 7. 遷移步驟

1. 在新專案建立寵物資料表、收藏及 v1 鍵。驗證重複蛋與無效 ID。
2. 加入親密度與加成純規則。測試 749、750、909、910 和 1000 邊界。
3. 接入本機購買與進化。模擬扣款失敗、重複操作與跨角色擊殺累積。
4. 接入角色面板、廣場和戰鬥結算。測試攜帶切換及配件精靈圖刷新。

## 8. 驗收條件

- [ ] 新專案的 `scripts/check-boundaries.mjs` 檢查通過，外部引用使用公開 `index.ts`。
- [ ] 結算使新蛋成為 250 親密度的收藏，重複蛋不覆寫。
- [ ] 切換角色可改用各自的攜帶選擇，共享收藏不受影響。
- [ ] 配件僅扣款一次，未達條件不扣點。
- [ ] 進化後保留親代，對同一場次重送結算不增加親密度兩次。

## 9. 未解問題

- 所有蛋 ID 和配件精靈圖需與本次 bundle 的完整 `Fo` 目錄再比對。
- 親密度加成中各數值的捨入位置需逐項核對。

## 10. 使用者決定與偏離原作

| 日期 | 需求 | 和原作差異 | 實作 commit | 狀態 |
| --- | --- | --- | --- | --- |
| 2026-12-08 | 把寵物的平常跟隨位置移得更遠。 | 新版廣場與戰鬥使用 80 世界單位的側後方停靠點。受地形阻擋時調整。 | [aa27330](https://github.com/sugky7302/ro-survivors/commit/aa2733074fcc8281f6ed7afdbba80a88d4afe842) | 已完成 |
| 2026-12-08 | 在寵物管理員開放訓練。解鎖後寵物會撿回角色範圍外的經驗結晶與金幣。 | 原作沒有寵物訓練與協助拾取。新版以寵物管理員承接指定入口。 | [aa27330](https://github.com/sugky7302/ro-survivors/commit/aa2733074fcc8281f6ed7afdbba80a88d4afe842) | 已完成 |
| 2026-12-08 | 加入可升降階的拾取訓練與每種寵物的專屬技能。在本機存檔保存。 | 新增帳號 Zeny 錢包、技能價格、前置條件、退費與重置。 | [aa27330](https://github.com/sugky7302/ro-survivors/commit/aa2733074fcc8281f6ed7afdbba80a88d4afe842) | 已完成 |
| 2026-12-09 | 寵物圖鑑及專屬技能改用 JSON。 | 新版保留既有寵物識別碼、冷卻、成長與語言 key。 | 待提交 | 已交件（D6、第 256 批） |
| 2026-12-10 | 寵物在斜坡與隆起地形上只露出上半身，看起來被地面蓋住。 | 原因：寵物精靈用 `faceCamera` 貼齊鏡頭，平面隨俯角傾斜而斜穿地形，且沒有角色與怪物使用的視線軸偏量與高度壓縮補償。改用共用的 `placeUprightBillboard`（與 `placePaperdollBillboard`、怪物精靈同一份實作）：平面直立、沿視線軸推離地表 28 世界單位、`scale.y` 補償俯角。廣場 NPC 一併改用同一規則。 | 待提交 | 已實作（第 340 批） |
| 2026-12-25 | 依 agy 設計重排寵物管理員。 | 飾品與進化整合在培育。桌面使用寵物清單，手機使用選單。進化進度採必要條件中最低的完成比例，全部達成時填滿。結果與操作同區，技能重置前顯示退還點數。保留原有收藏與交易規則。 | 此變更 | 已實作，待合併 |
| 2026-12-25 | 可從角色寵物分頁與百科寵物章節開啟寵物管理員。 | 捷徑使用目前城鎮的管理員視窗。培育、技能與攜帶規則依原有流程。 | 此變更 | 已實作，待擁有者審核。 |
