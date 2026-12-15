> **已淘汰**：新系統移除珠寶商與寶石（見 [new-system 計畫](../new-system~20261214/PLAN.md)）。本文只保留歷史決策紀錄，供 USER-REQUESTS 連結。

# 珠寶匠與寶石系統（`jeweler`）

## 1. 目標

提供 Tier 3 以上高階裝備的終局養成系統，包含寶石（Jewels）鑲嵌與移除、多餘寶石拆解為寶石粉塵（Gem Dust），以及消耗粉塵與卡普拉點數打造指定顏色與詞綴的寶石。單機版將原作僅限伺服端執行的拆解與打造分頁完整本地化。

## 2. 範圍

- **包含**：
  - 5 色寶石系統：`g`（綠／六維素質，全裝備通用）、`r`（紅／職業技能傷害，武器與盾牌）、`y`（黃／飾品專用機能詞綴）、`o`（橘／頭飾專用暴擊、冷卻、範圍、爆傷）、`b`（藍／鎧甲、披肩、鞋子專用 HP、回復、減傷）。
  - 裝備寶石孔位規則（`ub(tier, quality)`）：Tier 3 非 Relic 裝備 `1` 孔，Tier 3 Relic 裝備 `2` 孔，Tier 1~2 為 `0` 孔。
  - 珠寶商對話框（`#jeweler`）提供兩個分頁：
    1. **拆解（`break`）**：勾選或批量拆解多餘寶石換取寶石粉塵（依品質回饋 20~160 粉塵），若包含史詩或傳說寶石則彈出警告。
    2. **打造（`craft`）**：選擇顏色與目標屬性／技能，消耗 `100` 粉塵 + `1,000` 卡普拉點數依機率表打造 5 種品質寶石，附鍛造動畫與揭曉音效。
- **不包含**：
  - 原作線上 API（`_B`、`IB`、`PB`）與「裝備鑲嵌寶石後永久無法交易」的交易綁定限制（單機版移除交易限制）。
  - 戰鬥中 Tier 3 Boss 掉落綠寶石的掉落計算（歸屬 `loot`）。

角色視窗的裝備欄負責插卡、鑲嵌與拆卸。下文保留原作行為與舊版遷移紀錄。

## 3. 原作行為

| 行為 | 證據 |
|---|---|
| 寶石分為 5 色 `bd = ["g", "r", "y", "o", "b"]`，適用部位對照表 `h_`：`g` 不限部位（`null`）、`r` 限 `weapon`/`shield`、`y` 限 `acc`、`o` 限 `head_top`/`head_mid`/`head_low`、`b` 限 `armor`/`garment`/`shoes`。 | `build/main-B5fPZH1M.js`：`bd=["g","r","y","o","b"]`、`h_={g:null,r:["weapon","shield"],y:["acc"],o:["head_top","head_mid","head_low"],b:["armor","garment","shoes"]}` |
| 寶石孔數公式 `ub(tier, quality)`：`tier < 3`（`L5 = 3`）為 `0` 孔；`tier >= 3` 且品質 `< 5`（`g_ = 5`）為 `1` 孔；`tier >= 3` 且品質 `>= 5`（Relic）為 `2` 孔。 | `build/main-B5fPZH1M.js`：`L5=3`、`g_=5`、`function ub(a,e){return(a??1)<L5?0:(e??0)>=g_?2:1}` |
| 綠寶石提供六維素質（依品質 0~4 為 `+1..+5`）；橘寶石提供 `crit`/`cd`/`area`/`critDmg`；藍寶石提供 `hp`/`regen`/`dr`；紅寶石為各職業技能增傷（`Gr[job][skill]`）；黃寶石為複合鍵 `y.<skill>.<util>`。 | `build/main-B5fPZH1M.js`：`fw={g:[...],o:[...],b:[...]}`、`hy`、`T=()=>i==="y"?\`y.${r}.${l}\`:\`${i}.${r}\`` |
| 拆解寶石（`break`）依品質 0~4 回饋寶石粉塵 `Ul = [20, 40, 70, 100, 160]`；勾選包含史詩或傳說寶石時提示警告。 | `build/main-B5fPZH1M.js`：`Ul=[20,40,70,100,160]`、`Hay gemas épicas o legendarias entre las marcadas.` |
| 打造寶石（`craft`）每次消耗 `100` 寶石粉塵（`Tr = 100`）與 `1,000` 卡普拉點數（`Ar = 1000`），產出品質 0~4 的機率分布為 `A5 = [35, 30, 20, 11.5, 3.5]`%；史詩以上播放 `ef_angelus`，其餘播放 `bs_refinesuccess`。 | `build/main-B5fPZH1M.js`：`Tr=100,Ar=1e3,A5=[35,30,20,11.5,3.5]`、`V>=3?"ef_angelus":"bs_refinesuccess"` |
| 鑲嵌或移除寶石（`set`）在本機以 `saveLocalJewelSocket` 執行：覆蓋或移除既有寶石時，原有寶石直接破碎且不給予粉塵；裝備必須已鑑定（`!item.unid`）、非初始綁定（`!item.owner`）且當前職業可用。 | `build/main-B5fPZH1M.js`：`saveLocalJewelSocket`、`La gema que tiene ahora ({what}) se romperá y no te dará nada.` |
| 原作打包版在單機模式隱藏 `break` 與 `craft` 分頁（`local && tab !== "set"`）；單機開源版解除此限制並於本機實作全部 3 分頁。 | `build/main-B5fPZH1M.js`：`G.classList.toggle("hidden",local&&G.dataset.tab!=="set")`、`#jw-wallet` |

## 4. FSD 結構

沿用 `my-ro-survivors/` 頁面優先與實體合併慣例：寶石目錄與純規則放於 `src/entities/character/model/`（與裝備、庫存與戰鬥屬性同 slice，供 `combat-stats`、`wiki` 與主城共同使用且無跨 entity 匯入）；珠寶匠 NPC 對話框只在主城開啟，留在 `src/pages/town/ui/`。

```text
src/entities/character/
├── model/
│   ├── jewel-catalog.data.ts          # 5 色寶石屬性表、數值曲線與技能對照（Gr / fw / hy）
│   └── jewels.ts                      # parseJewelKey / ub / tx / socketJewel / breakJewels / craftJewel
└── index.ts

src/pages/town/ui/
├── jeweler-dialog.component.ts        # #jeweler 主視窗、錢包列與 3 分頁（頁面私有）
├── jeweler-dialog.component.html
└── jeweler-dialog.css
```

- **公開 API**：由 `src/entities/character/index.ts` 匯出 `JewelColor`、`JewelQuality`、`JewelParsed`、`JEWEL_CRAFT_COST`、`JEWEL_CRAFT_ODDS`、`JEWEL_BREAK_DUST`、`parseJewelKey`、`getJewelSocketCount`、`isJewelCompatibleWithSlot`、`socketJewel`、`removeJewel`、`breakJewels`、`craftJewel`。

## 5. 資料模型

對應 `localStorage` key：`ro-survivors.account.v1`（`jewels`、`dust`、`kafra` 與 `inventory[i].jewels`）。相容 `save-transfer.js` 的 `validAccount` 與 `validGear`。

```ts
export type JewelColor = 'g' | 'r' | 'y' | 'o' | 'b';
export type JewelQuality = 0 | 1 | 2 | 3 | 4;

export interface JewelParsed {
  key: string;          // 例如 "g.str.2"、"r.bash.4"、"y.firebolt.area.3"
  color: JewelColor;
  what: string;
  util?: string;
  quality: JewelQuality;
}

export interface JewelCraftResult {
  key: string;
  parsed: JewelParsed;
  dustSpent: number;
  kafraSpent: number;
}
```

## 5.1 與 my-ro-survivors 對照

| 項目 | 內容 |
|---|---|
| 現有位置 | 無（`my-ro-survivors` 並未實作珠寶匠 NPC、5 色寶石、粉塵或 Tier 3 寶石孔系統；僅在 `inventory-catalog.data.ts` 出現一般 RO 寶石類物品名稱）。 |
| 已完成 | 無。 |
| 與原作的差異 | 完整缺失（屬 Build `7e733d390` 新增的終局養成系統，連帶 Wiki 的 `jewels` 第 21 章節也未實作）。 |
| 後端依賴 | 原作 `break` 與 `craft` 依賴後端 API；單機版改於 `entities/character/model/jewels.ts` 以純函式實作全部 3 項操作並寫入 `LocalCharacterRepository`（`ro-survivors.account.v1`）。 |
| 可參考的部分 | 無既有珠寶匠實作可移植；可參考 `my-ro-survivors` 的 `entities/character` 純規則設計與主城對話框樣式慣例，在新專案從零建立 `src/entities/character/model/jewels.ts` 與 `src/pages/town/ui/jeweler-dialog.component.ts`。 |

## 6. 相依

- **依賴**：`assets`、`audio`、`ui-kit`、`i18n`、`storage`、`jobs`、`skills`、`equipment`、`inventory`。
- **被依賴**：`plaza`、`stats`、`loot`、`wiki`。

## 7. 遷移步驟

1. 在新專案建立 `src/entities/character/model/jewel-catalog.data.ts`，從 `build/main-B5fPZH1M.js` 抽離 5 色寶石表（`hy`、紅寶石技能表 `Gr`、黃寶石機能表）。
2. 在新專案建立 `src/entities/character/model/jewels.ts`，實作 `parseJewelKey`、`getJewelSocketCount`、`isJewelCompatibleWithSlot`、`socketJewel`、`removeJewel`、`breakJewels` 與 `craftJewel(baseKey, rng?)` 並撰寫單元測試。
3. 在新專案的 `combat-stats.ts` 與 `inventory.ts` 匯入已鑲嵌寶石屬性與 Gearscore 加成。
4. 在新專案建立 `src/pages/town/ui/jeweler-dialog.component.ts`（3 分頁、錢包列、鍛造動畫 `jw-forge`/`jw-reveal` 與音效），於 `TownComponent` 綁定珠寶匠 NPC（`npc_jeweler`）。
5. 驗證單機模式下 3 分頁皆正常運作，且存檔通過 `save-transfer` 匯出與匯入。

## 8. 驗收條件

- [ ] Tier 1~2 裝備顯示 0 孔且無法鑲嵌；Tier 3 一般至傳說裝備擁有 1 孔；Tier 3 Relic 裝備擁有 2 孔。
- [ ] 5 種顏色寶石嚴格遵循部位相容規則（綠寶石不限部位，紅／黃／橘／藍限對應部位）。
- [ ] 移除或覆蓋已鑲嵌寶石時跳出銷毀確認，確認後原寶石不返還庫存亦不產出粉塵。
- [ ] 拆解寶石依品質 0~4 正確給予 `20 / 40 / 70 / 100 / 160` 粉塵，標記史詩或傳說寶石時顯示額外警示。
- [ ] 打造寶石正確檢查並扣除 `100` 粉塵與 `1,000` 卡普拉點數，依 `[35, 30, 20, 11.5, 3.5]` 權重產出對應品質寶石並加入 `account.v1.jewels`。

## 9. 未解問題

- 同一件雙孔 Relic 裝備是否禁止鑲嵌兩顆相同類型（或相同 `what`）的寶石，須再檢查 `saveLocalJewelSocket` 完整函式確認。
- 黃寶石（`y.<r>.<l>`）全部合法 `util` 選項與數值曲線須從 `main-B5fPZH1M.js` 的 `na()` 解析函式完整匯出。

## 10. 使用者決定與偏離原作

| 日期 | 需求 | 和原作差異 | 實作 commit | 狀態 |
| --- | --- | --- | --- | --- |
| 2026-12-08 | 依孔位與順序鑲入符文組成符文之語。用品質限制卡片、寶石及符文。 | 原作沒有符文之語。新版新增符文、配方與技能標籤加成，並限制技能總上限。 | 待實作 | 待辦（方案 C 後續階段） |
| 2026-12-09 | 寶石標籤、品質曲線與技能池改用 JSON。 | 新版保留插槽條件、成長數值及原有文字。 | 待提交 | 已交件（D6、第 256 批） |
| 2026-12-10 | 依使用者的 Figma 設計重排有孔裝備、孔位、倉庫與拆卸。 | 點選已鑲孔位即可標記，底部顯示當前狀態與拆卸總費用。符文之語的可用配方使用可展開區塊。窄視窗改為上方橫向裝備清單。 | 待提交 | 已實作（第 363 批） |
| 2026-12-10 | 鑲嵌材料、拆卸 Zeny 或製造費用不足時以紅色表示。 | 珠寶商使用共用語意色。足夠的費用保留原色。 | 待提交 | 已實作（第 381 批） |
| 2026-12-10 | 把插卡、鑲嵌與拆卸移到裝備欄。 | 原作在珠寶商處理寶石鑲嵌與拆卸。新版由角色視窗處理。珠寶商提供寶石製作與粉碎。 | 待提交 | 已實作（第 383 批） |
