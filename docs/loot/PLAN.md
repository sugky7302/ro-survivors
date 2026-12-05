# 掉落與拾取（`loot`）

## 1. 目標

管理怪物掉落、zeny、寶箱、拾取範圍與稀有掉落揭曉。

## 2. 範圍

- **包含**：擊殺掉落（zeny／消耗品／裝備／卡片／素材）、拾取範圍、波次結束限時撿寶、寶箱（付 zeny 開啟）、稀有掉落揭曉、素材（礦石／寶石）。
- **不包含**：組隊擲骰（`group-loot` 單機移除）、裝備／卡片資料本身（`equipment`、`cards`）。

## 3. 原作行為

| 行為 | 證據 |
|---|---|
| 掉落 zeny、消耗品、裝備、卡片 | `build/soul_linker-JI7_ZzFw.js`：`"Botín obtenido":"Loot obtained"`、`drops`、`pickup` |
| 波次結束限時撿寶 | `build/soul_linker-JI7_ZzFw.js`：`"Tiempo para recoger el botín":"Time left to pick up the loot"`、`"Victoria! You have {n} s to pick up the loot"` |
| 拾取範圍屬性 | `build/soul_linker-JI7_ZzFw.js`：`"+{0}% de radio de recogida.":"+{0}% pickup radius."` |
| 一次拾取全場掉落 | `build/soul_linker-JI7_ZzFw.js`：`"Recoges de golpe todo el botín de alrededor"` |
| 寶箱需付 zeny 開啟 | `build/soul_linker-JI7_ZzFw.js`：`"Necesitas {have}/{cost} zeny para abrir el cofre"`、`"cofre {n} z":"chest {n} z"`、`"Cofre del tesoro":"Treasure chest"` |
| 寶箱折扣 | `build/soul_linker-JI7_ZzFw.js`：`"Los cofres cuestan un {0}% menos"` |
| zeny 為貨幣 | `build/soul_linker-JI7_ZzFw.js`：`"Zeny"`、`zeny`（6） |
| 素材（礦石／寶石） | `build/soul_linker-JI7_ZzFw.js`：`"Mineral de refine"`、`"Tipo de gema"`、`"Vendedor de minerales"` |
| 稀有掉落揭曉動畫 | `index.html` / CSS：`#drop-reveal`、`dr-burst`、`dr-shine`、`dr-spin`（`t28` #15） |
| 掉落預覽（怪物可掉） | `build/soul_linker-JI7_ZzFw.js`：`"Puede soltar":"Can drop"` |

## 4. FSD 結構

沿用 `my-ro-survivors` 慣例：掉落邏輯在 `pages/expedition/model/combat`，掉落曲線在 `entities/expedition`（被頁面、Wiki 與後端共用）。

src/pages/expedition/model/combat/
├── loot-system.ts             # spawnEnemyLoot
└── chest-system.ts            # openCombatChest

src/pages/expedition/model/
└── battle-loot.ts             # 掉落結算

src/entities/expedition/model/
└── loot-curve.ts              # 裝備／卡片／品質掉落曲線（A、B、G、保底）

- **公開 API**：`spawnEnemyLoot(...)`、`openCombatChest(...)`、`lootMultiplier(...)`（經各自 index）。

## 5. 資料模型

```ts
type LootKind = 'zeny' | 'consumable' | 'gear' | 'card' | 'material';

interface DropEntry {
  kind: LootKind;
  id: string;
  count: number;
  x: number; y: number;
  rare: boolean;
}

interface LootConfig {
  pickupRadius: number;
  chestCost: number;
  chestDiscount: number;
}

interface LootState {
  drops: DropEntry[];
  zeny: number;
  materials: Record<string, number>;
  revealQueue: DropEntry[];
}
```

對應 localStorage：`ro-survivors.account.v1`（`inventory`、`materials`、`cards`、`kafra`）、`ro-survivors.run.v1.<charId>`（`runLoot`、`pickups`）。

## 5.1 與 my-ro-survivors 對照

| 項目 | 內容 |
|---|---|
| 現有位置 | `src/pages/expedition/model/combat/loot-system.ts`、`chest-system.ts`、`src/pages/expedition/model/battle-loot.ts`、`src/entities/expedition/model/loot-curve.ts` |
| 已完成 | 掉落曲線（難度倍率 A/B/G、普通卡 0.01%／頭目卡 0.1%、品質保底與保留率）、寶箱、素材、掉落結算 |
| 與原作的差異 | 原作有稀有掉落揭曉全畫面動畫（`#drop-reveal`）與寶箱折扣字串；my-ro-survivors 需確認揭曉動畫與折扣是否已接入 |
| 後端依賴 | `server/characters`（多人掉落擲骰與郵件分配）——單機版只用本機，移除 Need/Greed/Pass |
| 可參考的部分 | 可移植 `loot-system.ts`（`spawnEnemyLoot`）、`chest-system.ts`（`openCombatChest`）、`battle-loot.ts` 與 `entities/expedition/model/loot-curve.ts`（難度倍率 A/B/G、品質保底）；移植時補稀有掉落揭曉動畫，移除組隊擲骰 |

## 6. 相依

- **依賴**：`monsters`（擊殺）、`equipment`、`cards`、`run-items`、`engine`。
- **被依賴**：`battle`、`waves`（波次結束撿寶）、`boss`（Boss 掉落）、`level-up-picker`（寶箱選卡）、`battle-hud`（zeny 顯示）。

## 7. 遷移步驟

1. 以 Angular CLI 建立新專案。
2. 建立 `src/pages/expedition/model/combat/` 與 `src/entities/expedition/model/` 目錄。
3. 參考 `my-ro-survivors` 的 `loot-system.ts`、`chest-system.ts` 與 `loot-curve.ts`，移植掉落與難度倍率。
4. 補稀有掉落揭曉動畫。
5. 掉落改本機直接入帳，不建組隊擲骰。

## 8. 驗收條件

- [ ] 怪物死亡掉落 zeny／道具並可拾取。
- [ ] 拾取範圍與範圍加成生效。
- [ ] 寶箱需付 zeny 開啟，折扣生效。
- [ ] 稀有掉落觸發揭曉動畫。

## 9. 未解問題

- 各怪物的掉落表與機率未還原。
- 拾取磁吸的動畫與延遲規則未確認。
