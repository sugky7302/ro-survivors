# T41　武器識別碼轉換與驗收

2026-12-13　`battle-fsd-split/T41`　[任務清單](TASK.md#t41-韓文識別碼轉換與驗收) · [完整對照表](PLAN.md#42-t41-韓文識別碼英文化)

[WeaponType](../../ro-survivors-ng/src/game/items/item-identifiers.ts) 以 `as const` 定義 20 種英文識別碼，並從常數推導同名型別。裝備表使用 19 種，體型修正另支援 `two_hand_staff`。掃描七份資料與遊戲原始碼後，未發現其他韓文類別識別碼。

## 資料轉換

以 `4fbc1e80` 為基準。將七份原檔的韓文鍵和值套用對照表後，逐一比對完整檔案。全部相符。保留物品 ID、排列順序、權重與語系鍵。

| 資料表 | 轉換處數 | 驗證欄位 |
| --- | ---: | --- |
| 外觀 | 81 | `wtype` |
| 裝備 | 141 | `wtype` |
| 稀有度 | 16 | 雙手與穿透清單 |
| 精煉 | 21 | 19 個權重鍵與兩個魔法武器類型 |
| 技能 | 3 | `weapons` |
| 天賦 | 64 | `weapons`、`gearStatWeapons` |
| 天賦效果 | 3 | `gearStat.weapons` |
| 合計 | 329 | 七份 JSON |

七份 Zod Schema 限制武器類型。精煉權重表允許省略尚無權重的類型，拒絕未知鍵。共重建九份 JSON Schema，包含共用欄位的二轉技能與二轉天賦。十組錯誤資料都遭拒絕。已移除七份資料的語系例外。檢查工具也會辨識 JSON 韓文鍵及遊戲規則內的韓文識別碼、字串與跳脫字元。

97 組靜態資料指紋中，96 組維持原值。只有 `d6.refine` 因 19 個權重鍵改名而改變。指紋包含數值所在的路徑，68 個數值均相同。

| `d6.refine` | SHA-256 |
| --- | --- |
| 轉換前 | `a968c97e63539675bfcfe91ac4c3c282b230abc1f309b60fcf2c4834390f4352` |
| 轉換後 | `28adcd4399a0f2b21c2cd946e49c8cac45acc749d428b8bfdd28bd873b266ef7` |

## 行為與相容性

- 對 143 件武器逐一套用六種品質、三個階級、四個種子（1、17、40702、1048576）與兩版詞綴規則。固定精煉等級為 5。比對雙手判定、技能詞綴目標、基礎與精煉數值、詞綴抽取結果及下一筆亂數。兩版各 20,592 組樣本，抽取時各消耗 51,480 筆亂數。結果的 SHA-256 均為 `48973f0bc57d37e78c907df8795f886185892e5b28b8680bd095cc9410600741`。
- 逐項核對 20 種武器及空手的普攻、三種體型倍率、魔法精煉、穿透與塔樓技能條件。物品 1801、1806 保留缺少類型時的徒手普攻。三種槍械沿用各自的識別碼，共用體型分類 `gun` 和普攻技能 `atk_gun`。
- [原作存檔匯入測試](../../ro-survivors-ng/src/features/save-transfer/model/real-save-transfer.integration.spec.ts) 核對裝備 UID 與物品 1104。[單局快照](../../ro-survivors-ng/src/game/runtime/battle-snapshot-write.ts) 的 `weapons` 記錄技能，掉落物記錄物品 ID。[塔樓重播](../../ro-survivors-ng/src/game/modes/endless-tower/recording.ts) 使用 `equippedItemIds`。上述格式均未保存武器類型。沿用既有版本，匯入、續玩及重播倒轉測試通過。
- [素材載入器](../../ro-survivors-ng/src/web/adapters/assets/manifest-loader.ts) 在讀取時轉換三種雙持組合，男女共六個舊鍵。新舊鍵並存時保留英文鍵。素材檔名與路徑不變。已驗證主副手順序、同類素材備援、長矛動作、圖鑑和天賦名稱。Renderer 僅從 `@game/presentation` 匯入型別。

## 公開入口與建置

依計畫由 `@game/items` 匯出常數和型別。額外從 `@game/characters` 轉匯同一份常數給首頁紙娃娃。直接載入物品入口會讓首頁一併載入卡片、寶石及道具表，使初始檔案增至 1.01 MB。改用角色入口後，建置清單確認這些資料維持延遲載入。新增依賴檢查，禁止首頁紙娃娃預載物品入口。未新增別名、套件或深層匯入。

## 驗證結果

- `pnpm run check:data` 通過 63 份資料及 JSON Schema，97 組靜態資料指紋相符。
- `node scripts/battle-arena-baseline.mjs` 的七組事件和快照均相符，包含續玩及 30、60 Hz。
- `node --test scripts/check-data-localization.test.mjs` 另通過四項測試。
- `pnpm run check` 通過 4,171 項核心測試、48 項工具測試與 1,440 項 Angular 測試，共 5,659 項。正式建置初始檔案為 927.85 kB，較前一批增加 0.65 kB。預估傳輸量為 210.01 kB。
- Angular 測試環境仍提示未實作 Canvas `getContext()`。本批驗證素材選取和路徑，未執行瀏覽器像素比對。

## 修改檔案

下表以 `ro-survivors-ng/` 為根目錄。另更新本目錄的 [PLAN.md](PLAN.md)、[TASK.md](TASK.md)、[TOOLS.md](TOOLS.md) 並新增本紀錄。

| 目錄 | 檔案 |
| --- | --- |
| `docs/` | `data-baseline.json` |
| `scripts/` | `check-data-localization.mjs`、`check-static-data.test.mjs`、`data-localization-exceptions.json` |
| `src/entities/item/` | `index.ts` |
| `src/features/talent-tree/ui/` | `talent-tree-board.component.ts` |
| `src/game/characters/` | `index.ts`、`player-state.ts` |
| `src/game/characters/stats/` | `compute-battle-stats.ts` |
| `src/game/combat/` | `battle-constants.ts` |
| `src/game/cosmetics/` | `cosmetic-catalog.schema.ts`、`cosmetics.types.ts` |
| `src/game/cosmetics/data/` | `cosmetic-catalog.data.json`、`cosmetic-catalog.schema.json` |
| `src/game/equipment/` | `affix-slots.rules.spec.ts`、`affix-slots.rules.ts`、`equipment.rules.ts`、`equipment.schema.ts`、`gear-quality-upgrade.rules.ts`、`item.rules.spec.ts`、`refine.catalog.ts`、`refine.rules.ts`、`refine.schema.ts`、`skill-level-affix.rules.ts`、`weapon-type.spec.ts` |
| `src/game/equipment/data/` | `equipment.data.json`、`equipment.schema.json`、`refine.data.json`、`refine.schema.json` |
| `src/game/items/data/` | `rarity.data.json`、`rarity.schema.json` |
| `src/game/items/` | `index.ts`、`item-identifiers.ts`、`rarity.catalog.ts`、`rarity.schema.ts` |
| `src/game/modes/endless-tower/` | `tower-skill.rules.ts` |
| `src/game/monsters/` | `combat-tables.spec.ts`、`combat-tables.ts` |
| `src/game/presentation/` | `index.ts` |
| `src/game/progression/` | `level-up-options.ts`、`picker-job-lineage.spec.ts` |
| `src/game/skills/data/` | `second-job-skills.schema.json`、`skill-specs.data.json`、`skill-specs.schema.json` |
| `src/game/skills/` | `skill-specs.schema.ts` |
| `src/game/talents/data/` | `second-job-talents.schema.json`、`talent-effects.data.json`、`talent-effects.schema.json`、`talents.data.json`、`talents.schema.json` |
| `src/game/talents/` | `talent-effects.schema.ts`、`talents.schema.ts` |
| `src/renderer/resources/` | `paperdoll.types.ts` |
| `src/shared/lib/assets/` | `paperdoll-composer.spec.ts` |
| `src/web/adapters/assets/` | `manifest-loader.spec.ts`、`manifest-loader.ts`、`paperdoll-composer.ts` |
| `src/web/adapters/manage-cosmetics/` | `appearance.spec.ts`、`paperdoll-appearance.ts` |
| `src/widgets/character-panel/model/` | `character-panel.rules.spec.ts` |
| `src/widgets/character-panel/ui/` | `talents-tab.component.ts` |
| `src/widgets/towerkeeper/ui/` | `towerkeeper.component.ts` |
| `src/widgets/wiki/model/` | `wiki-equipment-labels.ts`、`wiki.catalog.spec.ts` |

## 後續整合

識別碼轉換的五項驗收已完成。其餘非戰鬥規則與 Web 公開入口見 [T41 整合紀錄](T41.md)。後續移動的測試與規則見[逐檔對照](T41-FILES.md)。

DONE
