# 卡片系統（`cards`）

## 1. 目標

管理玩家收集的 RO 怪物卡片，提供卡片冊分類瀏覽、卡片效果預覽，以及對裝備插槽進行免費鑲嵌、替換、轉移與拔除，讓玩家透過卡片詞綴特化職業流派。

## 2. 範圍

- **包含**：
  - 原生目錄共 133 筆，含 124 張獨立立繪及 9 筆共用立繪的卡片。[T59](../battle-fsd-split/T59.md) 加入鞋子用黑暗之王卡片與共用觸發規則。[T60](../battle-fsd-split/T60.md) 新增九張區域卡片。獸人嬰兒卡 4375 沿用擴充表，不重複登錄。[T61](../battle-fsd-split/T61.md) 新增四張古城卡片。黑暗之王卡片 4168 只在古城狩獵掉落，救援不掉卡。
  - 卡片靜態定義（名稱、立繪路徑 `assets/cards/<id>.png`、可鑲嵌部位 `compound`、效果公式與職業評分 `Wl`）。
  - 角色詳情頁卡片冊分頁（`cards`）：依 8 種部位篩選（`#cp-card-filters`）、依目前職業推薦度排序、顯示擁有張數與卡片立繪詳情。
  - 裝備插卡／拔卡覆蓋層（`#cp-sock`）：選擇裝備上的指定孔位（`Hueco {n}`）、從可用卡片清單鑲嵌或拔除單張卡片、拔除該裝備或全身所有卡片，以及換裝時批次轉移卡片（`transferCards`）。
  - 卡片免費拔除機制：拔除或販賣裝備時，卡片無損退回帳號卡片冊。
- **不包含**：
  - 戰鬥中怪物掉卡機率與掉落演出（歸屬 `loot`）。
  - 升級三選一中的選卡機制（歸屬 `level-up-picker`）。
  - 商店販賣多餘卡片（歸屬 `npc-shop`）。
  - 玩家交易卡片與線上綁定驗證（單機版已移除）。

## 3. 原作行為

| 行為 | 證據 |
|---|---|
| `assets/cards/` 收錄 110 張 PNG 卡片立繪，對應 `assets/manifest.json#cards` 的名稱、立繪與說明文字；玩家擁有張數儲存在 `ro-survivors.account.v1` 的 `cards: Record<cardId, count>`。 | `assets/manifest.json`：`cards`（110 筆）；`save-transfer.js`：`validAccount` 的 `cards` 檢查 |
| 卡片鑲嵌部位透過 `UX`/`LE` 將裝備欄位正規化：`head_top`/`head_mid`/`head_low` 映射為 `headgear`，`acc` 映射為 `accessory`，其餘為 `weapon`、`armor`、`shield`、`garment`、`shoes`。 | `build/soul_linker-JI7_ZzFw.js`：`function UX(t){return t.startsWith("head")?"headgear":t==="acc"?"accessory":t}` |
| 卡片冊分頁提供 8 組部位篩選器 `x0`（`all`、`weapon`、`headgear`、`armor`、`shield`、`garment`、`shoes`、`accessory`），無卡片的分類按鈕停用；列表依目前職業評分 `Wl(cardId, job)` 由高至低排序。 | `build/main-B5fPZH1M.js`：`x0=[{id:"all",...},...,{id:"accessory",slot:"accessory"}]`、`cp-card-filters`、`sort((Pe,Je)=>Wl(Je.id,t.job)-Wl(Pe.id,t.job))` |
| 插卡覆蓋層（`#cp-sock`）只列出 `count > 0` 且 `compound === normalizedSlot` 的卡片，並顯示目標裝備各孔位狀態（`filled`/`sel`）；切換槽位與插拔時保留捲動位置。 | `build/main-B5fPZH1M.js`：`cp-sock-body`、`Zt[Ce]?.compound===de`、`class="sock"` |
| 拔除單張卡片（`Xu`）與拔除單件裝備全部卡片（`fy`）皆為免費且不損毀卡片，將卡片設為 `null` 並使 `account.cards[cardId] += 1`。 | `build/main-B5fPZH1M.js`：`function Xu(a,e,t)`、`function fy(a,e)`、`Las cartas encajadas vuelven a tu álbum al venderla.` |
| 卡片插槽上限由裝備稀有度對應的 `cards` 陣列長度決定（`NO = [0, 1, 2, 3, 4, 4]`）。 | `build/soul_linker-JI7_ZzFw.js`：`NO=[0,1,2,3,4,4]` |

## 4. FSD 結構

沿用 `my-ro-survivors/` 慣例：卡片資料與插拔純規則放在 `src/entities/character/model/inventory.ts`（與裝備和共享倉庫同 slice，零同層依賴）；卡片冊與 `#cp-sock` 插卡覆蓋層放在 `src/pages/character-details/ui/`。

```text
src/entities/character/
├── model/
│   ├── inventory-catalog.data.ts   # 卡片定義、立繪路徑與部位規則
│   └── inventory.ts                # cardSlotsFor / cardCompoundFor / cardGearScoreFor / insertCard / removeCard / transferCards / stripAllCards
└── index.ts

src/pages/character-details/ui/
├── cards-tab.component.ts          # 角色詳情頁卡片冊分頁（8 部位篩選與詳情）
└── socket-overlay.component.ts     # 裝備插卡／拔卡覆蓋層（#cp-sock）
```

- **公開 API**：由 `src/entities/character/index.ts` 匯出 `cardSlotsFor`、`cardCompoundFor`、`cardGearScoreFor`、`insertCard`、`removeCard`、`transferCards`、`stripGearCards`、`stripAllEquippedCards`。

## 5. 資料模型

對應 `localStorage` key：`ro-survivors.account.v1`（`cards` 欄位與 `inventory[i].cards` 陣列）。

```ts
export type CardCompoundSlot =
  | 'weapon'
  | 'headgear'
  | 'armor'
  | 'shield'
  | 'garment'
  | 'shoes'
  | 'accessory';

export type CardTier = 'normal' | 'mini' | 'mvp';

export interface CardDefinition {
  id: number;
  name: string;
  compound: CardCompoundSlot;
  tier: CardTier;
  imageUrl: string;
  description: string[];
  bonuses: Array<{ stat: string; value: number }>;
}

export type CardCollection = Record<number, number>;
```

## 5.1 與 my-ro-survivors 對照

| 項目 | 內容 |
|---|---|
| 現有位置 | 領域規則在 `my-ro-survivors/src/entities/character/model/inventory.ts` 與 `inventory-catalog.data.ts`；卡片冊在 `my-ro-survivors/src/pages/character-details/ui/character-details.component.ts`；插卡／拔卡／轉移 UI 在 `my-ro-survivors/src/pages/town/ui/ore-shop.component.ts` |
| 已完成 | 已實作 `cardSlotsFor`、`cardCompoundFor`、`cardGearScoreFor`、`insertCard`、`removeCard`、`transferCards`、133 張基礎卡（加 665 張多周目變體）定義與卡片冊顯示，並通過領域與交易測試。 |
| 與原作的差異 | 1. 原作插卡與拔卡直接位於角色面板內的 `#cp-sock` 覆蓋層與裝備分頁 `#cp-strip-all`，`my-ro-survivors` 把插拔入口移至主城 `ore-shop.component.ts`。2. `my-ro-survivors` 另含改¹～改⁵高周目卡片變體（`cardIdForLap`），原作 Build `7e733d390` 為 110 張標準卡片。 |
| 後端依賴 | 原有 `server/characters/infrastructure/character-acl.mjs` 與 `character-service.mjs` 於後端驗證插拔並寫入 SQLite；單機版改由前端直接呼叫 `insertCard`/`removeCard`/`transferCards` 並寫入 `LocalCharacterRepository`。 |
| 可參考的部分 | 可移植 `my-ro-survivors/src/entities/character/model/inventory.ts` 的 `cardSlotsFor`、`cardCompoundFor`、`cardGearScoreFor`、`insertCard`、`removeCard`、`transferCards` 純函式與卡片評分結構；移植至新專案時，須對齊 Build `7e733d390` 的 110 張標準卡片清單（不強制帶入高周目變體），補上 `stripAllEquippedCards`，並將插拔覆蓋層建於 `src/pages/character-details/ui/socket-overlay.component.ts` 而非主城商店。 |

## 6. 相依

- **依賴**：`assets`、`ui-kit`、`i18n`、`storage`、`jobs`、`equipment`、`inventory`。
- **被依賴**：`character-panel`、`npc-shop`、`loot`、`wiki`、`battle`。

## 7. 遷移步驟

1. 在新專案的 `src/entities/character/model/inventory-catalog.data.ts` 建立 Build `7e733d390` 的 110 張卡片資料表，並驗證每筆對應 `assets/cards/<id>.png`。
2. 在新專案的 `src/entities/character/model/inventory.ts` 參考並移植 `my-ro-survivors` 的 `cardSlotsFor`、`cardCompoundFor`、`cardGearScoreFor`、`insertCard`、`removeCard`、`transferCards`，補上 `stripGearCards` 與 `stripAllEquippedCards`，撰寫張數守恆單元測試。
3. 在新專案建立 `src/pages/character-details/ui/cards-tab.component.ts`（8 部位篩選、推薦排序、立繪詳情）與 `socket-overlay.component.ts`（孔位選取、插拔與保留捲動位置）。
4. 在 `equip-tab.component.ts` 串接開啟 `socket-overlay` 與一鍵拔除全身卡片確認對話框。
5. 驗證插拔卡片後即時寫入 `ro-survivors.account.v1` 並更新 Gearscore 與衍生屬性。

## 8. 驗收條件

- [ ] 卡片冊可依 8 種部位篩選並顯示各分類擁有張數，空分類按鈕呈停用狀態。
- [ ] 開啟裝備插卡覆蓋層時，只列出與該裝備部位相符且庫存大於 0 的卡片。
- [ ] 鑲嵌卡片使 `account.v1.cards[id]` 減 1 並寫入裝備 `cards[slotIndex]`；拔除或替換時舊卡片無損加回庫存。
- [ ] 換裝轉移與插拔往返後卡片總張數完全守恆，不發生重複或遺失。
- [ ] 110 張卡片立繪皆可從 `assets/cards/<id>.png` 正確載入。

## 9. 未解問題

- 同一件裝備多個插槽是否允許鑲嵌重複 `cardId`（或部分 MVP 卡有唯一性限制），須比對 `main-B5fPZH1M.js` 與 `my-ro-survivors` 的 `insertCard` 規則確認。
- 是否保留 `my-ro-survivors` 的高周目卡片變體（`cardIdForLap`），待使用者就「是否保留周目制」一併拍板。

## 10. 使用者決定與偏離原作

| 日期 | 需求 | 和原作差異 | 實作 commit | 狀態 |
| --- | --- | --- | --- | --- |
| 2026-12-07 | 加入依種族、屬性與體型生效的卡片。沿用已有的卡圖。 | 新增六張擴充卡片及攻防效果。 | [66f3002](https://github.com/sugky7302/ro-survivors/commit/66f30025ed8277f0528bf4cd1e8b1fa185e46f6e)、[02ac813](https://github.com/sugky7302/ro-survivors/commit/02ac813bfc3a9ffce4a19125228542f01cf08831)、[4c7cae9](https://github.com/sugky7302/ro-survivors/commit/4c7cae997d3070bbb8584a32dd6d5be79efd6dcd) | 已完成（E2） |
| 2026-12-07 | 讓擴充怪物與擴充卡片可施加對應的異常狀態。 | 加入睡眠、詛咒、沉默、中毒、出血及石化規則和卡片效果。 | [e68e1c4](https://github.com/sugky7302/ro-survivors/commit/e68e1c450862c5dab3a6dc9a9fdd1be533ba12db)、[2fd14e9](https://github.com/sugky7302/ro-survivors/commit/2fd14e9a057294799d1b9d79da830e91fc2fa69f)、[bac642e](https://github.com/sugky7302/ro-survivors/commit/bac642e4144a303742318737e2d07a26f6310a86)、[45ad7c1](https://github.com/sugky7302/ro-survivors/commit/45ad7c18ba9535ca35665dc22a64624a1021a962) | 已完成（E3） |
| 2026-12-08 | 角色、倉庫與插卡介面只列已獲得的卡片。百科完整列出。移除「擴充」標記。 | 保留原作百科的圖鑑用途。持有介面只列持有卡片。 | [2c63229](https://github.com/sugky7302/ro-survivors/commit/2c632290734b6c93ce8a19166679ca012aae77aa) | 已完成 |
| 2026-12-09 | 原生及擴充卡片資料改用 JSON。 | 新版保留卡片名稱查找、效果及掉落識別碼。 | 待提交 | 已交件（D6、第 256 批） |
| 2026-12-10 | 背包與卡片頁的插卡操作應立即更新卡槽與庫存。卡片和已插卡的卡槽要支援滑鼠及鍵盤提示。 | 原作以角色視窗內的覆蓋層插卡。新版原地展開詳情，顯示不相符的部位，並依畫面可用卡槽補足舊存檔未寫入的空槽。 | 待提交 | 已實作（第 362 批） |
| 2026-12-10 | 從裝備欄直接操作舊制與新制卡片孔。 | 新版在裝備詳情開啟插卡。新制卡片使用同一個鑲嵌面板，沿用空孔、相容性及拆卸費規則。 | 待提交 | 已實作（第 383 批） |
