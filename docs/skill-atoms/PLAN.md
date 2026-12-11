# 技能原子化與 JSON 編輯規格

狀態為提案。現況以 `66c99ca4` 為基準。實作前須確認第 9 節的待決事項。

## 1. 目標與邊界

把技能的施放、飛行、落點、傷害、狀態和召喚拆成可重用的動作。技能設計者可以在 JSON 組合動作。天賦、鑲嵌、詞綴、符文、神祇與局內強化卡可以改數值或增加動作。相同技能 ID 繼續共用名稱、圖示、等級曲線、技能池及存檔欄位。

| 用語 | 契約 |
| --- | --- |
| 技能程式 | 一次施放的動作樹與事件鉤子。技能槽仍負責詠唱、冷卻、回音與等級。 |
| 原子 | 有固定輸入、輸出和副作用的動作。原子可交給排程器，按模擬時間完成。 |
| 事件鉤子 | 對已結算事件執行一段子樹。以訂閱範圍、來源、實體及次數約束觸發。 |
| 修飾器 | 在編譯時對穩定節點 ID 或能力標籤使用 `patch`、`wrap` 或 `append`。 |
| 行為樹 | 首領按戰況選取動作和決定階段。首領行為樹的 `Action` 可呼叫原子或技能程式。 |

JSON 放在 `entities/skill/data/`。技能域公開入口提供已驗證的技能程式。首領域可在自己的資料檔引用共用動作格式。跨域原子型別、schema 與值型別放在 `shared/lib/combat-action/`。執行器與模擬器的 adapter 放在 `pages/battle/model/`。原子只經 adapter 查找目標、寫入戰鬥狀態和發事件。編譯器驗證素材、語系 key 與跨表 ID。技術識別碼保持英文。顯示名稱沿用 `public/locales/<語系>/<領域>.json`。

## 2. 現況與遷移清冊

`skill-executor.ts` 有 3,284 行。共有 78 個 `case`。其中 58 個在 `executeDedicatedSkill`，8 個在共用技能類型分支，其餘 12 個處理地面中心、預覽範圍與詠唱時間。專屬函式本體含 1,262 行。 [技能執行器](../../ro-survivors-ng/src/widgets/battle-arena/model/skills/skill-executor.ts)

| 分類 | 數量 | 計數方式 |
| --- | ---: | --- |
| 主動技能規格 | 168 | `skill-specs.data.json` 的 `active`。單體 35、範圍 46、控制 8、投射物 25、增益 27、多段 9、區域 14、環繞 4。 |
| 現有專屬分支或專屬引用 | 98 | 58 個有自己的 `case`。34 個在執行器另有具名引用。6 個只在模擬器、神祇或技能音效程式另有具名引用。以技能 ID 去重。 |
| 可由共用原型試遷移 | 70 | 168 − 98。例如 `atk_rod`、`arrow_shower`、`arrow_vulcan`。須以事件比較確認各技能的共用欄位和音效資料涵蓋所有路徑。 |
| 額外二轉主動技能 | 2 | `sightrasher`、`endow_quake` 由 S2 專用 JSON 與 `executeSecondJobSkill` 處理，位於 168 筆之外。 |
| 被動技能規格 | 31 | 可提供修飾器或獨立鉤子。施放清冊的分母為主動技能 168＋2。 |

以上是靜態分流。以 TypeScript AST 數各函式的 `CaseClause`，再取指定五個執行檔內符合主動技能表的字串常值與 S2 資料的兩個 ID。包含音效或預覽引用，所以 98 筆是需要人工核對的保守數目。命名只出現在資料映射的項目可移入參數。隱含於共用原型或透過資料引用的特殊行為，也要由回歸測試補抓。原始登錄表另有 199 筆，其中 52 筆標記 `isCustomOnFire`，52 筆均已包含在 98 筆內。 [技能規格](../../ro-survivors-ng/src/entities/skill/data/skill-specs.data.json) · [登錄表](../../ro-survivors-ng/src/entities/skill/data/skill-registry.data.json) · [二轉執行器](../../ro-survivors-ng/src/widgets/battle-arena/model/skills/second-job-casts.ts)

`skill-specs` 提供原型與基礎數值。 `skill-levels` 有 95 組以技能 ID 查詢的曲線。 `skill-registry` 提供執行分類、出手條件等資訊。 `skill-pools` 有 9 個職業池。 `second-job-skills` 保存兩個已核可的二轉技能設定。新增技能程式引用這些資料。重複數值由編譯器報錯，避免在兩份 JSON 各維護一份倍率。

| 修飾來源 | 目前進入戰鬥的方式 | 遷移對應 |
| --- | --- | --- |
| 天賦 | `talent-effects` 產生逐階修正。 `player-init` 合併技能修正、命中旗標、`ext`、起始技能與習得項目。 | 技能數值使用 `patch`，能力或命中後效果用 `wrap`／`append`。習得與技能池繼續由原入口處理。 |
| 神祇 | `deityRank` 與 `skill-deity-effects` 進入專屬分支。雷擊連鎖與聖靈充能另受 `deityCombatRules` 控制。 | 裝載已解鎖的修飾器。連鎖、計數器與額外事件各走明定契約。 |
| 裝備詞綴與有效等級 | `player-init` 組成 `skillMods`、`equipmentSkillMods` 與 `forgeSkillAffixes`。 `computeEffectiveSkillMod` 按技能、標籤與命中元素折算。 `sharedSkillUpgrades` 在局內共用箭術成長後，套用指定技能最多 +1 的裝備等級。 | 詞綴延用原分組結算。將有效等級交給曲線查詢，保留原有等級上限與四捨五入位置。 |
| 鑲嵌 | 卡片在 `player-init` 加屬性。寶石分固定屬性、指定技能傷害與冷卻／範圍／射程／穿透。雙手武器有原有倍率。 | 保留鑲嵌資格與倍率。技能專屬效果轉成 `patch` 或有能力限制的鉤子。 |
| 符文 | `activeRuneWord` 判定符文之語。 `collectRuneEffects` 把技能效果加入 `forgeSkillAffixes`。 | 沿用合法性判定與符文版本旗標。效果透過相同的數值與鉤子通道進入。 |
| 局內強化卡 | `applySkillUpgrade` 累積 `slot.mods` 與 `history`。實戰、提示和選卡共用有效修正。 | 以既有歷史重建 `patch`。卡片標籤、預覽、實算與續玩讀取同一份結果。 |
| 傳說／遺物 | 第 389 批已實作 T1～T7 掉落詞綴。傳說與遺物效果排在裝備計畫第 4 階段。 | 傳說數值偏向 `patch`。裂空、霜棺等玩法改變可分別用 `wrap` 與 `append`。 |

[天賦](../../ro-survivors-ng/src/widgets/battle-arena/model/talent-effects.ts) · [戰前屬性](../../ro-survivors-ng/src/widgets/battle-arena/model/player/player-init.ts) · [神祇效果](../../ro-survivors-ng/src/widgets/battle-arena/model/skills/skill-deity-effects.ts) · [裝備效果計畫](../equipment-tiering/PLAN.md#8-裝備效果)

## 3. 原子與組合契約

### 3.1 執行與事件

所有原子接受同一份施放上下文。欄位含 `actorId`、`ownerId`、`castId`、來源技能與節點 ID、陣營、目標或座標、施放時修正值、戰鬥時間與 RNG 介面。長時間任務可保存整數實體 ID 和座標。原子最多回傳 `Success`、`Failure` 或 `Running` 和定型輸出。 `Failure` 不會撤銷已提交的動作。選目標、資源和冷卻等前置條件應放在首次有副作用的原子之前。

事件收集器以固定順序記錄 `castId`、`nodeId`、`ownerId`、`targetId`、模擬步序、當步次序、受影響實體的凍結快照及觸發來源。最後一擊以既有傷害流程歸屬。事件的快照只保存鉤子所需欄位。以 `event.id` 去重，並保存同一因果鏈的 `rootCauseId`。範圍傷害逐目標各發一次命中事件。浮字補段、預留傷害、未命中和靜默移除各自使用獨立訊號。音效、特效與首領預警以現有呈現事件投遞。

| 動作 | 參數與輸入 | 輸出與事件 |
| --- | --- | --- |
| `SelectTargets` | 選取模式、射程、上限、額外名額與最少數。可使用首領指定目標或既有優先層級。 | 依規則排序的目標 ID 列表。不足最少數回傳 `Failure`。 |
| `ResolvePoint` | 中心來源、後備選取方式、最大距離。先讀詠唱鎖定點，再按資料查目標。 | 世界座標。無合格點時回傳 `Failure`。 |
| `Emit` | 投射物或延遲命中型態、起點、方向／目標、傷害、元素、飛行時間或速度、碰撞規則、生命期。延遲命中可設定追蹤、飛行前後換目標與傷害預留。 | 投射物／排程識別碼。發射記錄，落地由傷害流程發命中事件。 |
| `Area` | 圓、扇、線或環形參數。指定中心、半徑、排序和選取上限。可用預先生成的散布點。 | 當下合格的目標列表。純查詢，命中前仍按既有規則確認目標。 |
| `Damage` | 目標、元素、來源、傷害額、傷害口徑與命中旗標。 | 命中時發 `HitResolved`。該次造成死亡時再發 `KillResolved`。由原傷害流程控制取整與獎勵。 |
| `Pulse` | 第一波延遲、間隔、波數與子樹。可指定每波橢圓散布和數字累計。 | 按到期時刻執行各波。輸出波序與中心。終止時取消未執行的波。 |
| `Chain` | 起始命中、跳數、一次跳距、各跳倍率、已訪集合及同層選取規則。 | 傳回跳擊序列。每跳走傷害流程。觸發來源標記為 `chain`，由鉤子條件控制再觸發。 |
| `Summon` | 實體種類、模板、位置、數量、上限和生命期。區域模式還有第一跳、間隔及目標判定。 | 發 `Summoned`，保存擁有者與到期時間。 |
| `ApplyStatus` | 效果 ID、持續毫秒、數值、目標、免疫、刷新／層數策略。含增益與異常。 | 結算後發 `StatusApplied`；被擋住時發獨立結果。 |
| `Heal` | 目標、固定或最大 HP 比例、治療修正及上限。 | `Healed` 發實補值；零回復是否出事件沿用既有流程。 |
| `Move`／`Dash` | 實體、目標點、距離、步進時間、地形與碰撞策略。可設定路徑命中子樹。 | 回傳最後座標與完成原因。撞牆、取消、抵達各有明確結果。 |
| `ConsumeCounter` | 擁有者、已登錄計數器 ID、扣除量或全部。 | 回傳消耗量。計數器可為 0。按模擬步內固定順序更新。 |
| `Visual`／`Sound`／`CastCue` | 素材或音效 ID、位置、半徑、時長與音效變體索引。 `CastCue` 可定朝向與浮字序列。 | 提交呈現事件。遊戲判定繼續以原子和模擬時間為準。 |
| `Delay`／`Repeat` | 延遲或有限次數及子樹。 `Repeat` 可逐次等待完成，或預先排定各次啟動偏移。起點與間隔都是 0 時，按索引在當刻啟動。 | 延遲中回傳 `Running`。取消時回收子任務與所有綁定。 |
| `ForEachTarget` | 目標列表、遍歷上限、子樹，以及是否等待其完成。 | 按列表順序綁定 `target` 與索引。可共用目標的頭目優先序。空列表直接成功。 |
| `Condition` | 定型條件、成功子樹與可省略的失敗子樹。 | 純判定。沒有匹配子樹時沿用條件結果。若使用 `onFalse: "skip"`，條件不符合時回傳 `Success`，繼續同層後續動作。 |
| `OnHit`／`OnKill`／`OnExpire` | 應用範圍、事件來源、事件條件、作用次數、冷卻、子樹。 | 在事件結算後追加子樹。 `OnExpire` 要明定自然到期、命中消耗或取消等原因。 |

### 3.2 組合與排程

- `Sequence` 按陣列順序推進。子節點 `Running` 時保留索引。 `Parallel` 同一模擬步按陣列索引推進，第一版採全部成功才成功。子節點失敗時取消其餘仍綁定的任務。兩者都使用同一個事件排序規則。
- 多目標及多段可以先註冊全部任務，之後才推進模擬。 `join: "scheduled"` 在註冊成功後即回傳成功，`join: "finished"` 等所有子任務完成。當刻執行與 `Delay(0)` 下一排程階段分開。元素箭以目標外層、每發內層的順序登錄。雷暴術先登錄各波，再送施放事件。
- `OnHit` 訂閱真正命中的來源實體。 `OnKill` 在死亡前狀態已凍結，且擊殺歸屬確認後觸發。 `OnExpire` 使用同一實體的一次性結束訊號。事件鉤子按附掛順序將動作寫入目前階段的尾端工作佇列。禁止遞迴同步呼叫。
- 子動作繼承施放者、元素、`castId` 與因果鏈。需要保留原傷害來源時，使用已核可的傷害口徑。重觸發規則依來源標記、鉤子 ID 與事件 ID 判定。限額檢查須在扣資源與排程前完成。

## 4. JSON 格式與完整範例

### 4.1 資料形狀

一份文件只含一個程式版本和一棵施放樹。`schemaVersion` 表示格式，`revision` 表示行為資料版本。玩家程式的 `id` 對應技能 ID。首領程式的 ID 使用 `首領ID.招式ID`。下列 Zod 4 草案覆蓋本節及第 5 節的全部範例。第 3 節其他原子依各自欄位新增 strict 分支。開發時用 `z.toJSONSchema()` 產生 JSON Schema。JSON 編輯器與建置使用同一來源。已合併的第 385 批將目標數、每目標發數、穿透分為三個通道。新規則逐目標發射，舊重播按歷史旗標走單一方向與原穿透算法。參照以 `$` 起首，只能讀取編譯器核可的資料欄。數值可用 JSON 數字或同型別參照。時間單位為 ms，距離用世界單位，倍率以 1 為基準。

```ts
import { z } from 'zod';

const id = z.string().regex(/^[A-Za-z][A-Za-z0-9_.-]*$/);
const ref = z.string().regex(/^\$[A-Za-z][A-Za-z0-9_.]*$/);
const num = z.union([z.number().finite(), ref]);
const nonnegative = z.union([z.number().nonnegative().finite(), ref]);
const count = z.union([z.number().int().positive(), ref]);
const ms = z.union([z.number().int().nonnegative(), ref]);
const test = z.discriminatedUnion('op', [
  z.strictObject({ op: z.literal('AtLeast'), value: num, min: num }),
  z.strictObject({ op: z.literal('GreaterThan'), value: num, min: num }),
  z.strictObject({ op: z.literal('NonEmpty'), list: ref }),
  z.strictObject({ op: z.literal('HadStatus'), status: id }),
]);
const join = z.enum(['scheduled', 'finished']);

/** 建立有穩定識別碼和專用參數的原子結構。 */
function atom<T extends string, S extends z.ZodRawShape>(type: T, shape: S) {
  return z.strictObject({ id, type: z.literal(type), params: z.strictObject(shape) });
}

const node: z.ZodType = z.lazy(() => z.discriminatedUnion('type', [
  z.strictObject({ id, type: z.literal('Sequence'), children: z.array(node).min(1) }),
  z.strictObject({ id, type: z.literal('Parallel'), children: z.array(node).min(1) }),
  z.strictObject({ id, type: z.literal('Repeat'), count, firstMs: ms,
    gapMs: ms, index: id, join, child: node }),
  z.strictObject({ id, type: z.literal('ForEachTarget'), targets: ref, join,
    offset: z.enum(['none', 'elementBoltV1']).default('none'), child: node }),
  z.strictObject({ id, type: z.literal('Pulse'), center: ref, count, firstMs: ms,
    gapMs: ms, series: z.boolean(), join,
    scatter: z.strictObject({ radius: nonnegative, yScale: nonnegative }).optional(), child: node }),
  z.strictObject({ id, type: z.literal('Condition'), test, then: node, else: node.optional(),
    onFalse: z.enum(['failure', 'skip']).default('failure') }),
  atom('SelectTargets', { mode: z.enum(['nearest', 'random']), range: nonnegative,
    count, min: count, extraCount: nonnegative.optional(), out: id }),
  atom('ResolvePoint', { source: z.literal('castLockOrNearest'), range: nonnegative, out: id }),
  atom('CastCue', { aim: ref, series: z.enum(['none', 'groupedFlight']).default('none') }),
  atom('Emit', { mode: z.enum(['projectile', 'timedStrike']), target: ref.optional(),
    from: ref.optional(), amount: num, element: z.union([id, ref]), flightMs: ms.optional(),
    launchFx: id.optional(), launchSound: id.optional(), soundIndex: nonnegative.optional(),
    impactSound: id.optional(), retarget: z.strictObject({
      launchRange: nonnegative, impactRange: nonnegative, reserveRatio: nonnegative,
      rule: z.literal('elementBolt'),
    }).optional(),
    profile: z.enum(['splitInherited']).optional(), heading: ref.optional(), angleDeg: num.optional(),
    scale: nonnegative.default(1), originTag: z.enum(['split', 'primary']).default('primary') }),
  atom('Area', { shape: z.literal('circle'), center: ref, radius: nonnegative,
    order: z.enum(['field', 'priority']), out: id }),
  atom('Damage', { target: ref, amount: num, scale: nonnegative.default(1),
    element: id, critical: z.enum(['normal', 'never']).default('normal') }),
  atom('ApplyStatus', { recipient: ref, status: id, value: num, durationMs: ms }),
  atom('ConsumeCounter', { counter: id, amount: z.literal('all'), out: id }),
  atom('Summon', { mode: z.literal('groundZone'), origin: ref, radius: nonnegative,
    jitter: z.strictObject({ x: nonnegative, y: nonnegative }),
    durationMs: ms, firstTickMs: ms, tickMs: count,
    nearestTargetDelayMs: ms, damage: nonnegative, element: id, visual: id }),
  atom('Visual', { cue: id, at: ref, durationMs: ms, radius: nonnegative }),
  atom('Sound', { cue: id, variantIndex: nonnegative.optional() }),
]));
const program = z.strictObject({ $schema: z.string().optional(), schemaVersion: z.literal(1), id, revision: z.number().int().positive(), root: node });

const event = z.strictObject({
  type: z.enum(['OnHit', 'OnKill', 'OnExpire']),
  limit: z.enum(['oncePerProjectile', 'oncePerEvent']),
  source: z.enum(['primary', 'ownerSkill']),
  required: test.optional(), cooldownMs: z.number().int().nonnegative().optional(),
  action: node,
});
const patch = z.strictObject({ node: id, channel: id, op: z.enum(['add', 'multiply', 'set']), value: num });
const selector = z.union([
  z.strictObject({ skill: id }),
  z.strictObject({ tag: id, nodeType: z.literal('Emit'), mode: z.literal('projectile') }),
  z.strictObject({ scope: z.literal('owner') }),
]);
const common = { $schema: z.string().optional(), schemaVersion: z.literal(1), id, selector,
  source: z.strictObject({ type: z.enum(['talent', 'affix', 'socket', 'rune', 'card', 'deity', 'legendary', 'relic']), id }) };
const modifier = z.discriminatedUnion('op', [
  z.strictObject({ ...common, op: z.literal('patch'), patch }),
  z.strictObject({ ...common, op: z.literal('wrap'), hook: event }),
  z.strictObject({ ...common, op: z.literal('append'), hook: event }),
]);
```

編譯前驗證節點 ID 在程式內唯一，參照型別與範圍有效，巢狀深度和最大工作量可界定。每種原子另外驗證條件欄位。`timedStrike` 要有目標、飛行時間及傷害。`projectile` 要有方向或已登錄的發射樣式，並指定來源與碰撞。`OnKill` 的狀態以事件快照為準。匯入錯誤回報檔名、JSON 路徑、技能 ID、節點 ID 及不合規值。

範例用既有純函式填入 `$params.*`。依技能、模式與等級讀取 `skill-specs`、`skill-levels`、天賦、裝備與卡片。常用欄位見下表。其他 `$` 參照由輸出欄位、事件快照或迴圈綁定提供。

| 欄位 | 綁定方式 |
| --- | --- |
| 共用 | `$actor` 取施放者，`$target` 取目前迴圈目標，`$event.*` 取當前事件快照。`$params.rawDamage` 取既有傷害入口的原始值。 |
| 火箭術 | `reach` 沿用直接射程基值 380。`targets` 走原有目標名額。`burst` 走逐等級火箭發數與有效等級。`boltSoundIndex` 以施放序號加發射序號計算並輪替三種出手音。 |
| 雷暴術 | `castReach` 按地面施放查詢套用預設 360。`radius` 取命中半徑 54，`scatterRadius` 取 Lv 1 散布半徑 114，兩者各按既有範圍倍率折算。`pulses` 由 7 波加上次數修正。 |
| 聖靈召喚 | `reach` 基值 420。`targets` 取既有目標名額。`burst` 由有效等級對應 3–10 發。`ConsumeCounter` 在既有相容旗標開啟時清空充能並回傳。舊模式回傳 0。 |
| 天使之賜福 | `blessingDamage` 取相應有效階級的增傷。`blessingMs` 為 12,000 × 原有期間倍率後取整。`blessHaste` 取 `ext` 的倍率。`deityRank` 取現有階級。`clementiaRegen` 按 `(1.5 + 0.25 × (階級 − 1)) × (1 + MATK ÷ 150)`。 |
| 召喚植物 | `floraCount` 為 1 加既有次數修正。`floraRadius` 為 170 × 原有範圍倍率。`floraMs` 為 14,000 × 期間倍率後取整。`floraDamage` 為 16 × 既有技能傷害倍率。 |

#### 火箭術 `firebolt`

一次取得目標。以施放序號、目標 ID 與順序錯開目標，群內維持 100 ms。發射先判定備援目標，再結算 450 ms 延遲命中。`elementBolt` 相容設定讀取 `deadTargetMultiHitRules`，決定追蹤、預留與落點備援。命中音透過既有命中流程發出。

```json
{
  "schemaVersion": 1,
  "revision": 1,
  "id": "firebolt",
  "root": {
    "id": "fire.cast", "type": "Sequence",
    "children": [
      { "id": "fire.targets", "type": "SelectTargets", "params": { "mode": "random", "range": "$params.reach", "count": "$params.targets", "min": 1, "out": "targets" } },
      { "id": "fire.cue", "type": "CastCue", "params": { "aim": "$targets.first", "series": "groupedFlight" } },
      {
        "id": "fire.each", "type": "ForEachTarget", "targets": "$targets", "offset": "elementBoltV1", "join": "scheduled",
        "child": {
          "id": "fire.burst", "type": "Repeat", "index": "shotIndex", "count": "$params.burst", "firstMs": 0, "gapMs": 100, "join": "scheduled",
          "child": { "id": "fire.emit", "type": "Emit", "params": {
            "mode": "timedStrike", "target": "$target", "amount": "$params.rawDamage", "element": "fire",
            "flightMs": 450, "launchFx": "fx_firebolt", "launchSound": "fireBoltCast", "soundIndex": "$params.boltSoundIndex",
            "impactSound": "ef_firehit", "retarget": { "rule": "elementBolt", "launchRange": 180, "impactRange": 450, "reserveRatio": 0.9 }
          } }
        }
      }
    ]
  }
}
```

#### 雷暴術 `thunderstorm`

鎖定地面中心。每波在排程執行時取用兩筆既有亂數，決定橢圓落點。每道有命中的落雷輪替一次命中音效。每個目標再交給傷害流程。浮字沿用同一施放序列。

```json
{
  "schemaVersion": 1,
  "revision": 1,
  "id": "thunderstorm",
  "root": {
    "id": "storm.cast", "type": "Sequence",
    "children": [
      { "id": "storm.center", "type": "ResolvePoint", "params": { "source": "castLockOrNearest", "range": "$params.castReach", "out": "center" } },
      { "id": "storm.visual", "type": "Visual", "params": { "cue": "fx_thunderstorm", "at": "$center", "radius": "$params.radius", "durationMs": 1000 } },
      { "id": "storm.sound", "type": "Sound", "params": { "cue": "magician_thunderstorm" } },
      {
        "id": "storm.pulse", "type": "Pulse", "center": "$center", "count": "$params.pulses", "firstMs": 200, "gapMs": 160, "series": true, "join": "scheduled",
        "scatter": { "radius": "$params.scatterRadius", "yScale": 0.7 },
        "child": {
          "id": "storm.wave", "type": "Sequence",
          "children": [
            { "id": "storm.area", "type": "Area", "params": { "shape": "circle", "center": "$pulse.center", "radius": "$params.radius", "order": "field", "out": "enemies" } },
            { "id": "storm.heard", "type": "Condition", "onFalse": "skip", "test": { "op": "NonEmpty", "list": "$enemies" },
              "then": { "id": "storm.hitSound", "type": "Sound", "params": { "cue": "thunderstormImpact", "variantIndex": "$pulse.index" } } },
            { "id": "storm.each", "type": "ForEachTarget", "targets": "$enemies", "join": "finished",
              "child": { "id": "storm.damage", "type": "Damage", "params": { "target": "$target", "amount": "$params.rawDamage", "element": "wind" } } }
          ]
        }
      },
      { "id": "storm.cue", "type": "CastCue", "params": { "aim": "$actor.facing" } }
    ]
  }
}
```

#### 聖靈召喚 `soul_strike`

使用本次施放的靈魂充能增加目標名額。各目標用同一套 150 ms 分段時程。出手放飛行視覺，250 ms 後落地。目標在飛行中死亡時跳過該段，保留既有數字序列規則。原流程先消耗充能再查目標。遷移測試須鎖定無目標時的結果。

```json
{
  "schemaVersion": 1,
  "revision": 1,
  "id": "soul_strike",
  "root": {
    "id": "soul.cast", "type": "Sequence",
    "children": [
      { "id": "soul.charge", "type": "ConsumeCounter", "params": { "counter": "soulCharge", "amount": "all", "out": "soulBonus" } },
      { "id": "soul.targets", "type": "SelectTargets", "params": { "mode": "nearest", "range": "$params.reach", "count": "$params.targets", "extraCount": "$soulBonus", "min": 1, "out": "targets" } },
      { "id": "soul.cue", "type": "CastCue", "params": { "aim": "$targets.first", "series": "groupedFlight" } },
      { "id": "soul.sound", "type": "Sound", "params": { "cue": "ef_soulstrike" } },
      {
        "id": "soul.each", "type": "ForEachTarget", "targets": "$targets", "join": "scheduled",
        "child": {
          "id": "soul.burst", "type": "Repeat", "index": "shotIndex", "count": "$params.burst", "firstMs": 0, "gapMs": 150, "join": "scheduled",
          "child": { "id": "soul.emit", "type": "Emit", "params": {
            "mode": "timedStrike", "target": "$target", "amount": "$params.rawDamage", "element": "ghost",
            "flightMs": 250, "launchFx": "fx_soul_strike", "impactSound": "ef_hit2"
          } }
        }
      }
    ]
  }
}
```

#### 天使之賜福 `blessing`

施放者先獲得增傷。天賦啟用時加速，神祇啟用時再附持續回復。每項增益各保留原有效果 ID 與刷新規則。

```json
{
  "schemaVersion": 1,
  "revision": 1,
  "id": "blessing",
  "root": {
    "id": "bless.cast", "type": "Sequence",
    "children": [
      { "id": "bless.damage", "type": "ApplyStatus", "params": { "recipient": "$actor", "status": "blessing", "value": "$params.blessingDamage", "durationMs": "$params.blessingMs" } },
      { "id": "bless.learned", "type": "Condition", "onFalse": "skip", "test": { "op": "GreaterThan", "value": "$params.blessHaste", "min": 0 },
        "then": { "id": "bless.haste", "type": "ApplyStatus", "params": { "recipient": "$actor", "status": "haste", "value": "$params.blessHaste", "durationMs": "$params.blessingMs" } } },
      { "id": "bless.divine", "type": "Condition", "onFalse": "skip", "test": { "op": "AtLeast", "value": "$params.deityRank", "min": 1 },
        "then": { "id": "bless.regen", "type": "ApplyStatus", "params": { "recipient": "$actor", "status": "regen", "value": "$params.clementiaRegen", "durationMs": "$params.blessingMs" } } },
      { "id": "bless.visual", "type": "Visual", "params": { "cue": "fx_blessing", "at": "$actor.point", "radius": 70, "durationMs": 600 } },
      { "id": "bless.sound", "type": "Sound", "params": { "cue": "ef_blessing" } },
      { "id": "bless.cue", "type": "CastCue", "params": { "aim": "$actor.facing" } }
    ]
  }
}
```

#### 召喚植物 `summon_flora`

附近有敵人才可施放。每株抽一個角度，沿施放者周圍長短軸 60／45 放置。建立區域後第 400 ms 開始選目標。後續每 900 ms 再選取，選定後延遲 200 ms 結算原有單目標命中。

```json
{
  "schemaVersion": 1,
  "revision": 1,
  "id": "summon_flora",
  "root": {
    "id": "flora.cast", "type": "Sequence",
    "children": [
      { "id": "flora.enemies", "type": "SelectTargets", "params": { "mode": "nearest", "range": 350, "count": 1, "min": 1, "out": "enemies" } },
      {
        "id": "flora.repeat", "type": "Repeat", "index": "floraIndex", "count": "$params.floraCount", "firstMs": 0, "gapMs": 0, "join": "scheduled",
        "child": { "id": "flora.summon", "type": "Summon", "params": {
          "mode": "groundZone", "origin": "$actor.point", "radius": "$params.floraRadius", "jitter": { "x": 60, "y": 45 },
          "durationMs": "$params.floraMs", "firstTickMs": 400, "tickMs": 900, "nearestTargetDelayMs": 200,
          "damage": "$params.floraDamage", "element": "neutral", "visual": "fx_summon_flora"
        } }
      },
      { "id": "flora.sound", "type": "Sound", "params": { "cue": "ef_beginspell" } },
      { "id": "flora.cue", "type": "CastCue", "params": { "aim": "$actor.facing" } }
    ]
  }
}
```

## 5. 修飾器

修飾器的啟用資格由原系統提供。編譯器接受技能 ID、節點 ID 或能力標籤作為定位。先登記數值，接著套用 `wrap`，最後登記 `append`。編譯後只讀取資料。每次選卡更新受影響的程式，既有飛行與排程仍執行原本接受的程式版本。會在命中時重算的原有欄位，保留執行階段讀取方式。

| 操作 | 行為 | 疊加與衝突 |
| --- | --- | --- |
| `patch` | 更新公開參數通道。通道分為等級、天賦、裝備、局內提升、臨時效果等。 | 同通道的加值依既有規則加總。已宣告可乘的通道可用 `multiply`；已宣告可替換的參數可用 `set`。同參數兩個 `set` 必須具互斥規則，否則拒絕載入。跨通道按現有公式套倍率、上限與取整。未宣告或型別錯誤的通道編譯失敗。 |
| `wrap` | 包住命名節點；原節點執行一次，包裝器可訂閱它產生的實體或在指定前後階段增加動作。節點 ID 繼續可供定位。 | 相同相容掛點可組合。依固定排序由外到內啟動，再由內到外收尾。互斥的運動或目標控制給明確互斥鍵。當兩個可裝效果爭用時，較高登記優先序生效，遊戲介面應顯示原因。CI 拒絕同優先序的互斥組。 |
| `append` | 即使來源技能沒有同名節點，也可在合法的施放、技能或擁有者事件範圍加入一段子樹。 | 同一事件依固定順序入隊。冷卻及次數按擁有者、修飾器 ID 和指定作用域保存。重複登記同一效果 ID 依資料預先宣告的唯一／疊加規則處理。 |

修飾器排列鍵採固定的來源層、登記優先序、來源位置、穩定 ID。建議來源層依序為天賦、裝備詞綴、鑲嵌、符文、局內強化、神祇、傳說／遺物。來源位置使用裝備欄的遊戲既有順序、鑲孔索引或局內取得順序。若原有數值公式有另外的加乘階段，程式仍保留原通道和順序。以裝備實例資料遷移天賦和寶石時，同一貢獻只能由一個入口寫入。啟用原子通道後，逐項關閉舊的聚合入口，避免兩邊各加一次。

技能根的 ID、節點 ID、參數通道與相容事件是修飾器 API。修改節點 ID 時須保留舊版本，或提出明確映射。數值改動和動作改動都保留資料版本。既有共用箭術、裝備有效等級及技能卡過濾沿用相同鍵。先重算有效階級，再查對應曲線及可用通道，最後計算卡片預覽和實戰使用的同一組參數。

### 5.1 G1 裂空｜wrap

以 `projectile` 標籤與實體投射物 `Emit` 同時篩選。主投射物第一次真正命中時，由命中點發出兩枚分裂物。左右角度先以 ±18 度示例。各分裂物按主投射物原始傷害的 30% 以既有傷害流程結算。`splitInherited` 保留原發射樣式的速度、有效碰撞陣營、生命期設定與攻擊歸屬。分裂物取得獨立實體 ID 和碰撞紀錄。它們帶 `split` 來源，裂空略過該來源。這讓穿透命中及分裂物再命中都有明確結果。

```json
{
  "schemaVersion": 1, "id": "relic.g1.split",
  "source": { "type": "relic", "id": "G1" },
  "selector": { "tag": "projectile", "nodeType": "Emit", "mode": "projectile" },
  "op": "wrap",
  "hook": {
    "type": "OnHit", "limit": "oncePerProjectile", "source": "primary",
    "action": {
      "id": "g1.children", "type": "Sequence", "children": [
        { "id": "g1.left", "type": "Emit", "params": {
          "mode": "projectile", "profile": "splitInherited", "from": "$event.point", "heading": "$event.heading",
          "angleDeg": -18, "amount": "$event.rawDamage", "scale": 0.3, "element": "$event.element", "originTag": "split"
        } },
        { "id": "g1.right", "type": "Emit", "params": {
          "mode": "projectile", "profile": "splitInherited", "from": "$event.point", "heading": "$event.heading",
          "angleDeg": 18, "amount": "$event.rawDamage", "scale": 0.3, "element": "$event.element", "originTag": "split"
        } }
      ]
    }
  }
}
```

### 5.2 G6 霜棺｜append

擁有者的技能擊殺時，以清理狀態前的目標快照判定是否冰凍。符合條件時鎖定擁有者的效果冷卻 3,000 ms，在屍體座標查找仍存活的敵人。半徑 120、按水屬原始傷害且不額外暴擊是提案參數，待裝備效果驗收。傷害為死者最大 HP × 0.08，經既有傷害流程結算。霜棺造成的擊殺維持歸屬和獎勵，但同一因果鏈可禁止霜棺重入。即使同一步殺死多個冰凍目標，也由先入隊者鎖定冷卻。

```json
{
  "schemaVersion": 1, "id": "relic.g6.frostCoffin",
  "source": { "type": "relic", "id": "G6" },
  "selector": { "scope": "owner" },
  "op": "append",
  "hook": {
    "type": "OnKill", "limit": "oncePerEvent", "source": "ownerSkill",
    "required": { "op": "HadStatus", "status": "freeze" }, "cooldownMs": 3000,
    "action": {
      "id": "g6.burst", "type": "Sequence", "children": [
        { "id": "g6.area", "type": "Area", "params": { "shape": "circle", "center": "$event.point", "radius": 120, "order": "field", "out": "enemies" } },
        { "id": "g6.each", "type": "ForEachTarget", "targets": "$enemies", "join": "finished",
          "child": { "id": "g6.damage", "type": "Damage", "params": {
            "target": "$target", "amount": "$event.targetMaxHp", "scale": 0.08, "element": "water", "critical": "never"
          } } }
      ]
    }
  }
}
```

### 5.3 天賦及局內強化｜patch

法師天賦 `mage.2.soul_dmg` 每級提供 4% 聖靈召喚傷害。來源繫結 `$source.rankDamage` 為核可階級 × 0.04。範例只寫入 `talent.damage` 通道。編譯器將它計入既有傷害公式一次，`$params.rawDamage` 讀取結算結果。

```json
{
  "schemaVersion": 1, "id": "talent.mage.soulDamage",
  "source": { "type": "talent", "id": "mage.2.soul_dmg" },
  "selector": { "skill": "soul_strike" },
  "op": "patch",
  "patch": { "node": "soul.emit", "channel": "talent.damage", "op": "add", "value": "$source.rankDamage" }
}
```

雷暴術的次數強化卡以原有 `count` 卡片變體入場。範例表示玩家實際選到 +1 次。`run.count` 與原有歷史共用上限。每次選卡後重編譯尚未施放的雷暴術，`$params.pulses` 讀取累計結果。已排定的落雷依原先波數完成。

```json
{
  "schemaVersion": 1, "id": "card.thunderstorm.count",
  "source": { "type": "card", "id": "thunderstorm.count" },
  "selector": { "skill": "thunderstorm" },
  "op": "patch",
  "patch": { "node": "storm.pulse", "channel": "run.count", "op": "add", "value": 1 }
}
```

測試矩陣包括一枚主投射物連續穿透多個敵人、分裂物擊殺冰凍敵人、有兩個合法擊殺落在同一步、冰凍於該步到期、技能結算期間玩家死亡，以及選卡時已有排程。須核對效果是否可觸發、耗用次數和冷卻，並確認新增效果沒有讓原命中事件重複結算。

## 6. 首領行為樹介面

與第 390 批第 6 節共用欄位和取消規則。樹負責決策、首領血量門檻、招式冷卻與相遇階段。`Action.Atom` 傳入已編譯的原子。`Action.Cast` 依首領招式表的 `effect.program` 啟動整個技能程式。行為樹仍可用 `legacy` 或 `encounter` 接原有專屬腳本。首領決策的 `Decorator.Repeat` 每輪至少跨一個模擬步。技能內的 `Repeat` 和 `Pulse` 可登記同一步的多發。原子描述放在 `shared/lib/combat-action/`，執行狀態由戰鬥頁層的共用排程器持有。共同契約如下。 [首領行為樹規格](../boss-behavior-tree/PLAN.md#6-第-391-批技能原子介面)

| 介面提案 | 行為 |
| --- | --- |
| `start(programOrAtomRef, castContext)` | 接受已驗證的引用及第 3.1 節上下文。回報接受與否、`Success`／`Failure`／`Running`、執行識別碼、施放鎖及可觀察結果。`join: "scheduled"` 在相容首領施放登記後即可成功。 |
| `advance(handle, simFrame)` | 一個動作只有一個推進者。技能排程器已推進時，樹只讀狀態。樹的根每首領每步最多評估一次。`join: "finished"` 用於必須等待結果的葉節點。 |
| `cancel(handle, reason)` | 冪等。取消等待中的動作及仍綁定的控制。已交給世界的召喚等實體依各自生命期處理。相容切階保留已提交的排程，直到到期、所有者死亡或原招式指定取消。 |
| `capture`／`restore` | 技能排程器保存動作資料與版本，樹保存執行識別碼。先還原實體、所有者與動作，再恢復樹對執行識別碼的引用。 |

首領的相容排程保留自己的時點及順序，和玩家技能共用動作表示與執行介面。首領可在新的落雷投放時重新鎖定玩家。例如海神落雷用 `Pulse` 提交三道預警，各自等延遲後由 `Area` 和 `Damage` 結算。玩家雷暴術使用不同資料，保留落雷散布和每波音效。玩家裝備、天賦和符文只套用玩家動作的允許範圍。可移動、可命中及反應事件仍經原戰鬥規則判定。

## 7. 決定性、存讀與效能

### 7.1 決定性與版本

- 玩家原子使用模擬器已有的 `createMulberry32` 流。首領按第 390 批保留共用首領流及每招子流。編譯、預覽和取消不得抽樣。清冊要記錄每個查詢和排程實際抽樣的時點、流別和次數。變體音效若原先只按索引輪替，維持索引。
- 同一時刻依既有階段，按到期時間和遞增登記序結算。保留既有怪物登記順序、同層目標優先規則與報酬取整。固定模擬步進維持各模式的既有速率。相容運算保留原延遲值與進入到期階段的規則。`Math.random`、牆鐘時間、物件列舉順序和渲染時序禁止影響戰鬥。
- `RunSnapshotV1` 與 `LocalTowerReplay` 用可選的 `skillAtomsRules` 固定本局技能程式可用範圍。缺少旗標時沿用舊執行器。版本 1 啟用首批五個技能，版本 2 再啟用第 397a 批的投射物技能，版本 3 啟用第 397b 批的範圍技能，版本 4 啟用第 397c 批的單體、多段與環繞技能。後續如需載入可替換的程式集，再保存 `skillProgramSet`。`bossBehaviorTreeRules` 可各自開啟。首領的 `effect.program` 需要已知且相容的程式集。保留所有現有旗標，例如 `stageRampRules`、`affixTierRules`、`deityCombatRules`、`deadTargetMultiHitRules` 與 `projectileTargetsRules`。
- 舊快照與舊重播缺旗標時，載入原有路徑。新版期間讀取記錄的程式集版本及鎖定的裝備／修飾器。未知版本或缺少程式集時回報既有相容錯誤，保留原檔及資料。塔樓輸入重播用記錄的種子、版本、輸入與 tick 速率重新推進。
- 新版快照另保存需要恢復的 `castId`、節點索引、群組、附掛效果、排程到期時間及登記序、被佔用的控制、當前有效程式版本、必要實體和冷卻。每條 RNG 流保存可恢復的 32 位元內部狀態，或可等效恢復的種子與抽樣次數。事件重入和一次性觸發資料亦保存。統一序列化待執行資料，移除新版遷移路徑上的閉包。
- 一般怪物與掉落原本只部分保存。續玩同段雜湊使用包含必要實體的驗收快照。若新程式引用了一隻舊格式不保存的普通怪，依能力恢復該最小實體，或按該原子的所有權契約取消。已命中的傷害不可重播。

### 7.2 成本與驗收預算

第 354 批以 240 隻高 HP 波利與 Lv.8 雷暴術量測。模擬占主執行緒活躍時間的 17.3%（1×）及 26.0%（4×）。百分比的分母排除閒置。原子的效能須另做 A/B 量測。 原始數字見第 354 批報告的「主執行緒拆分」。

假設 7 波、240 隻候選、最差每波全掃一輪，一次雷暴術最多約 1,680 次候選幾何檢查。每波一次 `Area`，每命中一隻才有一次 `Damage`。達到 10 波時，每次施放最多 2,400 次候選檢查。首領樹的決策節點訪問另列。把兩者放在同一壓力局，以 `240 怪＋8 首領`、兩名施放者、100 個同時在飛行的投射物，再跑 1× 和 4×。記錄每步 p50／p95、候選檢查、有效命中、排程深度和 GC 次數。候選查找成本與每個命中新增的原子調度成本分開量。

進場或修飾來源改變時編譯 JSON，解析節點索引與事件路由。戰鬥重用連續節點表、目標緩衝、工作佇列、事件欄位和簡短的執行狀態。按需要解算有效範圍，查詢繼續走現有索引與次序。穩態每步不得配置新物件。武器或召喚確實建立的遊戲實體由原池或既有流程取得，排程器和遍歷本身不另增配置。

建議允收門檻為典型場景原子調度新增 p95 ≤0.10 ms／模擬步，壓力場景 ≤0.25 ms／步，且總模擬 p95 相對基準回歸不超過 5%。在同一裝置、相同場次輸入和固定資料版本量測三次並報分布。載入時拒絕超出已登錄能力的任意腳本和無上限循環。首版建議靜態深度 ≤16、每棵樹最多 128 節點、每個節點直接子項最多 16。目標、子事件與排程再按原技能上限和版本預算檢查。對舊技能，合成版本須容納其現有合法上限才可啟用。載入時拒絕不能證明有界的新增程式；執行期超量須發可定位的診斷，再以固定次序保留原施放及可恢復狀態。

## 8. 遷移與 SHA-256 驗收

| 階段 | 內容 | 交付門檻 |
| --- | --- | --- |
| 0  擷取基準 | 固定技能、裝備、種子、選卡、輸入、模式與步進速率。保留現有執行器事件紀錄。 | 同一版本的相同樣本連跑兩次，SHA-256 一致。 |
| 1  建立資料與共用原子 | 接好資料驗證、已編譯程式、戰鬥 adapter 和版本分派。先以 `atk_rod`、`arrow_shower` 等共用原型驗證。 | 首批原型有唯一資料來源。零目標、單目標、同層多目標和各種延遲都通過事件雜湊。此階段先在測試啟用。 |
| 2  遷移五個範例 | 火箭術、雷暴術、聖靈召喚、天使之賜福與召喚植物。再擴大到 70 筆原型候選。 | 同時驗證選卡預覽、持續效果、施放中套用局內修飾的版本保護、聲音／浮字、掉落與事件雜湊。首領的海神落雷可共用壓力測試。 |
| 3  遷移修飾與存讀 | 先接數值通道，再接具所有權的 `wrap`／`append`。遺物效果跟隨裝備實作階段。新增可序列化的排程和程式集版本。 | 舊快照、舊重播比對舊基準。新版不中斷對比存讀後綴。新版遺物以設計前後的明確期望各建一份樣本。 |
| 4  收斂專屬技能 | 按共用機制分組移植 98 筆需核對的技能及兩個 S2 技能。優先把純參數差移入資料。有獨立操作或快照的能力以受限 adapter 暫留。 | 每個技能都有測試樣本和程式集版本。所有已發布的行為仍可依版本讀取。效能與正式建置達門檻後才啟用新局。 |

事件以 UTF-8 逐行 JSON 輸出。每列包含模擬 tick、實際登記順序、來源、目標和業務欄位。包括資格檢查、消耗、冷卻、抽樣序號／次數、施放、預警、命中、HP、狀態、移動、召喚、取消、死亡和獎勵。浮點保留可往返精度。物件鍵採固定順序。保留陣列順序及檔尾換行。以 Node `crypto.createHash("sha256")` 或同等工具取得雜湊。保留純呈現事件的獨立雜湊與資源驗證，讓戰鬥差異可和畫面差異分開定位。

每個移植技能至少用固定種子的代表樣本做全序列等價。共用原型需涵蓋至少 10 個種子及原野、塔樓錄影速率、重複施放、極限投射物／怪物量。範例要測試死目標重新分配、雷暴空波、聖靈充能、破壞召喚、重疊增益、命中超量與同時結算順序。把中途存檔點放在飛行、連鎖、範圍待執行和事件鉤子冷卻內。若雜湊不同，報第一個差異 tick、兩側事件、冷卻和 RNG 計數。須在通過後更新相容清冊。經裁決的玩法變更以新版本、明確預期與獨立樣本驗收。

`executeDedicatedSkill` 目前占 1,262 行。完全遷移後，估計現有主動路徑可移出約 800～1,000 行專屬分支、350～550 行通用分支內的混合判定，合計約 1,150～1,550 行。估算只指舊實作可消除的重複邏輯。共用原子、編譯器、續玩資料及測試有各自的新增成本。舊重播與續玩仍使用舊分支時，舊版本保留完整路徑。每一階段量測新舊兩套同時存在的行數、原子重用率和平均技能 JSON 大小。移除相容程式須另有明確的支援政策。

### 第 392 批實作狀態

- 版本 1 程式放在 `ro-survivors-ng/src/entities/skill/data/skill-programs.data.json`。資料以 Zod 驗證，並產生對應 JSON Schema。開發者可調整型別已限定的參數及原子順序。第 4 節的完整範例是後續資料格式方向。本批採已有純函式的數值通道，飛行、多目標與區域原子直接展開原有的結算順序。
- 新局的 `skillAtomsRules` 啟用火箭術、雷暴術、聖靈召喚、天使之賜福與召喚植物。快照與本機塔樓重播依旗標選擇執行器。原子延遲工作、目標 ID、傷害預留、施放時鐘及召喚區可儲存。其他技能仍沿用原有閉包與各自存檔範圍。
- 共用執行器提供有序組合、有界重複及事件鉤子。`patch`、`wrap` 與 `append` 已有組合與通知測試。實際裝備效果在第 4 階段依裁決接入。首領行為樹在技能原子之後實作。
- 第一階段的 `Parallel` 依陣列順序登記同一批工作。已登記的原子依共同排程推進。跨節點等待及所有者主動取消契約列入後續首領行為樹整合。

### 第 397 批共用原型遷移

| 分批 | 技能 | 進度 |
| --- | --- | --- |
| 397a 投射物 | `acid_terror`、`arrow_vulcan`、`atk_bow`、`atk_gun`、`atk_instrument`、`atk_rod`、`atk_shuriken`、`axe_boomerang`、`beast_strafing`、`finger_offensive`、`huuma`、`jupitel_thunder`、`kunai`、`phantasmic_arrow`、`rapid_shower`、`shield_boomerang`、`shuriken`、`spear_boomerang`、`triple_action`、`venom_knife` | 20 個已遷移。 |
| 397b 範圍 | 清冊中 `aoe` 類型。包含 `arrow_shower`。 | 27 個已遷移。 |
| 397c 單體、多段、環繞 | 清冊的 21 個 `single`、`earth_spike`、`call_spirits`。 | 23 個已遷移。 |

- `ProjectileVolley` 直接讀取既有技能曲線、目標數、每目標發數、貫穿及局內強化。資料可設定特效。延後發射與已在飛行的投射物可保存碰撞紀錄、命中來源及拖曳目標。
- `skillAtomsRules` 版本 1 保留第 392 批出征的路徑。版本 2 啟用投射物原子。`projectileTargetsRules` 繼續控制目標數與貫穿的版本。
- `AreaPulse` 保留原範圍、隨機散布、各波傷害及呈現順序。`ConeVolley` 保留 `arrow_shower` 的方向取樣、各波與神祇回音。兩者的待命中波次都可續玩。
- `DirectStrike` 保留單體、濺射與近戰延後回饋。`earth_spike` 沿用 `Emit` 的延遲命中。`Orbit` 保存召喚靈球的角度、半徑和脈衝時鐘。
- 共用投射物舊分支仍服務未遷移技能。待舊版本淘汰且專屬投射物遷移後，可清理舊共用分支中的發射迴圈。該分支目前無可獨立刪除的整行。


## 9. 待決事項

| 待決 | 建議 |
| --- | --- |
| 條件分支的範圍 | 首版採有型別的比較、事件狀態與靜態旗標。`Condition` 可含成功、失敗分支。重複、機率、資源與時序各由自己的節點負責。 |
| 誰可以編輯 JSON | 先給專案設計者與開發者在版本控制下編輯。schema、建置錯誤、合法標籤和本機事件預覽同時交付。開放玩家編輯或匯入模組時，另定分享、語系、存檔相容和內容版本。 |
| 是否做可視化編輯器 | 第一階段用 JSON Schema 提示和事件預覽。實際遷移至少五個技能後，依最常出錯的操作決定是否加入節點編輯器。 |
| 遺物邊界 | 確認 G1 穿透是否每枚只分裂一次，以及分裂角度與生命期。確認 G6 半徑、元素、暴擊、召喚者擊殺與首領上限。以第 5 節範例作為試作預設。 |
| 專屬腳本門檻 | 同一套邏輯出現兩處以上，再評估共用原子。暫留已登錄且有快照、取消及測試契約的 adapter。 |
| 版本保留期 | 保存所有已發佈且仍受支援的程式集與舊執行器。團隊另決定未來移除流程。 |

## 10. 使用者決定與偏離原作

| 日期 | 需求 | 和原作差異 | 狀態 |
| --- | --- | --- | --- |
| 2026-12-10 | 將技能動作原子化，供 JSON 編輯。天賦和鑲嵌等可包裝、追加或改值。與首領行為樹共用動作。 | 技能新增可編輯的宣告式資料與驗證。既有技能以同種子、同順序事件雜湊作為相容目標。 | 規格提案（第 391 批） |
| 2026-12-10 | 實作順序：先技能原子，再首領行為樹。JSON 先只給開發者在 repo 編輯，至少遷移 5 個技能後再決定是否做可視化編輯器。裂空、霜棺先用第 5 節試作預設，試玩再調。 | 新版設計決定。 | 已裁決 |
| 2026-12-10 | 先完成技能原子執行器與五個技能，再接首領行為樹。JSON 先給開發者編輯。裂空、霜棺採第 5 節試作預設。 | 技能資料可編輯。既有傷害、時序、目標、神祇與掉落規則用同種子事件對照。 | 第一階段已實作（第 392 批），遺物效果待第 4 階段 |
| 2026-12-10 | 共用原型分批遷移，保留各版快照與重播。 | 20 個投射物技能新增可編輯程式；目標、傷害、命中、音效及順序維持同種子結果。 | 第 397a 批已實作。其餘 50 個候選待遷移。 |
| 2026-12-10 | 接著遷移 27 個範圍技能。 | 範圍落點、神祇回音、命中時序與同種子事件維持原結果。 | 第 397b 批已實作。剩餘 23 個候選待遷移。 |
| 2026-12-10 | 完成共用原型清冊的單體、多段和環繞技能。 | 將近戰延後回饋、多段命中和環繞區域移入可保存的原子流程。 | 第 397c 批已實作。70 個共用原型候選完成遷移。 |

## 11. 第一手參考資料

- **Path of Exile（Grinding Gear Games）**。技能寶石提供技能，支援寶石可以讓火球連鎖或分裂成多枚投射物。對本案的推論是讓修飾器以技能標籤與原子能力為適用條件，並讓同一技能組合多個相容修飾器。[官方遊戲總覽](https://www.pathofexile.com/game)
- **Last Epoch（Eleventh Hour Games）**。技能各自有專精樹，節點可調整數值或改變技能行為，例如投槍分裂成數支長矛。對本案的推論是同一技能 ID 可保留原有等級資料，天賦以獨立節點提供可驗證的 `patch` 或 `wrap`。[官方技能頁](https://lastepoch.com/skills/)
- **暗黑 IV（Blizzard）**。1.2.0 的項鍊 Dolmen Stone 在颶風作用期間讓巨石繞著角色運行，另一件裝備 Blue Rose 則以命中事件和冰凍狀態決定是否追加冰刺。對本案的推論是把改變投射物運動的效果放在 `wrap`，把具條件的命中後效果放在 `append`。[官方 1.2.0 更新紀錄](https://news.blizzard.com/en-us/article/24092662/diablo-iv-patch-notes-1-0-1-2)
- **Noita（Nolla Games）**。官方更新紀錄說明觸發、計時及死亡觸發法術可和修飾器組合。對本案的推論是每個事件都要明定訂閱的實體、子動作繼承欄位及觸發上限。[Nolla Games 更新紀錄](https://noitagame.com/release_notes/20201019/)
- **Unity ScriptableObjects**。Unity 官方指南以資料容器保存共用的靜態設定，並在其他元件執行遊戲行為。對本案的推論是所有施放實例共用已驗證的技能定義，每次施放只保存自身的執行狀態。[Unity 官方指南](https://unity.com/how-to/separate-game-data-logic-scriptable-objects)
- **Unreal Gameplay Ability System（Epic Games）**。Gameplay Ability 控制啟動和取消，Ability Task 追蹤非同步執行，Gameplay Effect 負責即時或持續數值效果，Gameplay Cue 負責影音表現。對本案的推論是讓首領決策、技能原子排程、狀態結算與視聽事件各自有清楚邊界。[Epic 官方 GAS 指南](https://dev.epicgames.com/documentation/en-us/unreal-engine/understanding-the-unreal-engine-gameplay-ability-system) · [官方 Gameplay Effects 文件](https://dev.epicgames.com/documentation/en-us/unreal-engine/gameplay-effects-for-the-gameplay-ability-system-in-unreal-engine)
- **Zod 4**。遞迴物件可用 getter 解析自我引用，`z.discriminatedUnion()` 按節點種類驗證欄位，`z.toJSONSchema()` 將 schema 的循環表示為 `$ref`。對本案的推論是讓編輯器與 CI 共用結構描述，再由編譯階段核對實際節點 ID、事件相容性及觸發上限。[Zod 物件與聯集文件](https://zod.dev/api#recursive-objects) · [Zod JSON Schema 文件](https://zod.dev/json-schema#cycles)
