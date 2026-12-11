# 溢出機制（`overflow-mechanics`）

## 1. 目標

讓暴擊率、普攻速度和雙重詠唱率超過門檻後仍有用途。保留門檻前的戰鬥行為。限制一次動作可產生的觸發，避免配裝把傷害、自動施法和吸血一起放大。

**已完成（第 233 批）。** 原作與改版前現況的盤點保留在第 3 節。外部資料查核日期為 2026-12-08。

## 2. 範圍

- **包含**：玩家直接傷害的暴擊階級、普攻速度溢出、攻擊技能及普攻的多重施放。涵蓋既有可暴擊的自動傷害，以及角色資訊、技能提示、傷害統計、存檔和重播。
- **排除**：怪物和寵物的攻擊速度。既有持續傷害暴擊規則與露天商店膠囊的獨立雙重判定留待另案。本批只交付研究和規格。

## 3. 原作行為

本文件以本機 RO Survivors bundle 為「原作」。另查 Ragnarok Online 官方、Midgard Survivors 和 RO Forever。

### 3.1 原作 RO Survivors

| 行為 | 證據 |
| --- | --- |
| 冷卻基準為技能的基礎冷卻。技能修飾、全域 haste 和相關增益進入 `1 / (1 + max(0, haste))`。原作對腎上腺素和無盡額外乘數另有條件。 | `build/soul_linker-JI7_ZzFw.js` 的 `sf`、`Weapon.finalCooldown`。 |
| 回音是一次比較和一個待執行欄位。原作比較角色的 `doubleChance` 加技能的 `mod.double`。原作 `XU = .2`，以目標或方向執行一次回音。 | `build/soul_linker-JI7_ZzFw.js` 的 `Weapon.release`、`fireEcho`、`XU`。 |
| 原作對可暴擊的一擊以一次亂數比較暴擊率。成功時乘上暴擊傷害，超過 100% 無額外階級。技能提示也加上額外暴擊率。原作連段採三秒及每 20 擊殺一階，分數／經驗倍率最多 3 倍。 | `build/main-B5fPZH1M.js` 的 `ge()<n.critChance`、`f&&(i*=n.critMult`、`critBonus`、`tS`、`cA`、`Iz`、`dA`。 |

### 3.2 外部參考

| 來源及可信度 | 已確認的行為 | 尚未確認的行為 |
| --- | --- | --- |
| Midgard Survivors，開發者一手資料，可信度高。nearQ 的作品舊名 Ragnarok Survivors。 | 官方網站與 itch.io 提供遊戲及更新日誌。 [官方首頁](https://midgardsurvivors.com/) · [開發者 itch.io](https://nearq.itch.io/midgard-survivors) · [開發者更名說明](https://www.reddit.com/r/RagnarokOnline/comments/1xej5de/ragnarok_survivors_is_now_midgard_survivors_heres/) | 本次 Steam 查無該作品的商店頁和官方公告。玩家討論與非官方 Wiki 可查線索。 [Steam 檢索](https://store.steampowered.com/api/storesearch/?term=Midgard%20Survivors&l=english&cc=tw) · [非官方 Wiki](https://midgard-survivors-wiki.vercel.app/en/cards) |
| Midgard Survivors 暴擊，可信度高，限公告職業。 | v0.3.0 的十字刺客致命暴擊與暗殺有職業條件。致命塗毒下的致命暴擊條件包括暴擊傷害達 ×3.5。該職業致命暴擊另有 ×2.5 倍率。 [官方更新](https://midgardsurvivors.com/news/#:~:text=The%20Assassin%20Cross%20rule%20is%20called%20Lethal%20Crits) | 通用暴擊率超過 100% 後進入 250%、350% 傷害階級的規則查無資料。 |
| Midgard Survivors 攻速，可信度高，限公告效果。 | v0.2.13 以超過最快攻擊後的打擊數計算普攻毒素劑量。v0.3.0 指出雙子契約配合二連擊或 Chain Action 時，超過九擊上限的機率會提高追擊傷害。v0.3.2 修正槍枝追擊的彈射，並測得 Tracking 自動施法受益。v0.3.3 說明該類追擊各自判定觸發，雙子契約提高其機率 60 個百分點。 [毒素](https://midgardsurvivors.com/news/#:~:text=Basic%2Dattack%20poison%20grows%20with%20attack%20speed) · [九擊上限](https://midgardsurvivors.com/news/#:~:text=past%20the%209%2Dhit%20cap) · [彈射與自動施法](https://midgardsurvivors.com/news/#:~:text=Guns%3A%20extra%20shots%20bounce%20like%20the%20first%20one) · [追擊觸發](https://midgardsurvivors.com/news/#:~:text=Every%20extra%20hit%20rolls%20procs) | 通用攻速門檻和轉換公式查無資料。ASPD 溢出本身是否受九擊限制、每擊是否播放普攻演出、是否再次判定雙子契約或其他卡片觸發，均查無資料。 |
| Midgard Survivors 多重詠唱，可信度高，限公告技能和職業。 | v0.3.0 的執念契約提供 100% 雙重詠唱。額外機率可產生三重詠唱。Professor 的 Arcane Conclave 每 100 個百分點提供 +10% 法術傷害。此職業加成適用原施放、複本和 Hindsight。 [執念契約](https://midgardsurvivors.com/news/#:~:text=Pact%20of%20Obsession%3A%20double%20cast) · [Arcane Conclave](https://midgardsurvivors.com/news/#:~:text=For%20every%20100%25%20double%20cast%20chance) | 全職業的分階公式、傷害乘區與所有複本的遞迴觸發規則查無資料。 |
| Ragnarok Online，官方營運商公告可信度高。rAthena 原始碼可信度高，限其模擬實作。 | RO 官方 Renewal 公告確認三轉 ASPD 上限 193。俗稱「秒 7」。用 rAthena 的攻擊間隔換算，193 對應 140 ms，理論上每秒約 7.14 次。韓版官方也確認教授的雙重詠唱適用於自動念咒所觸發的箭術。 [日本 RO 官方 Renewal 公告](https://ragnarokonline.gungho.jp/news/play/2010/kue8e6000000566y.html) · [rAthena 冷卻換算](https://github.com/rathena/rathena/blob/master/src/map/battle.cpp#L8391-L8398) · [rAthena 時間常數](https://github.com/rathena/rathena/blob/master/src/map/status.hpp#L53-L62) · [韓版官方自動念咒公告](https://ro.gnjoy.com/news/notice/View.asp?seq=4188) | 這些來源沒有提供 Midgard Survivors 的 ASPD 門檻。韓版公告涵蓋教授的箭術效果。 |
| RO Forever，作者更新日誌可信度高，限該作品。 | 舊名 Midgard Survival。公告記錄暴擊忽略 DEF，角色資訊計入裝備及卡片的暴擊與 ASPD。 [更名公告](https://ro-forever.com/news/#ro-forever) · [暴擊與 DEF](https://ro-forever.com/news/#monster-def) · [角色資訊](https://ro-forever.com/news/#:~:text=ATK%2C%20Crit%2C%20Flee%20and%20ASPD) | 通用暴擊分階、193 溢出與多重詠唱公式查無資料。 |

### 3.3 新版暴擊

| 項目 | 現行規則及邊界 |
| --- | --- |
| 角色基礎 | 基礎暴擊率 3%，每 LUK 加 0.3 個百分點。普通暴擊的基礎傷害倍率為 1.60。最終戰鬥 LUK 直接進這項換算。 [常數](../../ro-survivors-ng/src/entities/character/model/combat-preview.ts#L9-L13) · [素質終算](../../ro-survivors-ng/src/widgets/battle-arena/model/player/player-init.ts#L968-L977) |
| 加總與遞減 | 天賦、裝備詞綴、鑲嵌卡、寶石或寵物若提供對應屬性，就按 `applyStatDelta` 加總。局內取得的 `e_crit`、`e_critdmg`、`g_executioner` 也進相應欄。局內道具逐筆取整再加總。非簡易模式只對指定來源的暴擊傷害套用膝點 2、漸近 4 的遞減，例如 `e_critdmg` 和各局內被動的暴擊傷害增量。整體暴擊率與暴擊倍率無硬上限。主動技能的傷害升級卡只提高該技能傷害。無盡之塔的永久強化另按階級加算，每階暴擊率加 1 個百分點，暴擊倍率加 0.075。這兩項各最多 999 階。 [裝備與卡片](../../ro-survivors-ng/src/widgets/battle-arena/model/player/player-init.ts#L664-L788) · [屬性增量](../../ro-survivors-ng/src/widgets/battle-arena/model/player/player-init.ts#L303-L310) · [局內計算](../../ro-survivors-ng/src/widgets/battle-arena/model/player/player-init.ts#L879-L925) · [道具取整](../../ro-survivors-ng/src/entities/run-item/model/run-item-bonuses.ts#L6-L14) · [技能傷害計算](../../ro-survivors-ng/src/widgets/battle-arena/model/skills/skill-modifiers.ts#L69-L77) · [塔內屬性](../../ro-survivors-ng/src/widgets/battle-arena/model/endless-tower.ts#L97-L119) · [塔內強化階級](../../ro-survivors-ng/src/entities/tower/model/progress.ts#L40-L67) |
| 單次命中 | `computeSkillDamage` 將 `stats.critChance`、臨時 `buffs.crit`、`hitFlags.critBonus`、受祝福時的普攻天賦 `blessCrit` 與擴充模式睡眠目標的 50 個百分點相加。每次命中擲一次亂數。暴擊時套用 `stats.critMult + buffs.trueSight + hitFlags.critDmg`。機率達 100% 即必定暴擊，超過部分在現行版無額外效果。詛咒覆蓋 LUK 時會扣回相應暴擊率。 [傷害管線](../../ro-survivors-ng/src/widgets/battle-arena/model/combat/damage-pipeline.ts#L440-L449) · [LUK 覆蓋](../../ro-survivors-ng/src/widgets/battle-arena/model/simulation/battle-skill-host.ts#L200-L216) |
| 例外 | 有 `burnCrit` 天賦時，燃燒的單獨判定使用 `stats.critChance + buffs.crit` 和 `stats.critMult`。毒與出血各有自己的計算。 [持續傷害](../../ro-survivors-ng/src/widgets/battle-arena/model/combat/damage-pipeline.ts#L745-L794) |

### 3.4 新版攻速與連擊

| 項目 | 現行規則及邊界 |
| --- | --- |
| 數值 | 新版以 `haste` 和技能冷卻表示速度，沒有 ASPD 欄位。每 AGI 提供約 0.6734 個百分點的全域 haste。全域 haste 同時影響普攻和主動技能。個別技能另加裝備、寶石或天賦對該技能的 CD 修飾。局內同技能 CD 升級量在非簡易模式經 `D(x; 0.5, 1.2)`。指定局內全域 haste 增量另用 `D(x; 0.8, 1.7)`。無盡之塔永久加速每階另加 2 個百分點。當 `x ≤ knee`，`D(x)=x`。超出時 `D(x)=knee+(x-knee)/(1+(x-knee)/(cap-knee))`。 [AGI 常數](../../ro-survivors-ng/src/entities/character/model/combat-constants.ts#L7) · [技能修飾](../../ro-survivors-ng/src/widgets/battle-arena/model/skills/skill-modifiers.ts#L69-L90) · [曲線定義](../../ro-survivors-ng/src/widgets/battle-arena/model/battle-constants.ts#L92-L106) · [遞減函式](../../ro-survivors-ng/src/widgets/battle-arena/model/battle-constants.ts#L390-L395) · [塔內加速](../../ro-survivors-ng/src/entities/tower/model/progress.ts#L65) |
| 冷卻與詠唱 | 設 `H = stats.haste + cdBonus + buffs.haste/100 + buffs.adrenaline/100`。冷卻 `C = max(120, round(1000 × cdBase / (1 + max(0,H))))` ms。技能可另加專屬延長，例如露天商店的運作時間。詠唱時間另外用 DEX 與 `castHaste` 計算。單體 DEX 100、範圍 DEX 150 可讓對應詠唱歸零。 [冷卻](../../ro-survivors-ng/src/widgets/battle-arena/model/skills/skill-modifiers.ts#L106-L120) · [專屬延長](../../ro-survivors-ng/src/widgets/battle-arena/model/skills/merchant-skill-casts.ts#L51) · [詠唱時間](../../ro-survivors-ng/src/entities/character/model/cast-time.ts#L6-L26) |
| 每秒次數 | 單槽冷卻下限名義上約 8.33 次／秒。現行 60 Hz 固定步會把 120 ms 量化成 8 步，瞬發且每次成功的單槽約 7.5 次／秒。各武器使用自身基礎冷卻。多發、命中回音和多槽同時運作可產生更多命中。目前沒有共用的每秒打擊上限。 [固定步](../../ro-survivors-ng/src/pages/battle/ui/battle.page.ts#L137-L138) · [推進技能槽位](../../ro-survivors-ng/src/widgets/battle-arena/model/skills/skill-executor.ts#L75) |
| 九擊與連段 | 新版 `combo` 計算擊殺。每次擊殺續接 3 秒。每 20 殺升一階。經驗／分數倍率上限 ×3，傷害倍率上限 ×1.30。擊殺數不受九次限制。本次查核未找到共用的普攻九擊上限或 Midgard 的雙子契約。 [擊殺入口](../../ro-survivors-ng/src/widgets/battle-arena/model/simulation/battle-monster-death.ts#L26) · [連擊更新](../../ro-survivors-ng/src/widgets/battle-arena/model/combat/combo-system.ts#L35-L61) · [倍率計算](../../ro-survivors-ng/src/widgets/battle-arena/model/battle-constants.ts#L508-L516) |

### 3.5 新版雙重詠唱與角色資訊

| 項目 | 現行規則及邊界 |
| --- | --- |
| 來源 | 戰鬥值是 `stats.doubleChance`。DEX 每點加 0.1 個百分點，LUK 每點加 0.05 個百分點。天賦、裝備、卡片、局內祝福 `b_double` 或 `g_might` 等若提供此欄，就加入同一值。無盡之塔永久雙重詠唱每階加 2 個百分點，最多 50 階。它的個別上限是 +100 個百分點，角色的其他來源仍可再加。一般回音直接讀整體戰鬥值。 [天賦與卡片](../../ro-survivors-ng/src/widgets/battle-arena/model/player/player-init.ts#L713-L788) · [DEX](../../ro-survivors-ng/src/widgets/battle-arena/model/player/player-init.ts#L928-L943) · [LUK](../../ro-survivors-ng/src/widgets/battle-arena/model/player/player-init.ts#L970-L977) · [局內祝福](../../ro-survivors-ng/src/widgets/battle-arena/data/battle-tables.data.json#L1965-L1979) · [塔內屬性](../../ro-survivors-ng/src/widgets/battle-arena/model/endless-tower.ts#L126-L134) · [塔內階級與增量](../../ro-survivors-ng/src/entities/tower/model/progress.ts#L40-L67) |
| 一般回音 | 成功施放後才判定。普攻可進入此路徑，Buff、Orbit 和 `noRepeat` 技能排除。非普攻可消耗疾風步保證一次回音。一般判定最多留一個回音，延後 250 ms。機率達 100% 則保證一次，超過後仍最多共施放兩次。以 `executeActiveSkill` 直接執行回音可重用落點和方向。回音略過 `releaseSkill` 的冷卻重設、施放完成鉤子和再次回音判定。冷卻短於回音延遲時，單一欄位可能被下一次回音覆寫。 [形成回音](../../ro-survivors-ng/src/widgets/battle-arena/model/skills/skill-executor.ts#L163) · [執行回音](../../ro-survivors-ng/src/widgets/battle-arena/model/skills/skill-executor.ts#L215) · [延遲常數](../../ro-survivors-ng/src/widgets/battle-arena/model/battle-constants.ts#L110-L111) |
| 命中和例外 | 真正命中的回音仍進傷害和命中鉤子。Hindsight、Auto Blitz 和普攻觸發祝福是具名路徑。本次未找到以一般鑲嵌卡管理通用自動施法的入口。露天商店的特定天賦用另一個機率，每批最多追加一顆膠囊。 [傷害與命中鉤子](../../ro-survivors-ng/src/widgets/battle-arena/model/simulation/battle-monster-damage.ts#L90) · [Hindsight 和 Auto Blitz](../../ro-survivors-ng/src/widgets/battle-arena/model/player/talent-hooks.ts#L569-L603) · [膠囊](../../ro-survivors-ng/src/widgets/battle-arena/model/simulation/battle-vending.ts#L97) |
| 介面 | 戰鬥角色資訊的「命中（追打）」取 `BattlePlayerStats.doubleChance` 乘 100 並取整。城鎮面板另用 `DerivedCombatStats.doubleChancePct`，目前直接格式化自己的加總，漏加戰鬥用的 DEX、LUK 換算。這兩個欄位都表示重複施放機率。命中目標的判定沿用原流程。 [局內分項](../../ro-survivors-ng/src/widgets/battle-arena/model/battle-stat-breakdown.ts#L64-L79) · [局內語系](../../ro-survivors-ng/public/locales/zh-tw/battle.json#L121) · [城鎮派生值](../../ro-survivors-ng/src/widgets/character-panel/model/character-panel.rules.ts#L262-L293) · [城鎮顯示](../../ro-survivors-ng/src/widgets/character-panel/ui/stats-tab.component.ts#L459-L467) |

## 4. FSD 結構

| 位置 | 職責與公開介面 |
| --- | --- |
| `entities/character/model` | 持有純粹的暴擊階級、普攻速度換算、多重施放分布及角色預覽所需結果。戰鬥與城鎮共用公式。從 `entities/character/index.ts` 提供必要的函式與型別。 |
| `pages/battle/model` | 依命中取實際暴擊率。按來源標記套用普攻溢出。排程額外施放與控制觸發。保留既有技能資料、傷害和命中管線。 |
| `pages/battle/lib`、`pages/battle/ui` | 依戰鬥事件顯示暴擊階級。把戰鬥摘要傳給角色資訊與傷害面板。 |
| `widgets/character-panel/model`、`widgets/character-panel/ui` | 區分來源總值和有效結果。城鎮只預覽可確定的加成。戰鬥顯示當前武器與有效結果。元件透過既有公開入口接收資料。 |
| `entities/run-session`、`entities/tower` | 若驗證確認存檔需要保存待執行回音，沿用現有資料入口驗證可選版本與欄位。 |

路由和依賴注入沿用既有流程。角色元件依賴角色實體公開 API。戰鬥頁組合角色、技能資料與視覺元件。

## 5. 資料模型

以下欄位是規格示意。機率及加速在運算中用小數比例。倍率使用乘數。UI 最後才轉成百分比。

```ts
interface OverflowCombatSummary {
  readonly inputCritChance: number;
  readonly oneTierCritMultiplier: number;
  readonly basicActionsPerSecond: number;
  readonly basicOverflowDamageMultiplier: number;
  readonly inputDoubleCastChance: number;
  readonly expectedCasts: number;
}

interface CastGroup {
  readonly id: number;
  readonly slotId: string;
  readonly origin: 'natural' | 'echo' | 'proc';
  readonly copyIndex: 0 | 1 | 2 | 3;
}
```

暴擊結果可增加 `critTier`，並導出既有的 `crit = critTier > 0`。一擊只寫一筆傷害事件。普攻槽位使用到期時間保存下一個受限攻擊。回音佇列保存群組、技能槽位、複本序號、方向或落點和到期時間。

角色、裝備和卡片的存檔繼續保存原始加成。溢出結果在戰鬥中重算。維持 `ro-survivors-save` v1 匯出格式。若現行模式保存待執行回音，將新增資料放進既有 `ro-survivors.run.v1.<id>` 的可選戰鬥資料。舊檔缺少 `overflowRules` 時，以舊規則繼續同一局。金字塔舊存檔的單筆回音仍走舊還原流程。新快照以選用的 `overflowRules: 1` 標記，並將回音保存於個別武器的選用資料。首次開新局才啟用已確認的新規則。塔重播使用既有的 `ro-survivors.tower-replays.v1` 本機紀錄。以現有規則辨識欄位或可選版本辨識新舊重播。重播依記錄版本使用相應規則，保留固定種子的可重現性。

### 5.1 與 my-ro-survivors 對照

| 項目 | 內容 |
| --- | --- |
| 現有位置 | `my-ro-survivors/src/pages/expedition/model/combat/damage-system.ts` 第 49–52 行、`skill-calculations.ts` 第 74–84 行、`skill-system.ts` 第 247 行。 |
| 已完成 | 舊版有一階暴擊、加速分母與一次回音排程。 |
| 與原作的差異 | 舊版回音用 200 ms 及技能修飾。現行 Angular 版回音用 250 ms，通用判定讀戰鬥角色值。 |
| 後端依賴 | 這三條結算路徑使用本機戰鬥狀態。 |
| 可參考的部分 | 可參考舊版排程和傷害來源拆分。本次 checkout 的 `my-ro-survivors/docs/architecture.md` 缺檔，架構依現行版的決策文件。 [架構決策](../../ro-survivors-ng/docs/architecture.md) |

### 5.2 建議規格 A：暴擊階級

1. 先依現行規則計出該擊原始暴擊率 `C = max(0, stats.critChance + buffs.crit + hitFlags.critBonus + blessCrit + sleepBonus)`。LUK 覆蓋在加總之前套用。保留舊判定所用的一次取樣 `u ∈ [0, 1)`。
2. 設 `j = floor(C)`、`r = C − j`。若 `u < r`，結果為第 `j+1` 階，否則為第 `j` 階。
3. 令 `B(0)=1`，第 1 階起用 `B(n)=n+0.50`。第 1 階為 1.50 倍。第 2 至 4 階分別為 2.50、3.50、4.50 倍。每再增加 100 個百分點，保證進下一階。暫不另加階級上限。
4. 令 `M = (stats.critMult + buffs.trueSight + hitFlags.critDmg) / 1.50`。新開局用 1.50 當角色基礎值再加上既有來源。舊續玩與舊重播保持 1.60 的基礎和單階判定。若往後新增明訂乘算的暴擊傷害加成，每個加成在來源層依分類作加總後，乘上對應的 `1 + 加成`。第 0 階保持 ×1。其餘階級用 `B(n) × M` 結算。既有增加 `critMult` 的詞綴、天賦、卡片和道具保留數值及曲線。例如既有的 `+0.20 critMult` 使第 1 階為 ×1.70，第 2 階約為 ×2.8333。若未來新增一項明訂 `×1.20` 的卡片，第 2 階基礎 ×2.50 會成為 ×3.00。
5. 在同一次傷害結算中套用倍率。照既有順序處理元素、頭目規模修正與取整。暴擊相關天賦、狀態與觸發每次命中最多作一次既有判定。暴擊階級只提高該次傷害。保留直接暴擊的既有吸血方式。

| 原始暴擊率 | 傷害階級分布 | 基礎期望倍率 |
| ---: | --- | ---: |
| 0% | 100% 普通傷害 | 1.00 |
| 50% | 50% 普通傷害，50% 第 1 階 | 1.25 |
| 100% | 100% 第 1 階 | 1.50 |
| 125% | 75% 第 1 階，25% 第 2 階 | 1.75 |
| 200% | 100% 第 2 階 | 2.50 |
| 250% | 50% 第 2 階，50% 第 3 階 | 3.00 |
| 300% | 100% 第 3 階 | 3.50 |

### 5.3 建議規格 B：普攻速度溢出

1. 用第 3.4 節的 `H` 計算目前武器普攻。先取套用遞減後、四捨五入及 120 ms 截斷前的 `Craw = 1000 × cdBase / (1 + max(0,H))`。令 `Fraw = 1000 / Craw`。例如匕首的基礎冷卻為 0.45 秒，總 haste 約 +221.43% 時達 140 ms。 [匕首技能資料](../../ro-survivors-ng/src/entities/skill/model/data/skill-specs.data.ts#L2821-L2838)
2. 取 RO ASPD 193 對應的 140 ms 作新版上限。令 `Fcap = 50/7 ≈ 7.14` 次／秒。若 `Fraw < Fcap`，沿用現行普攻排程。若達上限，以 140 ms 的持續節拍發動普攻。60 Hz 固定步保留剩餘時間，間隔混用 8 步與 9 步，使長期均值趨近上限。暫停、無有效目標、死亡或無法攻擊時清除累積欠量。一次更新最多發動一次到期的自然普攻。
3. 若 `Fraw > Fcap`，令 `k = 1 + min(2, 0.50 × (Fraw / Fcap − 1))`。其餘情形 `k=1`。10 次／秒的原始頻率在 7.14 次／秒發動普攻，每個自然普攻傷害乘 1.20。14 次／秒則乘 1.48。`k` 的建議上限是 3.00。
4. 只對自然普攻的直接命中套用 `k`。在普攻發動時計算並保存 `k`。投射物把值帶到命中。暴擊率仍在實際命中時計算。在最終傷害取整前乘一次。既有多目標、穿透與多彈仍照原技能資料發生。由普攻擦出的一次天賦副擊、區域傷害、反擊、持續傷害、自動施法及回音各有獨立來源，沿用各自倍率。已保留的原命中照常播放演出和判定觸發。溢出倍率本身只增加這次傷害的數值。
5. 傷害事件仍記原技能與實際命中次數。狀態傷害、反彈和副擊如由主擊取樣，使用同一次傷害計算在乘 `k` 前的結果。吸血保留原擊的現行結果。溢出新增部分只以新增的實際扣血量計算，避免對低血量目標放大溢傷回血。令 `D0` 為原擊傷害，`D` 為放大後傷害，`HP` 為命中前剩餘生命，新增吸血基底為 `max(0, min(D,HP) − min(D0,HP))`。
6. 角色資訊優先顯示每秒普攻次數及 `k`。若也顯示 RO 對照數字，使用 `ASPD等效 = 200 − 攻擊間隔(ms)/20`。顯示值最高 193，超出部分顯示倍率。溢出用未取整的 `Craw`，不要從 UI 反推。技能冷卻和詠唱保留既有欄位。

此案的 `k` 是傷害倍率。每個原有直接命中仍只提供一次自然普攻的觸發機會。若日後要引入 Midgard 的雙子契約或逐擊溢出，另行定義次數、共用上限與每批觸發預算。九擊上限只列為該方案的候選值。

### 5.4 建議規格 C：多重施放

1. 只在原本可回音且成功的自然施放判定。保持每次原施放消耗一次冷卻和施放資源。利用同一次機率取樣計算額外數量。
2. 設 `P = max(0, stats.doubleChance)`。第一段到 `T=1.00`。每再高 100 個百分點，增加一個額外施放單位。有效額外次數 `Eextra = min(3, P)`。設 `n = floor(Eextra)`，`r = Eextra − n`。一次施放額外執行 `n + (u < r ? 1 : 0)` 次。總施放次數期望值為 `1 + Eextra`，最多共四次。
3. 若本次消耗疾風步，至少保證一個額外施放。它仍只消耗一次。若 `P ≤ 1`，直接保留舊疾風步分支。一般回音在 `P ≤ 1` 時保留既有亂數取樣次數。若 `P > 1`，仍只取樣一次。資料變成百分比顯示後，不要用顯示值作判定。
4. 依序在自然施放後 250、500、750 ms 執行複本。為同一槽位保存多筆待執行複本。相同到期時間依自然施放順序與複本序號處理。每個複本照原技能規則選合法目標或使用鎖定的地面落點。若已無合法目標，依該技能的落點規則略過或執行。禁止另開一個冷卻、重扣資源或再加入一組複本。
5. 原施放與各複本各用既有傷害公式。預設每個複本的傷害權重 ×1.00。使用正常的命中和暴擊判定。沿用現有技能傷害、天賦、裝備詞條和持續區域規則。額外施放數本身不提供另一個全域增傷乘區。
6. 第一次回音保留現行命中行為，包含現有的 Hindsight 等合法觸發。新增的第二、第三個回音保留傷害、固有狀態及一次命中回饋。這兩個複本不觸發裝備或卡片自動施法，也不產生其他額外攻擊來源。由合法觸發產生的技能可依既有規則命中，但不可再排多重施放或再觸發另一個裝備／卡片自動施法。普通技能既有的專屬脈衝和多發仍按原規格。既有首次回音保留原吸血。新增複本的吸血以實際扣血量為基底。
7. 角色資訊將「命中（追打）」改為「多重施放率」。統一城鎮及戰鬥的 DEX、LUK 公式。顯示 `原始 150%`、`雙重 50%／三重 50%` 和 `期望 2.50 次`。技能提示在既有排除條件成立時顯示不適用。補齊五語系。

| 原始雙重詠唱率 | 總施放次數分布 | 期望 |
| ---: | --- | ---: |
| 50% | 單次 50%，雙重 50% | 1.50 |
| 100% | 雙重 100% | 2.00 |
| 150% | 雙重 50%，三重 50% | 2.50 |
| 200% | 三重 100% | 3.00 |
| 250% | 三重 50%，四重 50% | 3.50 |
| 300% 以上 | 四重 100% | 4.00 |

### 5.5 來源與統計

| 來源或功能 | 暴擊 | 普攻速度 | 多重施放 |
| --- | --- | --- | --- |
| 天賦、裝備詞綴與卡片 | 先在原欄位加總。傷害詞綴沿用倍率換算。暴擊鉤子依一次命中判定。 | 普攻套用全域 haste 和該武器的 CD 修飾。副擊與自動施法依自己的標記判定。 | 將現有的 `doubleChance` 加成送進共同機率。原有自動施法條件由觸發來源持有。 |
| 局內升級卡、祝福與增益 | `e_crit`、`e_critdmg` 等採原加成。技能傷害卡留在原技能乘區。技能特定暴擊率在單擊加入。 | CD 升級卡照原難度曲線，再以有效值算溢出。一般技能 CD 和 DEX 詠唱照現行流程。 | `b_double` 等增加機率。疾風步保證首次回音。施放完成鉤子只於自然施放執行。 |
| 吸血、傷害與擊殺 | 暴擊階級以一次傷害結算。擊殺只計一次。 | 溢出增加同一筆的實扣傷害。 `hits` 只計一次。 | 成功命中的每個複本有各自傷害事件，歸原技能。可加「回音」分項。未命中不記命中或吸血。 |
| 角色資訊及傷害提示 | 來源欄保留原始數字。有效分布另列。目標睡眠、特定技能及祝福條件在技能提示分開說明。 | 主欄用每秒普攻次數，另列上限及增傷倍率。裝備切換後立即重算。 | 來源欄加總原始機率。顯示分布與期望值，工具提示說明何種來源可追加。 |

### 5.6 代表配裝的 DPS 試算

數值用假設的配裝結果。武器及技能基礎冷卻取現行資料。稀有配裝和壓測組用來檢查閾值與上界，尚未驗證實際取得路徑。固定單一存活目標。每次成功直擊的非暴擊傷害為 100。火箭賢者以 DEX ≥100 令火箭術瞬發，每次取單發基準。先排除穿透、濺射、DoT、卡片自動施法、回音覆寫和吸血。如此可比較公式本身。

設 `Ecrit` 為暴擊倍率期望。現行值為 `1 + min(1,C) × (舊暴擊倍率−1)`。新版依第 5.2 節各階級加權。先以 1.50 加上同一組加成，故試算中的新版一階倍率比舊值低 0.10，再用它除以 1.50 算各階適用的比例。現行單槽頻率以 60 Hz 格點和現行 CD 下限計算。

- 現行 DPS 估值為 `100 × 現行頻率 × Ecrit舊 × (1 + min(1,P))`。
- 新版 DPS 估值為 `100 × 新版頻率 × Ecrit新 × (k + min(3,P))`。普攻的回音 `k=1`。主動技能整項 `k=1`。
- 高速組的現行回音使用理想值。因現行單一回音可能被覆寫，實測增幅可能比表中更高。回音佇列應獨立做 A/B 比對。

| 配裝情境 | 基礎 CD / 總 haste | 暴擊率 / 舊暴擊倍率 | 雙重詠唱率 | 現行 DPS | 新版 DPS | 變化 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 劍士入門，單手劍及少量 AGI 與 LUK | 0.98 s / +30% | 18% / ×1.60 | 10% | 158.97 | 156.39 | −1.62% |
| 刺客暴擊，匕首搭 LUK、暴擊詞綴和暴擊傷害道具 | 0.45 s / +100% | 125% / ×1.90 | 35% | 1,099.29 | 1,215.00 | +10.53% |
| 盜賊攻速，匕首搭 AGI、普攻 CD 寶石與加速 | 0.45 s / +350% | 35% / ×1.75 | 25% | 1,183.59 | 1,271.34 | +7.41% |
| 賢者火箭，高 DEX、雙重詠唱詞綴與局內祝福 | 6.00 s / +150% | 30% / ×1.80 | 150% | 103.33 | 126.04 | +21.98% |
| 混合壓測匕首，三種加成同時堆至高值 | 0.45 s / +530% | 250% / ×2.00 | 250% | 3,000.00 | 10,802.86 | +260.10% |

在攻速上限附近，舊版可能已到 7.5 次／秒。新版因上限較低，少量溢出可能暫時降低無回音的 DPS。例 `Fraw=7.5` 時，現行約 7.50 次／秒。建議方案約為 7.32 次傷害當量／秒，下降約 2.38%。若需保留該區間，測試 7.50 次／秒上限或提高斜率。高強度配裝可能同時放大殺怪速度、吸血和多目標傷害。無盡之塔可突破表格中的暴擊率與倍率，須另測高階塔內強化。建議在固定種子測 3 分鐘的單王和群怪場景。分別記錄 DPS、有效吸血、自動施法次數及每步事件峰值。若極端配裝達到現行 DPS 的 2 倍以上，先測第 9 節的削峰選項，再決定是否開放組合。

## 6. 相依

- **依賴**： [角色素質](../stats/PLAN.md)、[戰鬥](../battle/PLAN.md)、[技能](../skills/PLAN.md)、[天賦](../talents/PLAN.md)、[卡片](../cards/PLAN.md)、[局內道具](../run-items/PLAN.md)。
- **使用結果**： [角色資訊](../character-panel/PLAN.md)、[傷害統計](../dps-meter/PLAN.md)、[存檔](../run-snapshot/PLAN.md)、[無盡之塔](../endless-tower/PLAN.md)。

## 7. 遷移步驟

| 建議批次 | 工作 | 測試與驗收 |
| --- | --- | --- |
| 1　暴擊階級 | 在 `entities/character` 增加純計算。把暴擊階級接到 `pages/battle/model`。加上傷害事件與角色預覽。 | 驗證 0%、50%、100%、125%、200%、250%、300% 與增傷換算。用固定亂數斷言兩側等號。比對低於 100% 的既有傷害、擴充睡眠、LUK 覆蓋、持續傷害與頭目案例。 |
| 2　普攻攻速與溢出 | 在 `pages/battle/model` 接上限排程與增傷。讓角色資訊讀武器別的有效速度。 | 以 60 Hz 跑 60 秒。比對上限前的普攻相位、上限後的長期頻率、無目標恢復、武器差異、觸發數和過量傷害。用多目標、投射物與 BOSS 護衛做整合測試。 |
| 3　多重施放 | 以 `pages/battle/model` 處理排程、來源及原本的一次回音。與 `entities/run-session`、`entities/tower` 核對舊資料。補 `widgets/character-panel`、技能提示及五語系。 | 驗證 50% 至 300% 的分布、兩輪回音交錯、地面落點、無目標、疾風步、卡片與裝備觸發深度、存檔復原及舊重播。完成同一固定種子下的配裝前後實測。 |

## 8. 驗收條件

- [ ] 250% 暴擊率只會產生第 2 或第 3 階暴擊。各占 50%。第 1 階使用已決定的 ×1.50 基礎，並保留原本的亂數次數。
- [ ] 暴擊階級、攻速及多重施放資料由戰鬥和角色資訊共用。暫時增益和目標條件以額外說明呈現。
- [ ] 在上限後以正常速度連打同一目標 60 秒，單一自然普攻槽位應成功發動約 428 至 429 次。無目標時不累積欠量。原技能、回音與多發統計各有定義。
- [ ] 攻速溢出命中只寫一筆放大後的傷害和一次既有命中鉤子。逐一確認自動施法、狀態、音效、寵物、吸血和擊殺結果。
- [ ] 250% 雙重詠唱率的分布為三重 50%、四重 50%。依固定亂數驗證 100%、200%、300% 的精確邊界。新增回音不遞迴，也不覆寫其他施放的排程。
- [ ] 用可重現的五組配裝測拋射、範圍與單體攻擊。比較基準 DPS、吸血、觸發次數及 60 Hz 事件量。
- [ ] 既有角色匯入、局內續玩與舊塔重播成功。新錄製重播可重現階級和回音時序。重播保留規則版本。

## 9. 未解問題

| 決策 | 建議 | 其他選項及影響 |
| --- | --- | --- |
| 高階暴擊風險 | 第 1 階 ×1.50，第 2 階 ×2.50，第 3 階 ×3.50，之後每階 +1.00。既有加成比例換算。 |若高階塔內傷害過高，可另測第五階封頂。封頂會停止更高暴擊率的傷害成長。將既有來源的 +20 個百分點改讀為 ×1.20 會提高舊暴擊傷害。例如 ×1.60 變 ×1.92。 |
| 攻速上限 | 採 RO ASPD 193 的 140 ms 等效值。介面以 7.14 次／秒顯示，可再附等效 ASPD。 | 可選恰好 7.00 次／秒。若要保留現行實際節拍，可選 7.50 次／秒，並將該數值標記為新版上限。 |
| 溢出轉換 | 50% 線性效率，`k ≤ 3.00`。只對自然普攻套用一次增傷。 | 100% 線性可完整保留原始攻速的傷害當量，成長更陡。若要讓溢出真的多打，以 `floor(k)` 加小數機率決定次數，另設觸發預算。是否限制 9 擊須單獨確認。 |
| 多重施放門檻和倍率 | `T=100%`，每再 100 個百分點增加一個額外施放上限，最多共四次。預設複本 ×1.00。 | 若強組合超過平衡目標，可測 `T=125%`，保留 100% 保證雙重，100–125% 形成平台，再讓超過 125% 的部分以每 100 個百分點轉下一階。也可保留 `T=100%`，將新增的第二、第三個回音各降至 ×0.65。獨立增傷可作特定職業天賦另案評估。 |
| 裝備與卡片連鎖 | 保留舊回音已支援的觸發。禁止新增回音及自動施法來源開下一層。 | 可讓新增回音各擲一次允許清單內的裝備或卡片。此案需共用冷卻、每組上限及大量命中效能測試。 |
| 外部資料缺口 | 以第 3.2 節的官方可查範圍為準。 | Midgard 的通用暴擊率階級、ASPD 數值門檻和多重施放完整公式查無公開一手資料。 |

## 10. 使用者決定與偏離原作

| 日期 | 需求 | 和原作差異 | 實作 commit | 狀態 |
| --- | --- | --- | --- | --- |
| 2026-12-08 | 研究暴擊率、攻速與雙重詠唱的溢出。以 Midgard Survivors 為同類參考，以 RO 官方 ASPD 193「秒 7」為攻速參照。 | 原作採單階命中暴擊與一次回音。新版規格提出暴擊階級、普攻增傷及最多四重施放。門檻、倍率與觸發政策依下三列。 | [d75966b](https://github.com/sugky7302/ro-survivors/commit/d75966b12311713fcc84dc4cacb645e61adfce6d) | 已完成 |
| 2026-12-08 | 暴擊階級：使用者選擇第 1 階 ×1.50、第 2 階 ×2.50、第 3 階 ×3.50，之後每階 +1.00；暴擊傷害加成依比例放大各階（`M = 現行暴擊倍率 ÷ 1.50`）。 | 原作與現行版一階暴擊為 ×1.60，現有角色的單階暴擊傷害會略為下降。 | [18a8974](https://github.com/sugky7302/ro-survivors/commit/18a8974ed58cac44e1c332602b52de392656a359) | 已完成 |
| 2026-12-08 | 普攻速度：使用者選擇建議規格 B。普攻上限 140 ms（ASPD 193 等效，每秒約 7.14 次），溢出以 50% 效率轉成自然普攻傷害倍率，最多 ×3.00。 | 原作沒有普攻上限與溢出轉換。 | [18a8974](https://github.com/sugky7302/ro-survivors/commit/18a8974ed58cac44e1c332602b52de392656a359) | 已完成 |
| 2026-12-08 | 多重施放：使用者選擇建議規格 C。門檻 100%，每多 100% 多一次，最多共四次；複本傷害 ×1.00；第 2、3 個新增複本不觸發裝備或卡片自動施法。 | 原作最多一次回音。 | [18a8974](https://github.com/sugky7302/ro-survivors/commit/18a8974ed58cac44e1c332602b52de392656a359) | 已完成 |
| 2026-12-09 | 三重與四重施放各在玩家頭上提示一次。字色依主題採稀有與史詩品質色。高階暴擊加驚嘆號、放大，並由原色經橘轉紅。 | 原作雙重施放沒有提示文字。第三、四重提示使用五語系。第二階起加等於階級數的驚嘆號。第五階達紅色，第八階達字級及驚嘆號上限。 | 待提交 | 已實作（第 248 批） |
| 2026-12-09 | 暴擊沿用舊公式：第 n 階倍率 =（n + 0.5）×（暴擊傷害倍率 ÷ 1.5），使用者以「加成比較低」為由，不採用「基礎倍率 ×（1 + 暴擊傷害加成）」。角色資訊的暴擊傷害改以 0% 為基準，暴擊效益最多三位小數，顯示值與戰鬥值一致。 | 戰鬥公式不變，舊續玩與塔樓重播不受影響。 | 待提交 |  |
| 2026-12-09 | 普攻溢出：戰鬥規則維持（普攻間隔下限 140 ms＝ASPD 193，超出以 50% 效率轉成普攻傷害倍率，最多 ×3）。角色資訊不再有獨立的溢出倍率列，改在攻擊速度總計後補「 \| 普攻 Nx」，只在有溢出時顯示。 | 使用者與 t2g 討論後決定；顯示由第 304 批（c92948f）實作。 | c92948f |  |
| 2026-12-09 | 角色資訊的 ASPD 分項把自身 AGI 的加速算進「角色自帶」，裝備與其他加速分列。 | 原作沒有角色資訊視窗。普攻間隔公式（cdBase × 1000 ÷ (1 + 總加速)）與 140 ms 上限不變。 | 待提交 | 已交件（第 314 批） |
