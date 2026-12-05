# 怪物（`monsters`）

## 1. 目標

定義怪物資料、分級（普通／精英／mini／MVP）、AI 行為與受擊／死亡狀態。

## 2. 範圍

- **包含**：怪物靜態資料（id、HP、傷害、移動速度、攻擊音效、圖集）、普通／精英／mini／MVP 分級、近戰／遠程／飛行／分裂等行為。
- **不包含**：Boss 戰機制（`boss`）、波次生成（`waves`）、掉落（`loot`）。

## 3. 原作行為

| 行為 | 證據 |
|---|---|
| 大量 RO 怪物 id（187 種 sprite） | `assets/sprites/*.json`：`poring`、`lunatic`、`fabre`、`orc_warrior`、`goblin`、`kobold`、`zombie`、`baphomet` 等（`t28` §2.2） |
| 分級：`mini`（mini boss）、`elite`、`boss`、`mvp` | `build/soul_linker-JI7_ZzFw.js`：`"mini"`（32）、`"elite"`、`"boss"`（7）、`"mvp"`（14）、`"daño a jefes y élites"` |
| 怪物屬性欄位 | `build/soul_linker-JI7_ZzFw.js`：`maxHp`、`hp`、`dmg`、`moveSpeed`、`flee`、`def`、`size`、`element`、`attack`、`attack2` |
| 怪物行為字串（分裂、衝鋒、毒、網） | `build/soul_linker-JI7_ZzFw.js`：`"¡Me parto en Porings!":"Split into Porings!"`、`"Carrera rabiosa":"Rabid Rush"`、`"Mordisco tóxico":"Toxic Bite"`、`"Telaraña":"Cobweb"`、`"Carga en formación":"Formation Charge"` |
| 怪物音效（attack/damage/die/move） | `assets/sounds/*.wav`：`poring_attack.wav`、`baphomet_breath.wav`、`anacondaq_die.wav` 等 |
| 怪物弱點／抗性顯示 | `build/soul_linker-JI7_ZzFw.js`：`"Débil a":"Weak to"`、`"Resiste":"Resists"` |
| 精靈圖集含 `image`、`frames`、`actions` | `assets/sprites/*.json`（`t28` §2.2） |

## 4. FSD 結構

沿用 `my-ro-survivors` 慣例：怪物定義與行為在 `pages/expedition/model`。

src/pages/expedition/model/
├── battle-world.ts           # MONSTER_DEFINITIONS（id、hp、damage、speed、boss）
├── monster-behavior.ts       # 怪物 AI：追擊、攻擊、受擊、死亡
├── monster-behavior.data.ts  # 行為資料（衝鋒、分裂、毒、網）
└── battle-catalog.data.ts    # 頭目／精英目錄

- **公開 API**：`MONSTER_DEFINITIONS`、`tickMonsterBehaviour(...)`、`emitMonsterAttack(...)`（經 `pages/expedition`）。

## 5. 資料模型

```ts
type MonsterTier = 'normal' | 'elite' | 'mini' | 'mvp';

interface MonsterDef {
  id: string;
  tier: MonsterTier;
  hp: number;
  dmg: number;
  speed: number;
  flee: number;
  def: number;
  size: 'small' | 'medium' | 'large';
  element: string;
  weak: string[];
  resist: string[];
  sprite: string;
  sounds: { attack?: string; damage?: string; die?: string; move?: string };
  behaviors: string[];
}

interface MonsterState {
  id: number;            // run 內 generation id
  type: string;
  x: number; y: number;
  hp: number; maxHp: number;
  elite: boolean;
  boss: boolean;
  dead: boolean;
}
```

無獨立 localStorage key；擊殺統計存於 `ro-survivors.achievements.v1.kills` 與 `ro-survivors.run.v1.<charId>.killsBy`。

## 5.1 與 my-ro-survivors 對照

| 項目 | 內容 |
|---|---|
| 現有位置 | `src/pages/expedition/model/battle-world.ts`（MONSTER_DEFINITIONS）、`monster-behavior.ts`、`monster-behavior.data.ts`、`battle-catalog.data.ts` |
| 已完成 | 怪物生命／精英／隊伍／時間／爬升／最終傷害捨入、頭目生命覆寫、怪物 AI（追擊／攻擊／死亡）、29 種特殊關魔物、15 個頭目、46 個頭目技能 |
| 與原作的差異 | 原作 187 種 sprite；my-ro-survivors 已涵蓋一般九關 + 特殊兩關魔物，數量可能少於原作全怪物。精英生成間隔 45/events、精英生命 6 倍、傷害 1.5 倍已實作 |
| 後端依賴 | 多人共享怪物世界經 `server`——單機版只用本機 `battle-engine` |
| 可參考的部分 | 可移植 `MONSTER_DEFINITIONS`、`monster-behavior.ts`、`monster-behavior.data.ts` 與 `battle-catalog.data.ts`；移植時以原作 `assets/sprites/*.json` 校正怪物清單與音效 |

## 6. 相依

- **依賴**：`assets`（圖集）、`engine`（渲染）、`audio`（音效）、`maps`（尋路）。
- **被依賴**：`waves`、`battle`、`boss`、`loot`、`cards`（掉落卡）、`battle-hud`。

## 7. 遷移步驟

1. 以 Angular CLI 建立新專案。
2. 建立 `src/pages/expedition/model/` 目錄。
3. 參考 `my-ro-survivors` 的 `battle-world.ts`（MONSTER_DEFINITIONS）與 `monster-behavior.ts`，移植怪物定義與 AI。
4. 以原作 sprite 清單校正怪物資料。
5. 移植分級與精英生成。
6. 接 `loot` 與 `cards` 的死亡掉落。

## 8. 驗收條件

- [ ] 怪物依分級（普通／精英／mini／MVP）顯示不同血條。
- [ ] 近戰／遠程／飛行行為正確。
- [ ] Porings 死亡可分裂。
- [ ] 擊殺計入成就與局內統計。

## 9. 未解問題

- 各怪物的完整數值（HP、傷害、速度）未從 bundle 全量還原。
- 精英／mini 的詞綴未確認。
