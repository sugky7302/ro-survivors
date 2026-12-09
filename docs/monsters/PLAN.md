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
| 海葵遠程攻擊先預警 1.5 秒，接著顯示地刺。120 毫秒後依原落點判定命中。 | `main-B5fPZH1M.js` 的 `groundWarning` 和 `updateEnemies`。提示開始時播放 `hydra_attack.wav`。`fx_hydra_atk.json` 有 12 個影格、13 個播放位置。以 2.2 倍速度播放約 591 毫秒，末段淡出。 |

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

## 10. 使用者決定與偏離原作

| 日期 | 需求 | 和原作差異 | 實作 commit | 狀態 |
| --- | --- | --- | --- | --- |
| 2026-12-07 | 讓擴充怪物與擴充卡片可施加對應的異常狀態。 | 加入睡眠、詛咒、沉默、中毒、出血及石化規則和卡片效果。 | [e68e1c4](https://github.com/sugky7302/ro-survivors/commit/e68e1c450862c5dab3a6dc9a9fdd1be533ba12db)、[2fd14e9](https://github.com/sugky7302/ro-survivors/commit/2fd14e9a057294799d1b9d79da830e91fc2fa69f)、[bac642e](https://github.com/sugky7302/ro-survivors/commit/bac642e4144a303742318737e2d07a26f6310a86)、[45ad7c1](https://github.com/sugky7302/ro-survivors/commit/45ad7c18ba9535ca35665dc22a64624a1021a962) | 已完成（E3） |
| 2026-12-08 | 讓死亡怪物以短暫物理飛行和碎片呈現。 | 原作無此物理效果。後續改為原地化光，取消打飛、翻滾和碎片。 | [c6731ca](https://github.com/sugky7302/ro-survivors/commit/c6731cab2a529a394142726c4876a68381f6a412)、[30eeeae](https://github.com/sugky7302/ro-survivors/commit/30eeeaeaefcbdd1aaf8f146b3be8bc7b41c01b8e) | 已被第 196 批取代 |
| 2026-12-08 | 讓怪物在斜坡與高低差處完整站在地面。 | 沿用原作直立精靈和深度偏移。 | [8907dd2](https://github.com/sugky7302/ro-survivors/commit/8907dd28770100b987e81fed36b6c87767a305c7) | 已完成 |
| 2026-12-08 | 補齊一般、擴充、頭目及召喚物在五個語系的名稱。加入翻譯檢查。 | 優先用原作詞彙。原作缺項補 RO 慣用名稱。 | [e95f739](https://github.com/sugky7302/ro-survivors/commit/e95f739ebd7a36a29e5e8eeba16ce51fb74cc918)、[1a64d85](https://github.com/sugky7302/ro-survivors/commit/1a64d8529d02bd7c64bac8feabf5b72de6f5a231) | 已完成 |
| 2026-12-08 | 選關的頭目、怪物與副標使用對應譯名。頭目分類翻譯，時間顯示如 2:30。 | 沿用原作翻譯，繁中顯示「小頭目」與「首領」。 | [1a64d85](https://github.com/sugky7302/ro-survivors/commit/1a64d8529d02bd7c64bac8feabf5b72de6f5a231) | 已完成 |
| 2026-12-08 | 一般怪物和頭目死亡時原地漸亮化光，接著淡出。 | 新版取代死亡飛行與碎片。一般 620 毫秒、頭目 760 毫秒。 | [30eeeae](https://github.com/sugky7302/ro-survivors/commit/30eeeaeaefcbdd1aaf8f146b3be8bc7b41c01b8e) | 已完成 |
| 2026-12-08 | 核對怪物與角色的顯示比例，修正怪物偏大。 | 原作按圖集比例和基底倍率繪製。一般精英只乘一次 1.35，小頭目與 MVP 沿用資料倍率。修正版移除渲染端重複倍率和怪物的角色像素補償。 已在普隆德拉原野比對。 | [d551dab](https://github.com/sugky7302/ro-survivors/commit/d551dab5c93e53a74f22e7a5461e904b8adb6aff) | 已完成 |
| 2026-12-08 | 修正羅達蛙動作，抽查波利、魔菇、瘋兔、搖滾蝗蟲及樹精。 | 依原作的鏡頭相對八方向、圖集影格、錨點及動作週期播放。怪物仍在原地化光淡出，期間播放原作死亡影格。 | [d551dab](https://github.com/sugky7302/ro-survivors/commit/d551dab5c93e53a74f22e7a5461e904b8adb6aff) | 已完成 |
| 2026-12-08 | 修正海葵只顯示提示圈。檢查使用同類地面攻擊的怪物。 | 依原作在角色前方播放落點精靈。恢復卡倫三種招式的地刺與水花。新版沿用既有提示圈移除時機與通用玩家受傷音效。 | [971b9ae](https://github.com/sugky7302/ro-survivors/commit/971b9ae0cad65508ad756ad848d85d1620b2f72d) | 已完成 |
| 2026-12-08 | 補上菁英怪、小頭目與 MVP 血條，校正廣場及原野的角色精靈比例。 | 沿用原作的血條配色、骷髏標記與生命比例更新規則。角色依原作圖集影格倍率及部件錨點繪製。 | [3adc75e](https://github.com/sugky7302/ro-survivors/commit/3adc75ef3aba910cd0b83708fba355610542e3eb) | 已完成 |
| 2026-12-08 | 補上菁英怪金黃色著色，檢查首領及狀態色。 | 沿用原作菁英金色、特殊怪物資料色與受擊、狀態、底色的順序。保留新版命中瞬間閃白。 | [1295da6](https://github.com/sugky7302/ro-survivors/commit/1295da68320b7f54a7d4d7c23c408b18aa387655) | 已完成 |
| 2026-12-08 | 修正怪物被地形卡住後停止追擊。校正菁英怪金色。 | 直線受阻時改用原作八向反向流場。以碰撞遮罩處理分離與擊退，無可走通路時維持地形阻擋。菁英精靈採原作兩次乘色及腳下加色光暈。 | [8a48a47](https://github.com/sugky7302/ro-survivors/commit/8a48a47008fed12a2a8c41618e99933102a2f959) | 已完成 |
| 2026-12-09 | 補上海洋球和墨蛇自爆時的爆發特效。 | 新版在引信觸發時顯示水色或墨色環。即使玩家在範圍外，仍顯示爆發位置。 | 待提交 | 已交件（第 263 批） |
| 2026-12-09 | 自爆使用專用音效，核對狗妖和哥布林弓箭手的缺音。 | 引信觸發時播放專用音效，即使玩家沒被命中。原作缺索引時略過出招音，弓箭手沿用此行為。 | 待提交 | 已交件（第 270 批） |
| 2026-12-09 | 為現有怪物補上使用者指定的替代音效。 | 在遠程資料上明示三隻怪物的替代音效與播放階段。箭矢的命中音由實際受擊判定觸發。沿用原有的攻擊冷卻與行為。 | 待提交 | 已實作（第 282 批） |
