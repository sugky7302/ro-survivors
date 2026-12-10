# 裝備系統（`equipment`）

## 1. 目標

管理角色 10 個裝備欄位的穿戴、卸下、裝備比較與裝備分數（Gearscore）計算。透過稀有度、隨機詞綴、武器類型限制與雙手武器規則，提供角色戰力成長與配裝決策。

## 2. 範圍

- **包含**：
  - 10 個裝備欄位定義：`head_top`、`head_mid`、`head_low`、`armor`、`weapon`、`shield`、`garment`、`shoes`、`acc1`、`acc2`。
  - 6 階裝備品質／稀有度（`Común` 到 `Relic`）與屬性倍率、插槽數（`NO`）、寶石孔數（`GO`）。
  - 武器類型分類、職業穿戴限制與雙手武器互斥盾牌規則。
  - 裝備隨機詞綴（6 項基礎屬性 `Nu` 與 9 項進階屬性 `k1`）。
  - 裝備分數（Gearscore）計算（含雙手武器 `×1.6` 補償與卡片／寶石加成）。
  - 角色面板裝備分頁：紙娃娃即時預覽、欄位選擇、候選清單、裝備差異比較（`#cp-eq-cmp`）、穿戴／卸下與一鍵拔除身上所有卡片按鈕入口。
- **不包含**：
  - 共享倉庫完整瀏覽、分類與排序（歸屬 `inventory`）。
  - 卡片插拔細部覆蓋層邏輯（歸屬 `cards`）。
  - 精煉與開孔操作（歸屬 `blacksmith`）。
  - 線上交易綁定防作弊驗證與 `my-ro-survivors` 的 T4–T8 多周目擴充裝備（除非使用者另決定保留）。

角色視窗的裝備欄和背包詳情提供插卡、鑲嵌與拆卸。

## 3. 原作行為

| 行為 | 證據 |
|---|---|
| 裝備欄位共 10 格，陣列 `IO` 對應 `head_top`、`head_mid`、`head_low`、`armor`、`weapon`、`shield`、`garment`、`shoes`、`acc1`、`acc2`，其中 `acc1`/`acc2` 共用裝備類型 `acc`。 | `build/soul_linker-JI7_ZzFw.js`：`IO` 陣列含 `id:"shield",gear:"shield"`、`id:"garment"`、`id:"shoes"`、`id:"acc1",gear:"acc"`、`id:"acc2",gear:"acc"` |
| 裝備分為 6 種品質（索引 0~5）：`Común`（權重 55、倍率 1.0/基礎 1.0）、`Poco común`（25、1.25/1.05）、`Raro`（13、1.5/1.1）、`Épico`（6.6、2.0/1.15）、`Legendario`（1.5、3.0/1.2）、`Relic`（0、3.0/1.2）。 | `build/soul_linker-JI7_ZzFw.js`：`const cm=[{name:"Común",cls:"r0",color:15921906,mult:1,baseMult:1,weight:55},...]` |
| 品質對應卡片插槽上限 `NO = [0, 1, 2, 3, 4, 4]` 與詞綴／寶石槽數 `GO = [0, 0, 1, 1, 2, 2]`。 | `build/soul_linker-JI7_ZzFw.js`：`const NO=[0,1,2,3,4,4],GO=[0,0,1,1,2,2]` |
| 雙手武器集合 `HO` 包含 9 種武器類型（雙手劍、雙手槍、雙手斧、弓、手槍、來福槍、霰彈槍、風魔手裡劍、拳刃）；裝備雙手武器時無法同時裝備盾牌。 | `build/soul_linker-JI7_ZzFw.js`：`HO=new Set(["양손검","양손창","양손도끼","활","권총","라이플","샷건","수리검","카타르"])`、`AP(t)` |
| 裝備詞綴分為 6 種基礎屬性後綴（`Nu`：`str`/`agi`/`vit`/`int`/`dex`/`luk`）與 9 種輔助屬性（`k1`：`crit`、`pierce`、`cd`、`area`、`hp`、`armor`、`spd`、`flee`、`discovery`），其中 `pierce` 僅出現在鎧甲與特定武器類型。 | `build/soul_linker-JI7_ZzFw.js`：`Nu`、`k1`、`jw=["crit","cd","area"]`、`w8(t)`、`M8` |
| 單件裝備分數 `Xo(inst, job)` 為「裝備本體分數 + 已插卡片分數之和」，若為雙手武器則先乘以 `1.6`（`oI`）並四捨五入，再加上已鑲寶石分數；角色總裝備分數 `hl(char)` 為所有已穿戴裝備分數加總再加上角色基礎／套裝項 `aI`。 | `build/main-B5fPZH1M.js`：`const oI=1.6;function Xo(a,e){...}`、`function hl(a){return zo(a).reduce((e,t)=>e+Xo(t.inst,a.job),0)+aI(a,a.job)}` |
| 在裝備分頁選中欄位並懸停或點選候選裝備時，`#cp-eq-cmp` 顯示切換後的 Gearscore 增減與各項屬性差異；若卸下武器導致無法攻擊則顯示警告。 | `build/main-B5fPZH1M.js`：`Se("cp-eq-cmp").innerHTML`、`Si cambias por`、`no puedes atacar!` |
| 裝備分頁提供一鍵拔除身上全部卡片按鈕（`#cp-strip-all`），僅於已穿戴裝備插有卡片時顯示。 | `build/main-B5fPZH1M.js`：`cp-strip-all`、`Quitar todas las cartas`、`fy(t,wt)` |

## 4. FSD 結構

沿用 `my-ro-survivors/` 的 `entities/character` 集中領域規則慣例，避免 `entities` 層跨 slice 循環匯入；裝備分頁 UI 僅在角色詳情頁使用，直接留在 `src/pages/character-details/ui/`。

```text
src/entities/character/
├── model/
│   ├── inventory-catalog.data.ts     # 裝備靜態定義表與武器類型常數
│   ├── inventory-intrinsics.data.ts  # 基礎內建屬性定義
│   ├── inventory-rules.data.ts       # 品質、詞綴、插槽與雙手武器規則常數
│   ├── inventory-skills.data.ts      # 裝備詞綴可抽技能池
│   └── inventory.ts                  # equipItem / unequipItem / itemGearScoreFor / 比較純函式
└── index.ts

src/pages/character-details/ui/
└── equip-tab.component.ts            # 10 欄位配置、紙娃娃預覽、差異比較與一鍵拔卡
```

- **公開 API**：由 `src/entities/character/index.ts` 匯出 `EQUIPMENT_SLOTS`、`ITEM_RARITIES`、`ITEM_DEFINITIONS`、`itemDefinition`、`equipmentFor`、`canEquipItem`、`equipItem`、`unequipItem`、`equipmentBonuses`、`equipmentScore`、`itemGearScoreFor`、`compareEquipment`；不建立只供單頁使用的獨立 `features/equip-gear`。

## 5. 資料模型

對應 `localStorage` key：`ro-survivors.characters.v1`（角色物件的 `equipped` 欄位）與 `ro-survivors.account.v1`（共享倉庫的 `inventory` 陣列）。存檔欄位名稱須與 `save-transfer.js` 的 `validGear` 完全相容。

```ts
export type EquipSlot =
  | 'head_top'
  | 'head_mid'
  | 'head_low'
  | 'armor'
  | 'weapon'
  | 'shield'
  | 'garment'
  | 'shoes'
  | 'acc1'
  | 'acc2';

export type RarityTier = 0 | 1 | 2 | 3 | 4 | 5;

export interface GearInstance {
  uid: string;
  itemId: number;
  quality: RarityTier;
  tier?: number;
  refine?: number;
  cards: Array<number | null>;
  affixes?: Array<{ stat: string; value: number }>;
  jewels?: Array<string | null>;
  owner?: string;
  isNew?: boolean;
}

export type CharacterEquippedMap = Partial<Record<EquipSlot, string>>;
```

## 5.1 與 my-ro-survivors 對照

| 項目 | 內容 |
|---|---|
| 現有位置 | `my-ro-survivors/src/entities/character/model/inventory.ts`、`inventory-catalog.data.ts`、`inventory-intrinsics.data.ts`、`inventory-rules.data.ts`、`inventory-skills.data.ts`；UI 在 `my-ro-survivors/src/pages/character-details/ui/character-details.component.ts` |
| 已完成 | 已實作 375 個裝備定義、10 欄位穿戴／卸下／自動穿裝、雙手武器與盾牌檢查、Gearscore（`itemGearScoreFor`/`equipmentScore`）、隨機詞綴與裝備屬性彙整，並通過領域測試與引擎結算驗證。 |
| 與原作的差異 | 1. `my-ro-survivors` 欄位命名為 `head`/`headMiddle`/`headLower`/`accessory1`/`accessory2`，與原作 `ro-survivors-save` v1 的 `head_top`/`head_mid`/`head_low`/`acc1`/`acc2` 不同，存檔匯入匯出須轉譯或統一欄位鍵。2. `my-ro-survivors` 包含 T1–T8 裝備與多周目詞綴，缺少 Build `7e733d390` 新增的 `Relic`（第 6 階品質 `r5`）與 `jewels` 寶石分數項目，亦缺少 `#cp-strip-all` 一鍵拔除全身卡片按鈕。 |
| 後端依賴 | 穿脫動作原由 `server/characters/infrastructure/character-acl.mjs` 與 `character-service.mjs` 檢核版本與寫入 SQLite；單機版改直接呼叫 `entities/character` 純函式並寫入 `LocalCharacterRepository`。 |
| 可參考的部分 | 可移植 `my-ro-survivors/src/entities/character/model/inventory.ts` 與 `inventory-*.data.ts` 的 10 欄位穿脫、雙手武器互斥、裝備詞綴與 `itemGearScoreFor` 純函式；移植至新專案時，須將欄位鍵名統一為 `ro-survivors-save` v1（`head_top`/`head_mid`/`head_low`/`acc1`/`acc2`），對齊 Build `7e733d390` 裝備表並補上 `Relic` 品質、`jewels` 分數與 `#cp-eq-cmp`/`#cp-strip-all` 操作，不移植後端版本檢查與多周目 T4–T8 欄位（除非使用者另有決策）。 |

## 6. 相依

- **依賴**：`assets`、`ui-kit`、`i18n`、`storage`、`jobs`、`inventory`、`cards`、`jeweler`。
- **被依賴**：`character-panel`、`stats`、`loadout-presets`、`npc-shop`、`blacksmith`、`stage-select`、`battle`、`save-transfer`、`wiki`。

## 7. 遷移步驟

1. 在新專案建立 `src/entities/character/model/inventory-*.data.ts`，參考 `my-ro-survivors` 的資料表設計並直接對齊 Build `7e733d390` 的裝備定義、6 階品質（含 `Relic`）與雙手武器集合。
2. 在新專案建立 `src/entities/character/model/inventory.ts`，參考並移植穿戴、卸下、雙手武器互斥盾牌與詞綴計算純函式，統一採用 `head_top`/`head_mid`/`head_low`/`acc1`/`acc2` 存檔鍵名。
3. 實作 `itemGearScoreFor`（含雙手武器 `1.6` 倍與卡片、寶石分數）與 `compareEquipment` 差異計算，撰寫單元測試覆蓋所有品質與互斥規則。
4. 在新專案建立 `src/pages/character-details/ui/equip-tab.component.ts`，實作 10 欄位佈局、紙娃娃預覽、裝備比較卡（`#cp-eq-cmp`）、無武器攻擊警告與 `#cp-strip-all`。
5. 驗證裝備異動即時透過 `LocalCharacterRepository` 寫入 `ro-survivors.characters.v1`，且輸出資料通過 `save-transfer.js` 驗證。

## 8. 驗收條件

- [ ] 10 個裝備欄位皆可穿戴與卸下符合職業的裝備，飾品雙格不可重複裝備同一 `uid`。
- [ ] 穿戴雙手武器時自動卸下盾牌；持有雙手武器時不可裝備盾牌。
- [ ] 懸停或點選候選裝備時，正確顯示 Gearscore 差值與各項屬性增減。
- [ ] Gearscore 計算包含雙手武器 `1.6` 倍與卡片、寶石分數。
- [ ] 點擊「拔除全部卡片」確認後，身上裝備全部卡片退回帳號卡片冊。
- [ ] 產生的 `equipped` 與 `GearInstance` 結構可通過 `save-transfer.js` 驗證。

## 9. 未解問題

- `tI(inst, job)`（單件裝備基礎分數職業權重）與 `aI(char, job)`（角色額外裝備分數項目）與 `my-ro-survivors` 現有 `itemGearScoreFor` 數值是否有細微誤差，須撰寫對照測試比對。
- 是否保留 `my-ro-survivors` 已實作的 T4–T8 裝備資料，或嚴格縮回 Build `7e733d390` 的 Tier 1–3，待使用者確認。

## 10. 使用者決定與偏離原作
| 2026-12-08 | 裝備要有丟棄功能，不能販賣的新手裝備（棉襯衫）也要能丟。 | 原作物品詳情就有「Tirar」：穿戴他人或受保護時停用、確認後卡片退回卡冊。新版沿用同一套規則並補上：自己穿戴中也停用並說明原因、稀有／精煉／鑲嵌的高價值裝備要兩段確認、確認視窗列出品質與精煉、丟棄不給 zeny 或材料。 | 待補（第 242 批） | 已完成（第 242 批） |

| 日期 | 需求 | 和原作差異 | 實作 commit | 狀態 |
| --- | --- | --- | --- | --- |
| 2026-12-08 | 使用指定的初版八階品質色票，統一掉落光柱、選卡外框、標籤與提示名稱。 | 依序採粗糙 #9D9D9D、普通 #FFFFFF、優秀 #1EFF00、稀有 #0070DD、史詩 #A335EE、傳說 #FF8000、神兵 #E6CC80、傳家寶 #00CCFF。淺底維持文字對比。 | [8722be0](https://github.com/sugky7302/ro-survivors/commit/8722be08358145fe86dd59ff8227723811a736d4)、[be8b17b](https://github.com/sugky7302/ro-survivors/commit/be8b17b4ca3714e8bc267933fb2c4632055d2c5c) | 已由雙色票取代 |
| 2026-12-08 | 採方案 C 修訂版。八階品質嚴格定義詞條數量、層級、孔位、特殊加成及資格。 | 新版增加八階品質與逐階開放的裝備客製化。 | [478b82b](https://github.com/sugky7302/ro-survivors/commit/478b82b1907a7bd294255a2873d738bd3021bf37)（規格） | 已完成規格；實作分階段 |
| 2026-12-08 | 精煉上限 +15。在 +4／+7／+10／+12／+14／+15 各升一階。新增隨機槽時選擇已保存的候選。 | 新版升階加入三選一、保底和失敗保留裝備。先在指定測試裝備開放。 | [3f76064](https://github.com/sugky7302/ro-survivors/commit/3f76064f944a4ba2477a659e0c8ed9d5f764ef2b) | 已完成（第 222 批，測試圓盾） |
| 2026-12-08 | 讓玩家能重擲單一詞條、鎖定詞條、開孔和拆卸。較弱的裝備也能逐步鑄造變強。 | 新增裝備客製化與品質資格。成本、限制及存檔相容依方案 C。 | [201b871](https://github.com/sugky7302/ro-survivors/commit/201b8716a3f6183b1c56b8e97c8620feae08373a) | 已完成重擲與鎖定。開孔與拆卸待辦 |
| 2026-12-08 | 依孔位與順序鑲入符文組成符文之語。用品質限制卡片、寶石及符文。 | 原作沒有符文之語。新版新增符文、配方與技能標籤加成，並限制技能總上限。 | 待實作 | 待辦（方案 C 後續階段） |
| 2026-12-08 | 掉落裝備詞綴以整數擲值。裝備、精煉與戰利品提示顯示整數。 | 原作護甲詞綴及精煉後加成可有小數。新擲護甲詞綴至少為 1。 | [5ca35f5](https://github.com/sugky7302/ro-survivors/commit/5ca35f5f15cc088f3f00183792638e8b51206403) | 已完成（第 220 批） |
| 2026-12-08 | 「目前」加成、技能提示、角色與裝備的加成顯示整數。秒數可保留最多兩位小數。 | 原作部分欄位使用小數。新版純顯示取整，等級生命成長以每兩級 +1% 表示。 | [5ca35f5](https://github.com/sugky7302/ro-survivors/commit/5ca35f5f15cc088f3f00183792638e8b51206403) | 已完成（第 220 批） |
| 2026-12-08 | 依淺底與深底使用兩套品質色票。邊框取階級色 30%，標籤底色取 12%。 | 原作直接用實色邊框。新版淺色面板採 #f0f3fa，深色面板、掉落揭示與 3D 光柱採 #151c2d。 | [be8b17b](https://github.com/sugky7302/ro-survivors/commit/be8b17b4ca3714e8bc267933fb2c4632055d2c5c) | 已完成 |
| 2026-12-09 | 裝備、稀有度及詞綴資料改用 JSON。 | 新版以語言 key 保存名稱與效果。保留原有數值、物品名稱查找及共用色票。 | 待提交 | 已交件（D6、第 256 批） |
| 2026-12-09 | 開放勝利取得符文碎片、鐵匠合成、珠寶匠鑲嵌與符文之語。 | 新增 14 枚符文及 10 組有孔序的配方。同一角色只啟用一組。完整備份保留符文與結算紀錄，原作 v1 採相容投影。 | 待提交（第 251 批） | 已實作 |
| 2026-12-09 | 查明舊裝備轉換後的分數差額，保留原本已取得的關卡入場分數資格，驗證符文與符文之語備份。 | 新制用新品質階級與詞條計分。轉換前已符合的分數門檻以角色資格保留。只有符文庫存的帳號也使用單機完整自動備份。 | 待提交（第 260 批） | 已完成量測與相容性驗證。詳見[裝備第五階段](../equipment-affixes/PLAN.md#8-分階段實作與驗收)。 |
| 2026-12-09 | 裝備欄、鐵匠及珠寶商的裝備名稱提示與背包一致。 | 新版裝備欄與兩個商人共用品質名稱提示，依物品位置及視窗空間定位。 | 待提交 | 已實作（第 293 批） |
| 2026-12-09 | 裝備視窗的已裝備欄與候選裝備顯示詳細提示。 | 新版以共用藍白提示顯示品質色、部位、階級、基礎數值和詞條。提示錨定在滑鼠指向或鍵盤聚焦的裝備，並依可視視窗邊界定位。 | 待提交 | 已實作（第 307 批） |
| 2026-12-09 | 角色視窗內的提示字級與全域提示一致。 | 新版已縮放的廣場視窗將同一比例套用至內部提示。座標提示用實際尺寸及有效比例計算可視邊界。 | 待提交 | 已實作（第 309 批） |
| 2026-12-09 | 裝備提示與已裝備資訊列顯示翻譯後的品質名稱。 | 新版裝備視窗沿用裝備目錄的品質 key。商人語系檔載入失敗時，裝備仍顯示所選語言的品質名稱。 | 待提交 | 已實作（第 313 批） |
| 2026-12-09 | 固定屬性使用 ◆，隨機屬性使用 ◇。 | 依裝備效果來源顯示。裝備原有的固定屬性與新制固定欄位都用 ◆。鑲嵌符文以名稱列出。裝備明細與百科提供圖例。 | 待提交 | 已實作 |
| 2026-12-09 | 精煉後的裝備詞綴最多顯示一位小數。 | 百分比與點數四捨五入，省略尾零。非零加成至少顯示 0.1。主屬性沿用整數規則。戰鬥、存檔與 GS 繼續使用實際值。 | 待提交 | 第 326 批 |
| 2026-12-09 | 裝備提示的每個屬性前面不要項目符號，寫法跟「裝備詳情」一致；也不要再標固定／隨機圖例。背包格子懸停要看得到完整裝備資訊。 | 新增共用建構器 `gearTooltipContent()`（`entities/item`）：角色視窗裝備欄、背包、鐵匠、珠寶商與比較視窗共用同一份內容，行首直接是 ◆／◇。提示條列改為無項目符號（`TooltipDetails.plainLines`），並移除三處「◆ 固定屬性 · ◇ 隨機屬性」圖例與其語言 key。背包格子改為顯示名稱、品質、Tier、部位、GS、基礎數值、全部屬性與插槽鑲嵌。 | 待提交 | 已交件（第 349 批） |
| 2026-12-10 | 裝備詳情與物品提示同樣顯示品質、Tier 和部位。 | 原作顯示實際裝備部位。新版讓背包、裝備欄、鐵匠、珠寶商與結算提示共用同一副標格式和翻譯來源。 | 待提交 | 已實作（第 356 批） |
| 2026-12-10 | 角色面板的裝備框逐一顯示卡槽與鑲嵌孔，裝備分數以 `GS xxx` 標籤置底。 | 背包與裝備詳情及其提示共用同一版型。空孔使用輪廓圖，已填入時顯示卡面或寶石與名稱。沒有孔位時省略圖示列。 | 待提交 | 已實作（第 361 批） |
| 2026-12-10 | 裝備圖示使用品質色底。裝備欄、背包和其他介面的裝備提示使用同一版型。 | `RoGearIconComponent` 共用八階品質色票和像素圖。`buildGearTooltip` 組合名稱、品質、Tier、部位、攻防、詞綴、逐孔圖示和 GS。由 `RoTooltipContentComponent` 渲染。提示與詳情共用 `RoGearSocketRowComponent`。空的卡片孔顯示卡片剪影。空的鑲嵌孔顯示雙環凹槽。 | 待提交 | 已實作（第 380 批） |
- 2026-12-10：使用者要求插槽列縮小。共用插槽列內距 2px 5px、圓角 6px、邊框 1px；卡片與鑲嵌圖示框 18px，卡片剪影 16×11，鑲嵌物圖示 12px；文字為 0.9 倍 `--fs-xs`。
| 2026-12-10 | 插卡與鑲嵌直接在角色視窗的裝備欄處理。 | 原作插卡使用角色面板，寶石鑲嵌使用珠寶商。新版在裝備詳情處理卡片、寶石、符文與拆卸，已穿戴和未穿戴裝備都可操作。 | 待提交 | 已實作（第 383 批） |
| 2026-12-10 | 暫停、結算、HUD 與角色視窗在相同介面比例下顯示同尺寸的裝備提示。 | 暫停與結算視窗繼承根元素比例。視窗內的提示沿用已套用的縮放。掉落揭曉沿用單層縮放。 | 待提交 | 已實作（第 386 批） |
