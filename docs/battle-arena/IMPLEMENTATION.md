# 戰場核心下移實作設計

本設計補充 [戰場核心下移規劃](PLAN.md) 與 [訓練場實作設計](../training-ground/IMPLEMENTATION.md)。第 407 批已依最新提交重掃檔案。附錄 A 記錄基準版本與檔案責任。

下文的 `model/`、`lib/`、`ui/` 路徑相對於基準的 `ro-survivors-ng/src/pages/battle/`。其他 `src/`、`scripts/` 路徑相對於 `ro-survivors-ng/`。冒號後是基準行號。附錄列出每支檔案的實際匯入或引用，含 type-only 匯入與轉匯出。

## 1. 責任與資料流

- `pages/battle` 持有正式出征的路由、角色資料讀取、關卡解鎖、續玩、成就、塔樓重播的錄放及結算。現行入口在 `ui/battle.page.ts:629`。持久化在 `:972`、`:1423`、`:2461`。
- `widgets/battle-arena` 持有模擬、畫布、輸入座標、固定步、畫面插值、場景資源與關卡掛鉤。它接受既有資料與唯讀規則設定，輸出戰況和循序事件。它可產生正式戰鬥的快照，由頁面保存。`Router`、`RunProgress`、`LOCAL_STORAGE_PORT` 留在頁面。
- `pages/training-ground` 以同一公開介面啟動訓練模式。它擁有記憶體複本、工具表單及返回廣場。兩個頁面各自組合 HUD、DPS、選卡與暫停元件。
- 頁面 UI 轉接包含 `battle-view-builders`、`incoming-damage-view`、`player-status-hud` 和 `chest-slots.rules`。它們匯入 `@widgets/battle-hud`、`@widgets/drop-reveal`、`@widgets/pause-summary` 或 `@widgets/level-up-picker`。保留在正式頁面。兩頁若都需要同一 UI 轉接，對應 widget 可接受中立資料，或由上層組合。
- `model/battle-audio.ts:53` 同時有場景 BGM 規則和模擬使用的音效表。音效規則跟核心，生命週期隨畫布宿主。頁面持有正式局的過場與塔樓流程。`model/index.ts:7` 原為模擬與頁面混合匯出，遷移時分開。外部只從 `widgets/battle-arena/index.ts` 取得所需介面。

### 1.1 ArenaConfig 草案

正式頁透過 `ArenaConfig<BattleInitConfig>` 傳遞完整入場設定。A3 的公開介面宣告共用欄位，正式頁的型別測試核對所有旗標及可省欄位。正式局的 `init`／`fromSnapshot` 建立順序依 `ui/battle.page.ts:743`、`:846`、`:852`。重播設定與輸入串流由頁面準備，場內仍使用相同固定步。

```ts
/** 提供場景資源和碰撞座標。掛載後由戰場統一釋放。 */
interface ArenaSurface {
  readonly mapId: string;
  readonly walkable: (x: number, y: number) => boolean;
  readonly bounds: BattleMapBounds;
  readonly spawn: readonly [x: number, y: number];
}

/** 正式局接收完整設定與可用的快照。 */
type ExpeditionConfig<Init extends ArenaExpeditionInit> = {
  readonly mode: 'expedition';
  readonly surface: ArenaSurface;
  readonly init: Init;
  readonly start: { readonly kind: 'fresh' } |
    { readonly kind: 'resume'; readonly snapshot: RunSnapshotV1 };
};

/** 使用記憶體複本開局。所有操作的生命週期止於本頁。 */
type PracticeConfig = {
  readonly mode: 'training';
  readonly surface: ArenaSurface;
  readonly player: Readonly<{
    character: Character; stash: AccountStash; pets?: PetCollection;
    wornCosmetics?: WornCosmetics; achievementProgress?: AchievementProgress;
    activePerks?: readonly PerkId[];
  }>;
  readonly difficulty: DifficultyConfig;
  readonly expandedContent: boolean;
  readonly seed: number;
};

/** 依局型固定可用的進度、命令及副作用。 */
type ArenaConfig<Init extends ArenaExpeditionInit> = ExpeditionConfig<Init> | PracticeConfig;
```

`ArenaSurface` 在掛載後由畫布宿主擁有。抽離畫布的第一批沿用現有 manifest、素材和地圖讀取順序。讓頁面供應資料，畫布管理載入取消、碰撞、輸入、WebGL 和音效資源。重播可用原有已錄製輸入驅動相同固定步。訓練模式的 handle 只開放訓練命令，見訓練場文件。

### 1.2 畫面資料、事件與操作

A3 在 `widgets/battle-arena/index.ts` 匯出公開型別。正式頁目前用 `ArenaFrame<BattleState>` 和 `ArenaEvent<BattleEvent>` 核對投影與事件。兩種局型以 `ArenaHandle.mode` 區分快照和訓練操作。等核心下移後，由戰場提供具體型別。

```ts
/** 提供頁面組裝元件的唯讀投影。高頻場景與頁面可各自節流。 */
type ArenaFrame = Pick<BattleState,
  'phase' | 'difficulty' | 'player' | 'wave' | 'combo' | 'loot' |
  'damageLog' | 'pendingPicker' | 'summary' | 'endless' |
  'autoPick' | 'autoChest' | 'autoDeity' | 'cheat'>;

/** 按原始模擬順序交付單一更新批次。 */
interface ArenaUpdate {
  readonly frame: ArenaFrame;
  readonly events: readonly BattleEvent[];
}
```

- `BattleEvent` 保持目前的辨識聯集及欄位。來源在 `model/battle-state.ts:791`，狀態在 `:988`。畫布內仍消費完整 `BattleState`，避免每步為公開介面重建所有怪物、投射物與掉落。頁面讀取節流後的投影。
- 可依需要查目前技能提示、卡片前後差值、場景小地圖投影及玩家屬性。重用 `model/simulation/battle-stat-projection.ts:36`、`:45`、`:151` 和原場景座標轉換。保存玩家提示及重播的現有頻率。
- 公開操作沿用現有 pause、resume、input、選擇、重抽、放逐、標記及自動選項。正式局另可擷取 `RunSnapshotV1`。頁面處理離場、持久化及錯誤提示。
- 既有 push 順序繼續用於場景、BGM、聊天、HUD 和結算。畫布與頁面讀取同一批唯讀事件。每批只交付一次。唯讀包含事件陣列及其中的座標與目標。

| 頁面組裝輸出 | 使用的資料與事件 | 現行轉接 |
| --- | --- | --- |
| `battle-hud` | 玩家 HP、經驗、技能、狀態、神祇和寵物，關卡時間與地圖、連擊、金幣及寶箱費用、塔資訊。場景提供投影。 | `ui/battle.page.ts:1550`、`:1584`、`:1767`、`:1849` |
| `dps-meter` | `damageLog` 的各技能打擊數與傷害，加上模擬經過時間。保留現行取整和更新頻率。 | `ui/battle.page.ts:469`、`:1550`；`model/simulation/battle-state-view.ts` |
| `level-up-picker` | `pendingPicker` 的來源、卡片及選擇狀態，技能欄、局內道具及所需的預覽差值。操作回送戰場。 | `ui/battle.page.ts:470`、`:472`、`:1372`；`model/progression/picker-view.rules.ts:63` |
| `drop-reveal` | `drop_reveal` 事件和 `loot`。展示結束由正式頁面推進結算。 | `ui/battle.page.ts:478`、`:1382`；`model/battle-view-builders.ts:48` |
| `pause-summary` | `phase`、`summary`、階段、塔樓、`loot` 與傷害來源排名。正式頁面補上存檔、成就、局外獎勵。 | `ui/battle.page.ts:330`、`:2090`、`:2338`、`:2461`；`model/incoming-damage-view.ts:3` |

## 2. StageModule 的掛鉤及註冊

A3 建立同步註冊表與空載入測試。首個具體的關卡模組在 A7 使用 `prt_castle` 驗證。現行頁面入口仍負責戰鬥。遷移完成後，核心依局型和能力呼叫掛鉤。採用同一層的 `stages/maze`、`stages/orc_village`、`stages/toy_factory`、`stages/deep_tide_rift`。擴充開關仍由 `getStageById(id, expandedContent)` 決定。資料夾與關卡 ID 維持一對一，也可避免從目錄位置推算開放條件。

```ts
/** 以現有關卡 ID 掛上專屬規則。各掛鉤有固定的呼叫階段。 */
interface StageModule {
  readonly id: string;
  readonly aliases?: readonly string[];
  readonly rules?: Readonly<StagePolicies>;
  readonly spawning?: {
    readonly resolveScript?: (script: ResolvedStageScript, input: StageScriptInput) => ResolvedStageScript;
    readonly scaleMonster?: (input: SpawnScaleInput, base: SpawnScale) => SpawnScale;
    readonly choosePoint?: (input: SpawnPointInput) => SpawnPoint | undefined;
    readonly planBossSpawn?: (input: BossSpawnInput) => BossSpawnPlan;
  };
  readonly encounter?: {
    readonly register?: (registry: BossRegistration) => void;
    readonly initialize?: (host: StageInitHost) => void;
    readonly beforeSpawning?: (host: StageStepHost) => StageSpawnControls;
    readonly buildBossContext?: (host: StageBossHost) => Partial<StageBossContext>;
    readonly mapSummonId?: (bossId: string, summonId: string) => string;
    readonly onDeath?: (host: StageDeathHost) => void;
    readonly onFinish?: (host: StageFinishHost) => void;
  };
  readonly story?: StageStoryFactory;
  readonly snapshot?: StageSnapshotHooks;
  readonly view?: StageViewFactory;
}
```

`StagePolicies` 收每關需要的資料，例如倍率適用範圍、寶箱基數、可達生成、MVP 期限、清場後選卡及 BGM。`StageSnapshotHooks` 使用既有 `RunSnapshotV1` 和首領欄位，依下表各個保存與恢復階段掛接。`StageViewFactory` 提供素材預熱、載入及卸載、事件處理和小地圖描述。每個 host 只暴露該掛鉤需要的狀態與原有 RNG。

`stages/registry.ts` 使用一個有序陣列列出模組，建立唯讀 `Map<StageId, StageModule>`。測試檢查 ID 和 alias 唯一。查表時區分 `stageId`、`mapId`、`isStory`、`endless`、競技場和版本規則。合法但無專屬行為的關卡採共用預設。`sunken_story` 可查到 `sunken` 的模組，保存與事件繼續用 `sunken_story`。引用 `entities/stage`、`entities/monster` 的共用靜態資料，保留 wiki、選關、塔及掉落目前的資料來源。

### 2.1 呼叫點對照

| 位置與現況 | 所需能力 |
| --- | --- |
| `model/battle-entry.ts:28`、`:29`、`:32`、`:77` 判斷劇情、塔、特殊關與城堡獎勵。 `ui/battle.page.ts:645`、`:671`–`:698` 決定預設關卡、續玩與塔紀錄。 | 正式頁面保留導向、存檔 ID 與獎勵。用劇情登記和模式資料表達分支。 |
| `model/spawning/wave-spawner.ts:232`–`:258` 選資料、地圖、劇情 Job 上限、競技場及混池。 `:672` 用 `payon_cave` 為第三階施法者強度基準。 | `resolveScript` 和模式規則。維持波排序、相同 fallback 與跨關平衡基準。 |
| `model/simulation/battle-initialization.ts:103`、`:111`–`:120`、`:231` 按塔、劇情、競技場決定版本門檻及一般敵人倍率。燈籠節初始化稀有。 | 倍率與模式用 `rules`，節慶稀有用 `initialize`。保持原種子與香火判定。 |
| `model/spawning/wave-spawner.ts:584`、`:598`、`:614`、`model/simulation/battle-monsters.ts:55` 架接金字塔爬升、怪物量級與結晶經驗。 | `scaleMonster`／`rules`。保持取整位置、boss 排除及初期爬升。 |
| `model/spawning/wave-spawner.ts:816`、`:818` 依金字塔、深潮限制出生點可達。 `:958` 用王座牆邊生成。 | `choosePoint`。維持空候選時的 fallback、重試上限與 RNG 呼叫順序。 |
| `model/spawning/wave-spawner.ts:844`、`:845`、`:913`、`:1075` 控制王座與下水道排程、同胞及 MVP 時限。 `:1055`–`:1068` 為節慶稀有首領。 | `planBossSpawn`／`rules` 控制入場計時、群組、截止及通知。活動稀有依舊在同一生成階段。 |
| `model/simulation/battle-step.ts:125`、`:127`、`:240`、`:248`、`:251`、`:276` 依劇情或塔設定模式，並處理王座生成時鐘、吉芬遭遇 host，和俄塞里斯把召喚殭屍換成木乃伊。 | `beforeSpawning`、`buildBossContext`、`mapSummonId` 各掛在原位置。 |
| `model/bosses/catalog.ts:573`–`:881`、`:898`–`:934` 依首領 ID 登記。 `:873`–`:875` 為金字塔專屬，`:934` 為月夜貓塔／野外分支。 `model/bosses/controller.ts:188`–`:196`、`:458`、`:826`、`:949`、`:2248`–`:2255`、`:2549` 處理版本、地點與腳本。 `model/bosses/deep-tide-attacks.ts:111` 用 field ID。 | `register` 放在關卡或共用首領規則。執行器依版本、局型、fieldStageId 和腳本能力派發。共用 catalog 保存原首領及招式順序。 |
| `model/simulation/battle-monster-death.ts:32`–`:54`、`:90` 處理深潮潮柱、城堡音量及節慶稀有。 `model/loot/loot-system.ts:498` 節慶蛇王寵物掉落。 | `onDeath` 與掉落策略。原順序執行清除附屬物、音效、稀有喚醒及掉落。訓練在掉落入口略過。 |
| `model/simulation/battle-finish.ts:27`、`model/simulation/battle-picker-actions.ts:344` 為金字塔勝利窗口和待選卡。 `model/battle-constants.ts:459`、`model/battle-audio.ts:37`–`:49`、`:74` 是競技場寶箱、BGM。 | `onFinish`／`rules`。共用選卡保留固定步。寶箱基數、BGM 可用模式資料。 |
| `model/simulation/battle-pyramid-state.ts:108`、`model/simulation/battle-snapshot-write.ts:54`、`:57`–`:72`、`:88`、`:144`–`:163` 保存金字塔、月鈴、吉芬、王座與節慶。 | `snapshot` 擷取局內資料及首領狀態。把金字塔與技能原子都使用的 `capturePyramidPlayer` 分成共用序列化與金字塔啟用策略。 |
| `model/simulation/battle-snapshot-restore.ts:59`–`:60`、`:152`–`:164`、`:189`、`:223`–`:232`、`:318`、`:349`–`:371`、`:384`–`:417`、`:480` 恢復位置、玩家、首領、附屬物及選卡。 `model/simulation/battle-atom-restore.ts:37` 重掛版本和場景。 | `snapshot` 分初始化後、玩家復原、實體索引完成、掉落復原、最後選卡五處。保留欄位省略、舊索引與喚醒時機。 |
| `model/story/story-data.ts:3`、`:8`–`:24`、`model/story/story-controller.ts:50`–`:60`、`:117`–`:231`、`model/simulation/battle-story-actions.ts:34`、`:50`、`ui/battle.page.ts:743`–`:782` 定地圖、場景、首領、門鎖與過場。 | `story` 提供地圖、出生點、腳本及對話／目標投影。沉船腳本與城堡過場分別落在 `stages/sunken/`、`stages/prt_castle/`。維持暫停、傳送、觸發、對話與戰鬥步的相對時機。 |
| `lib/scene/battle-scene.ts:201`、`:271`、`:313`、`:377`、`:466`、`:736`–`:758`、`lib/actors/battle-monster-visuals.ts:277`、`:467`、`:484`。 `lib/encounters/battle-boss-visuals.ts:97` 用節慶區域並匯入決鬥與月鈴視覺。 | `view` 依地圖／素材能力處理原生金字塔、城堡鏡頭／STR／箭矢、節慶儀式、犬妖決鬥和月鈴。保留共用動畫資料格式和事件聯集。 |
| `ui/battle.page.ts:787`、`:826`、`:1116`、`:1161`、`:1183`、`:1189`、`:1423`、`:1537`、`:1591`、`:2110`–`:2139` 處理塔場地、步進、HUD 和保存比較。 `:1860`、`:1872` 用沉船小地圖區域。 | 塔的進度、倍速及重播留頁面。場地與小地圖由 `rules`／`view` 描述。頁面依重播、倍速、暫停把步進控制交給宿主。 |

### 2.2 種子與存檔契約

1. 把掛鉤插在舊分支的原位置。保留提前返回、同一步的生成、移動、戰鬥、投射、拾取、完成相對順序。每一步比較事件序、RNG 呼叫計數與實體 ID。
2. 初始化時以目前規則解析關卡。A0 移除舊首領版本並處理受影響的舊快照和舊塔樓重播。處理方式見 [使用者決定](PLAN.md#10-使用者決定與偏離原作)。
3. 後續搬移維持 `skillAtomsRules`、其他相容旗標、可省欄位及巢狀資料。重建所有實體後，再恢復引用、佇列及其計時器。保留有效塔重播的輸入壓縮和初始配裝。
4. 以同種子及同輸入跑基準和候選。逐步比對 `BattleEvent[]` 的 JSON／SHA-256、生成次序、傷害、掉落、隊列、`RunSnapshotV1` 和統計。正規化真正的壁鐘資料與物件鍵。維持事件陣列順序。從舊快照中段續玩後，比對剩餘事件和結算。可平行的小批合併時，依最新合併基準再驗。

## 3. 首領相依與版本

依關卡資料、行為樹的場地過濾及控制器呼叫分類。同一首領 ID 出現在其他關卡、競技場、塔內時，以實際掛接的規則判斷。移動專屬腳本時，保留最新版在各關卡的適用條件與 `/spawn` 的可用範圍。怪物及行為樹靜態 JSON 留在實體層。

- `deep-tide-*` 只在 `deep_tide_rift`。舊招式和新樹都有場地限制，見 `model/bosses/deep-tide-attacks.ts:111`、`src/entities/monster/data/boss-trees.data.json:1151`、`:1336`。保留潮柱的 owner ID。
- `goblin-throne` 是王座腳本，有 `startThroneClock` 才啟動。`goblin-encounter-*` 與舊 `goblin-attacks` 跨營地／王座。競技場也有哥布林首領、營地之王。保留普通共用招式。見 `model/bosses/controller.ts:624`、`:823`、`:948`、`model/bosses/catalog.ts:712`–`:735`。
- `moon-bell` 含野外兩階段與塔樓 50% 單階段。核心和視覺共用。這與規劃中把月鈴視覺視為單關的例示不同。見 `model/bosses/catalog.ts:925`–`:934`、`model/bosses/controller.ts:638`–`:639`、`:822`。
- `geffen-encounter` 包含場地的犬妖決鬥、旗幟及可供重播、續玩的狀態。第一批保留 `boss-runtime`。若要把吉芬限定的場地和視覺移到 `stages/geffen/`，先用 `controller.ts:622`、`:638`、`:826`、`:2046` 驗證競技場及舊局。`kobold-encounter-*` 的共用合擊與旗幟按既有條件註冊。
- `festival-encounter-*`、墨跡與白衣女子活動放 `stages/festival/`。保留燈籠節與特殊副本可執行的部分。湖面原子同時包含白衣女子和 Byalan 深海異形，依 `lake-encounter-atoms.ts:21`、`:65`、`:122` 分支。可用同一 runner 分別接活動和海底遭遇的處理器。
- `phase-two-atoms` 共用斐揚虎王火區與節慶浪人階段。`field-encounter-*` 共用吉芬原野、龍蠅場與第三階施法者。`pyramid-attacks` 只供金字塔專屬加招。其他關卡的幽靈波利、惡魔波利沿用共用 catalog。
- [第 396 批清冊](../boss-behavior-tree/PLAN.md#15-第-396-批遷移清冊與順序) 的首領已完成登記。第 406 批把獸人英雄與巴風特的招式升到版本 16。附錄 A 列出共用執行器、快照及專屬場地的影響。

## 4. 技能相依收斂

`model/skills/skill-execution-host.ts:4` 匯入 `BattleBossArea`、`BattleBossAreaFx`、`BattleCastVisual`、`BattlePlayerStats`、`BattleSkillModDelta`、`BattleSkillUpgradeEntry`、`DamageNumberSeries`。 `:192` inline import `BattleSkillLevelBreakdown`。 `:5` 匯入 `ActiveBuffSnapshot`，`:7` 匯入 `BattleDerivedPower`，`:3` 匯入 `FalconTiming`。技能原子的 `SkillTargetRef`、`SkillHitContext`、`SkillProjectileSpawn`、`SkillAtomImpactHost` 也要檢查間接相依。

| 目前依賴 | 收斂方式與驗收 |
| --- | --- |
| 地面區域、特效、施法畫面、傷害串 | Host 接收窄版 `SkillArea`、座標、命中群組與效果 key。adapter 轉為事件及渲染資料。技能、首領共用的形狀留在 arena 的 combat。保留傷害群組 ID、每 hit 的事件和總計時機。 |
| stats、derived 及 buffs | `battle-skill-host.ts` 投影所需的攻擊、魔攻、速度、天賦擴充與 buff 數值。先用現有欄位、唯讀結構。依 `skill-execution-host.ts:56`–`:58`、`:84`–`:157` 的讀寫契約保留行為。 |
| 升級 delta、history、gear level breakdown | 共用數值型別放技能 domain。戰況與快照沿用欄位和資料形狀。執行端 `RuntimeSkillSlot` 持有 cooldown、pending echo 與進行中的施法。查詢等級、升級及效果採用窄輸入。 |
| 隨機、找目標、傷害、投射物、施法、飛鷹、狀態 | 延用現有命令點。提供同一 RNG 和實體順序。用 adapter 對照真實模擬與測試替身的事件。職業施放搬移後保留 `active-skill-casts.ts:34`、`:44` 的派發順序與回退。 |

純計算移動時，`entities/skill` 只依賴同一 slice、已批准的 `@x` 或 shared。

| 檔案 | 現況與可移範圍 |
| --- | --- |
| `skills/standalone-balance.ts:2`、`:41` | 資料表與純傷害倍率。檔案無 import，可整支移動。 |
| `skills/skill-deity.ts:6`–`:7` | 只有一個戰況型別匯入。先下移 delta 型別，再搬神祇 rank 與倍率。保留 `skill-deity-effects` 的施法、命中及狀態在戰場。 |
| `skills/skill-upgrades.ts:15`–`:18`、`:52`、`:90`、`:108`、`:156` | 目前依賴戰況、常數、玩家初始化及 slot。提取只需要技能 ID、已用數量、品質、升級權重及外部 RNG 的部分。由戰場更新 slot、history、配裝與選卡。 |
| `skills/skill-area-plans.ts:9`–`:12`、`:47`–`:104` | 目前依賴戰況、天賦及 host。可提取純半徑、形狀及範圍倍率。目標選擇、座標、施法和區域生成留在戰場。 |
| `skills/skill-modifiers.ts:1`–`:36`、`:188`、`:310`–`:339` | 目前依賴戰況、`entities/character`、詞綴、傷害管道和 host。可先提取只依 ActiveSkillSpec 和數值的基礎施法時間、效果查表與命中旗標合併。由戰場組合暴擊、主屬性及裝備。 |
| `skills/skill-bolt-targets.ts:1`–`:6`、`skills/skill-cone-targets.ts:1`–`:16` | 目前依賴 runtime 目標。飛行延遲及純幾何部分可在只依數字／點座標時搬移。實際目標替補順序留在核心。 |

## 5. 工具、文件和查核

| 檢查 | 現況及搬移要求 |
| --- | --- |
| `scripts/check-boundaries.mjs:22`–`:30`、`:60`–`:94` | 辨認層、slice、segment、公開入口及 data 限制。沒有 segment 白名單，所以接受 `stages/`、`model/boss-runtime/`、`model/story-runtime/`。資料檔仍只可由同 slice 的 `model/` 匯入。加合成案例驗證同 slice stages、禁止 stages 跨 widget、合法 page→index、拒絕 page→stage 內檔。留意 registry→stage→runner→registry 迴圈。 |
| `scripts/check-static-data.test.mjs:134`–`:136` | 寫死 `picker-system`、`skill-executor`、`picker-view.rules`。搬移時更新對應引用。若 picker 畫面轉接保留在頁面，該路徑留原址。 |
| `scripts/generate-data-schemas.mjs:9`–`:11`、`:42`–`:45`；`scripts/check-data-baseline.mjs:46` | 產生器強制 `slice/data/<name>.data.json` 配對 `slice/model/<name>.schema.ts`。battle-tables、talent-effects、deep-tide-attacks 資料與 schema 成對移。用同 slice 的 model 讀 deep-tide JSON，再讓 stage 取已型別化的資料。核對資料指紋和路徑。 |
| `scripts/check-offline-api.mjs:26`、`:38`；`scripts/check-offline-api.test.mjs:37` | 地圖載入移入 `widgets/battle-arena/ui/battle-arena-session.ts`。離線檢查仍以 manifest 的本機 URL 為條件。 |
| `scripts/check-i18n-keys.test.mjs:88`；`scripts/data-localization-exceptions.json:64` | 前者是合成頁面範例，保留測試語意。後者要核對舊 `talent-effects.data.ts` 例外是否仍有檔案。 |
| `package.json:14`–`:16` | 每次合併前在隔離副本依序跑 `pnpm run check`，另跑指定種子、續玩與場景截圖。一個時間只跑一組瀏覽器或量測，用完立即關閉。 |

文件基準共有 79 個 Markdown 連結指向 `pages/battle/model/` 或 `pages/battle/lib/`，分布在 7 份文件。另有 14 份文件共 79 行出現這些路徑，包含純文字。保留 `battle-fsd-split` 已完成的版本記錄 17 個連結作歷史。其他 62 個為參考遷移清單。其中 61 個可解析，現有一個 `model/data/battle-tables.data.ts` 舊連結已失效。搬移批次更新其中指向實際搬動檔的連結。未移動的頁面轉接沿用原連結。

| 文件 | 連結數 |
| --- | ---: |
| `boss-behavior-tree/PLAN.md` | 6 |
| `battle-fsd-split/PLAN.md` | 17 |
| `second-job-expansion/PLAN.md` | 2 |
| `equipment-affixes/PLAN.md` | 13 |
| `skill-atoms/PLAN.md` | 5 |
| `overflow-mechanics/PLAN.md` | 30 |
| `equipment-affix-slots/PLAN.md` | 6 |

## 6. 提交順序與驗收

A0 在 A4 前獨立處理舊首領版本及失效資料。以下是規劃步驟對應的提交。檔數估算以基準計，每個移動檔計一次，含測試、索引及調整的引用。第 396 批已完成。修改同一個共用入口的提交依序合併。

| 批次／原步驟 | 檔數 | 依賴、可平行性及風險 | 此批回歸 |
| --- | ---: | --- | --- |
| A1／1 基準 | 3–10 | 396 全部合併後先執行。固定相同依賴和資料。固定種子、步長與輸入。 | `pnpm run check`。保存同種子事件 SHA、快照指紋、舊續玩樣本及塔重播。 |
| A2／2 分類 | 2–5 | A1 後，以附錄清冊重掃。與 A3 可並行準備，但先確認歸屬再搬。 | 比較新增、搬移及刪除清單。確認每項依賴可由下層提供。 |
| A3／3 戰場介面 | 4–10 | A1 後。先落實公開型別與空載入測試，保留現有呼叫入口。 | `pnpm run check`。用合成邊界圖驗證兩頁只匯入 arena 公開入口。 |
| A4a／4 模擬與規則搬移 | 220–270 | A2、A3 後序列。模擬器、戰況與大量 tests 互依。先用整組搬移保持相依方向與測試路徑，再重排子目錄。 | 完整 check、一般／競技場／塔／劇情的種子 SHA、有效續玩與各模式旗標。 |
| A4b／4 資料與工具路徑 | 10–22 | 與 A4a 同提交，或先準備雙路徑工具再順序移除舊路徑。不得暫時關閉資料檢查。 | Schema 重新驗證，確認資料指紋、i18n 及報表使用新路徑。 |
| A5／5 場景渲染 | 55–73 | A4 後合併。可由第二位 agent 在 A4 定下的型別及路徑上準備，等 A4 合併再重建。 | 完整 check，Chrome 依序比對傷害浮字、投射物、BGM、場景資源、窄／寬視窗。 |
| A6／6 畫布宿主 | 12–25 | A5 後序列。畫布、固定步、輸入、重播和生命週期有共同呼叫點。先接回正式戰鬥。 | 完整 check、同種子 SHA、暫停、倍速、滑鼠／鍵盤／搖桿、退出／重入、遮蔽頁籤、續玩。Chrome 確認 WebGL 和監聽釋放。 |
| A7／7 城堡試點 | 14–26 | A6 後序列。固定 StageModule 的故事、渲染、首領與序列化插入點。 | 城堡過場事件 SHA、有效續玩、過場箭矢／STR／鏡頭截圖、劇情獎勵一次。 |
| A8／8 每關一個提交 | 一般關 4–12；有腳本 10–25 | A7 後兩位 agent 可平行，例如 A 處理 `sunken`／`sewer`，B 處理 `deep_tide_rift`／`toy_factory`。由單一整合者依序改 registry。共用 snapshot、模擬步、月鈴或共用 catalog 的批次依序合併。 | 每關完整 check、該關 SHA 與有效續玩；另跑相同首領在塔／競技場／其他關卡的回歸。深潮、吉芬、節慶與金字塔各留一張機制截圖。 |
| A9a／9 純計算 | 8–18 | A4 後可與 A8 的獨立視覺準備平行。凡共用 export 或改模擬核心者等 A8 合併。 | 數值表與 i18n 檢查、升級／神祇／職業技能測試、固定種子 SHA。 |
| A9b／9 Host 和施放分組 | 15–28＋各職 3–12 | Host 先於各職分組，該提交序列。兩職業如只改各自施放檔，可平行準備，依序接派發表及合併。 | 同一 host 的測試替身與正式局一致。覆蓋所有已實作職業、技能原子、buff、投射物、擊殺續發。 |
| A10a／10 訓練模式 | 10–22 | A6、A9b 的公開介面都合併後開始。與訓練頁工具準備可平行。 | 完整 check、假人命中、屬性／種族／體型／防禦、生命週期、正式局 SHA 及快照相容對照。 |
| A10b／10 訓練頁、NPC 及五語 | 22–40 | 一位負責訓練頁和工具，另一位準備 NPC、路由和語系。兩者待 A10a 介面確定後依序整合。 | 完整 check、五語鍵、只讀存檔的存證測試、正式與訓練傷害顯示對照截圖、離場及重新載入。 |

每批保留基準的事件回歸與快照，不在檔案搬移時更新期望值來掩蓋差異。若某一步有解析順序或畫面改動，先補覆蓋原行為的重現案例。修正確認後再進下一批。負責合併的人統一跑會佔用機器的建置、Chrome 和量測。

### 6.1 第 414 批的 A4 邊界

模擬器、戰況型別、規則、資料與核心測試位於 `widgets/battle-arena`。
共用首領檔案放在 `model/boss-runtime/`。各關卡專屬掛鉤從 A7 開始分批整理。
正式頁及場景從 `@widgets/battle-arena` 取得戰場契約。路由、進度、結算、畫面轉接及場景渲染由頁面組裝。
需要場景或其他 widget 的整合測試也留在頁面。共用固定步函式移入模擬目錄，供正式頁與模擬測試使用。
戰場 JSON 與 Schema 一起交由既有資料檢查。快照指紋以第 414 批的合併基準驗證。
地圖下載仍在正式頁。既有離線 API 檢查持續驗證該位置。

### 6.2 第 416 批的 A5 邊界

戰鬥場景與渲染配套移至 `widgets/battle-arena/lib/`。正式頁由公開入口掛載場景並供應浮字工廠。
傷害浮字的三個編輯中檔案留在戰鬥頁。場景保有相同的初始化、更新、疊層與釋放順序。
頁面以小型匯入轉接使用已搬移的浮字資源。三檔搬移後可以移除轉接。
A5 透過正式頁面的浮字轉接維持原有渲染結果。

### 6.3 第 417 批的 A6 邊界

正式頁建立 `BattleArenaCanvasComponent`，把已驗證的開場設定、續玩或塔樓重播傳給宿主。宿主內的一局 `BattleArenaSession` 持有畫布、場景、固定步、輸入、插值與音效。地圖請求只接受素材索引解析的本機 URL。卸載會取消地圖請求、移除輸入及頁籤監聽、停止固定步和釋放場景。退出頁面時主動釋放 WebGL context。原畫布內重開的塔樓沿用同一個 context。

正式頁維護路由與帳號資料，接收戰況組裝 HUD、選卡及提示，並決定是否保存續玩、套用劇情獎勵及結算。本機塔錄製的資料由場次產生，交由正式頁寫入。暫留在頁面的三個浮字檔案由 A5 的工廠介面接入。

### 6.4 執行 A1 基準

在 `ro-survivors-ng/` 執行 `node scripts/battle-arena-baseline.mjs`。完整 `pnpm run check` 也會執行同一驗證。
腳本載入正式模擬器、快照編解碼及塔樓重播解碼。逐步記錄完整事件，保留同一步的原始事件次序。結束時比較整份快照指紋。

- 一般關卡覆蓋怪物生成、擊殺與拾取。競技場從開局推進 70 秒，涵蓋 42 位首領登場與出招。
- 城堡使用固定的可走場地，覆蓋開場對話指令、演出與守城。塔樓從第 10 層開局，另讀入 60 Hz、舊版 30 Hz 的錄製樣本並重播首領招式。
- `battle-arena-baseline.json` 保留舊王座快照以驗證版本淘汰與結算所需的解碼。續玩與兩個塔樓重播的 SHA 以最新首領版本錄製。
- A0 已讓塔樓使用最新首領行為樹，並由第 408 批更新塔樓、續玩和歷史樣本的預期值。A4 使用合併後的現行基準。
- 事件指紋不符時，檢查事件內容、順序與發生的 tick。只有快照指紋不符時，錯誤會列出各樣本的預期值、實際值及重產指令。
- 確認快照欄位變更後，執行 `node scripts/battle-arena-baseline.mjs --write`。指令保留舊續玩、塔重播及種子等輸入，只重算指紋。A4 搬移時使用既有的預期值。

## 7. 設計決定

1. 擴充與基本關卡都放在 `stages/<stage-id>/`，沿用現有擴充設定控制開放。
2. 月鈴留在共用渲染，因為野外與塔都會使用。犬妖決鬥待決，暫留共用。
3. A0 保留最新首領行為樹並清除舊版本。舊資料的處理方式見 [使用者決定](PLAN.md#10-使用者決定與偏離原作)。
4. 訓練場的假人、技能及局內指令依 [訓練場實作設計](../training-ground/IMPLEMENTATION.md)。

## 附錄 A．每檔歸屬與匯入依據

以下保留第 407 批的搬移前清冊。第 407 批以 `529f97bc` 重掃設計基準 `a273023f` 之後的檔案。現有 model 共 277 檔，lib 共 57 檔。
清冊包含測試及型別匯入。行號指匯入敘述在目前來源檔的位置。表中的目錄是後續的搬移目標。

### A.1 新增和變動

戰鬥頁自設計基準起新增 8 檔、變動 40 檔。這段期間沒有搬移或刪除戰鬥頁檔案。第 407 批沿用目前路徑。
新增的 `model/battle-arena-contract.spec.ts` 驗證正式頁與公開介面相容，歸正式頁整合測試。

| 範圍 | 狀態 | 檔案 |
| --- | --- | --- |
| 首領核心 | 新增 6 檔 | `model/bosses/pyramid-encounter-atoms.ts`、`model/bosses/pyramid-encounter-queue.ts`、`model/bosses/upstream-boss-attacks.spec.ts`、`model/bosses/workshop-encounter-atoms.ts`、`model/bosses/workshop-encounter-queue.ts`、`model/bosses/workshop-encounter-tree.spec.ts` |
| 關卡回歸 | 新增 1 檔 | `model/loot/gear-effects-drop.spec.ts`、`model/native-encounter.spec.ts` |
| `model/bosses/` | 變動 16 檔 | `model/bosses/boss-atom-executor.ts`、`model/bosses/boss-atom-queue.ts`、`model/bosses/catalog.ts`、`model/bosses/controller.ts`、`model/bosses/deep-tide-tree.spec.ts`、`model/bosses/encounter-script-tree.spec.ts`、`model/bosses/goblin-attacks.ts`、`model/bosses/goblin-encounter-atoms.ts`、`model/bosses/goblin-encounter-tree.spec.ts`、`model/bosses/jump-boss-tree.spec.ts`、`model/bosses/kobold-encounter-atoms.ts`、`model/bosses/phase-two-atoms.ts`、`model/bosses/phase-two-tree.spec.ts`、`model/bosses/pyramid-attacks.ts`、`model/bosses/strouf-tree.spec.ts`、`model/bosses/toy-factory-attacks.ts` |
| `model/simulation/` | 變動 10 檔 | `model/simulation/battle-initialization.ts`、`model/simulation/battle-monster-death.ts`、`model/simulation/battle-pickup-collection.ts`、`model/simulation/battle-pyramid-state.ts`、`model/simulation/battle-runtime-state.ts`、`model/simulation/battle-simulation-context.ts`、`model/simulation/battle-simulator.spec.ts`、`model/simulation/battle-snapshot-restore.ts`、`model/simulation/battle-snapshot-write.ts`、`model/simulation/battle-state-view.ts` |
| `model/` | 變動 12 檔 | `model/battle-entry.ts`、`model/battle-hooks-behaviors.integration.spec.ts`、`model/battle-state.ts`、`model/battle-tables.ts`、`model/expanded-encounters-parity.spec.ts`、`model/expanded-maze.integration.spec.ts`、`model/expanded-orc-village.integration.spec.ts`、`model/goblin-boss-attacks.integration.spec.ts`、`model/loot/loot-system.spec.ts`、`model/loot/loot-system.ts`、`model/mvp-boss-attacks.integration.spec.ts`、`model/spawning/wave-spawner.ts` |
| `data/` | 變動 1 檔 | `data/boss-attack-labels.json` |
| `ui/` | 變動 1 檔 | `ui/battle.page.ts` |

| 新基準的提交 | 分類決定 |
| --- | --- |
| 396h（`c0323950`）與 396g（`714719f6`） | 跨關的 workshop、pyramid 原子、排程和首領快照歸 `model/boss-runtime/`。金字塔、玩具工廠的場地規則歸各自關卡。深潮的種子拆分（`6e390ec2`）跟隨 `stages/deep_tide_rift/`。A0 清理舊首領路徑。 |
| 1.4.0 單機整合（`53f8443c`）與新增掉落（`30538c51`） | `standaloneBalanceRules` 的模擬與掉落規則歸戰場核心。角色掉落表、關卡、怪物、成就與塔重播資料仍由各實體層提供。 |
| 特殊副本（`2e38eb71`） | 獸人英雄與巴風特的競技場專屬入場、名單和倍率歸 `stages/mvp_arena/`。跨關共用招式歸首領核心，獎勵仍由正式頁面結算。 |
| 406（`9b13f7af`） | 獸人英雄與巴風特的招式由跨關執行器、catalog 與佇列共用。`upstream-boss-attacks.spec.ts` 跟隨首領核心。版本 16 的樹資料與 Schema 留在怪物實體層。 |
| 裝備效果（`529f97bc`） | 裝備效果的掉落和拾取規則歸戰場核心。快照與塔重播的旗標由各實體保存。正式頁依重播資料轉交旗標。 |
| 南門（`baf2ed58`） | 廣場的 `south-gate.ts`、路由、場景及 NPC 都留在 `pages/plaza/`。`entities/run-session` 保存 `returnHub`。`ui/battle.page.ts` 負責返回南門。 |
| 獸人村與迷宮（`c422b652`） | 通用原生波次解析及 `nativeEncounterRules` 歸核心。兩關的特殊生成策略及測試各歸 `stages/orc_village/`、`stages/maze/`。關卡與怪物 JSON 留在實體層。素材 URL 與 BGM API 留在 `shared`。 |

A4 拆開 `model/index.ts` 內的戰場核心與頁面轉接匯出。正式頁保留 `battle-entry`、`battle-view-builders` 及 `chest-slots.rules`。
跨核心及頁面轉接的測試留頁面整合層。將純模擬案例拆到戰場核心後，再隨對應關卡搬移。
兩頁都從戰場公開入口取得契約。

### A.2 model 目錄

| 檔案 | 歸屬與搬移位置 | 基準依據 |
| --- | --- | --- |
| `model/affix-slot-drop.integration.spec.ts` | **戰場核心**。model | 測試匯入 `model/simulation/battle-simulator.ts:7`、`model/battle-state.ts:8` |
| `model/affix-tier-drop.integration.spec.ts` | **戰場核心**。model | 測試匯入 `model/simulation/battle-simulator.ts:5`、`model/battle-state.ts:6` |
| `model/battle-audio.spec.ts` | **戰場核心**。model | 測試匯入 `model/battle-audio.ts:3`、`src/shared/lib/audio/index.ts:2` |
| `model/battle-audio.ts` | **戰場核心**。model | 由 `model/simulation/battle-monsters.ts:4` 引用；匯入 `src/entities/stage/index.ts:8`、`src/shared/lib/audio/index.ts:9` |
| `model/battle-chat-log.spec.ts` | **頁面流程**。頁面轉接聊天、翻譯及素材 | 測試匯入 `model/battle-chat-log.ts:4`、`src/shared/lib/i18n/testing/index.ts:1` |
| `model/battle-chat-log.ts` | **頁面流程**。頁面轉接聊天、翻譯及素材 | 由 `ui/battle.page.ts:7` 引用；匯入 `model/skills/skill-executor.ts:6`、`model/battle-state.ts:7` |
| `model/battle-click-move.spec.ts` | **戰場核心**。model | 測試匯入 `model/battle-click-move.ts:2`、`src/shared/lib/walk-grid/index.ts:9` |
| `model/battle-click-move.ts` | **戰場核心**。model | 由 `ui/battle.page.ts:90` 引用；匯入 `src/shared/lib/walk-grid/index.ts:7`、`src/shared/lib/orbit-camera.ts:8` |
| `model/battle-constants.ts` | **戰場核心**。model | 由 `model/battle-view-builders.ts:50` 引用；匯入 `model/battle-state.ts:14`、`src/entities/monster/index.ts:7` |
| `model/battle-entry.ts` | **頁面流程**。正式讀檔及結算獎勵入口 | 由 `ui/battle.page.ts:89` 引用；匯入 `model/battle-state.ts:15`、`model/story/story-data.ts:17` |
| `model/battle-hooks-behaviors.integration.spec.ts` | **戰場核心**。model | 測試匯入 `model/simulation/battle-simulator.ts:7`、`model/battle-state.ts:8` |
| `model/battle-page.rules.spec.ts` | **頁面流程**。正式局暫停和離場決策 | 測試匯入 `model/battle-page.rules.ts:2` |
| `model/battle-page.rules.ts` | **頁面流程**。正式局暫停和離場決策 | 由 `model/index.ts:153` 引用；無專案內匯入 |
| `model/battle-shortcuts.spec.ts` | **頁面流程**。正式頁面快捷鈕視圖狀態 | 測試匯入 `model/battle-shortcuts.ts:3`、`src/shared/lib/storage/index.ts:2` |
| `model/battle-shortcuts.ts` | **頁面流程**。正式頁面快捷鈕視圖狀態 | 由 `ui/battle-shortcuts.component.ts:4` 引用；匯入 `src/entities/difficulty/index.ts:1`、`src/shared/lib/storage/index.ts:2` |
| `model/battle-skill-audio.spec.ts` | **戰場核心**。model | 測試匯入 `model/battle-skill-audio.ts:3`、`src/entities/skill/index.ts:2` |
| `model/battle-skill-audio.ts` | **戰場核心**。model | 由 `lib/hit-feedback/cumulative-hit-pitch.ts:1` 引用；匯入 `model/battle-state.ts:1` |
| `model/battle-stat-breakdown.spec.ts` | **戰場核心**。model | 測試匯入 `model/battle-stat-breakdown.ts:10`、`model/player/player-init.ts:11` |
| `model/battle-stat-breakdown.ts` | **戰場核心**。model | 由 `model/simulation/battle-stat-projection.ts:13` 引用；匯入 `model/battle-state.ts:21`、`model/player/player-init.ts:22` |
| `model/battle-state.ts` | **戰場核心**。model | 由 `lib/actors/battle-falcon-flights.ts:4` 引用；匯入 `model/combat/incoming-damage-log.ts:1`、`model/combat/attack-speed.ts:2` |
| `model/battle-tables.schema.ts` | **戰場核心**。arena model 根目錄，與 data/battle-tables 配對 | 由 `model/battle-tables.ts:6` 引用；匯入 `zod:1` |
| `model/battle-tables.ts` | **戰場核心**。model | 由 `model/battle-view-builders.ts:61` 引用；匯入 `data/battle-tables.data.json:5`、`model/battle-tables.schema.ts:8` |
| `model/battle-view-builders.spec.ts` | **頁面流程**。依賴 HUD、掉落展示及暫停 widget | 測試匯入 `model/battle-view-builders.ts:10`、`model/battle-tables.ts:20` |
| `model/battle-view-builders.ts` | **頁面流程**。依賴 HUD、掉落展示及暫停 widget | 由 `model/progression/chest-slots.rules.ts:8` 引用；匯入 `model/battle-constants.ts:50`、`model/battle-state.ts:52` |
| `model/boss-attacks.integration.spec.ts` | **戰場核心**。model | 測試匯入 `model/simulation/battle-simulator.ts:6`、`model/battle-state.ts:7` |
| `model/boss-gear-drop.integration.spec.ts` | **戰場核心**。model | 測試匯入 `model/simulation/battle-simulator.ts:7`、`model/battle-constants.ts:8` |
| `model/bosses/behavior-tree.spec.ts` | **戰場核心**。共用。model/boss-runtime | 測試匯入 `src/entities/monster/index.ts:3`、`model/bosses/behavior-tree.ts:4` |
| `model/bosses/behavior-tree.ts` | **戰場核心**。共用。model/boss-runtime | 由 `model/bosses/controller.ts:29` 引用；匯入 `src/entities/monster/index.ts:1` |
| `model/bosses/boss-atom-executor.ts` | **戰場核心**。共用。model/boss-runtime | 由 `model/bosses/controller.ts:30` 引用；匯入 `src/entities/monster/index.ts:1`、`src/shared/lib/combat-action/index.ts:2` |
| `model/bosses/boss-atom-queue.ts` | **戰場核心**。共用。model/boss-runtime | 由 `model/bosses/boss-atom-executor.ts:6` 引用；匯入 `src/entities/monster/index.ts:1`、`model/battle-state.ts:3` |
| `model/bosses/boss-tree-snapshot.ts` | **戰場核心**。共用。model/boss-runtime | 由 `model/bosses/controller.ts:32` 引用；匯入 `model/bosses/boss-atom-queue.ts:3` |
| `model/bosses/cast.ts` | **戰場核心**。共用。model/boss-runtime | 由 `model/bosses/boss-atom-executor.ts:5` 引用；匯入 `src/entities/monster/index.ts:1`、`src/entities/status-effect/index.ts:2` |
| `model/bosses/catalog.ts` | **戰場核心**。共用。model/boss-runtime；欄位專屬規則逐關轉註冊 | 由 `model/bosses/boss-atom-executor.ts:9` 引用；匯入 `src/entities/monster/index.ts:1`、`model/battle-state.ts:4` |
| `model/bosses/controller.spec.ts` | **戰場核心**。共用。model/boss-runtime；專屬邏輯用 handler | 測試匯入 `src/entities/difficulty/index.ts:3`、`src/entities/monster/index.ts:4` |
| `model/bosses/controller.ts` | **戰場核心**。共用。model/boss-runtime；專屬邏輯用 handler | 由 `model/simulation/battle-runtime-state.ts:17` 引用；匯入 `src/entities/monster/index.ts:1`、`src/entities/run-session/index.ts:6` |
| `model/bosses/deep-tide-atoms.ts` | **戰場核心**。單關。stages/deep_tide_rift | 由 `model/bosses/boss-atom-executor.ts:8` 引用；匯入 `src/entities/monster/index.ts:1`、`data/deep-tide-attacks.data.json:3` |
| `model/bosses/deep-tide-attacks.ts` | **戰場核心**。單關。stages/deep_tide_rift | 由 `model/bosses/boss-atom-executor.ts:7` 引用；匯入 `data/deep-tide-attacks.data.json:1`、`model/battle-state.ts:2` |
| `model/bosses/deep-tide-tree.spec.ts` | **戰場核心**。單關。stages/deep_tide_rift | 測試匯入 `src/entities/difficulty/index.ts:5`、`model/battle-state.ts:6` |
| `model/bosses/encounter-script-tree.spec.ts` | **戰場核心**。共用。model/boss-runtime | 測試匯入 `src/entities/difficulty/index.ts:5`、`model/battle-state.ts:6` |
| `model/bosses/festival-encounter-atoms.ts` | **戰場核心**。節慶。stages/festival | 由 `model/bosses/boss-atom-executor.ts:10` 引用；匯入 `src/entities/monster/index.ts:1`、`model/battle-state.ts:3` |
| `model/bosses/festival-encounter-queue.ts` | **戰場核心**。節慶。stages/festival | 由 `model/bosses/boss-atom-queue.ts:5` 引用；無專案內匯入 |
| `model/bosses/festival-encounter-runtime.ts` | **戰場核心**。節慶。stages/festival | 由 `model/bosses/boss-atom-executor.ts:11` 引用；匯入 `model/battle-state.ts:1`、`model/bosses/boss-atom-queue.ts:2` |
| `model/bosses/festival-encounter-tree.spec.ts` | **戰場核心**。節慶。stages/festival | 測試匯入 `src/entities/difficulty/index.ts:5`、`model/battle-state.ts:6` |
| `model/bosses/field-encounter-atoms.ts` | **戰場核心**。共用。model/boss-runtime | 由 `model/bosses/boss-atom-executor.ts:17` 引用；匯入 `src/entities/monster/index.ts:1`、`model/battle-state.ts:3` |
| `model/bosses/field-encounter-queue.ts` | **戰場核心**。共用。model/boss-runtime | 由 `model/bosses/boss-atom-queue.ts:7` 引用；無專案內匯入 |
| `model/bosses/field-encounter-tree.spec.ts` | **戰場核心**。共用。model/boss-runtime | 測試匯入 `src/entities/difficulty/index.ts:5`、`model/battle-state.ts:6` |
| `model/bosses/geffen-attacks.ts` | **戰場核心**。共用。model/boss-runtime；旗幟過濾可拆到 stages/geffen | 由 `model/bosses/catalog.ts:6` 引用；匯入 `model/battle-state.ts:1`、`model/bosses/cast.ts:2` |
| `model/bosses/geffen-encounter.ts` | **戰場核心**。共用待細分。model/boss-runtime；證明限定後移吉芬場地掛鉤 | 由 `model/bosses/controller.ts:37` 引用；匯入 `src/entities/monster/index.ts:1`、`model/battle-state.ts:2` |
| `model/bosses/geometry.spec.ts` | **戰場核心**。共用。model/boss-runtime | 測試匯入 `model/battle-state.ts:3`、`model/bosses/geometry.ts:4` |
| `model/bosses/geometry.ts` | **戰場核心**。共用。model/boss-runtime | 由 `model/bosses/controller.ts:26` 引用；匯入 `model/battle-state.ts:1` |
| `model/bosses/goblin-attacks.ts` | **戰場核心**。共用。model/boss-runtime | 由 `model/bosses/catalog.ts:17` 引用；匯入 `model/battle-state.ts:1`、`model/bosses/cast.ts:2` |
| `model/bosses/goblin-encounter-atoms.ts` | **戰場核心**。共用。model/boss-runtime | 由 `model/bosses/boss-atom-executor.ts:12` 引用；匯入 `src/entities/monster/index.ts:1`、`model/battle-state.ts:3` |
| `model/bosses/goblin-encounter-queue.ts` | **戰場核心**。共用。model/boss-runtime | 由 `model/bosses/boss-atom-queue.ts:8` 引用；無專案內匯入 |
| `model/bosses/goblin-encounter-runtime.ts` | **戰場核心**。共用。model/boss-runtime | 由 `model/bosses/controller.ts:22` 引用；匯入 `model/battle-state.ts:1`、`model/bosses/boss-atom-queue.ts:2` |
| `model/bosses/goblin-encounter-tree.spec.ts` | **戰場核心**。共用。model/boss-runtime | 測試匯入 `src/entities/difficulty/index.ts:5`、`model/battle-state.ts:6` |
| `model/bosses/goblin-throne.ts` | **戰場核心**。單關。stages/goblin_throne | 由 `model/bosses/controller.ts:33` 引用；匯入 `model/battle-state.ts:1`、`model/deterministic-rng.ts:2` |
| `model/bosses/ink-encounter-atoms.ts` | **戰場核心**。節慶。stages/festival | 由 `model/bosses/boss-atom-executor.ts:13` 引用；匯入 `src/entities/monster/index.ts:1`、`model/battle-state.ts:3` |
| `model/bosses/ink-encounter-queue.ts` | **戰場核心**。節慶。stages/festival | 由 `model/bosses/boss-atom-queue.ts:9` 引用；無專案內匯入 |
| `model/bosses/ink-script.ts` | **戰場核心**。節慶。stages/festival | 由 `model/bosses/ink-encounter-atoms.ts:7` 引用；無專案內匯入 |
| `model/bosses/jump-boss-tree.spec.ts` | **戰場核心**。共用。model/boss-runtime | 測試匯入 `src/entities/difficulty/index.ts:5`、`model/battle-state.ts:6` |
| `model/bosses/kobold-encounter-atoms.ts` | **戰場核心**。共用。model/boss-runtime | 由 `model/bosses/boss-atom-executor.ts:14` 引用；匯入 `src/entities/monster/index.ts:1`、`model/battle-state.ts:3` |
| `model/bosses/kobold-encounter-queue.ts` | **戰場核心**。共用。model/boss-runtime | 由 `model/bosses/boss-atom-queue.ts:6` 引用；無專案內匯入 |
| `model/bosses/kobold-encounter-runtime.ts` | **戰場核心**。共用。model/boss-runtime | 由 `model/bosses/controller.ts:21` 引用；匯入 `model/battle-state.ts:1`、`model/bosses/boss-atom-queue.ts:2` |
| `model/bosses/kobold-encounter-tree.spec.ts` | **戰場核心**。共用。model/boss-runtime | 測試匯入 `src/entities/difficulty/index.ts:5`、`model/battle-state.ts:6` |
| `model/bosses/label.ts` | **戰場核心**。共用。model/boss-runtime | 由 `lib/scene/battle-scene.ts:31` 引用；匯入 `data/boss-attack-labels.json:1` |
| `model/bosses/lake-encounter-atoms.ts` | **戰場核心**。共用。model/boss-runtime；活動與海底分開提供資料 | 由 `model/bosses/boss-atom-executor.ts:15` 引用；匯入 `src/entities/monster/index.ts:1`、`model/battle-state.ts:3` |
| `model/bosses/louyang-attacks.ts` | **戰場核心**。節慶。stages/festival | 由 `model/bosses/boss-atom-executor.ts:16` 引用；匯入 `model/battle-state.ts:1`、`model/bosses/cast.ts:3` |
| `model/bosses/moon-bell.ts` | **戰場核心**。共用。model/boss-runtime | 由 `model/bosses/controller.ts:38` 引用；匯入 `src/entities/run-session/index.ts:1`、`model/battle-state.ts:3` |
| `model/bosses/phase-two-atoms.ts` | **戰場核心**。共用。model/boss-runtime | 由 `model/bosses/boss-atom-executor.ts:18` 引用；匯入 `src/entities/monster/index.ts:1`、`model/battle-state.ts:2` |
| `model/bosses/phase-two-tree.spec.ts` | **戰場核心**。共用。model/boss-runtime | 測試匯入 `src/entities/account-stash/index.ts:5`、`src/entities/character/index.ts:6` |
| `model/bosses/pyramid-attacks.ts` | **戰場核心**。單關。stages/pyramid | 由 `lib/actors/battle-monster-visuals.ts:6` 引用；匯入 `model/battle-state.ts:1`、`model/bosses/cast.ts:2` |
| `model/bosses/pyramid-encounter-atoms.ts` | **戰場核心**。共用。model/boss-runtime；金字塔專屬場地規則由 stages/pyramid 提供 | 由 `model/bosses/boss-atom-executor.ts:21` 引用；匯入 `src/entities/monster/index.ts:1`、`model/bosses/boss-atom-queue.ts:3` |
| `model/bosses/pyramid-encounter-queue.ts` | **戰場核心**。共用。model/boss-runtime | 由 `model/bosses/boss-atom-queue.ts:12` 引用；無專案內匯入 |
| `model/bosses/sea-fox-tree.spec.ts` | **戰場核心**。共用。model/boss-runtime | 測試匯入 `src/entities/difficulty/index.ts:5`、`model/battle-state.ts:6` |
| `model/bosses/shaman-attacks.ts` | **戰場核心**。共用。model/boss-runtime | 由 `model/bosses/catalog.ts:35` 引用；匯入 `model/bosses/cast.ts:1` |
| `model/bosses/snake-lord.ts` | **戰場核心**。節慶。stages/festival | 由 `model/bosses/catalog.ts:29` 引用；匯入 `model/bosses/cast.ts:1`、`model/bosses/ink-script.ts:2` |
| `model/bosses/strouf-tree.spec.ts` | **戰場核心**。共用。model/boss-runtime | 測試匯入 `src/entities/account-stash/index.ts:5`、`src/entities/character/index.ts:6` |
| `model/bosses/toy-factory-attacks.ts` | **戰場核心**。單關。stages/toy_factory；共用招式 handler 保留原登記 | 由 `model/bosses/boss-atom-executor.ts:19` 引用；匯入 `model/bosses/cast.ts:6` |
| `model/bosses/upstream-boss-attacks.spec.ts` | **戰場核心**。共用。model/boss-runtime | 測試匯入 `model/simulation/battle-simulator.ts:11`、`model/bosses/controller.ts:14` |
| `model/bosses/white-lady.ts` | **戰場核心**。節慶。stages/festival | 由 `model/bosses/catalog.ts:32` 引用；匯入 `model/bosses/cast.ts:1` |
| `model/bosses/workshop-encounter-atoms.ts` | **戰場核心**。共用。model/boss-runtime；關卡掛鉤只宣告專屬條件 | 由 `model/bosses/boss-atom-executor.ts:20` 引用；匯入 `src/entities/monster/index.ts:1`、`model/bosses/boss-atom-queue.ts:3` |
| `model/bosses/workshop-encounter-queue.ts` | **戰場核心**。共用。model/boss-runtime | 由 `model/bosses/boss-atom-queue.ts:10` 引用；無專案內匯入 |
| `model/bosses/workshop-encounter-tree.spec.ts` | **戰場核心**。共用。model/boss-runtime | 測試匯入 `model/bosses/boss-tree-snapshot.ts:8`、`model/bosses/controller.ts:9` |
| `model/bundle-acceptance.integration.spec.ts` | **戰場核心**。model | 測試匯入 `model/simulation/battle-simulator.ts:7`、`model/battle-state.ts:8` |
| `model/byalan-boss-attacks.integration.spec.ts` | **戰場核心**。model | 測試匯入 `model/simulation/battle-simulator.ts:6`、`model/battle-state.ts:7` |
| `model/cheat-commands.integration.spec.ts` | **戰場核心**。model | 測試匯入 `model/simulation/battle-simulator.ts:8`、`src/entities/account-stash/index.ts:2` |
| `model/combat-overflow.integration.spec.ts` | **戰場核心**。model | 測試匯入 `model/simulation/battle-simulator.ts:7`、`model/battle-state.ts:8` |
| `model/combat/attack-speed.spec.ts` | **戰場核心**。model/combat | 測試匯入 `model/combat/attack-speed.ts:3`、`src/entities/character/index.ts:1` |
| `model/combat/attack-speed.ts` | **戰場核心**。model/combat | 由 `model/battle-state.ts:2` 引用；無專案內匯入 |
| `model/combat/cluster-targeting.spec.ts` | **戰場核心**。model/combat | 測試匯入 `model/combat/cluster-targeting.ts:2`、`model/skills/skill-execution-host.ts:3` |
| `model/combat/cluster-targeting.ts` | **戰場核心**。model/combat | 由 `model/skills/active-skill-casts.ts:33` 引用；匯入 `model/skills/skill-execution-host.ts:12`、`model/combat/target-priority.ts:13` |
| `model/combat/combo-system.ts` | **戰場核心**。model/combat | 由 `model/simulation/battle-initialization.ts:19` 引用；匯入 `model/battle-constants.ts:9`、`model/battle-state.ts:15` |
| `model/combat/damage-pipeline.spec.ts` | **戰場核心**。model/combat | 測試匯入 `model/combat/damage-pipeline.ts:6`、`model/player/player-init.ts:16` |
| `model/combat/damage-pipeline.ts` | **戰場核心**。model/combat | 由 `model/player/talent-hooks.ts:17` 引用；匯入 `model/battle-constants.ts:18`、`model/battle-state.ts:34` |
| `model/combat/incoming-damage-log.spec.ts` | **頁面流程**。記錄與暫停畫面的整合測試 | 測試匯入 `model/combat/incoming-damage-log.ts:8`、`model/simulation/battle-simulator.ts:6` |
| `model/combat/incoming-damage-log.ts` | **戰場核心**。model/combat | 由 `model/battle-state.ts:1` 引用；匯入 `src/entities/run-session/index.ts:1` |
| `model/combat/target-priority.integration.spec.ts` | **戰場核心**。model/combat | 測試匯入 `model/simulation/battle-simulator.ts:8`、`model/battle-state.ts:9` |
| `model/combat/target-priority.ts` | **戰場核心**。model/combat | 由 `model/combat/cluster-targeting.ts:13` 引用；匯入 `src/entities/monster/index.ts:1` |
| `model/coverage.md` | **戰場核心**。模型測試與移植對照文件；移到 arena model 並更新現行索引 | 無專案內匯入 |
| `model/deep-tide-attacks.schema.ts` | **戰場核心**。arena model 根目錄，與 data/deep-tide-attacks 配對；供 stages/deep_tide_rift 使用 | 匯入 `zod:1`；無 TS 呼叫者 |
| `model/deep-tide-rift.integration.spec.ts` | **戰場核心**。model | 測試匯入 `model/simulation/battle-simulator.ts:9`、`model/battle-state.ts:10` |
| `model/deterministic-rng.spec.ts` | **戰場核心**。model | 測試匯入 `model/deterministic-rng.ts:2` |
| `model/deterministic-rng.ts` | **戰場核心**。model | 由 `model/bosses/controller.ts:9` 引用；無專案內匯入 |
| `model/endless-tower.spec.ts` | **頁面流程**。塔樓讀檔、模擬、重播及結算的整合測試 | 測試匯入 `model/battle-entry.ts:22`、`model/simulation/battle-simulator.ts:23` |
| `model/endless-tower.ts` | **戰場核心**。model | 由 `model/simulation/battle-endless.ts:2` 引用；匯入 `model/battle-state.ts:17`、`src/entities/tower/index.ts:6` |
| `model/expanded-content-battle.integration.spec.ts` | **頁面流程**。擴充場次的戰鬥與頁面投影 | 測試匯入 `model/battle-constants.ts:10`、`model/simulation/battle-simulator.ts:11` |
| `model/expanded-e4-and-cards.integration.spec.ts` | **頁面流程**。擴充卡片與頁面投影 | 測試匯入 `model/simulation/battle-simulator.ts:15`、`model/battle-state.ts:16` |
| `model/expanded-encounters-parity.spec.ts` | **戰場核心**。model | 測試匯入 `model/battle-tables.ts:11`、`src/entities/card/index.ts:2` |
| `model/expanded-maze.integration.spec.ts` | **頁面流程**。包含 battle-entry 的迷宮整合測試 | 測試匯入 `model/spawning/wave-spawner.ts:2`、`model/battle-audio.ts:16` |
| `model/expanded-orc-village.integration.spec.ts` | **頁面流程**。包含 battle-entry 的獸人村整合測試 | 測試匯入 `model/spawning/wave-spawner.ts:2`、`model/battle-audio.ts:16` |
| `model/expanded-pyramid.integration.spec.ts` | **頁面流程**。包含 battle-entry 的金字塔整合測試 | 測試匯入 `model/battle-audio.ts:12`、`model/battle-entry.ts:13` |
| `model/expanded-status-battle.integration.spec.ts` | **戰場核心**。model | 測試匯入 `model/simulation/battle-simulator.ts:19`、`model/battle-state.ts:20` |
| `model/expanded-toy-factory.integration.spec.ts` | **頁面流程**。包含 battle-entry 及畫面投影的玩具工廠整合測試 | 測試匯入 `model/battle-audio.ts:16`、`model/battle-constants.ts:17` |
| `model/field-boss-encounters.integration.spec.ts` | **戰場核心**。model | 測試匯入 `model/simulation/battle-simulator.ts:9`、`model/bosses/catalog.ts:10` |
| `model/flee.spec.ts` | **頁面流程**。離場聊天與戰鬥的整合測試 | 測試匯入 `model/battle-chat-log.ts:12`、`model/simulation/battle-simulator.ts:13` |
| `model/forge-skill-budget.spec.ts` | **戰場核心**。model | 測試匯入 `model/forge-skill-budget.ts:4`、`src/entities/item/index.ts:2` |
| `model/forge-skill-budget.ts` | **戰場核心**。model | 由 `model/skills/skill-modifiers.ts:25` 引用；匯入 `src/entities/item/index.ts:1`、`src/entities/skill/index.ts:2` |
| `model/geffen-boss-attacks.integration.spec.ts` | **戰場核心**。model | 測試匯入 `model/simulation/battle-simulator.ts:7`、`model/battle-state.ts:8` |
| `model/goblin-boss-attacks.integration.spec.ts` | **戰場核心**。model | 測試匯入 `model/simulation/battle-simulator.ts:7`、`model/battle-state.ts:8` |
| `model/incoming-damage-view.ts` | **頁面流程**。匯入 pause-summary | 由 `ui/battle.page.ts:1` 引用；匯入 `model/bosses/label.ts:4`、`model/combat/incoming-damage-log.ts:5` |
| `model/index.ts` | **頁面流程**。拆分入口。核心匯出移到 widget。頁面流程留原入口 | 由 `ui/battle.page.ts:129` 引用；匯入 `model/battle-state.ts:5`、`model/battle-constants.ts:6` |
| `model/loot/gear-effects-drop.spec.ts` | **戰場核心**。model/loot。驗證裝備效果的掉落旗標及續玩 | 測試匯入 `src/entities/item/index.ts:3`、`model/loot/loot-system.ts:4` |
| `model/loot/loot-system.spec.ts` | **戰場核心**。model/loot | 測試匯入 `model/loot/loot-system.ts:13`、`model/battle-constants.ts:10` |
| `model/loot/loot-system.ts` | **戰場核心**。model/loot | 由 `lib/pickups/battle-pickup-visuals.ts:15` 引用；匯入 `model/battle-constants.ts:44`、`model/battle-state.ts:66` |
| `model/louyang-boss-attacks.integration.spec.ts` | **戰場核心**。model | 測試匯入 `model/simulation/battle-simulator.ts:8`、`model/battle-state.ts:9` |
| `model/minimap.rules.spec.ts` | **頁面流程**。正式頁的區域及標記呈現。目前只有該頁使用。座標能力隨戰場 | 測試匯入 `model/minimap.rules.ts:2` |
| `model/minimap.rules.ts` | **頁面流程**。正式頁的區域及標記呈現。目前只有該頁使用。座標能力隨戰場 | 由 `ui/battle.page.ts:108` 引用；無專案內匯入 |
| `model/mob-scaling.spec.ts` | **戰場核心**。model | 測試匯入 `model/spawning/wave-spawner.ts:2` |
| `model/monster-attributes-parity.spec.ts` | **戰場核心**。model | 測試匯入 `model/battle-constants.ts:10`、`src/entities/monster/index.ts:2` |
| `model/monster-chase.integration.spec.ts` | **戰場核心**。model | 測試匯入 `model/simulation/battle-simulator.ts:7`、`model/deterministic-rng.ts:8` |
| `model/multi-hit-death.integration.spec.ts` | **戰場核心**。model | 測試匯入 `model/simulation/battle-simulator.ts:7`、`model/battle-state.ts:8` |
| `model/mvp-boss-attacks.integration.spec.ts` | **戰場核心**。model | 測試匯入 `model/simulation/battle-simulator.ts:8`、`model/battle-state.ts:9` |
| `model/native-encounter.spec.ts` | **戰場核心**。model/spawning。驗證獸人村、迷宮的原生波次及保存規則 | 測試匯入 `model/spawning/wave-spawner.ts:5`、`src/entities/stage/index.ts:4` |
| `model/nearest-walkable.spec.ts` | **戰場核心**。model | 測試匯入 `model/nearest-walkable.ts:2` |
| `model/nearest-walkable.ts` | **戰場核心**。model | 由 `model/bosses/controller.ts:10` 引用；匯入 `model/battle-state.ts:13`、`src/shared/lib/walk-grid/index.ts:12` |
| `model/payon-boss-attacks.integration.spec.ts` | **戰場核心**。model | 測試匯入 `model/simulation/battle-simulator.ts:6`、`model/battle-state.ts:7` |
| `model/payon-cave-boss-attacks.integration.spec.ts` | **戰場核心**。model | 測試匯入 `model/simulation/battle-simulator.ts:6`、`model/bosses/controller.ts:7` |
| `model/pet-training.integration.spec.ts` | **戰場核心**。model | 測試匯入 `model/simulation/battle-simulator.ts:7`、`model/battle-state.ts:8` |
| `model/picker-controller.spec.ts` | **戰場核心**。model | 測試匯入 `model/simulation/battle-simulator.ts:8`、`model/progression/picker-system.ts:9` |
| `model/picker-job-lineage.spec.ts` | **戰場核心**。model | 測試匯入 `model/simulation/battle-simulator.ts:8`、`model/battle-state.ts:9` |
| `model/picker-passive-lines.spec.ts` | **戰場核心**。model | 測試匯入 `model/skills/skill-executor.ts:2`、`model/progression/picker-system.ts:3` |
| `model/pickup-loot.integration.spec.ts` | **戰場核心**。model | 測試匯入 `model/simulation/battle-simulator.ts:7`、`model/battle-state.ts:8` |
| `model/player-status-hud.spec.ts` | **頁面流程**。匯入 battle-hud | 測試匯入 `model/player-status-hud.ts:4`、`model/combat/damage-pipeline.ts:3` |
| `model/player-status-hud.ts` | **頁面流程**。匯入 battle-hud | 由 `ui/battle.page.ts:99` 引用；匯入 `model/battle-state.ts:4`、`src/shared/lib/assets/index.ts:1` |
| `model/player/battle-pet.ts` | **戰場核心**。model/player | 由 `model/simulation/battle-initialization.ts:14` 引用；匯入 `model/battle-state.ts:6`、`model/loot/loot-system.ts:7` |
| `model/player/falcon-timing.ts` | **戰場核心**。model/player | 由 `lib/actors/battle-falcon-flights.ts:5` 引用；無專案內匯入 |
| `model/player/pet-speech.spec.ts` | **戰場核心**。model/player | 測試匯入 `model/player/pet-speech.ts:8`、`model/simulation/battle-simulator.ts:7` |
| `model/player/pet-speech.ts` | **戰場核心**。model/player | 由 `model/simulation/battle-initialization.ts:16` 引用；無專案內匯入 |
| `model/player/player-init.spec.ts` | **戰場核心**。model/player | 測試匯入 `model/player/player-init.ts:21`、`model/battle-constants.ts:9` |
| `model/player/player-init.ts` | **戰場核心**。model/player | 由 `model/battle-stat-breakdown.ts:22` 引用；匯入 `model/battle-constants.ts:60`、`model/battle-state.ts:92` |
| `model/player/talent-hooks.spec.ts` | **戰場核心**。model/player | 測試匯入 `model/player/talent-hooks.ts:28`、`model/combat/damage-pipeline.ts:8` |
| `model/player/talent-hooks.ts` | **戰場核心**。model/player | 由 `model/simulation/battle-initialization.ts:20` 引用；匯入 `model/player/falcon-timing.ts:1`、`model/combat/target-priority.ts:2` |
| `model/poison-source.spec.ts` | **戰場核心**。model | 測試匯入 `model/combat/damage-pipeline.ts:2` |
| `model/progression/chest-slots.rules.spec.ts` | **頁面流程**。匯入 level-up-picker | 測試匯入 `model/progression/chest-slots.rules.ts:2` |
| `model/progression/chest-slots.rules.ts` | **頁面流程**。匯入 level-up-picker | 由 `ui/battle.page.ts:103` 引用；匯入 `model/battle-state.ts:4`、`model/battle-view-builders.ts:8` |
| `model/progression/passive-upgrade.ts` | **戰場核心**。model/progression | 由 `model/battle-stat-breakdown.ts:23` 引用；無專案內匯入 |
| `model/progression/picker-effect-rows.spec.ts` | **頁面流程**。測試頁面轉接的卡片差值 | 測試匯入 `model/progression/picker-effect-rows.ts:11`、`model/simulation/battle-simulator.ts:9` |
| `model/progression/picker-effect-rows.ts` | **頁面流程**。卡片說明及數值差異轉接 | 由 `ui/battle.page.ts:128` 引用；匯入 `model/battle-state.ts:5`、`model/progression/picker-system.ts:7` |
| `model/progression/picker-system.ts` | **戰場核心**。model/progression | 由 `model/progression/picker-effect-rows.ts:7` 引用；匯入 `model/battle-constants.ts:13`、`model/progression/passive-upgrade.ts:14` |
| `model/progression/picker-view.rules.spec.ts` | **頁面流程**。測試頁面轉接的卡片 icon 與提示 | 測試匯入 `model/progression/picker-view.rules.ts:2` |
| `model/progression/picker-view.rules.ts` | **頁面流程**。卡片 icon 及提示轉接 | 由 `ui/battle.page.ts:107` 引用；匯入 `model/battle-state.ts:6`、`model/skills/skill-executor.ts:7` |
| `model/progression/run-picker-snapshot.spec.ts` | **戰場核心**。model/progression | 測試匯入 `model/progression/run-picker-snapshot.ts:2` |
| `model/progression/run-picker-snapshot.ts` | **戰場核心**。model/progression | 由 `model/simulation/battle-snapshot-restore.ts:11` 引用；匯入 `data/legacy-run-labels.json:3`、`model/battle-state.ts:4` |
| `model/progression/upgrade-text.spec.ts` | **頁面流程**。測試頁面轉接的升級歷史文字 | 測試匯入 `model/progression/upgrade-text.ts:9`、`model/battle-state.ts:8` |
| `model/progression/upgrade-text.ts` | **頁面流程**。升級歷史文字及提示 | 由 `ui/battle.page.ts:127` 引用；匯入 `model/battle-state.ts:3`、`src/entities/skill/index.ts:1` |
| `model/projectile-targets.spec.ts` | **戰場核心**。model | 測試匯入 `model/player/player-init.ts:4`、`model/skills/skill-executor.ts:5` |
| `model/pyramid-boss-attacks.integration.spec.ts` | **戰場核心**。model | 測試匯入 `model/simulation/battle-simulator.ts:6`、`src/entities/account-stash/index.ts:1` |
| `model/pyramid-snapshot.ts` | **戰場核心**。model/simulation；原子技能也使用玩家序列化 | 由 `model/bosses/controller.ts:11` 引用；匯入 `model/combat/damage-pipeline.ts:1`、`model/skills/skill-execution-host.ts:2` |
| `model/sewer-boss-attacks.integration.spec.ts` | **戰場核心**。model | 測試匯入 `model/simulation/battle-simulator.ts:6`、`model/battle-state.ts:7` |
| `model/sfx.spec.ts` | **戰場核心**。model | 測試匯入 `model/simulation/battle-simulator.ts:7`、`src/entities/account-stash/index.ts:3` |
| `model/simulation/battle-atom-restore.ts` | **戰場核心**。model/simulation | 由 `model/simulation/battle-simulator.ts:61` 引用；匯入 `model/skills/skill-atom-snapshot.ts:1`、`model/pyramid-snapshot.ts:2` |
| `model/simulation/battle-buffs.ts` | **戰場核心**。model/simulation | 由 `model/simulation/battle-simulator.ts:70` 引用；匯入 `model/combat/damage-pipeline.ts:1`、`model/simulation/battle-simulation-context.ts:2` |
| `model/simulation/battle-deity-effects.ts` | **戰場核心**。model/simulation | 由 `model/simulation/battle-simulator.ts:86` 引用；匯入 `model/skills/skill-deity-effects.ts:2`、`model/skills/skill-execution-host.ts:3` |
| `model/simulation/battle-endless.ts` | **戰場核心**。model/simulation | 由 `model/simulation/battle-simulator.ts:194` 引用；匯入 `model/endless-tower.ts:2`、`model/deterministic-rng.ts:3` |
| `model/simulation/battle-finish.ts` | **戰場核心**。model/simulation | 由 `model/simulation/battle-simulator.ts:193` 引用；匯入 `model/endless-tower.ts:3`、`model/battle-constants.ts:4` |
| `model/simulation/battle-initialization.ts` | **戰場核心**。model/simulation | 由 `model/simulation/battle-simulator.ts:5` 引用；匯入 `model/endless-tower.ts:11`、`model/spawning/festival-rare.ts:12` |
| `model/simulation/battle-monster-damage.ts` | **戰場核心**。model/simulation | 由 `model/simulation/battle-simulator.ts:140` 引用；匯入 `model/skills/skill-atom-types.ts:1`、`model/skills/skill-deity-effects.ts:4` |
| `model/simulation/battle-monster-death.ts` | **戰場核心**。model/simulation | 由 `model/simulation/battle-simulator.ts:170` 引用；匯入 `model/endless-tower.ts:3`、`model/player/pet-speech.ts:4` |
| `model/simulation/battle-monsters.ts` | **戰場核心**。model/simulation | 由 `model/simulation/battle-simulator.ts:131` 引用；匯入 `model/spawning/festival-rare.ts:2`、`model/nearest-walkable.ts:3` |
| `model/simulation/battle-picker-actions.ts` | **戰場核心**。model/simulation | 由 `model/simulation/battle-simulator.ts:25` 引用；匯入 `model/endless-tower.ts:1`、`model/battle-constants.ts:2` |
| `model/simulation/battle-picker-rolls.ts` | **戰場核心**。model/simulation | 由 `model/simulation/battle-simulator.ts:184` 引用；匯入 `model/battle-constants.ts:1`、`model/battle-state.ts:2` |
| `model/simulation/battle-pickup-collection.ts` | **戰場核心**。model/simulation | 由 `model/simulation/battle-simulator.ts:49` 引用；匯入 `model/battle-audio.ts:4`、`model/player/battle-pet.ts:5` |
| `model/simulation/battle-player-damage.ts` | **戰場核心**。model/simulation | 由 `model/simulation/battle-simulator.ts:183` 引用；匯入 `model/player/pet-speech.ts:15`、`model/battle-constants.ts:16` |
| `model/simulation/battle-player-motion.ts` | **戰場核心**。model/simulation | 由 `model/simulation/battle-simulator.ts:71` 引用；匯入 `model/nearest-walkable.ts:2`、`model/battle-constants.ts:3` |
| `model/simulation/battle-player-statuses.ts` | **戰場核心**。model/simulation | 由 `model/simulation/battle-simulator.ts:173` 引用；匯入 `model/combat/damage-pipeline.ts:15`、`model/spawning/wave-spawner.ts:16` |
| `model/simulation/battle-projectiles.ts` | **戰場核心**。model/simulation | 由 `model/simulation/battle-simulator.ts:171` 引用；匯入 `model/battle-constants.ts:2`、`model/battle-skill-audio.ts:3` |
| `model/simulation/battle-pyramid-state.ts` | **戰場核心**。model/simulation；第 8 步再分純快照工具與 stages/pyramid | 由 `model/simulation/battle-simulator.ts:63` 引用；匯入 `model/pyramid-snapshot.ts:3`、`model/nearest-walkable.ts:4` |
| `model/simulation/battle-run-controls.ts` | **戰場核心**。model/simulation | 由 `model/simulation/battle-simulator.ts:16` 引用；匯入 `model/battle-state.ts:2`、`model/simulation/battle-simulation-context.ts:3` |
| `model/simulation/battle-run-items.ts` | **戰場核心**。model/simulation | 由 `model/simulation/battle-simulator.ts:151` 引用；匯入 `model/skills/skill-deity.ts:3`、`model/battle-constants.ts:4` |
| `model/simulation/battle-runtime-state.ts` | **戰場核心**。model/simulation | 由 `model/simulation/battle-atom-restore.ts:5` 引用；匯入 `model/combat/incoming-damage-log.ts:1`、`model/skills/skill-atom-types.ts:3` |
| `model/simulation/battle-simulation-context.ts` | **戰場核心**。model/simulation | 由 `model/simulation/battle-atom-restore.ts:6` 引用；匯入 `model/battle-state.ts:16`、`model/skills/skill-atom-snapshot.ts:2` |
| `model/simulation/battle-simulator.spec.ts` | **頁面流程**。拆分模擬與頁面步進測試。快捷步進案例留頁面 | 測試匯入 `model/simulation/battle-simulator.ts:10`、`model/battle-shortcuts.ts:11` |
| `model/simulation/battle-simulator.ts` | **戰場核心**。model/simulation | 由 `model/index.ts:7` 引用；匯入 `model/skills/skill-atom-types.ts:1`、`model/battle-state.ts:2` |
| `model/simulation/battle-skill-host.ts` | **戰場核心**。model/simulation | 由 `model/simulation/battle-simulator.ts:77` 引用；匯入 `model/skills/skill-cone-targets.ts:1`、`model/battle-skill-audio.ts:7` |
| `model/simulation/battle-snapshot-restore.ts` | **戰場核心**。model/simulation | 由 `model/simulation/battle-simulator.ts:62` 引用；匯入 `model/skills/skill-atom-snapshot.ts:1`、`model/skills/skill-execution-host.ts:10` |
| `model/simulation/battle-snapshot-write.ts` | **戰場核心**。model/simulation | 由 `model/simulation/battle-simulator.ts:60` 引用；匯入 `model/simulation/battle-runtime-state.ts:1`、`model/progression/run-picker-snapshot.ts:11` |
| `model/simulation/battle-stat-projection.ts` | **戰場核心**。model/simulation | 由 `model/simulation/battle-simulator.ts:7` 引用；匯入 `model/endless-tower.ts:2`、`model/battle-state.ts:3` |
| `model/simulation/battle-state-view.ts` | **戰場核心**。model/simulation | 由 `model/simulation/battle-simulator.ts:15` 引用；匯入 `model/endless-tower.ts:3`、`model/spawning/festival-rare.ts:4` |
| `model/simulation/battle-step.ts` | **戰場核心**。model/simulation | 由 `model/simulation/battle-simulator.ts:6` 引用；匯入 `model/skills/skill-atom-executor.ts:1`、`model/player/battle-pet.ts:4` |
| `model/simulation/battle-story-actions.ts` | **戰場核心**。model/simulation | 由 `model/simulation/battle-simulator.ts:41` 引用；匯入 `model/story/story-data.ts:2`、`model/battle-state.ts:3` |
| `model/simulation/battle-talent-effects.ts` | **戰場核心**。model/simulation | 由 `model/simulation/battle-simulator.ts:115` 引用；匯入 `model/player/falcon-timing.ts:2`、`model/combat/damage-pipeline.ts:4` |
| `model/simulation/battle-targeting.ts` | **戰場核心**。model/simulation | 由 `model/simulation/battle-simulator.ts:106` 引用；匯入 `model/combat/target-priority.ts:2`、`model/skills/skill-executor.ts:3` |
| `model/simulation/battle-test-actions.ts` | **戰場核心**。model/simulation | 由 `model/simulation/battle-simulator.ts:48` 引用；匯入 `model/battle-constants.ts:6`、`model/battle-state.ts:7` |
| `model/simulation/battle-vending.ts` | **戰場核心**。model/simulation | 由 `model/simulation/battle-simulator.ts:98` 引用；匯入 `model/skills/skill-execution-host.ts:1`、`model/combat/target-priority.ts:2` |
| `model/simulation/battle-zones.ts` | **戰場核心**。model/simulation | 由 `model/simulation/battle-simulator.ts:172` 引用；匯入 `model/skills/skill-deity-effects.ts:2`、`model/combat/target-priority.ts:3` |
| `model/skill-atoms.integration.spec.ts` | **戰場核心**。model | 測試匯入 `model/simulation/battle-simulator.ts:8`、`model/battle-state.ts:9` |
| `model/skill-closure-audio.integration.spec.ts` | **戰場核心**。model | 測試匯入 `model/battle-skill-audio.ts:7`、`model/simulation/battle-simulator.ts:8` |
| `model/skill-cooldown-range.spec.ts` | **戰場核心**。model | 測試匯入 `model/simulation/battle-simulator.ts:5`、`src/entities/account-stash/index.ts:2` |
| `model/skill-damage-upgrade.spec.ts` | **頁面流程**。包含頁面升級提示的傷害整合測試 | 測試匯入 `model/progression/picker-system.ts:3`、`model/progression/upgrade-text.ts:6` |
| `model/skill-impact-timing.integration.spec.ts` | **戰場核心**。model | 測試匯入 `model/simulation/battle-simulator.ts:6`、`model/battle-state.ts:7` |
| `model/skill-level-affix.integration.spec.ts` | **戰場核心**。model | 測試匯入 `model/simulation/battle-simulator.ts:7`、`model/battle-state.ts:8` |
| `model/skill-levels.integration.spec.ts` | **戰場核心**。model | 測試匯入 `model/battle-constants.ts:8`、`model/battle-skill-audio.ts:9` |
| `model/skill-wiki-targets.spec.ts` | **戰場核心**。model | 測試匯入 `model/skills/skill-executor.ts:5`、`src/entities/skill/index.ts:3` |
| `model/skills/active-skill-casts.ts` | **戰場核心**。model/skills | 由 `model/skills/skill-executor.ts:26` 引用；匯入 `model/skills/skill-atom-executor.ts:2`、`model/skills/skill-bolt-targets.ts:3` |
| `model/skills/dedicated-skill-cast.ts` | **戰場核心**。model/skills | 由 `model/skills/dedicated-skill-casts.ts:5` 引用；匯入 `model/skills/skill-modifiers.ts:2`、`model/skills/skill-execution-host.ts:3` |
| `model/skills/dedicated-skill-casts.ts` | **戰場核心**。model/skills | 由 `model/skills/active-skill-casts.ts:44` 引用；匯入 `model/player/player-init.ts:2`、`model/skills/skill-execution-host.ts:3` |
| `model/skills/falcon-skill-casts.ts` | **戰場核心**。model/skills | 由 `model/skills/dedicated-skill-casts.ts:10` 引用；匯入 `model/player/falcon-timing.ts:1`、`model/battle-skill-audio.ts:3` |
| `model/skills/ground-skill-casts.ts` | **戰場核心**。model/skills | 由 `model/skills/dedicated-skill-casts.ts:9` 引用；匯入 `model/battle-skill-audio.ts:2`、`model/skills/skill-deity-effects.ts:3` |
| `model/skills/merchant-skill-casts.ts` | **戰場核心**。model/skills | 由 `model/skills/dedicated-skill-casts.ts:8` 引用；匯入 `model/battle-skill-audio.ts:1`、`model/skills/skill-deity-effects.ts:2` |
| `model/skills/movement-skill-casts.ts` | **戰場核心**。model/skills | 由 `model/skills/dedicated-skill-casts.ts:7` 引用；匯入 `model/battle-skill-audio.ts:1`、`model/skills/skill-deity-effects.ts:2` |
| `model/skills/second-job-casts.integration.spec.ts` | **戰場核心**。model/skills | 測試匯入 `model/simulation/battle-simulator.ts:8`、`model/battle-state.ts:9` |
| `model/skills/second-job-casts.ts` | **戰場核心**。model/skills | 由 `model/skills/active-skill-casts.ts:34` 引用；匯入 `model/skills/skill-execution-host.ts:2`、`model/battle-skill-audio.ts:3` |
| `model/skills/skill-area-atoms.ts` | **戰場核心**。model/skills | 由 `model/skills/skill-atom-executor.ts:11` 引用；匯入 `model/battle-skill-audio.ts:2`、`model/skills/skill-atom-types.ts:3` |
| `model/skills/skill-area-plans.ts` | **戰場核心**。model/skills | 由 `model/skills/active-skill-casts.ts:43` 引用；匯入 `model/battle-state.ts:9`、`model/player/player-init.ts:10` |
| `model/skills/skill-atom-executor.ts` | **戰場核心**。model/skills | 由 `model/simulation/battle-step.ts:1` 引用；匯入 `model/skills/skill-atom-types.ts:1`、`model/battle-skill-audio.ts:4` |
| `model/skills/skill-atom-snapshot.ts` | **戰場核心**。model/skills | 由 `model/simulation/battle-atom-restore.ts:1` 引用；匯入 `zod:1` |
| `model/skills/skill-atom-types.ts` | **戰場核心**。model/skills | 由 `model/simulation/battle-monster-damage.ts:1` 引用；匯入 `model/battle-state.ts:2`、`src/entities/skill/index.ts:1` |
| `model/skills/skill-bolt-targets.ts` | **戰場核心**。model/skills | 由 `model/skills/active-skill-casts.ts:3` 引用；匯入 `model/combat/target-priority.ts:1`、`model/skills/skill-execution-host.ts:2` |
| `model/skills/skill-cone-targets.ts` | **戰場核心**。model/skills | 由 `model/simulation/battle-skill-host.ts:1` 引用；匯入 `model/skills/skill-atom-types.ts:1` |
| `model/skills/skill-deity-effects.integration.spec.ts` | **頁面流程**。包含頁面 HUD 的神祇整合測試 | 測試匯入 `model/simulation/battle-simulator.ts:7`、`model/player-status-hud.ts:8` |
| `model/skills/skill-deity-effects.spec.ts` | **戰場核心**。model/skills | 測試匯入 `model/skills/skill-deity-effects.ts:2` |
| `model/skills/skill-deity-effects.ts` | **戰場核心**。model/skills | 由 `model/simulation/battle-deity-effects.ts:2` 引用；匯入 `model/battle-skill-audio.ts:3`、`model/battle-state.ts:4` |
| `model/skills/skill-deity.ts` | **戰場核心**。model/skills | 由 `model/progression/picker-effect-rows.ts:8` 引用；匯入 `model/battle-state.ts:6`、`src/entities/skill/index.ts:7` |
| `model/skills/skill-execution-host.ts` | **戰場核心**。model/skills | 由 `model/combat/cluster-targeting.ts:12` 引用；匯入 `model/skills/skill-atom-types.ts:2`、`model/player/falcon-timing.ts:3` |
| `model/skills/skill-executor.spec.ts` | **戰場核心**。model/skills | 測試匯入 `model/skills/skill-executor.ts:14`、`model/battle-constants.ts:7` |
| `model/skills/skill-executor.ts` | **戰場核心**。model/skills | 由 `model/battle-chat-log.ts:6` 引用；匯入 `model/battle-constants.ts:10`、`model/battle-skill-audio.ts:11` |
| `model/skills/skill-modifiers.ts` | **戰場核心**。model/skills | 由 `model/skills/active-skill-casts.ts:42` 引用；匯入 `model/battle-constants.ts:11`、`model/battle-state.ts:22` |
| `model/skills/skill-projectile-atom.ts` | **戰場核心**。model/skills | 由 `model/skills/skill-atom-executor.ts:7` 引用；匯入 `model/battle-skill-audio.ts:2`、`model/skills/skill-atom-types.ts:3` |
| `model/skills/skill-projectile-casts.ts` | **戰場核心**。model/skills | 由 `model/skills/active-skill-casts.ts:45` 引用；匯入 `model/skills/skill-cone-targets.ts:1`、`model/battle-skill-audio.ts:3` |
| `model/skills/skill-slots.ts` | **戰場核心**。model/skills | 由 `model/skills/skill-executor.ts:30` 引用；匯入 `model/battle-constants.ts:2`、`model/battle-state.ts:3` |
| `model/skills/skill-strike-atoms.ts` | **戰場核心**。model/skills | 由 `model/skills/skill-atom-executor.ts:6` 引用；匯入 `model/battle-skill-audio.ts:2`、`model/skills/skill-atom-types.ts:3` |
| `model/skills/skill-upgrades.ts` | **戰場核心**。model/skills | 由 `model/skills/skill-executor.ts:38` 引用；匯入 `model/battle-constants.ts:15`、`model/battle-state.ts:16` |
| `model/skills/standalone-balance.spec.ts` | **戰場核心**。model/skills | 測試匯入 `model/skills/standalone-balance.ts:3`、`model/spawning/wave-spawner.ts:4` |
| `model/skills/standalone-balance.ts` | **戰場核心**。model/skills | 由 `model/skills/skill-modifiers.ts:36` 引用；無專案內匯入 |
| `model/skills/support-skill-casts.ts` | **戰場核心**。model/skills | 由 `model/skills/dedicated-skill-casts.ts:6` 引用；匯入 `model/battle-skill-audio.ts:1`、`model/skills/skill-deity-effects.ts:2` |
| `model/spawning/festival-rare.ts` | **戰場核心**。stages/festival | 由 `lib/encounters/battle-boss-visuals.ts:2` 引用；匯入 `model/bosses/cast.ts:1`、`model/bosses/ink-script.ts:2` |
| `model/spawning/monster-chase-navigation.ts` | **戰場核心**。model/spawning | 由 `model/simulation/battle-initialization.ts:13` 引用；匯入 `model/battle-state.ts:2`、`model/nearest-walkable.ts:3` |
| `model/spawning/monster-settlement.spec.ts` | **戰場核心**。model/spawning | 測試匯入 `model/spawning/monster-settlement.ts:11`、`src/entities/achievement/index.ts:3` |
| `model/spawning/monster-settlement.ts` | **戰場核心**。model/spawning | 由 `model/index.ts:145` 引用；匯入 `model/battle-state.ts:13`、`src/entities/job/index.ts:9` |
| `model/spawning/wave-spawner.ts` | **戰場核心**。model/spawning | 由 `lib/actors/battle-monster-visuals.ts:7` 引用；匯入 `model/bosses/catalog.ts:21`、`model/story/story-data.ts:22` |
| `model/stage-ramp.spec.ts` | **戰場核心**。model | 測試匯入 `model/spawning/wave-spawner.ts:4`、`src/entities/difficulty/index.ts:3` |
| `model/start-skills.spec.ts` | **戰場核心**。model | 測試匯入 `src/entities/job/index.ts:2`、`src/entities/skill/index.ts:4` |
| `model/story/castle-elite-fight.spec.ts` | **戰場核心**。stages/prt_castle | 測試匯入 `model/story/castle-elite-fight.ts:3`、`model/battle-state.ts:2` |
| `model/story/castle-elite-fight.ts` | **戰場核心**。stages/prt_castle | 由 `lib/encounters/castle-elite-fight-view.ts:11` 引用；匯入 `model/battle-state.ts:2`、`model/deterministic-rng.ts:3` |
| `model/story/story-controller.spec.ts` | **戰場核心**。model/story | 測試匯入 `model/story/story-controller.ts:2`、`model/story/story-data.ts:3` |
| `model/story/story-controller.ts` | **戰場核心**。model/story-runtime 共用流程，劇情分支移入各關 | 由 `ui/battle.page.ts:104` 引用；匯入 `model/battle-state.ts:2`、`model/story/castle-elite-fight.ts:3` |
| `model/story/story-data.ts` | **戰場核心**。model/story-runtime 共用型別，劇情資料分 stages/sunken 和 stages/prt_castle | 由 `model/battle-entry.ts:17` 引用；無專案內匯入 |
| `model/story/story-quest.rules.spec.ts` | **戰場核心**。model/story | 測試匯入 `model/story/story-quest.rules.ts:2` |
| `model/story/story-quest.rules.ts` | **戰場核心**。model/story-runtime，與頁面分離 | 由 `model/story/story-controller.ts:4` 引用；無專案內匯入 |
| `model/sunken-boss-attacks.integration.spec.ts` | **戰場核心**。model | 測試匯入 `model/simulation/battle-simulator.ts:6`、`model/battle-state.ts:7` |
| `model/talent-effects.schema.ts` | **戰場核心**。arena model 根目錄，與 data/talent-effects 配對 | 由 `model/talent-effects.ts:3` 引用；匯入 `src/entities/skill/index.ts:2` |
| `model/talent-effects.ts` | **戰場核心**。model | 由 `model/player/player-init.ts:97` 引用；匯入 `data/talent-effects.data.json:1`、`model/talent-effects.schema.ts:5` |
| `model/talent-hooks-integration.spec.ts` | **戰場核心**。model | 測試匯入 `model/simulation/battle-simulator.ts:8`、`model/battle-state.ts:9` |
| `model/tower-display.rules.spec.ts` | **頁面流程**。正式塔樓日期及路由顯示 | 測試匯入 `model/tower-display.rules.ts:2` |
| `model/tower-display.rules.ts` | **頁面流程**。正式塔樓日期及路由顯示 | 由 `model/index.ts:151` 引用；無專案內匯入 |
| `model/tower-floors-card.spec.ts` | **戰場核心**。model | 測試匯入 `model/simulation/battle-simulator.ts:8`、`model/battle-state.ts:9` |
| `model/tower-floors-mode.spec.ts` | **戰場核心**。model | 測試匯入 `model/endless-tower.ts:2` |
| `model/upgrade-history-merge.spec.ts` | **頁面流程**。同受測的頁面轉接 | 測試匯入 `model/progression/upgrade-text.ts:2` |
| `model/wall-continuity.integration.spec.ts` | **戰場核心**。model | 測試匯入 `model/simulation/battle-simulator.ts:6`、`model/battle-state.ts:7` |
| `model/wave-loot-picker-combo.spec.ts` | **戰場核心**。model | 測試匯入 `model/battle-constants.ts:7`、`model/combat/combo-system.ts:12` |
| `model/wave-spawner-boss.spec.ts` | **戰場核心**。model | 測試匯入 `model/battle-constants.ts:3`、`model/spawning/wave-spawner.ts:5` |
| `model/wave-spawner-horde.spec.ts` | **戰場核心**。model | 測試匯入 `model/spawning/wave-spawner.ts:3`、`src/entities/difficulty/index.ts:2` |
| `model/wave37-mechanics.integration.spec.ts` | **戰場核心**。model | 測試匯入 `model/simulation/battle-simulator.ts:8`、`model/battle-state.ts:9` |
| `model/wave41-mechanics.integration.spec.ts` | **頁面流程**。包含頁面掉落和角色投影的整合測試 | 測試匯入 `model/battle-audio.ts:17`、`model/simulation/battle-simulator.ts:18` |
| `model/wave46-mechanics.integration.spec.ts` | **戰場核心**。model | 測試匯入 `model/simulation/battle-simulator.ts:30`、`model/battle-state.ts:31` |
| `model/wiki-stats-parity.spec.ts` | **頁面流程**。依賴 wiki widget，保留跨 widget 的頁面整合測試 | 測試匯入 `model/battle-constants.ts:16`、`model/player/player-init.ts:17` |
| `model/zero-damage-skills.integration.spec.ts` | **戰場核心**。model | 測試匯入 `model/battle-constants.ts:8`、`model/simulation/battle-simulator.ts:10` |

### A.3 lib 目錄

| 檔案 | 歸屬與搬移位置 | 基準依據 |
| --- | --- | --- |
| `lib/actors/battle-falcon-flights.spec.ts` | **戰場核心**。lib/actors | 測試匯入 `lib/actors/battle-falcon-flights.ts:3`、`model/player/falcon-timing.ts:2` |
| `lib/actors/battle-falcon-flights.ts` | **戰場核心**。lib/actors | 由 `lib/actors/battle-player-visuals.ts:13` 引用；匯入 `model/battle-state.ts:4`、`model/player/falcon-timing.ts:5` |
| `lib/actors/battle-monster-visuals.ts` | **戰場核心**。lib/actors | 由 `lib/scene/battle-scene.ts:29` 引用；匯入 `model/battle-state.ts:5`、`model/bosses/pyramid-attacks.ts:6` |
| `lib/actors/battle-player-visuals.ts` | **戰場核心**。lib/actors | 由 `lib/scene/battle-scene.ts:2` 引用；匯入 `model/battle-state.ts:10`、`lib/battle-sprite-frame.ts:11` |
| `lib/actors/monster-ground-aura.spec.ts` | **戰場核心**。lib/actors | 測試匯入 `lib/actors/monster-ground-aura.ts:3` |
| `lib/actors/monster-ground-aura.ts` | **戰場核心**。lib/actors | 由 `lib/actors/battle-monster-visuals.ts:11` 引用；匯入 `model/battle-state.ts:3`、`src/entities/monster/index.ts:1` |
| `lib/actors/monster-hp-overlay.spec.ts` | **戰場核心**。lib/actors | 測試匯入 `lib/actors/monster-hp-overlay.ts:4`、`model/battle-state.ts:3` |
| `lib/actors/monster-hp-overlay.ts` | **戰場核心**。lib/actors | 由 `lib/scene/battle-scene.ts:40` 引用；匯入 `model/battle-state.ts:2`、`src/entities/monster/index.ts:1` |
| `lib/battle-sprite-batches.spec.ts` | **戰場核心**。lib | 測試匯入 `lib/battle-sprite-batches.ts:4`、`src/shared/lib/world-renderer/index.ts:3` |
| `lib/battle-sprite-batches.ts` | **戰場核心**。lib | 由 `lib/actors/battle-monster-visuals.ts:8` 引用；匯入 `three:1` |
| `lib/battle-sprite-frame.ts` | **戰場核心**。lib | 由 `lib/actors/battle-player-visuals.ts:11` 引用；匯入 `src/shared/lib/assets/index.ts:1`、`src/shared/lib/world-renderer/index.ts:2` |
| `lib/damage-numbers/battle-damage-numbers.spec.ts` | **戰場核心**。lib/damage-numbers | 測試匯入 `lib/damage-numbers/battle-damage-numbers.ts:6`、`lib/battle-sprite-batches.ts:4` |
| `lib/damage-numbers/battle-damage-numbers.ts` | **戰場核心**。lib/damage-numbers | 由 `lib/scene/battle-camera.ts:6` 引用；匯入 `model/battle-state.ts:12`、`lib/hit-feedback/battle-hit-feedback.ts:13` |
| `lib/damage-numbers/critical-number-glyphs.ts` | **戰場核心**。lib/damage-numbers | 由 `lib/damage-numbers/battle-damage-numbers.ts:14` 引用；無專案內匯入 |
| `lib/damage-numbers/critical-number-style.ts` | **戰場核心**。lib/damage-numbers | 由 `lib/damage-numbers/battle-damage-numbers.ts:19` 引用；匯入 `model/battle-state.ts:1` |
| `lib/damage-numbers/damage-number-sprite-pool.spec.ts` | **戰場核心**。lib/damage-numbers | 測試匯入 `lib/damage-numbers/damage-number-sprite-pool.ts:3` |
| `lib/damage-numbers/damage-number-sprite-pool.ts` | **戰場核心**。lib/damage-numbers | 由 `lib/damage-numbers/battle-damage-numbers.ts:16` 引用；匯入 `three:1` |
| `lib/damage-numbers/damage-number-textures.spec.ts` | **戰場核心**。lib/damage-numbers | 測試匯入 `lib/damage-numbers/damage-number-textures.ts:2`、`lib/damage-numbers/critical-number-glyphs.ts:3` |
| `lib/damage-numbers/damage-number-textures.ts` | **戰場核心**。lib/damage-numbers | 由 `lib/damage-numbers/battle-damage-numbers.ts:15` 引用；匯入 `lib/damage-numbers/damage-number-sprite-pool.ts:2` |
| `lib/damage-numbers/damage-total-grid.spec.ts` | **戰場核心**。lib/damage-numbers | 測試匯入 `lib/damage-numbers/damage-total-grid.ts:2` |
| `lib/damage-numbers/damage-total-grid.ts` | **戰場核心**。lib/damage-numbers | 由 `lib/damage-numbers/battle-damage-numbers.ts:17` 引用；無專案內匯入 |
| `lib/encounters/battle-boss-visuals.ts` | **戰場核心**。lib/encounters | 由 `lib/scene/battle-scene-effects.ts:5` 引用；匯入 `model/spawning/festival-rare.ts:2`、`model/battle-state.ts:3` |
| `lib/encounters/boss-warning-material.ts` | **戰場核心**。lib/encounters | 由 `lib/encounters/battle-boss-visuals.ts:7` 引用；匯入 `model/battle-state.ts:3` |
| `lib/encounters/castle-elite-fight-view.ts` | **戰場核心**。stages/prt_castle | 由 `lib/scene/battle-scene.ts:37` 引用；匯入 `model/battle-state.ts:10`、`model/story/castle-elite-fight.ts:11` |
| `lib/encounters/kobold-duel-visual.ts` | **戰場核心**。lib/encounters；驗證吉芬旗幟的舊局／競技場過濾後移 stages/geffen | 由 `lib/encounters/battle-boss-visuals.ts:8` 引用；匯入 `model/battle-state.ts:3` |
| `lib/encounters/moon-bell-visual.ts` | **戰場核心**。lib/encounters；payon_cave 與塔樓共用月鈴 | 由 `lib/encounters/battle-boss-visuals.ts:9` 引用；匯入 `model/battle-state.ts:3` |
| `lib/hit-feedback/battle-hit-feedback.integration.spec.ts` | **戰場核心**。lib/hit-feedback | 測試匯入 `model/simulation/battle-simulator.ts:8`、`lib/hit-feedback/battle-hit-feedback.ts:9` |
| `lib/hit-feedback/battle-hit-feedback.spec.ts` | **戰場核心**。lib/hit-feedback | 測試匯入 `lib/hit-feedback/battle-hit-feedback.ts:4`、`model/battle-state.ts:3` |
| `lib/hit-feedback/battle-hit-feedback.ts` | **戰場核心**。lib/hit-feedback | 由 `lib/actors/battle-monster-visuals.ts:9` 引用；匯入 `model/battle-state.ts:2`、`src/entities/monster/index.ts:1` |
| `lib/hit-feedback/battle-hit-sparks.ts` | **戰場核心**。lib/hit-feedback | 由 `lib/actors/battle-monster-visuals.ts:10` 引用；匯入 `lib/hit-feedback/battle-hit-feedback.ts:3` |
| `lib/hit-feedback/cumulative-hit-pitch.spec.ts` | **戰場核心**。lib/hit-feedback | 測試匯入 `lib/hit-feedback/cumulative-hit-pitch.ts:11`、`model/battle-skill-audio.ts:7` |
| `lib/hit-feedback/cumulative-hit-pitch.ts` | **戰場核心**。lib/hit-feedback | 由 `ui/battle.page.ts:81` 引用；匯入 `model/battle-skill-audio.ts:1`、`model/battle-state.ts:2` |
| `lib/hit-feedback/player-hit-feedback.spec.ts` | **戰場核心**。lib/hit-feedback | 測試匯入 `lib/hit-feedback/player-hit-feedback.ts:4`、`model/battle-state.ts:3` |
| `lib/hit-feedback/player-hit-feedback.ts` | **戰場核心**。lib/hit-feedback | 由 `lib/actors/battle-player-visuals.ts:12` 引用；匯入 `model/battle-state.ts:1` |
| `lib/pickups/battle-cosmetic-physics.integration.spec.ts` | **戰場核心**。lib/pickups | 測試匯入 `model/simulation/battle-simulator.ts:9`、`lib/pickups/battle-cosmetic-physics.ts:10` |
| `lib/pickups/battle-cosmetic-physics.spec.ts` | **戰場核心**。lib/pickups | 測試匯入 `lib/pickups/battle-cosmetic-physics.ts:7`、`lib/pickups/battle-pickup-visuals.ts:5` |
| `lib/pickups/battle-cosmetic-physics.ts` | **戰場核心**。lib/pickups | 由 `lib/pickups/battle-pickup-visuals.ts:17` 引用；匯入 `model/battle-state.ts:3` |
| `lib/pickups/battle-pickup-beam.spec.ts` | **戰場核心**。lib/pickups | 測試匯入 `lib/pickups/battle-pickup-beam.ts:4` |
| `lib/pickups/battle-pickup-beam.ts` | **戰場核心**。lib/pickups | 由 `lib/pickups/battle-pickup-visuals.ts:18` 引用；匯入 `three:1` |
| `lib/pickups/battle-pickup-visuals.ts` | **戰場核心**。lib/pickups | 由 `lib/scene/battle-scene.ts:35` 引用；匯入 `model/battle-state.ts:14`、`model/loot/loot-system.ts:15` |
| `lib/scene/battle-camera.ts` | **戰場核心**。lib/scene | 由 `lib/scene/battle-scene.ts:11` 引用；匯入 `model/battle-state.ts:4`、`model/story/castle-elite-fight.ts:5` |
| `lib/scene/battle-display-settings.spec.ts` | **戰場核心**。lib/scene | 測試匯入 `lib/skill-visuals/battle-cast-bars.ts:4`、`model/skills/skill-executor.ts:5` |
| `lib/scene/battle-interpolation.spec.ts` | **戰場核心**。lib/scene | 測試匯入 `lib/scene/battle-interpolation.ts:4`、`model/battle-state.ts:2` |
| `lib/scene/battle-interpolation.ts` | **戰場核心**。lib/scene | 由 `ui/battle.page.ts:84` 引用；匯入 `model/battle-state.ts:2`、`model/story/castle-elite-fight.ts:5` |
| `lib/scene/battle-scene-effects.ts` | **戰場核心**。lib/scene | 由 `lib/scene/battle-scene.ts:1` 引用；匯入 `model/battle-state.ts:4`、`lib/encounters/battle-boss-visuals.ts:5` |
| `lib/scene/battle-scene.spec.ts` | **戰場核心**。lib/scene | 測試匯入 `lib/scene/battle-scene.ts:11`、`lib/actors/battle-player-visuals.ts:1` |
| `lib/scene/battle-scene.ts` | **戰場核心**。lib/scene | 由 `ui/battle.page.ts:109` 引用；匯入 `lib/scene/battle-scene-effects.ts:1`、`lib/actors/battle-player-visuals.ts:2` |
| `lib/scene/map-torch-visuals.spec.ts` | **戰場核心**。lib/scene | 測試匯入 `lib/scene/map-torch-visuals.ts:4`、`src/shared/lib/assets/index.ts:3` |
| `lib/scene/map-torch-visuals.ts` | **戰場核心**。lib/scene | 由 `lib/scene/battle-scene.ts:39` 引用；匯入 `src/shared/lib/assets/index.ts:2`、`src/shared/lib/world-renderer/index.ts:3` |
| `lib/skill-visuals/battle-cast-bars.ts` | **戰場核心**。lib/skill-visuals | 由 `lib/scene/battle-scene.ts:30` 引用；匯入 `model/battle-state.ts:2` |
| `lib/skill-visuals/battle-cast-visuals.spec.ts` | **戰場核心**。lib/skill-visuals | 測試匯入 `lib/skill-visuals/battle-cast-visuals.ts:6`、`model/skills/skill-executor.ts:5` |
| `lib/skill-visuals/battle-cast-visuals.ts` | **戰場核心**。lib/skill-visuals | 由 `lib/scene/battle-scene.ts:32` 引用；匯入 `model/battle-state.ts:4`、`lib/skill-visuals/battle-cast-bars.ts:5` |
| `lib/skill-visuals/combat-skill-art.ts` | **戰場核心**。lib/skill-visuals | 由 `lib/skill-visuals/mage-skill-visuals.ts:10` 引用；無專案內匯入 |
| `lib/skill-visuals/mage-skill-visuals.spec.ts` | **戰場核心**。lib/skill-visuals | 測試匯入 `lib/skill-visuals/mage-skill-visuals.ts:5`、`model/battle-state.ts:4` |
| `lib/skill-visuals/mage-skill-visuals.ts` | **戰場核心**。lib/skill-visuals | 由 `lib/scene/battle-scene.ts:38` 引用；匯入 `lib/skill-visuals/skill-field-visuals.ts:1`、`model/battle-skill-audio.ts:8` |
| `lib/skill-visuals/rod-projectile.ts` | **戰場核心**。lib/skill-visuals | 由 `lib/scene/battle-scene.ts:34` 引用；匯入 `three:1` |
| `lib/skill-visuals/skill-field-visuals.ts` | **戰場核心**。lib/skill-visuals | 由 `lib/skill-visuals/mage-skill-visuals.ts:1` 引用；匯入 `model/battle-state.ts:2` |

### A.4 model/bosses 逐檔歸屬

本節補充 57 檔的關卡責任。A0 完成後，以仍有呼叫者的最新樹、原子、場地規則和共用招式為搬移對象。

| 檔案 | 遭遇或關卡 | 分類與目標位置 | 匯入依據 | 遷移重查點 |
| --- | --- | --- | --- | --- |
| `behavior-tree.spec.ts` | 所有使用行為樹的首領 | 共用。model/boss-runtime | 測試匯入 `model/bosses/behavior-tree.ts:4`、`src/entities/monster/index.ts:3` | 396g/h 已合併。共用行為樹繼續支援所有 52 個登記 ID |
| `behavior-tree.ts` | 所有使用行為樹的首領 | 共用。model/boss-runtime | 由 `model/bosses/controller.ts:29` 引用；匯入 `src/entities/monster/index.ts:1` | 396g/h 已合併。共用行為樹執行契約 |
| `boss-atom-executor.ts` | 所有原子首領 | 共用。model/boss-runtime | 由 `model/bosses/controller.ts:30` 引用；匯入 `model/battle-state.ts:4`、`model/bosses/cast.ts:5` | 396g/h 已合併。執行器派發 pyramid 與 workshop 原子 |
| `boss-atom-queue.ts` | 所有有待執行招式的首領 | 共用。model/boss-runtime | 由 `model/bosses/boss-atom-executor.ts:6` 引用；匯入 `model/battle-state.ts:3`、`model/bosses/cast.ts:4` | 396g/h 已合併。佇列納入 pyramid 與 workshop 資料 |
| `boss-tree-snapshot.ts` | 所有有行為樹快照的首領 | 共用。model/boss-runtime | 由 `model/bosses/controller.ts:32` 引用；匯入 `model/bosses/boss-atom-queue.ts:3` | 396g/h 已合併。驗證最新行為樹快照與待執行招式 |
| `cast.ts` | 所有首領 | 共用。model/boss-runtime | 由 `model/bosses/boss-atom-executor.ts:5` 引用；匯入 `model/battle-state.ts:4`、`src/entities/monster/index.ts:1` | 核對新增 Cast 能力 |
| `catalog.ts` | 所有原始招式、第三階、塔及特殊副本 | 共用。model/boss-runtime；欄位專屬規則逐關轉註冊 | 由 `model/bosses/boss-atom-executor.ts:9` 引用；匯入 `model/battle-state.ts:4`、`model/bosses/geffen-attacks.ts:6` | 396g/h 已合併。A0 依實際呼叫者移除舊選招，保留可共用招式 |
| `controller.spec.ts` | 所有首領，含正式、劇情、塔、特殊副本 | 共用。model/boss-runtime；專屬邏輯用 handler | 測試匯入 `model/bosses/controller.ts:7`、`model/battle-state.ts:5` | 396g/h 已合併。A0 更新舊選招版本案例 |
| `controller.ts` | 所有首領，含正式、劇情、塔、特殊副本 | 共用。model/boss-runtime；專屬邏輯用 handler | 由 `model/simulation/battle-runtime-state.ts:17` 引用；匯入 `model/battle-state.ts:8`、`model/deterministic-rng.ts:9` | 396g/h 已合併。共用行為樹派發、佇列與最新快照留下，舊分支由 A0 移除 |
| `deep-tide-atoms.ts` | deep_tide_rift | 單關。stages/deep_tide_rift | 由 `model/bosses/boss-atom-executor.ts:8` 引用；匯入 `data/deep-tide-attacks.data.json:3`、`model/bosses/boss-atom-queue.ts:4` | 396m 基準已合併 |
| `deep-tide-attacks.ts` | deep_tide_rift | 單關。stages/deep_tide_rift | 由 `model/bosses/boss-atom-executor.ts:7` 引用；匯入 `data/deep-tide-attacks.data.json:1`、`model/battle-state.ts:2` | 396m 舊路徑待重放 |
| `deep-tide-tree.spec.ts` | deep_tide_rift | 單關。stages/deep_tide_rift | 測試匯入 `model/battle-state.ts:6`、`model/spawning/wave-spawner.ts:7` | 396m 已合併。6e390ec2 依種子拆分 48 秒一致性案例 |
| `encounter-script-tree.spec.ts` | payon_cave、geffen、goblin_throne 的腳本類型 | 共用。model/boss-runtime | 測試匯入 `model/battle-state.ts:6`、`model/spawning/wave-spawner.ts:7` | 396h 依種子拆分蛇王。涵蓋王座、吉芬、節慶與月鈴的狀態 |
| `festival-encounter-atoms.ts` | louyang、mvp_arena 中同類節慶首領 | 節慶。stages/festival | 由 `model/bosses/boss-atom-executor.ts:10` 引用；匯入 `model/battle-state.ts:3`、`model/bosses/boss-atom-queue.ts:4` | 396k 已合併 |
| `festival-encounter-queue.ts` | louyang、mvp_arena 中同類節慶首領 | 節慶。stages/festival | 由 `model/bosses/boss-atom-queue.ts:5` 引用；匯入 `zod:1` | 396k 已合併 |
| `festival-encounter-runtime.ts` | louyang、mvp_arena 中同類節慶首領 | 節慶。stages/festival | 由 `model/bosses/boss-atom-executor.ts:11` 引用；匯入 `model/battle-state.ts:1`、`model/bosses/boss-atom-queue.ts:2` | 396k 已合併 |
| `festival-encounter-tree.spec.ts` | louyang 活動招式 | 節慶。stages/festival | 測試匯入 `model/battle-state.ts:6`、`model/spawning/wave-spawner.ts:7` | 396k 已合併 |
| `field-encounter-atoms.ts` | geffen、prontera／maze 的龍蠅系、第三階施法者 | 共用。model/boss-runtime | 由 `model/bosses/boss-atom-executor.ts:17` 引用；匯入 `model/battle-state.ts:3`、`model/bosses/boss-atom-queue.ts:4` | 396e 已合併 |
| `field-encounter-queue.ts` | geffen、龍蠅與其他第三階場地 | 共用。model/boss-runtime | 由 `model/bosses/boss-atom-queue.ts:7` 引用；匯入 `zod:1` | 396e 已合併 |
| `field-encounter-tree.spec.ts` | geffen、prontera 龍蠅、第三階施法者 | 共用。model/boss-runtime | 測試匯入 `model/battle-state.ts:6`、`model/spawning/wave-spawner.ts:7` | 396e 已合併 |
| `geffen-attacks.ts` | 吉芬犬妖及巨蜈蚣的共用攻擊、競技場；吉芬專屬旗幟 | 共用。model/boss-runtime；旗幟過濾可拆到 stages/geffen | 由 `model/bosses/catalog.ts:6` 引用；匯入 `model/battle-state.ts:1`、`model/bosses/cast.ts:2` | 396e/j 已合併 |
| `geffen-encounter.ts` | geffen 決鬥／旗幟，另核對 mvp_arena 與塔模式過濾 | 共用待細分。model/boss-runtime；證明限定後移吉芬場地掛鉤 | 由 `model/bosses/controller.ts:37` 引用；匯入 `model/battle-state.ts:2`、`model/spawning/wave-spawner.ts:3` | 396j 已合併。犬妖決鬥待決，保留共用位置 |
| `geometry.spec.ts` | 所有共用形狀、連續位移及命中 | 共用。model/boss-runtime | 測試匯入 `model/bosses/geometry.ts:4`、`model/battle-state.ts:3` | 重驗新首領的幾何 |
| `geometry.ts` | 所有共用形狀、連續位移及命中 | 共用。model/boss-runtime | 由 `model/bosses/controller.ts:26` 引用；匯入 `model/battle-state.ts:1` | 重驗新首領的幾何 |
| `goblin-attacks.ts` | goblin_camp、goblin_throne、mvp_arena 所需的共用招式 | 共用。model/boss-runtime | 由 `model/bosses/catalog.ts:17` 引用；匯入 `model/battle-state.ts:1`、`model/bosses/cast.ts:2` | 396h 已整合蒸汽哥布靈。A0 確認跨王座、營地及競技場的最新招式 |
| `goblin-encounter-atoms.ts` | goblin_camp、goblin_throne 及非場地限定招式 | 共用。model/boss-runtime | 由 `model/bosses/boss-atom-executor.ts:12` 引用；匯入 `model/battle-state.ts:3`、`model/bosses/boss-atom-queue.ts:4` | 396i 已合併 |
| `goblin-encounter-queue.ts` | goblin_camp、goblin_throne 及非場地限定招式 | 共用。model/boss-runtime | 由 `model/bosses/boss-atom-queue.ts:8` 引用；匯入 `zod:1` | 396i 已合併 |
| `goblin-encounter-runtime.ts` | goblin_camp、goblin_throne 及非場地限定招式 | 共用。model/boss-runtime | 由 `model/bosses/controller.ts:22` 引用；匯入 `model/battle-state.ts:1`、`model/bosses/boss-atom-queue.ts:2` | 396i 已合併 |
| `goblin-encounter-tree.spec.ts` | 營地／王座的原子及王座腳本 | 共用。model/boss-runtime | 測試匯入 `model/battle-state.ts:6`、`model/spawning/wave-spawner.ts:7` | 396i 已合併 |
| `goblin-throne.ts` | goblin_throne 專屬王座腳本 | 單關。stages/goblin_throne | 由 `model/bosses/controller.ts:33` 引用；匯入 `model/battle-state.ts:1`、`model/deterministic-rng.ts:2` | 396i 已合併，396h/g 的共用派發完成後仍是王座專屬 |
| `ink-encounter-atoms.ts` | louyang 蛇王；保留 mvp_arena 非場地限定規則 | 節慶。stages/festival | 由 `model/bosses/boss-atom-executor.ts:13` 引用；匯入 `model/battle-state.ts:3`、`model/bosses/boss-atom-queue.ts:4` | 396l 已合併 |
| `ink-encounter-queue.ts` | louyang 蛇王；保留 mvp_arena 非場地限定規則 | 節慶。stages/festival | 由 `model/bosses/boss-atom-queue.ts:9` 引用；匯入 `zod:1` | 396l 已合併 |
| `ink-script.ts` | louyang 墨跡腳本；保留原有場地過濾 | 節慶。stages/festival | 由 `model/bosses/ink-encounter-atoms.ts:7` 引用；無專案內匯入 | 396l 已合併 |
| `jump-boss-tree.spec.ts` | prontera、payon、payon_cave、maze、orc_village 等跳躍與衝鋒 | 共用。model/boss-runtime | 測試匯入 `model/battle-state.ts:6`、`model/spawning/wave-spawner.ts:7` | 396b/c 已合併；核對新跳躍 |
| `kobold-encounter-atoms.ts` | geffen、mvp_arena 犬妖共用招式 | 共用。model/boss-runtime | 由 `model/bosses/boss-atom-executor.ts:14` 引用；匯入 `model/battle-state.ts:3`、`model/bosses/boss-atom-queue.ts:4` | 396j 已合併 |
| `kobold-encounter-queue.ts` | geffen、mvp_arena 犬妖共用招式 | 共用。model/boss-runtime | 由 `model/bosses/boss-atom-queue.ts:6` 引用；匯入 `zod:1` | 396j 已合併 |
| `kobold-encounter-runtime.ts` | geffen、mvp_arena 犬妖共用招式 | 共用。model/boss-runtime | 由 `model/bosses/controller.ts:21` 引用；匯入 `model/battle-state.ts:1`、`model/bosses/boss-atom-queue.ts:2` | 396j 已合併 |
| `kobold-encounter-tree.spec.ts` | 吉芬犬妖合擊及專屬腳本 | 共用。model/boss-runtime | 測試匯入 `model/battle-state.ts:6`、`model/spawning/wave-spawner.ts:7` | 396j 已合併 |
| `label.ts` | 各首領的共用招式名稱轉換 | 共用。model/boss-runtime | 由 `lib/scene/battle-scene.ts:31` 引用；匯入 `data/boss-attack-labels.json:1` | 新增中文 key 時再驗 |
| `lake-encounter-atoms.ts` | louyang 白衣女子、byalan 深海異形及兩者適用的特殊副本 | 共用。model/boss-runtime；活動與海底分開提供資料 | 由 `model/bosses/boss-atom-executor.ts:15` 引用；匯入 `model/battle-state.ts:3`、`model/bosses/boss-atom-queue.ts:4` | 396l 已合併 |
| `louyang-attacks.ts` | louyang、mvp_arena 中的節慶首領舊招式 | 節慶。stages/festival | 由 `model/bosses/boss-atom-executor.ts:16` 引用；匯入 `model/battle-state.ts:1`、`model/bosses/cast.ts:3` | 396k/l 已合併；保留舊快照 |
| `moon-bell.ts` | payon_cave、endless；共用與特殊副本的適用分支 | 共用。model/boss-runtime | 由 `model/bosses/controller.ts:38` 引用；匯入 `model/battle-state.ts:3`、`model/nearest-walkable.ts:4` | 野外與塔共用。保留月鈴視覺及最新首領資料 |
| `phase-two-atoms.ts` | payon 虎王、louyang 浪人及適用的特殊副本 | 共用。model/boss-runtime | 由 `model/bosses/boss-atom-executor.ts:18` 引用；匯入 `model/battle-state.ts:2`、`model/bosses/boss-atom-queue.ts:3` | 396g 新增黃金蟲、鑽地白鼠與兩隻首領波利的共用原子 |
| `phase-two-tree.spec.ts` | 斐揚、節慶、海底的階段與腳本回歸 | 共用。model/boss-runtime | 測試匯入 `model/simulation/battle-simulator.ts:9`、`model/battle-state.ts:10` | 396g 鎖定鑽地、衝鋒與首領波利的同種子回歸 |
| `pyramid-attacks.ts` | pyramid 專屬加招；其他場地的同名首領仍走共用 catalog | 單關。stages/pyramid | 由 `lib/actors/battle-monster-visuals.ts:6` 引用；匯入 `model/battle-state.ts:1`、`model/bosses/cast.ts:2` | 396g/h 已合併。保留金字塔專屬流程，跨關原子由共用執行器派發 |
| `pyramid-encounter-atoms.ts` | 金字塔與跨關首領的彩色範圍、位移提示和位移攻擊 | 共用。model/boss-runtime；金字塔專屬場地規則由 stages/pyramid 提供 | 由 `model/bosses/boss-atom-executor.ts:21` 引用；匯入 `src/entities/monster/index.ts:1`、`model/bosses/boss-atom-queue.ts:3` | 396g 新增。彩色衝鋒佇列也供共用控制器消費 |
| `pyramid-encounter-queue.ts` | 金字塔與跨關首領的原子排程和序列化 | 共用。model/boss-runtime | 由 `model/bosses/boss-atom-queue.ts:12` 引用；無專案內匯入 | 396g 新增。保留最新行為樹的排程和恢復 |
| `sea-fox-tree.spec.ts` | sunken 海盜之王、payon_cave 九尾狐及月鈴召喚 | 共用。model/boss-runtime | 測試匯入 `model/battle-state.ts:6`、`model/spawning/wave-spawner.ts:7` | 396a 已合併 |
| `shaman-attacks.ts` | 多個 T3 關卡的 t3_caster | 共用。model/boss-runtime | 由 `model/bosses/catalog.ts:35` 引用；匯入 `model/bosses/cast.ts:1` | 396e 已合併 |
| `snake-lord.ts` | louyang 蛇王與特殊副本適用招式 | 節慶。stages/festival | 由 `model/bosses/catalog.ts:29` 引用；匯入 `model/bosses/cast.ts:1`、`model/bosses/ink-script.ts:2` | 396l 已合併；保留舊路徑 |
| `strouf-tree.spec.ts` | byalan 海神及 mvp_arena 的樹選招相容 | 共用。model/boss-runtime | 測試匯入 `model/simulation/battle-simulator.ts:10`、`model/battle-state.ts:11` | 第一階段已合併 |
| `toy-factory-attacks.ts` | toy_factory 的冰雹、冰風暴、風切等擴充招式 | 單關。stages/toy_factory；共用招式 handler 保留原登記 | 由 `model/bosses/catalog.ts:36` 引用；匯入 `model/bosses/cast.ts:6` | 396h 已合併。場地規則仍歸玩具工廠，跨首領原子執行歸共用 |
| `upstream-boss-attacks.spec.ts` | 獸人村、迷宮、競技場與塔樓的獸人英雄及巴風特 | 共用。model/boss-runtime | 測試匯入 `model/simulation/battle-simulator.ts:11`、`model/bosses/controller.ts:14` | 406 新增。驗證共用選招、階段、召喚及續玩 |
| `white-lady.ts` | louyang 和 mvp_arena 白衣女子舊招式 | 節慶。stages/festival | 由 `model/bosses/catalog.ts:32` 引用；匯入 `model/bosses/cast.ts:1` | 396l 已合併；保留舊路徑 |
| `workshop-encounter-atoms.ts` | 俄塞里斯、卡崙、冰暴騎士與蒸汽哥布靈的招式 | 共用。model/boss-runtime；關卡掛鉤只宣告專屬條件 | 由 `model/bosses/boss-atom-executor.ts:20` 引用；匯入 `src/entities/monster/index.ts:1`、`model/bosses/boss-atom-queue.ts:3` | 396h 新增。四個登記 ID 橫跨金字塔、玩具工廠與哥布靈關卡 |
| `workshop-encounter-queue.ts` | 四個首領的滑行、冰凍、範圍招式等排程和序列化 | 共用。model/boss-runtime | 由 `model/bosses/boss-atom-queue.ts:10` 引用；無專案內匯入 | 396h 新增。保留最新行為樹使用的 job 與 cue |
| `workshop-encounter-tree.spec.ts` | 四個首領的同種子一致性與局型過濾 | 共用。model/boss-runtime | 測試匯入 `model/bosses/boss-tree-snapshot.ts:8`、`model/bosses/controller.ts:9` | 396h 新增。A0 更新舊版本及舊塔的測試 |
