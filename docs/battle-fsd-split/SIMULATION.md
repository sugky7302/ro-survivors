# T01 單局、關卡與存檔基準

基準 `ea693a5b`。以下路徑相對於 `ro-survivors-ng/src/`。`arena/` 表示 `widgets/battle-arena/`。

## T36 無畫面回歸

[七組基準](../../ro-survivors-ng/scripts/battle-arena-baseline.mjs)透過遊戲公開入口執行。舊版塔樓錄製若缺少 `stageMixPoolRules`、`nativeEncounterRules` 或 `monsterScalingRules`，首次播放和倒轉都停用對應規則。未指定 `tickRate` 時沿用 30 Hz。重播以 60 Hz 驅動，按錄製步長還原輸入。各倍率可合併不同數量的步數，但事件順序和結束快照須相同。

[場次存檔測試](../../ro-survivors-ng/src/web/adapters/battle/battle-checkpoint.integration.spec.ts)從第 1 秒的快照續玩。暫停期間不計時，恢復後從第一個時間戳重新計算。第 11 秒觸發一次檢查。劇情擊殺與檢查點另按 [T04 紀錄](measurements/story.json)比對。結果見 [T36](T36.md)。

## T35 模式與寫入

- [正式模式](../../ro-survivors-ng/src/game/modes/expedition/start.ts)先判斷重播、續玩與首領版本，再用已驗證的入場資料建立模擬。快照提供亂數狀態時還原原本的 LCG 或 Mulberry32 游標。未提供時沿用舊版流程。
- [塔樓重播](../../ro-survivors-ng/src/game/modes/endless-tower/playback.ts)依錄製步數消耗選卡與方向。倒轉會重設亂數、選卡及時間餘數。宿主管理播放按鈕與畫面插值。
- [存檔條件](../../ro-survivors-ng/src/game/saves/run-session/checkpoint.ts)以波次時間檢查十秒間隔。離場與操作可立即檢查。劇情結算比對本局讀取的快照身分。訓練與重播沒有正式寫入權限。
- [結算計畫](../../ro-survivors-ng/src/game/progression/run-settlement.ts)回傳角色、倉庫與需變更的收藏。宿主提供時間與裝備識別碼。整批寫入成功後才登記 `settleId`。同一服務依記憶體集合阻擋重送。跨服務沿用已持久化的 `runeRewardedRuns`。沒有為其餘局別新增永久交易紀錄。

## T33 正式單局

- [入場設定](../../ro-survivors-ng/src/game/runtime/battle-init.ts)與[對外操作](../../ro-survivors-ng/src/game/runtime/simulator.ts)分開定義。[模擬器](../../ro-survivors-ng/src/game/runtime/battle-simulator.ts)組裝單局操作。[唯讀戰況](../../ro-survivors-ng/src/game/runtime/battle-state.ts)組合各領域的狀態。
- [關卡註冊表](../../ro-survivors-ng/src/game/stages/gameplay-registry.ts)解析 16 個一般及擴充關卡與 3 個特殊入口。下方 T01 相依表保留搬移前的依賴，現行位置見 [T33](T33.md)。
- [技能神祇](../../ro-survivors-ng/src/game/skills/rules/skill-deity.ts)由[局內道具](../../ro-survivors-ng/src/game/runtime/battle-run-items.ts)套用。[戰鬥數值投影](../../ro-survivors-ng/src/game/runtime/battle-stat-projection.ts)沿用角色與傷害公式。

## T21 狀態所有權與生命週期

下表記錄 T21 整合後的責任。後續 T01 盤點保留搬移前的相依關係。

| 資料 | 唯一寫入者與效期 | 使用限制 |
| --- | --- | --- |
| 時間戳與排程 | 瀏覽器的 `GameLoop` 持有每局唯一的排程。停止時取消排程與監聽。 | [FrameClock](../../ro-survivors-ng/src/engine/runtime/frame-clock.ts) 計算固定步餘數與渲染間隔。暫停及背景時間不補跑。 |
| 固定步輸入、亂數與戰況 | 當局模擬器消耗輸入並寫入戰況。新局依種子初始化，續玩使用存檔規則。 | [輸入](../../ro-survivors-ng/src/game/runtime/battle-input.ts) 不保存裝置或相機。指令解析留在 `features/cheat-commands`，遊戲只收已驗證的 [BattleDebugCommand](../../ro-survivors-ng/src/game/runtime/debug-command.ts)。 |
| 戰鬥事件 | 模擬器擁有佇列。單局轉接器在本次繪製前取走一次。 | [takeBattleEvents](../../ro-survivors-ng/src/game/events/delivery.ts) 交換陣列。保留多步順序與連擊物件身分。無新事件時交付空陣列。過場事件接在戰鬥事件之後。 |
| 劇情、遭遇及關卡還原 | 每局的關卡控制器持有進度。離場後捨棄。 | [關卡能力](../../ro-survivors-ng/src/game/stages/rules.ts) 綁定當局的控制器與演員。Three.js 資源只交給舊場景宿主。[T30](T30.md) 已由模擬器在擊殺步通知劇情。 |
| HUD、渲染與音效 | 模擬器產出戰況，過場控制器產出姿態。顯示端只持有當幀的唯讀資料與自己的視覺狀態。 | [Renderer 樣本](../../ro-survivors-ng/src/renderer/presentation.spec.ts) 只讀 `@game/presentation`。[Web 樣本](../../ro-survivors-ng/src/web/adapters/game-session.spec.ts) 讀取型別化 HUD 並依事件種類縮小型別。 |
| v1 快照 | 模擬器擷取當局狀態。正式頁面提供儲存時刻，既有儲存服務寫入瀏覽器。 | [快照契約](../../ro-survivors-ng/src/game/saves/run-session/run-snapshot.ts) 不讀取瀏覽器。編解碼由遊戲核心負責。寫入失敗由宿主處理重試。訓練資料只在記憶體中存活，重播不寫正式進度。 |

[事件測試](../../ro-survivors-ng/src/game/events/delivery.spec.ts) 使用兩個固定步、同幀多筆命中、劇情事件、下一幀零步與兩局獨立的佇列。先在 `ro-survivors-ng/` 執行 `pnpm run test:core`。再以 `pnpm exec tsc --noEmit -p tsconfig.spec.json` 驗證兩個使用端。最後執行 `pnpm run check`。

## 單局的切換順序

1. `arena/ui/battle-arena-session.ts` 接收角色、關卡、種子、偏好和地圖。把地圖格距、原點、邊界與可走格傳給純模擬。避免讓 `scene.isWalkable` 成為遊戲的唯一地形來源。
2. [固定步](../../ro-survivors-ng/src/game/runtime/battle-step.ts)先確認階段、手動選卡與死亡倒數。再處理時鐘、延遲工作、增益、異常、移動、再生和施放。接著處理波次、怪物、投射物、區域、拾取、清理與勝利。搬移時保留同一步內的順序及提早返回條件。
3. [T30 劇情驗收](STORY.md)確認擊殺步只通知一次。場次延後或停止繪製時，遊戲仍可推進。繪製流程只交付呈現所需的事件與狀態。
4. `src/game/runtime/battle-snapshot-write.ts` 保留種子及可取得的 RNG 位置。還原時依 `rng.mode` 選擇 LCG 或 Mulberry32。舊樣本未帶亂數狀態時沿用舊路徑。音效與掉落動畫的亂數不得推進遊戲亂數。
5. 回放依錄製的 `tickRate` 推進。缺值時沿用 30 Hz。核對舊版 30 Hz、60 Hz、暫停、倒轉與重播中離場。禁止回放發獎或消耗正式局快照。

## 寫入契約

[RunProgress](../../ro-survivors-ng/src/web/adapters/run-progress/run-progress.ts) 以 `settleId` 防止重試重複發獎，並核對已領取符文的局。保留正式進度的批次寫入與失敗處理。新局重新建立識別碼，續玩沿用原本的 `runId`。僅在關卡及快照身分相符時消耗續玩劇情快照。無識別碼的舊快照比對 `savedAt` 與 `time`。

| 資料 | 現有鍵 |
| --- | --- |
| 快照與已讀關卡 | `ro-survivors.run.v1.<id>`、`ro-survivors.stages-seen.v1.<id>` |
| 角色與倉庫 | `ro-survivors.characters.v1`、`ro-survivors.account.v1` |
| 成就、寵物、外觀 | `ro-survivors.achievements.v1`、`ro-survivors.pets.v1`、`ro-survivors.cosmetics.v1` |
| 塔樓與難度 | `ro-survivors.tower-replays.v1`、`ro-survivors:tower-speed`、`ro-survivors.difficulty.v1` |

## 關卡相依

以 `collectSourceGraph` 解析後排除來源為測試的依賴。`model → stages` 為 46 條匯入、45 對檔案，`stages → model` 為 80 條。保留[關卡註冊表](../../ro-survivors-ng/src/web/adapters/battle/stages/registry.ts)的原始 ID、別名及未註冊時的共用流程。`sunken_story` 對應 `sunken` 的劇情入口。`prt_throne` 是城堡地圖 ID。

| 關卡 | 風險等級 | 主要風險 | 建議切法（僅盤點建議，不代表已排工） |
| --- | --- | --- | --- |
| `prt_castle` | **高** | 同時有 story/encounter/snapshot/view 四種掛鉤；`stage-module` 型別含 three；`CastleStoryController.restore` 直接收 `BattleState`；`story.defeated` 在 render 內呼叫；`prt_throne` 是地圖 ID 不可當別名 | 先拆純劇情控制器與 `CastleStoryController.restore` 的輸入；view 移 renderer；用 castle 作第一個驗證關卡（PLAN 5.2 已指定） |
| `sunken` | **高** | 一模組雙入口（`sunken` / `sunken_story`）；`resolveStageStory('sunken')` 必須回 undefined；`bossHp` 固定血量僅故事入口；`story-view.ts` 直接匯入 `lib/actors` 與 `@shared/lib/world-renderer` | 保留 entryId 判別；把 `minimapAreas`／`bossHp` 從故事入口抽出；view 移 renderer |
| `pyramid` | **高** | `battle-simulator.ts` 直接匯入 `pyramid/combat-snapshot`；`wave-spawner` 匯入 `pyramid/modifiers`；`battle-state` 等型別散落；`bossEffectSprites` 與 `mapFirePoints` 屬渲染 | 先拆 `combat-snapshot` 與 `modifiers` 的純資料介面；`mapFirePoints`/`bossEffectSprites` 移 renderer stage |
| `deep_tide_rift` | **高** | `model → stage` 直接依賴（controller、battle-step、monster-death、snapshot-write、atom-restore、wave-spawner）；`pillar-runtime` 亦被 controller 匯入；場地限制靠 `fieldStageId` 過濾 | 先把 `encounter`/`pillar-runtime`/`deep-tide-attacks` 以「原子/佇列」介面收斂到 boss-runtime，再搬關卡 |
| `goblin_throne` | 中高 | `deferredMvpClock`、`THRONE_PERCH`、牆邊獸潮；`goblin-encounter-atoms/runtime` 直接匯入 `encounter`；`battle-state` 內有 `BattleGoblinThrone` | 先把 encounter 常數與 runtime 依賴改由契約注入 |
| `toy_factory` | 中高 | `boss-atom-executor`、`controller` 直接匯入 `attacks`/`runtime`；`workshop-encounter-atoms` 匯入 `toy_factory` 入口 | 同 deep_tide，先收斂 atom 介面 |
| `byalan` | 中 | `boss-atom-executor` 直接匯入 `kraken-encounter`；Kraken 同時服務競技場/塔 | 把 Kraken 腳本改由 `startBossAtom` 派發，勿留直接匯入 |
| `geffen` | 中 | `controller` 直接匯入 `geffen-encounter`；犬妖決鬥視覺在 `lib/encounters` 直接匯入 | 決鬥狀態留 game、視覺移 renderer |
| `payon_cave` | 中 | `moon-bell-guardian.ts` 被 `battle-step.ts` 直接匯入 | 月鈴時鐘改由 encounter 契約提供；`registry.spec.ts` 已有月鈴回歸 |
| `sewer` | 低 | 只改生成點；`nearest-walkable` 依賴 | 保留 `chooseBossSpawnPoint` 契約即可 |
| `goblin_camp` | 低 | 只有 bgm | 可評估合併進資料 |
| `louyang` | 低 | 只有 bgm＋節慶 rare 掛接；rare 在 `stages/festival` | rare 屬活動，跟 festival 一起搬 |
| `maze` / `orc_village` | 低 | `nativeEncounterWaves` 單旗標 | 遷移成本最低 |
| `payon` | 低 | 只有 bgm | 可評估合併進資料 |
| `prontera` | 中（易漏） | 非 registry 關卡但為一般關卡主線；`mvpSubstitutes` 在此 | 保留共用生成與替補規則 |
| `endless` | **高** | 非 registry；塔模式、錄製、重播、`towerFloorsMode`、`snapshot-stages` 無此 ID | 屬 `game/modes/endless-tower`，不是 `game/stages/endless` |
| `mvp_arena` | 中高 | 非 registry；同時是節慶場地；首領群組與 `FESTIVAL_BOSS_BALLS` 相依 | 屬 `game/modes` + 節慶活動掛接 |
| `sunken_story` | **高** | 唯一別名；快照白名單含 `story: true`；`specials.sunken_story` 有獨立波次資料 | 別名解析與快照 `stage` 比對必須同批驗證 |

## T21 與 T23 的介面切分

單局接受設定、可走格與有序輸入。每個固定步交付唯讀畫面與事件序列。由 Web 提供實際保存時刻並提交快照，遊戲不自行存取瀏覽器。測試新局、舊快照、儲存失敗重試、重播倒轉及角色複本隔離。

以下列出目前 Entity 對 Angular、儲存與翻譯的直接依賴。型別也列入，遷移時只保留規則需要的資料形狀。

| Entity 檔案 | 匯入來源 |
| --- | --- |
| `entities/account-stash/api/read-account-stash.ts` | `@shared/lib/storage` |
| `entities/character/api/character.repository.ts` | `@angular/core`、`@shared/lib/storage` |
| `entities/chat-log/model/chat-log.ts` | `@angular/core`、`@shared/lib/i18n`、`@shared/lib/storage` |
| `entities/item/model/equipment-text.ts` | `@shared/lib/i18n` |
| `entities/item/model/gear-affix-lines.ts` | `@shared/lib/i18n/catalog` |
| `entities/item/model/gear-tooltip.ts` | `@shared/lib/i18n` |
| `entities/jewel/model/jewel-display.ts` | `@shared/lib/i18n` |
| `entities/player-settings/api/player-preferences.repository.ts` | `@angular/core`、`@shared/lib/storage` |
| `entities/run-item/model/chest-item-copy.ts` | `@shared/lib/i18n` |
| `entities/run-item/model/run-item-effect.ts` | `@shared/lib/i18n` |
| `entities/run-item/model/run-item-tooltip.ts` | `@shared/lib/i18n` |
| `entities/run-session/model/run-snapshot.ts` | `@shared/lib/storage` |
| `entities/save-game/lib/progress-patch.ts` | `@shared/lib/storage` |
| `entities/save-game/lib/replace-progress.ts` | `@shared/lib/storage` |
| `entities/save-game/model/progress-revision.ts` | `@angular/core` |
| `entities/skill/model/deity-effect-texts.ts` | `@shared/lib/i18n` |
| `entities/skill/model/skill-tooltip.ts` | `@shared/lib/i18n` |
| `entities/skill/ui/skill-tooltip.component.ts` | `@angular/core`、`@shared/lib/i18n` |
| `entities/skill/ui/skill-tooltip.directive.ts` | `@angular/core` |
| `entities/stage/model/stage-text.ts` | `@shared/lib/i18n` |
| `entities/tower/model/local-replay.ts` | `@shared/lib/storage` |
| `entities/tower/model/progress.ts` | `@shared/lib/storage` |
| `entities/tower/model/types.ts` | `@shared/lib/storage` |

## 直接依賴清單

以下以檔案配對列出。相同檔案對的多次匯入合併顯示。

| 戰場來源 | 直接引用 |
| --- | --- |
| `model/battle-audio.ts` | `stages/registry.ts` |
| `model/boss-runtime/boss-atom-executor.ts` | `stages/deep_tide_rift/deep-tide-attacks.ts`、`stages/registry.ts`、`stages/byalan/kraken-encounter.ts`、`stages/festival/index.ts`、`stages/toy_factory/attacks.ts` |
| `model/boss-runtime/boss-atom-queue.ts` | `stages/festival/festival-encounter-queue.ts`、`stages/festival/ink-encounter-queue.ts` |
| `model/boss-runtime/boss-tree-snapshot.ts` | `stages/festival/festival-encounter-queue.ts` |
| `model/boss-runtime/controller.ts` | `stages/deep_tide_rift/encounter.ts`、`stages/deep_tide_rift/pillar-runtime.ts`、`stages/toy_factory/runtime.ts`、`stages/festival/index.ts`、`stages/pyramid/attacks.ts`、`stages/goblin_throne/encounter.ts`、`stages/geffen/geffen-encounter.ts` |
| `model/boss-runtime/goblin-encounter-atoms.ts` | `stages/goblin_throne/encounter.ts` |
| `model/boss-runtime/goblin-encounter-runtime.ts` | `stages/goblin_throne/encounter.ts` |
| `model/boss-runtime/workshop-encounter-atoms.ts` | `stages/toy_factory/index.ts` |
| `model/loot/loot-system.ts` | `stages/festival/index.ts`、`stages/registry.ts` |
| `model/simulation/battle-atom-restore.ts` | `stages/deep_tide_rift/encounter.ts` |
| `model/simulation/battle-finish.ts` | `stages/registry.ts`、`stages/festival/index.ts` |
| `model/simulation/battle-initialization.ts` | `stages/registry.ts` |
| `model/simulation/battle-monster-death.ts` | `stages/deep_tide_rift/encounter.ts`、`stages/registry.ts`、`stages/festival/index.ts` |
| `model/simulation/battle-monsters.ts` | `stages/registry.ts` |
| `model/simulation/battle-picker-actions.ts` | `stages/registry.ts` |
| `model/simulation/battle-simulator.ts` | `stages/pyramid/combat-snapshot.ts` |
| `model/simulation/battle-snapshot-restore.ts` | `stages/festival/index.ts`、`stages/registry.ts` |
| `model/simulation/battle-snapshot-write.ts` | `stages/registry.ts`、`stages/festival/index.ts`、`stages/deep_tide_rift/encounter.ts` |
| `model/simulation/battle-state-view.ts` | `stages/festival/index.ts` |
| `model/simulation/battle-step.ts` | `stages/payon_cave/moon-bell-guardian.ts`、`stages/registry.ts`、`stages/deep_tide_rift/encounter.ts` |
| `model/simulation/battle-story-actions.ts` | `stages/registry.ts` |
| `model/spawning/wave-spawner.ts` | `stages/deep_tide_rift/encounter.ts`、`stages/pyramid/modifiers.ts`、`stages/registry.ts`、`stages/festival/index.ts` |
| `stages/byalan/kraken-encounter.ts` | `model/battle-state.ts`、`model/boss-runtime/boss-atom-queue.ts`、`model/boss-runtime/cast.ts` |
| `stages/deep_tide_rift/deep-tide-atoms.ts` | `model/deep-tide-attack-data.ts`、`model/boss-runtime/boss-atom-queue.ts` |
| `stages/deep_tide_rift/deep-tide-attacks.ts` | `model/boss-runtime/cast.ts` |
| `stages/deep_tide_rift/encounter.ts` | `model/battle-state.ts` |
| `stages/deep_tide_rift/pillar-runtime.ts` | `model/boss-runtime/boss-atom-queue.ts`、`model/spawning/wave-spawner.ts` |
| `stages/festival/festival-encounter-atoms.ts` | `model/battle-state.ts`、`model/boss-runtime/boss-atom-queue.ts`、`model/boss-runtime/cast.ts` |
| `stages/festival/festival-encounter-runtime.ts` | `model/battle-state.ts`、`model/boss-runtime/boss-atom-queue.ts`、`model/boss-runtime/cast.ts`、`model/boss-runtime/geometry.ts` |
| `stages/festival/festival-rare.ts` | `model/boss-runtime/cast.ts`、`model/battle-state.ts`、`model/deterministic-rng.ts`、`model/nearest-walkable.ts` |
| `stages/festival/festival-visuals.ts` | `model/battle-state.ts`、`model/boss-runtime/cast.ts` |
| `stages/festival/index.ts` | `model/boss-runtime/boss-atom-queue.ts` |
| `stages/festival/ink-encounter-atoms.ts` | `model/battle-state.ts`、`model/boss-runtime/boss-atom-queue.ts`、`model/boss-runtime/cast.ts` |
| `stages/festival/snake-lord.ts` | `model/boss-runtime/cast.ts` |
| `stages/festival/spring-hops.ts` | `model/boss-runtime/boss-atom-queue.ts`、`model/boss-runtime/cast.ts`、`model/boss-runtime/goblin-attacks.ts` |
| `stages/geffen/geffen-encounter.ts` | `model/battle-state.ts`、`model/spawning/wave-spawner.ts`、`model/boss-runtime/cast.ts` |
| `stages/geffen/kobold-duel-visual.ts` | `model/battle-state.ts` |
| `stages/goblin_throne/encounter.ts` | `model/battle-state.ts`、`model/deterministic-rng.ts`、`model/boss-runtime/cast.ts` |
| `stages/goblin_throne/spawning.ts` | `model/battle-state.ts`、`model/nearest-walkable.ts` |
| `stages/payon_cave/moon-bell-guardian.ts` | `model/battle-state.ts`、`model/spawning/wave-spawner.ts`、`model/boss-runtime/cast.ts` |
| `stages/prt_castle/castle-elite-fight-view.ts` | `model/battle-state.ts`、`model/story/story-frame.ts` |
| `stages/prt_castle/castle-elite-fight.ts` | `model/battle-state.ts`、`model/deterministic-rng.ts`、`model/story/story-frame.ts`、`model/story/story-data.ts` |
| `stages/prt_castle/encounter.ts` | `model/battle-state.ts` |
| `stages/prt_castle/story-controller.ts` | `model/battle-state.ts`、`model/story/story-data.ts`、`model/story/story-frame.ts`、`model/story/story-quest.rules.ts`、`model/story/story-runtime.ts` |
| `stages/pyramid/attacks.ts` | `model/boss-runtime/cast.ts` |
| `stages/pyramid/combat-snapshot.ts` | `model/pyramid-snapshot.ts`、`model/nearest-walkable.ts`、`model/battle-state.ts`、`model/spawning/wave-spawner.ts`、`model/simulation/battle-simulation-context.ts` |
| `stages/pyramid/modifiers.ts` | `model/battle-constants.ts` |
| `stages/pyramid/spawning.ts` | `model/battle-constants.ts` |
| `stages/sewer/spawning.ts` | `model/nearest-walkable.ts` |
| `stages/stage-module.ts` | `model/boss-runtime/boss-atom-queue.ts`、`model/battle-state.ts`、`model/story/story-frame.ts`、`model/story/story-runtime.ts` |
| `stages/sunken/story-controller.ts` | `model/story/story-quest.rules.ts`、`model/story/story-runtime.ts`、`model/story/story-frame.ts`、`model/story/story-data.ts` |
| `stages/sunken/story-view.ts` | `model/story/story-frame.ts` |
| `stages/toy_factory/atoms.ts` | `model/boss-runtime/boss-atom-queue.ts`、`model/boss-runtime/goblin-attacks.ts`、`model/boss-runtime/workshop-encounter-queue.ts` |
| `stages/toy_factory/attacks.ts` | `model/boss-runtime/cast.ts` |
| `stages/toy_factory/runtime.ts` | `model/battle-state.ts`、`model/boss-runtime/boss-atom-queue.ts`、`model/boss-runtime/cast.ts`、`model/boss-runtime/goblin-attacks.ts` |
