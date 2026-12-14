# 角色配裝與育成方案（`loadout-presets`）

> 目前版本請見 [T55 配裝及背包](../battle-fsd-split/T55.md)。下列原作對照與初版路徑供追溯，現行版沿用 v1 並保留原三格。

## 1. 目標

讓每個角色可儲存最多 5 套完整育成方案（涵蓋六維素質、天賦、二轉專精、穿戴裝備與對應卡片、外觀、服裝染料與出戰寵物），並能一鍵切換套用，省去反覆重配素質、天賦與插拔卡片的操作。

## 2. 範圍

- **包含**：
  - 每名角色 5 個方案欄位的建立、覆寫儲存、一鍵載入、自訂命名與清空。
  - 方案快照涵蓋：職業檢核、6 項素質、天賦配點、二轉專精、10 格裝備與每件裝備之卡片配置、穿戴外觀、服裝染料與寵物。
  - 載入時的差異容錯處理：自動從未穿戴裝備搬移所需卡片或由卡片冊補插；若裝備、卡片、染料或寵物已不存在，略過該項並列出缺件警示訊息。
  - 單機本地化儲存：儲存在本機 `localStorage`（`ro-survivors.presets.v1`），移除原作線上 API 依賴。
- **不包含**：
  - 原作線上伺服器 API（`GET presets?char=`、`POST presets/save`、`POST presets/rename`、`POST presets/forget`）與需連線提示。
  - 跨角色共用方案。

## 3. 原作行為

| 行為 | 證據 |
|---|---|
| 每名角色擁有 `3` 個預設方案槽位（`I$ = 3`），顯示方案名稱（預設「Preset 1~3」）、儲存日期、裝備縮圖列（已不存在的裝備加上 `gone` 樣式）、寵物圖示、六維數值摘要與已投天賦總點數。 | `build/main-B5fPZH1M.js`：`const I$=3`、`k9(a,e)`、`ps-gear`、`class="gone"`、`ps-pet` |
| 儲存快照函式 `v9(char)` 產出版本 `v: 1` 的精簡物件：`{ v: 1, j: job, s: [6 維數值], t: talents, e: { [slot]: [uid, itemId] }, d: cloth, p: pet, sp?: spec, c?: { [gearUid]: cards[] }, w?: wornCosmetics }`。 | `build/main-B5fPZH1M.js`：`function v9(a)` |
| 載入方案時（`w9`）依序還原素質、天賦、裝備與卡片：先拔除目標裝備上與方案不符的卡片，再嘗試從卡片冊鑲嵌方案卡片；若卡片冊不足則從其他非本次裝備拔取卡片補上，仍缺少則推入警告訊息「Te falta {card}」。 | `build/main-B5fPZH1M.js`：`Xu(a,m,y)`、`vb(a,m,y,p)`、`Te falta {card}.` |
| 載入時檢查染料是否合法、寵物是否擁有，並套用外觀穿戴 `cq(a.id, e.w ?? {})`；缺失項目保留現況並於 `#ps-note` 顯示提醒清單。 | `build/main-B5fPZH1M.js`：`Ese tinte ya no lo puede llevar`、`Ya no tienes a {pet}.`、`cq(a.id,e.w??{})` |
| 覆寫已有內容的方案前跳出確認視窗；單筆 JSON 大小上限為 `4096` bytes；提供載入、儲存、改名（`ps-pen`）與清空按鈕。 | `build/main-B5fPZH1M.js`：`JSON.stringify(t).length>4096`、`data-load`/`data-save`/`data-clear`/`data-name` |
| 原作將方案存取綁定於後端 `presets/*` API；單機版改由本機儲存層提供相同功能。 | `build/main-B5fPZH1M.js`：`et("GET",\`presets?char=...\`)`、`presets/save` |

## 4. FSD 結構

沿用 `my-ro-survivors/` 頁面優先慣例：方案快照與套用純規則放在 `src/entities/character/model/presets.ts`（直接與角色、裝備、卡片、素質、天賦同 slice 協作，不產生跨 entity 違規）；對話框介面只由主城 NPC 開啟，留在 `src/pages/town/ui/`。

```text
src/entities/character/
├── model/
│   └── presets.ts                     # captureCharacterPreset(v9)、applyCharacterPreset(w9) 與型別
├── api/
│   └── local-preset-repository.ts     # ro-survivors.presets.v1 本機讀寫與刪角清理
└── index.ts

src/pages/town/ui/
├── presets-dialog.component.ts        # #presets 視窗與 3 槽位操作（頁面私有）
├── presets-dialog.component.html
└── presets-dialog.css
```

- **公開 API**：由 `src/entities/character/index.ts` 匯出 `MAX_PRESET_SLOTS`、`LoadoutPresetData`、`LoadoutPresetSlot`、`ApplyPresetResult`、`captureCharacterPreset`、`applyCharacterPreset`、`LocalPresetRepository`。

## 5. 資料模型

原作存於後端；單機版新增本機鍵 `ro-survivors.presets.v1`（按 `charId` 映射 5 格陣列），維持與原作 `v9` 相同的 `v: 1` 快照欄位，且不破壞 `ro-survivors-save` v1 既有白名單鍵。

```ts
export interface LoadoutPresetData {
  v: 1;
  j: string;
  s: [number, number, number, number, number, number];
  t: Record<string, number>;
  sp?: number;
  e: Partial<Record<EquipSlot, [string, number]>>;
  c?: Record<string, Array<number | null>>;
  d: number;
  p: string;
  w?: Record<string, number>;
}

export interface LoadoutPresetSlot {
  slot: 0 | 1 | 2;
  name: string | null;
  at: number;
  data: LoadoutPresetData;
}

export type PresetsByCharacter = Record<string, Array<LoadoutPresetSlot | null>>;

export interface ApplyPresetResult {
  warnings: string[];
}
```

## 5.1 與 my-ro-survivors 對照

| 項目 | 內容 |
|---|---|
| 現有位置 | 無（`my-ro-survivors` 未實作角色育成方案 `#presets`；專案內搜尋到的 `preset` 僅為遠征難度或隊伍介面字串）。 |
| 已完成 | 無。 |
| 與原作的差異 | 尚未實作 3 槽位快照、一鍵切換與跨裝備自動借卡搬移邏輯。 |
| 後端依賴 | 原作依賴後端 `presets/*` API；單機版以 `LocalPresetRepository` 寫入 `localStorage['ro-survivors.presets.v1']` 取代，並於刪除角色時同步清除。 |
| 可參考的部分 | 無既有方案實作可移植；可參考 `my-ro-survivors` 的頁面優先分層與 `entities/character` 本機 repository 模式，直接在新專案將純規則建於 `src/entities/character/model/presets.ts`，對話框建於 `src/pages/town/ui/presets-dialog.component.ts`。 |

## 6. 相依

- **依賴**：`storage`、`ui-kit`、`i18n`、`assets`、`jobs`、`equipment`、`inventory`、`cards`、`stats`、`talents`、`pets`、`cosmetics`。
- **被依賴**：`plaza`、`character-select`（刪除角色時連動清除方案）。

## 7. 遷移步驟

1. 在新專案建立 `src/entities/character/model/presets.ts`，實作 `captureCharacterPreset`（含 4096 bytes 上限檢查）與 `applyCharacterPreset`（含跨裝備智慧搬移卡片、缺件容錯與警告收集）。
2. 在新專案建立 `src/entities/character/api/local-preset-repository.ts`，實作 `ro-survivors.presets.v1` 讀寫與 `deleteByCharacterId`。
3. 撰寫單元測試覆蓋：完整還原、裝備已售出、卡片挪用至他裝、染料或寵物缺失等情境。
4. 在新專案建立 `src/pages/town/ui/presets-dialog.component.ts`（3 槽位操作介面），於 `TownComponent` 掛載入口。
5. 在新專案 `character-select` 刪除角色流程中串接 `deleteByCharacterId` 避免殘留孤兒資料。

## 8. 驗收條件

- [x] 每名角色可於單機模式完整操作 5 個方案槽位的儲存、覆寫確認、載入、重新命名與清空。
- [ ] 載入方案後，六維素質、天賦、裝備、插卡、外觀、染料與寵物全部正確切換。
- [ ] 當方案中某卡片已鑲嵌在另一件未穿戴裝備上時，載入方案自動將其搬移至目標裝備。
- [ ] 當方案中某裝備已爆裝或售出時，縮圖標示遺失，載入略過該欄位並於底部顯示明確提醒。
- [ ] 刪除角色時同步清除該角色的本機方案紀錄。

## 9. 未解問題

- 當方案記錄的二轉專精（`sp`）與角色目前 `spec` 不同時，原作 `w9` 是拒絕載入、自動扣除 200 Kafra 重置專精，還是僅略過二轉天賦，須展開 `main-B5fPZH1M.js` 中 `function w9` 完整實作確認。
- 是否將 `ro-survivors.presets.v1` 納入單機版 `save-transfer` 匯出鍵（需避免破壞原作 `save-transfer.js` 嚴格白名單），待使用者決定。
