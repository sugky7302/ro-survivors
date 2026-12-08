# 角色選擇與欄位管理（`character-select`）

## 1. 目標

讓玩家查看、整理和選用最多 15 名本機角色。顯示角色摘要、收藏進度和儲存工具入口。

## 2. 範圍

- **包含**　角色欄位、選取、移動、排序、重新命名、刪除確認、開始遊玩、個人資料列和頭像。
- **不包含**　線上個人資料與註冊。角色建立、匯入匯出及廣場各由其功能處理。

## 3. 原作行為

| 行為 | 證據 |
|---|---|
| 顯示 15 個欄位。已用欄位顯示名稱、職業、Base Lv、Job Lv 和裝備分數。空欄位提供建立入口。 | `build/main-B5fPZH1M.js:136,1140–1156` 的 `bg=15`、`jA()`、`slot-gs`、`btn-create`。 |
| 移動可把角色放入空欄位，也可和目標欄位角色交換。 | `build/main-B5fPZH1M.js:164,1156` 的 `JI()`、`n.slot=s.slot`、`Mover aquí`。 |
| 排序依一轉職業索引、二轉職業索引、Base Lv 降序及建立時間升序，然後重編欄位。 | `build/main-B5fPZH1M.js:164` 的 `QI()`、`Wt.findIndex`、`za.findIndex`、`s.level-t.level`。 |
| 更名檢查格式、過濾字詞與本機重名。刪除前要求確認，並移除該角色及其專屬裝備。 | `build/main-B5fPZH1M.js:164,1143–1156` 的 `Mb()`、`ZI()`、`inventory.filter(t=>t.owner!==a)`、`Borrar personaje`。 |
| 個人資料列顯示角色數、成就完成數與 Kafra 點數。頭像可選 `poring`、`drops`、`poporing`，預設為 `poring`。 | `build/main-B5fPZH1M.js:1655` 的 `Im`、`lV()`、`uV()`、`pb-ach-text`。 |
| 匯入成功時清除移動狀態並選取欄位最前面的角色。若清單為空，選取欄位 0。 | `build/main-B5fPZH1M.js:1144–1157` 的 `refreshImportedSave()`、`ro-local-save-imported`。 |

## 4. FSD 結構

```text
src/pages/character-select/
├── ui/characters.component.ts
├── ui/slot-grid.component.ts
├── ui/profile-bar.component.ts
├── model/selection-state.ts
├── model/portrait-preference.ts
└── index.ts
```

- **職責**　頁面管理選取、移動及其專用的個人資料列。角色領域擁有槽位和名稱規則。頁面組合內部的建立與存檔工具。
- **公開 API**　`CharactersComponent`。資料列、建立和存檔視窗留在頁面內。外部使用頁面輸出。

## 5. 資料模型

```ts
interface CharacterSlot { slot: number; characterId?: string }
interface CharacterSelection { selectedSlot: number; movingCharacterId?: string }
interface ProfilePreference { portrait: 'poring' | 'drops' | 'poporing' }
```

- **localStorage**　角色資料使用 `ro-survivors.characters.v1`，每筆角色有 `slot`，範圍 0–14。頭像使用 `ro-survivors.profile.v1`。
- **v1 存檔**　角色在 `data['ro-survivors.characters.v1']`。頭像及暫態選取狀態不匯出。

## 5.1 與 my-ro-survivors 對照

| 項目 | 內容 |
|---|---|
| 現有位置 | `my-ro-survivors/src/pages/character-select/ui/characters.component.ts` 和 `my-ro-survivors/src/app/app.component.ts`。 |
| 已完成 | 有 15 欄位、角色資訊、刪除確認和上次角色選擇。 `my-ro-survivors/tests/character-domain.test.mjs` 驗證上限及本機儲存。 `my-ro-survivors/docs/evidence/characters-mobile-360.jpg` 記錄手機版面。 |
| 與原作的差異 | 參考版以陣列索引呈現角色。未見原作的獨立 `slot`、移動交換、排序、改名及三種頭像偏好流程。 |
| 後端依賴 | `app.component.ts` 有遠端角色清單、建立和刪除。單機版固定使用本機儲存庫和共享錢包。 |
| 可參考的部分 | 可移植角色欄位呈現和驗證案例。新專案加入稀疏欄位、移動與排序。頭像和存檔工具留在頁面。 |

## 6. 相依

- **依賴**　`storage`、`character-create`、`save-transfer`、`settings`、`jobs`、`equipment`、`achievements`、`inventory`、`assets`、`i18n`、`ui-kit`。
- **被依賴**　標題啟動後及廣場切換角色時透過路由進入。頁面之間交由 `app` 接線。

## 7. 遷移步驟

1. 在新專案建立角色選擇頁和本機資料接口。用空清單、稀疏欄位及滿欄位測試 15 個欄位。
2. 加入選取、移動、交換和排序。測試連續操作仍保留角色 ID。
3. 加入更名和刪除確認。用具有專屬裝備與共享庫存的角色驗證清理範圍。
4. 接入個人資料列、角色建立、存檔和設定。匯入替代角色清單後驗證刷新。

## 8. 驗收條件

- [ ] 新專案的 `scripts/check-boundaries.mjs` 檢查通過，外部引用使用公開 `index.ts`。
- [ ] 稀疏資料仍顯示全部 15 個欄位。
- [ ] 移到已用欄位會交換兩名角色，裝備仍歸原角色。
- [ ] 依既定排序重編欄位，所選角色仍可追蹤。
- [ ] 取消刪除時不寫入。確認後保留其他角色與共享資料。
- [ ] 匯入後刷新欄位及摘要，頭像重新載入後仍保留。

## 9. 未解問題

- 刪除角色時是否應額外清除已瀏覽關卡鍵，尚未確認原作本機行為。
- 舊版名稱過濾詞庫是否完整移植，待確認。

## 10. 使用者決定與偏離原作

| 日期 | 需求 | 和原作差異 | 實作 commit | 狀態 |
| --- | --- | --- | --- | --- |
| 2026-12-06 | 讓玩家手動匯入與匯出本機存檔，工具放在角色欄位上方。 | 單機版採原作相容的 JSON 封套，匯入前驗證並備份。 | [22964d4](https://github.com/sugky7302/ro-survivors/commit/22964d452f2865ed9668766c6e5777515403b588)、[7ae2f7f](https://github.com/sugky7302/ro-survivors/commit/7ae2f7f363dac42c4afa84c81d866417d3761a9b)、[f399f68](https://github.com/sugky7302/ro-survivors/commit/f399f688781f6c5d012cdb956b3a824f7d2382a2) | 已完成 |
