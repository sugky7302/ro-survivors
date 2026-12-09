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

| 日期 | 需求 | 和原作差異 | 實作 commit | 狀態 |
| --- | --- | --- | --- | --- |
| 2026-12-08 | 同步金字塔強化頭目招式、跆拳踢技與二轉傷害平衡。 | 依原作 1.2.0 的招式與數值。 | [eedc43b](https://github.com/sugky7302/ro-survivors/commit/eedc43b3afa3e35401147bff80c3076622c524d9) | 已完成（U4、U5） |
| 2026-12-08 | 補齊法師一轉的施放特效和實際命中音效。 | 依原作加入雷擊術、雷爆術、火箭術、冰箭術、心靈爆破、火焰之壁及靈魂攻擊的特效。 | [123f600](https://github.com/sugky7302/ro-survivors/commit/123f6004a51629885eb70a60d330649ed693953a) | 已完成 |
| 2026-12-08 | 手杖普攻改用原作的藍白光球，命中時發出音效。 | 先採原作光球和 ef_firehit。命中聲後續依第 216 批改為 ef_hit2。 | [8907dd2](https://github.com/sugky7302/ro-survivors/commit/8907dd28770100b987e81fed36b6c87767a305c7)、[30c10c6](https://github.com/sugky7302/ro-survivors/commit/30c10c6a4c44e35c490148f31ea4e139cddf00d2) | 已完成 |
| 2026-12-08 | 修正冰箭術和火箭術落下貼圖太大、歪斜的問題。 | 依原作落下高度、朝向、大小與錨點。 | [8907dd2](https://github.com/sugky7302/ro-survivors/commit/8907dd28770100b987e81fed36b6c87767a305c7) | 已完成 |
| 2026-12-08 | 在角色上方顯示詠唱進度，結束時淡出。 | 沿用原作綠色詠唱條的樣式、位置和時間。 | [8907dd2](https://github.com/sugky7302/ro-survivors/commit/8907dd28770100b987e81fed36b6c87767a305c7) | 已完成 |
| 2026-12-08 | 升級卡第一行顯示本次增加量，第二行以灰字顯示「目前」。零值也顯示。新學技能省略目前值。 | 原作使用舊值到新值的箭頭。新版分兩行。 | [e95f739](https://github.com/sugky7302/ro-survivors/commit/e95f739ebd7a36a29e5e8eeba16ce51fb74cc918)、[9c526d3](https://github.com/sugky7302/ro-survivors/commit/9c526d3d7f74d5e50ae9632c687d4189bd1d0ede) | 已完成 |
| 2026-12-08 | 技能圖示提供藍白說明視窗。支援滑鼠、鍵盤和 Escape。 | 沿用原作的技能提示內容，並共用定位與鍵盤操作。 | [893e07e](https://github.com/sugky7302/ro-survivors/commit/893e07ee66d3ed5f1a3ec594e6656f54fd3246e9) | 已完成 |
| 2026-12-08 | 補上聖靈召喚及同類投射物的命中特效和命中聲。 | 依原作補上命中分支。 | [725c79d](https://github.com/sugky7302/ro-survivors/commit/725c79d6046ae32e35fb6e37c28ab2644193d7ad) | 已完成 |
| 2026-12-08 | 範圍技能詠唱時在地面顯示旋轉魔法陣。角色顯示對應屬性的光柱。 | 沿用原作魔法陣與屬性光柱。地形隆起也能看到提示。 | [5c26777](https://github.com/sugky7302/ro-survivors/commit/5c26777391b040e2d7da33fa611e1e270cf287bd)、[5ae7638](https://github.com/sugky7302/ro-survivors/commit/5ae7638c8ac2040c57d5096d660a9d126f7a912a) | 已完成 |
| 2026-12-08 | 範圍技能在詠唱開始時鎖定落點。提示、主要命中、持續區域和回音用同一點。 | 原作自身型魔法陣跟著玩家。新版固定在詠唱起點。 | [a993b23](https://github.com/sugky7302/ro-survivors/commit/a993b23f97a762dbc92b3a862b110cb0385201d8) | 已完成 |
| 2026-12-08 | 補上開始詠唱音效，保留技能的專屬出手聲。 | 沿用原作 ef_beginspell 與專屬音效。 | [a993b23](https://github.com/sugky7302/ro-survivors/commit/a993b23f97a762dbc92b3a862b110cb0385201d8) | 已完成 |
| 2026-12-08 | 補上火狩環繞火球、灼燒命中特效及音效。 | 依原作用 fx_sight 火球與灼燒素材。 | [e5d4626](https://github.com/sugky7302/ro-survivors/commit/e5d46267d98679500e7459fdd354e6eff443d9f9) | 已完成 |
| 2026-12-08 | 修正冰箭術出手與落地命中音效。 | 依原作改用冰箭素材及 hit_fist3／hit_fist4，在落地時播放命中音。 | [e5d4626](https://github.com/sugky7302/ro-survivors/commit/e5d46267d98679500e7459fdd354e6eff443d9f9) | 已完成 |
| 2026-12-08 | 技能說明列出目標數、發數、穿透、範圍和持續時間。包含本局累積的強化。 | 在共用技能說明補各技能適用的數值。 | [51b97ae](https://github.com/sugky7302/ro-survivors/commit/51b97aee5c4b95ce8d53a9cec4a07a94f1568827) | 已完成 |
| 2026-12-08 | 讓冰箭術每發固定使用 ef_icearrow1。 | 原作在 1～3 之間變化。此固定規則隨後撤回。 | [570ebd4](https://github.com/sugky7302/ro-survivors/commit/570ebd4a7eb05716e9227bd4be0928f887767908)、[82fc2b6](https://github.com/sugky7302/ro-survivors/commit/82fc2b6673c121801001f3b96b088b4c5ee288f6) | 已被 82fc2b6 取代 |
| 2026-12-08 | 冰箭術恢復原作變體，並把出手與命中聲調大。 | 新版依施放與發射順序輪替，不消耗戰鬥亂數。出手 0.6、命中 0.5。 | [82fc2b6](https://github.com/sugky7302/ro-survivors/commit/82fc2b6673c121801001f3b96b088b4c5ee288f6) | 已完成 |
| 2026-12-08 | 提高雷暴術落雷音量。每道雷即使命中多個目標也只播放一次。 | 落雷增益由 0.30 提高到 0.55。出手聲上限沿用原作。 | [570ebd4](https://github.com/sugky7302/ro-survivors/commit/570ebd4a7eb05716e9227bd4be0928f887767908)、[30c10c6](https://github.com/sugky7302/ro-survivors/commit/30c10c6a4c44e35c490148f31ea4e139cddf00d2) | 已完成 |
| 2026-12-08 | 技能傷害卡依品質加成 +10／+20／+30／+45／+60%。 | 原作依品質為 +20／+25／+30／+40／+60%。 | [aeca6c3](https://github.com/sugky7302/ro-survivors/commit/aeca6c3330c3428e697527d458cc9289274dba22) | 已完成 |
| 2026-12-08 | 列舉改用常數物件加推導型別。加入 JobId，檢查 SkillType、SkillTag 與適用位置。 | 屬於新版架構選擇。保留存檔、字串值及既有行為。 | [8d7cc15](https://github.com/sugky7302/ro-survivors/commit/8d7cc15443227ed471afd06c886400eafb7c2320) | 已完成 |
| 2026-12-08 | 主動與被動技能擲值取整。技能說明視窗顯示整數，秒數可保留兩位小數。 | 原作可顯示小數加成。被動技能逐屬性保存已擲加成；神祇的固定倍率顯示為整數百分比。 | [5ca35f5](https://github.com/sugky7302/ro-survivors/commit/5ca35f5f15cc088f3f00183792638e8b51206403) | 已完成（第 220 批） |
| 2026-12-08 | 「目前」加成、技能提示、角色與裝備的加成顯示整數。秒數可保留最多兩位小數。 | 原作部分欄位使用小數。新版純顯示取整，等級生命成長以每兩級 +1% 表示。 | [5ca35f5](https://github.com/sugky7302/ro-survivors/commit/5ca35f5f15cc088f3f00183792638e8b51206403) | 已完成（第 220 批） |
| 2026-12-08 | 火箭術、冰箭術、雷擊術每強化一級，每個目標增加一發，且可抽到傷害卡。更新五語系說明。 | 原作每四級增加一發，並從三種箭術排除傷害卡。新版逐級增發，沿用現有五階傷害級距。 | [7fb1de2](https://github.com/sugky7302/ro-survivors/commit/7fb1de2ca6d20c08e931da8a004be208cb42e48f) | 已完成 |
| 2026-12-08 | 火箭術、冰箭術與雷擊術的不同目標依序落下。 | 原作各目標同時開始。新版依施放序號、目標 ID 和首發順序錯開各目標。同一目標保持 100 ms，整組最多多 200 ms。 | [f8b0cf8](https://github.com/sugky7302/ro-survivors/commit/f8b0cf8642a070d8b76235e4f5f9eca3f69c7198) | 已完成 |
| 2026-12-08 | 補上冰凍術的出手、命中及冰凍外觀。稽核有音效的主動技能。 | 使用原作冰晶時間、`str_freeze` 和 `fx_freeze`。其餘缺漏沿用原作素材。由程式產生的部分波紋、粒子與路徑使用 Three.js 重建。 | [9df8b06](https://github.com/sugky7302/ro-survivors/commit/9df8b06d6c93d045305473ed4da861565b8902ed) | 已完成 |
| 2026-12-09 | 將技能目錄、等級表、百科後設與註冊表遷移至 JSON。 | 新版以語言 key 取得技能名稱與說明。保留既有技能數值、普攻說明語境及百科顯示。 | 待提交 | 已交件（D3、第 254 批） |
| 2026-12-09 | 戰鬥主動與被動技能規格改用 JSON。 | 新版以語言 key 儲存顯示名稱。保留冷卻、成長、命中、音效與武器圖示的查找規則。 | 待提交 | 已交件（D7、第 257 批） |
| 2026-12-09 | 消除技能說明元件的兩個 CSS 註解警告。 | t24 提列的維護項目。行內 `//` 註解改為 CSS 合法的 `/* */` 區塊註解，內容不變。 | 待提交 | 已交件（第 266 批） |
| 2026-12-09 | 依原作逐招審查一轉與二轉主動技能的出手、投射、落點與命中演出。 | 修正已確認的一轉差異。二轉及需另行移植的動畫差異列入第 262 批對照表。 | 待提交 | 已實作（第 262 批） |
| 2026-12-09 | 補齊既有技能的投射物、獨立演出與落點時序。 | 二連矢依原作逐發飛行及判定。盾擊先成形再發射。地震術、落星與艾斯麻等待原作落點時間。保留技能傷害計算。 | 待提交 | 已實作（第 275 批） |
| 2026-12-09 | 增加巫師火之獵殺與賢者地屬性附加。 | 依 RO 二轉清單選用。火之獵殺以單次圓形火焰結算，地屬性附加用於自身武器。 | 待提交 | 第 283 批 |
| 2026-12-09 | 技能卡括號內的原名在五語系統一用英文。 | 火焰箭、神聖重擊與撤退沿用專案的英文技能名稱。 | 待提交 | 已實作（第 290 批） |
| 2026-12-09 | 同步上游 1.3.0 的獵人獵鷹。 | 獵人的閃電衝擊與天賦追擊顯示獵鷹飛行。三次一般俯衝在起飛後 150、290、430 毫秒命中。致命俯衝在 200 毫秒命中。偵測在施放時標記，並顯示獵鷹飛行。 | 待提交 | 已實作（第 297 批） |
| 2026-12-09 | 顯示技能神祇的專屬效果與目前階級。 | 依原作 aT／dM 核對效果。法師專屬數值、普攻加成及五語系說明由共用函式產生。 | 待提交 | 已交件（第 292 批） |
| 2026-12-09 | 冰箭術極寒、雷擊術連鎖閃電與聖靈召喚靈魂充能接上戰鬥。 | 依原作 bundle 實作：極寒每次命中獨立判定並造成兩倍傷害；連鎖閃電每次主雷跳向附近最多 2 名敵人（25%，每階 +2 個百分點），跳擊不再連鎖；靈魂充能每次擊殺累積 1 層，下次施放轉為追加目標並清空。新局預設啟用，舊續玩與舊重播以 `deityCombatRules` 保留原結果。 | 待提交 | 已實作（第 300 批） |
| 2026-12-09 | 技能提示的目標數、每個目標發數與投射物數只顯示實際值。 | 只變更提示的格式化。升級卡繼續從共用數值計算變更前後的差值。 | 待提交 | 第 308 批 |
| 2026-12-09 | 靈魂充能在畫面上顯示層數。 | 戰鬥 HUD 狀態列顯示「靈魂充能」圖示與層數（0 層隱藏），提示列出層數與「下次聖靈召喚追加 N 個目標」。聖靈召喚技能格左下角同步顯示層數徽章，施放後立即歸零。減少動態效果時不播放層數動畫。 | 待提交 | 已實作（第 310 批） |
| 2026-12-09 | 冰凍術等原作 0 傷害技能不造成傷害。 | 原作 `frost_diver` 為 `dmg:F(0)`（只有凍結），新版原本套用 14 點退回傷害。改為：原作 0 傷害的控制、治療、輔助區域與冰凍術只套用命中狀態、不產生傷害事件；原作有傷害但資料省略 `dmgBase` 的二轉技能仍保留退回傷害。神祇追加的冰箭傷害記在 `coldbolt`。冷卻沿用 `AT`（冰凍術 7 秒）不變。新局、續玩快照與塔樓重播寫入 `zeroDamageSkillRules`；缺少旗標的舊資料維持舊行為。 | 待提交 | 已實作（第 331 批） |
| 2026-12-09 | 追查結算顯示冰凍術傷害的來源。冰凍術本體維持 0 傷害，碎冰歸在冰箭術。 | 新局沿用第 331 批的 0 傷害規則。依原作補上冰箭術的碎冰分項。缺少 `zeroDamageSkillRules` 的舊快照和重播依舊版本結算。 | 待提交 | 已實作碎冰分項（第 348 批） |
| 2026-12-09 | 聖靈召喚的軌跡須與出手及命中同步。 | 預載粒子圖集，並恢復原作彎道寬度。若素材較晚就緒，從出手後已經過的時間繼續飛行。略過已到期的尾跡。 | 待提交 | 第 343 批 |
| 2026-12-10 | 局內傷害卡加總放在技能提示底部的強化清單，以「+75% 傷害」顯示。 | 戰鬥技能欄與升級選單共用強化清單。清單依傷害、冷卻縮減、目標、發數、範圍等維度固定排序。每擊傷害與總傷害沿用原計算。 | 待提交 | 已實作（第 365 批） |
| 2026-12-10 | 技能提示的計數只顯示實際值。暴擊與雙重詠唱保留效益列。 | 脈衝、目標、發數與其他計數的增量由強化清單顯示。角色資訊仍呈現暴擊率與雙重詠唱率的分項。 | 待提交 | 已實作（第 368 批） |
