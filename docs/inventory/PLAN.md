# 共享倉庫與背包管理（`inventory`）

## 1. 目標

管理帳號層級的共享倉庫，統一儲存所有角色共用的裝備、卡片、礦石素材、寶石、卡普拉點數與粉塵。提供分類篩選、多條件排序、階級篩選與「僅顯示本職可用／新裝備」切換，讓玩家快速管理大量戰利品。

## 2. 範圍

- **包含**：
  - 帳號共享倉庫狀態模型（對應 `ro-survivors.account.v1`）：`inventory`、`cards`、`materials`、`jewels`、`kafra`、`dust`、`unlocks`。
  - 舊版角色內嵌 `inventory`/`cards` 遷移至帳號共享倉庫的相容讀取邏輯。
  - 角色詳情頁背包分頁（`bag`）：裝備部位與素材分類篩選（`#cp-inv-filters`）、4 種排序方式（`#cp-inv-sort`）、裝備階級篩選（`#cp-inv-tier`）、本職可用篩選（`#cp-only-mine`）、僅顯示新入手（`#cp-only-new`）與卡普拉點數顯示（`#cp-kafra`）。
  - 物品詳細檢視面板（`#cp-inv-detail`）與受保護／已穿戴裝備檢查。
- **不包含**：
  - 裝備穿戴與比較流程（歸屬 `equipment`）。
  - NPC 商店販賣與購買操作（歸屬 `npc-shop`）。
  - 玩家間交易視窗的倉庫檢視與線上防作弊異常物品消失偵測（`KI()` 與 `su`，單機版已移除）。

## 3. 原作行為

| 行為 | 證據 |
|---|---|
| 帳號共享倉庫存於 `ro-survivors.account.v1`，包含 `inventory`、`cards`、`kafra`、`materials`、`unlocks`，並選擇性保存 `jewels`、`dust`、`prizeEnd`。 | `build/main-B5fPZH1M.js`：`Ir="ro-survivors.account.v1"`、`Pt()`；`save-transfer.js`：`validAccount()` |
| 若本機尚未建立 `account.v1`，讀取時自動從所有角色舊欄位合併 `inventory`（初始裝備標記 `owner: char.id`）與 `cards`，寫回 `account.v1`。 | `build/main-B5fPZH1M.js`：`Pt()` 內遍歷 `Tn()` 並呼叫 `jw(xa(Ir),e)` |
| 背包分類篩選包含 8 種裝備分類（`all`、`weapon`、`head`、`armor`、`shield`、`garment`、`shoes`、`acc`）與 1 種素材分類（`mats`，顯示礦石 `CG` 與活動轉蛋球 `vi`）。 | `build/main-B5fPZH1M.js`：`k0=[{id:"all",...},...,{id:"acc",slots:["acc"]}]`、`ZM="mats"`、`CG=[Ut.phracon,...,Ut.enrichedElunium]` |
| 裝備排序提供 4 種模式：`gs`（裝備分數）、`quality`（品質）、`tier`（階級）、`new`（入手順序）；選擇 `mats` 分類時隱藏排序列與階級列。 | `build/main-B5fPZH1M.js`：`TG=[{id:"gs",...},{id:"quality",...},{id:"tier",...},{id:"new",...}]`、`cp-inv-sort` |
| 提供「僅顯示本職可用」（`#cp-only-mine`）與「僅顯示新裝備」（`#cp-only-new`，含計數，無新裝備時停用）兩項核取方塊；當有多個裝備階級時顯示 `#cp-inv-tier`。 | `build/main-B5fPZH1M.js`：`cp-only-mine`、`cp-only-new`、`cp-inv-tier`、`Solo lo nuevo` |
| 刪除／移除裝備函式 `J5` 先檢查裝備是否受保護（`_w`），若可移除則自動將裝備上所有卡片退回 `cards`，並清除任何穿戴引用後才移除該裝備。 | `build/main-B5fPZH1M.js`：`function J5(a,e){...for(let s=0;s<t.cards.length;s++)Xu(a,e,s);...}` |

## 4. FSD 結構

沿用 `my-ro-survivors/` 慣例：帳號共享倉庫與角色裝備同置於 `src/entities/character/`，避免同層 entity 循環引用；背包分頁介面僅用於角色詳情頁，留在 `src/pages/character-details/ui/`。

```text
src/entities/character/
├── api/
│   └── local-character-repository.ts # 讀寫 ro-survivors.characters.v1 與 ro-survivors.account.v1
├── model/
│   ├── inventory.ts                  # AccountWallet / 共享庫存、保護旗標、安全移除與退卡規則
│   └── inventory-query.ts            # 9 分類、4 排序、階級、本職與 isNew 查詢純函式
└── index.ts

src/pages/character-details/ui/
└── bag-tab.component.ts              # 背包篩選列、排序列、格子網格與右側詳情（頁面私有）
```

- **公開 API**：由 `src/entities/character/index.ts` 匯出 `LocalCharacterRepository`、`AccountWallet`、`emptyWallet`、`normalizeWallet`、`inventoryFor`、`setItemProtection`、`removeGearSafely`、`filterAndSortInventory`。

## 5. 資料模型

對應 `localStorage` key：`ro-survivors.account.v1`。相容 `save-transfer.js` 的 `validAccount`。

```ts
export interface AccountWallet {
  inventory: GearInstance[];
  cards: Record<number, number>;
  materials: Record<number, number>;
  jewels?: Record<string, number>;
  kafra: number;
  dust?: number;
  unlocks: string[];
  prizeEnd?: number;
}

export type InventoryCategory =
  | 'all'
  | 'weapon'
  | 'head'
  | 'armor'
  | 'shield'
  | 'garment'
  | 'shoes'
  | 'acc'
  | 'mats';

export type InventorySortKey = 'gs' | 'quality' | 'tier' | 'new';

export interface InventoryFilterState {
  category: InventoryCategory;
  sortBy: InventorySortKey;
  tier: number | null;
  onlyForCurrentJob: boolean;
  onlyNew: boolean;
}
```

## 5.1 與 my-ro-survivors 對照

| 項目 | 內容 |
|---|---|
| 現有位置 | `my-ro-survivors/src/entities/character/model/inventory.ts`、`my-ro-survivors/src/entities/character/api/local-character-repository.ts`、`my-ro-survivors/src/pages/character-details/ui/character-details.component.ts` |
| 已完成 | 已實作 `AccountWallet`（`kafra`、`materials`、`cards`、`unlocks`）、背包篩選（`all`/`weapon`/`head`/`armor`/`shield`/`garment`/`shoes`/`accessory`/`material`/`card`）、`onlyMyJob`、裝備保護與本地儲存 `LocalCharacterRepository`。 |
| 與原作的差異 | 1. `my-ro-survivors` 將裝備 `inventory` 保存在每個角色物件下而非全部統一放進 `ro-survivors.account.v1.inventory`，且 `AccountWallet` 缺少 `jewels` 與 `dust` 欄位。2. 缺少原作背包的 4 種排序按鈕（`gs`/`quality`/`tier`/`new`）、階級篩選（`#cp-inv-tier`）與「僅顯示新裝備」（`#cp-only-new`）。 |
| 後端依賴 | 原有 `server/characters/infrastructure/wallet-store.mjs` 與 `character-store.mjs` 將錢包與角色庫存存於 SQLite；單機版移除 `RemoteCharacterRepository` 與後端 wallet store，統一於 `LocalCharacterRepository` 讀寫 `ro-survivors.account.v1`。 |
| 可參考的部分 | 可移植 `my-ro-survivors/src/entities/character/model/inventory.ts` 的錢包正規化、保護旗標與 `api/local-character-repository.ts` 的本機持久化模式；移植至新專案時，須將所有裝備陣列與 `jewels`/`dust` 統一納入 `ro-survivors.account.v1`（不再把裝備分存於各角色下），跳過 `RemoteCharacterRepository`，並補上 4 種排序（`gs`/`quality`/`tier`/`new`）、階級篩選與 `isNew` 篩選。 |

## 6. 相依

- **依賴**：`storage`、`assets`、`ui-kit`、`i18n`、`jobs`、`equipment`。
- **被依賴**：`character-panel`、`equipment`、`cards`、`npc-shop`、`blacksmith`、`jeweler`、`pets`、`festival`、`loot`、`save-transfer`。

## 7. 遷移步驟

1. 在新專案建立 `src/entities/character/model/inventory.ts` 與 `api/local-character-repository.ts`，參考 `my-ro-survivors` 的本機儲存設計，將 `AccountWallet` 直接對齊 `ro-survivors.account.v1`（含 `inventory`、`cards`、`materials`、`jewels`、`kafra`、`dust`、`unlocks` 與舊版角色庫存遷移）。
2. 在新專案建立 `src/entities/character/model/inventory-query.ts`，實作 9 分類、4 排序（`gs`/`quality`/`tier`/`new`）、階級過濾、`onlyForCurrentJob` 與 `onlyNew` 純函式並撰寫單元測試。
3. 實作 `removeGearSafely` 安全移除規則（保護檢查、自動退卡至 `account.v1.cards`、清除穿戴引用）並驗證所有角色共享同一庫存。
4. 在新專案建立 `src/pages/character-details/ui/bag-tab.component.ts`，實作篩選列、排序列、階級列、格子網格與右側詳情卡。
5. 以 `save-transfer` 匯入舊版與新版 JSON 存檔，驗證共享倉庫完全通過 `validAccount` 驗證。

## 8. 驗收條件

- [ ] 切換角色時共享同一份 `inventory`、`cards`、`materials`、`kafra`、`jewels` 與 `dust`。
- [ ] 9 種分類按鈕皆顯示正確數量，切換至 `mats` 時顯示礦石與轉蛋球並隱藏裝備排序列。
- [ ] 4 種排序模式（分數／品質／階級／入手順序）、階級篩選、`onlyForCurrentJob` 與 `onlyNew` 皆正常運作。
- [ ] 裝備被移除時若插有卡片，卡片自動退回 `account.v1.cards` 且不遺失。
- [ ] 寫入的 `ro-survivors.account.v1` 結構可通過 `save-transfer.js` 的 `validAccount` 驗證。

## 9. 未解問題

- 初始裝備（`starter`）與受保護裝備（`_w(account, uid)`）的完整判斷條件（是否涵蓋其他角色穿戴中裝備），須再核對 `main-B5fPZH1M.js` 中 `_w` 的實作細節。
- `account.v1.unlocks` 陣列中全部合法解鎖鍵名須與 `jobs`、`cosmetics`、`achievements` 盤點結果統一核對。

## 使用者決定與偏離原作

| 日期 | 需求 | 和原作差異 | 實作 commit | 狀態 |
| --- | --- | --- | --- | --- |
| 2026-12-09 | 背包分類、排序及共用物品清單改用 JSON。 | 新版保留分類及排序的排列和語系顯示。 | 待提交 | 已交件（D6、第 256 批） |
| 2026-12-09 | 背包說明視窗貼近滑過或聚焦的物品格。捲動後重新定位，靠近邊緣時翻轉並留在畫面內。 | 新版以實際物品格與提示尺寸定位，支援介面縮放與捲動。 | 待提交 | 已實作（第 293 批） |
| 2026-12-10 | 背包右側顯示裝備品質、Tier 和部位。穿戴中的裝備主按鈕要能卸下。 | 原作詳情以 UID 查穿戴欄位並顯示部位。新版以同一個 UID 判斷主按鈕和丟棄限制，並將基礎攻防放在副標下一列。 | 待提交 | 已實作（第 356 批） |
