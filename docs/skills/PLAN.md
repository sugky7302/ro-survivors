# 技能資料（`skills`）

## 1. 目標

定義職業技能的資料模型、冷卻、範圍、投射物與成長曲線，供戰鬥與升級選擇使用。

## 2. 範圍

- **包含**：技能靜態資料（id、型別、標籤、冷卻、傷害、範圍、投射物數、施法）、技能實例狀態（等級、冷卻中）。
- **不包含**：天賦對技能的強化（`talents`）、升級三選一 UI（`level-up-picker`）、Deity（`endless-tower`）。

## 3. 原作行為

| 行為 | 證據 |
|---|---|
| 技能使用 RO 客戶端技能 id | `build/soul_linker-JI7_ZzFw.js`：`"lk_aurablade"`、`"kn_chargeatk"`、`"wz_meteor"`、`"pr_sanctuary"`、`"ht_blitzbeat"` |
| 冷卻欄位 `cd`（秒） | `build/soul_linker-JI7_ZzFw.js`：`"kn_chargeatk",{cd:9,...}`、`"wz_meteor",{cd:14,...}`、`"cr_grandcross",{cd:12,...}` |
| 型別 `type`：`single`/`aoe`/`projectile`/`zone`/`multi` | `build/soul_linker-JI7_ZzFw.js`：`{cd:12,type:"aoe",tags:[...]}`、`{cd:6,type:"projectile",...}`、`{cd:18,type:"zone",...}` |
| 標籤 `tags`：`single`/`area`/`melee`/`physical`/`magic`/`holy`/`fire`/`water`/`wind`/`earth`/`ghost`/`neutral`/`projectile`/`ground`/`aura`/`persistent`/`ranged_strike`/`multi`/`burst` | `build/soul_linker-JI7_ZzFw.js`：`tags:["aura","area","melee","physical","holy"]`、`tags:["ground","area","magic","fire"]` |
| 施法標記 `cast`（單體／範圍元素） | `build/soul_linker-JI7_ZzFw.js`：`cast:["area","holy"]`、`cast:["single","water"]` |
| 傷害／範圍／音效欄位 | `build/soul_linker-JI7_ZzFw.js`：`{cd:.45,dmg:9,range:75,sound:"attack_dagger"}`、`{cd:.55,dmg:11,range:70}`、`{cd:1,dmg:18.8,range:85,sound:"ef_hit2"}` |
| 成長曲線欄位（天賦／塔強化用） | `build/soul_linker-JI7_ZzFw.js`：`damageMult`、`projSpeed`、`pierce`、`spread`、`reach`、`crit`、`haste`、`regen`（`damageMult:`、`projSpeed:` 等） |
| 技能修飾字串（升級後效果） | `build/soul_linker-JI7_ZzFw.js`：`"+{v} de área de {skill}."`、`"-{v} de enfriamiento de {skill}."`、`"{skill} atraviesa {n} enemigo más."` |

## 4. FSD 結構

沿用 `my-ro-survivors` 慣例：戰鬥技能定義與執行在 `pages/expedition/model/combat`，永久技能後設資料在 `entities/character`。

src/pages/expedition/model/combat/
├── skill-definitions.data.ts   # 戰鬥技能表（RO id、cd、型別、標籤）
├── skill-catalog.ts            # 技能查詢
├── skill-calculations.ts       # 傷害／曲線計算
├── skill-system.ts             # 施放、冷卻、目標
└── index.ts

src/entities/character/model/
├── skill-metadata.data.ts      # 永久技能後設（供面板／wiki）
├── inventory-skills.data.ts    # 裝備技能
└── talent-catalog.ts           # 天賦習得技能

- **公開 API**：`combatSkillDefinition(id)`、`castCombatSkill(...)`、`combatSkillCooldown(...)`。

## 5. 資料模型

```ts
type SkillType = 'single' | 'aoe' | 'projectile' | 'zone' | 'multi';
type SkillTag = 'single' | 'area' | 'melee' | 'ranged_strike' | 'physical' | 'magic'
  | 'neutral' | 'fire' | 'water' | 'wind' | 'earth' | 'holy' | 'ghost'
  | 'projectile' | 'ground' | 'aura' | 'persistent' | 'multi' | 'burst' | 'buff';

interface SkillDef {
  id: string;
  roId: string;
  type: SkillType;
  tags: SkillTag[];
  cd: number;             // 秒
  dmg?: number;
  range?: number;
  sound?: string;
}

interface SkillState {
  id: string;
  rank: number;
  cooldownRemaining: number;
}
```

無獨立 localStorage key；技能實例存於 `ro-survivors.run.v1.<charId>.weapons[]`（`id`、`history`）。

## 5.1 與 my-ro-survivors 對照

| 項目 | 內容 |
|---|---|
| 現有位置 | `src/pages/expedition/model/combat/skill-definitions.data.ts`、`skill-catalog.ts`、`skill-calculations.ts`、`skill-system.ts`；永久後設在 `src/entities/character/model/skill-metadata.data.ts`、`inventory-skills.data.ts` |
| 已完成 | 純資料技能定義 + 自撰執行邏輯（施放、投射物、命中、狀態、神威、場內物品與升級）、48 種技能 49 筆施放音、37 種技能 STR 配方、投射物／近戰／範圍／區域系統 |
| 與原作的差異 | my-ro-survivors 已還原主要技能與特殊行為；未含全部特殊引擎、首領行為與組合（見其 `原站差異對照.md`） |
| 後端依賴 | 多人戰鬥經 `server/characters` 的 battle adapter 推進相同領域模型——單機版只用本機 `battle-engine` |
| 可參考的部分 | 可移植 `skill-definitions.data.ts`、`skill-catalog.ts`、`skill-calculations.ts`、`skill-system.ts`（施放、投射物、命中、狀態）與 `entities/character` 的永久後設；移植時以原作 skill 資料（`cd`、`type`、`tags`）補齊缺口 |

## 6. 相依

- **依賴**：`jobs`（起始技能）、`audio`（施放音效）、`engine`（投射物/特效）。
- **被依賴**：`battle`、`level-up-picker`、`talents`、`battle-hud`、`boss`、`wiki`。

## 7. 遷移步驟

1. 以 Angular CLI 建立新專案。
2. 建立 `src/pages/expedition/model/combat/` 與 `src/entities/character/model/` 目錄。
3. 參考 `my-ro-survivors` 的 `skill-definitions.data.ts` 與 `skill-system.ts`，移植技能表與施放／投射物／命中／狀態系統。
4. 以原作技能 `cd`／`type`／`tags` 校正與補齊。
5. 供 `level-up-picker` 讀取可選技能與升級修飾。

## 8. 驗收條件

- [ ] 各職業起始技能施放正確（bash/firebolt/double_strafe/mammonite/envenom/heal/tornado_kick/shuriken/triple_action）。
- [ ] 冷卻、範圍、投射物數與標籤可在戰鬥中生效。
- [ ] 技能升級後修飾（+damage、+area、-cd、+pierce）套用正確。

## 9. 未解問題

- 完整技能清單與每招的數值曲線尚未從 bundle 全量還原（僅確認存在）。
- `cast` 的施法時間數值與打斷規則未確認。

## 10. 使用者決定與偏離原作

| 日期 | 需求 | 和原作差異 | 狀態 |
| --- | --- | --- | --- |
| 2026-12-08 | 主動與被動技能擲值取整。技能說明視窗顯示整數，秒數可保留兩位小數。 | 原作可顯示小數加成。被動技能逐屬性保存已擲加成；神祇的固定倍率顯示為整數百分比。 | 已完成（第 220 批） |
