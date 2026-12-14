# RO Survivors 遊戲架構遷移（`battle-fsd-split`）

**[M6 世界地圖與自由狩獵](#58-世界地圖與自由狩獵)已完成。** 玩家逐步解鎖區域，再選擇難度、追加規則與目標掉落。[T54 盤點](T54.md)、[T65.1 區域解鎖](T65.1.md)及 [T65.2 世界地圖](T65.2.md)已完成。[T56 存檔碼與還原](T56.md)已接入選角畫面。[T65.3 選擇與掉落](T65.3.md)已接入狩獵入口。[T57 首領階段與召喚](T57.md)已接入新狩獵局。[T58 螞蟻地獄與 Maya](T58.md)已接入遠征地圖與訓練場。[T59 卡片及裝備觸發](T59.md)已接入黑暗之王卡片。[T60 獸人村與迷宮森林](T60.md)已接入新版狩獵。[T61 古城](T61.md)已分開狩獵與救援。[T62 進階二轉](T62.md)已接入救援、天賦與單局。[T55 配裝及背包](T55.md)已完成。[T63 覺醒、分身及拳套](T63.md)已接入城堡與單局。[T64 吉芬地下密穴 2 樓](T64.md)已接入自由狩獵。[T65.4 收益校準](T65.4.md)已完成。[T66 高密度與長局驗證](T66.md)已完成。[T67 相容性及本機發布](T67.md)已完成。

**戰鬥頁已拆出模板、樣式與三個元件目錄。通用運算、單局契約、T23 遊戲資料與 [T26 共用戰鬥公式](T26.md)已搬移。[T25](T25.md) 已完成 M2 整合。[T30](T30.md) 已抽離城堡與沉船劇情。[T31](T31.md) 已將共用場景與資源管理移入 Renderer。[T32](T32.md) 已接入瀏覽器轉接器。[T33](T33.md) 已將戰鬥模擬和完整關卡註冊移入遊戲核心。[T34](T34.md) 已將演員、關卡演出與特效移入 Renderer。[T35](T35.md) 已將入場、重播、快照判斷及結算規則移入遊戲核心。[T36](T36.md) 已完成 M3 整合驗證。[T37](T37.md) 已串接單局、Renderer 與 Angular Signals。[T38](T38.md) 已抽出通用行為樹。[T39.1](T39-TIMELINE.md) 已接入動作時間軸。[T39.2](T39-KRAKEN.md) 已移除 Kraken 的專用招式腳本。[T39.3 第一批](T39-BACSOJIN.md) 已遷移六種湖面招式。[第二批](T39-PYRAMID.md) 已遷移金字塔五招。[第三批](T39-WORKSHOP.md) 已遷移 `WorkshopEncounter` 十招。[第四批](T39-FIELD.md) 已遷移 `FieldEncounter` 十招。[第五批](T39-INK.md) 已遷移蛇王六招與三個階段。[第六至八批與 T39.4](T39.md) 已完成其餘 46 種招式和整合驗證。[T44](T44.md) 已交付八條路由及 Web 啟動檔。[T50](T50.md) 已切換正式入口。[T51](T51.md) 已移除舊目錄與轉接規則。[T53](T53.md) 已複測效能。[T52](T52.md) 已完成本機發布驗收。** 2026-12-14 更新。執行順序、負責人、檔案範圍與交付條件見 [TASK.md](TASK.md)。[第 10 至 12 節](#10-跨頁需求出現時的分層條件)保留舊計畫的決策與實作紀錄。

## 架構決定

以 `ro-survivors-ng/` 為唯一開發、測試、建置與發布根目錄。把現有 `src/` 分成四個邏輯模組。**一份 `package.json`、一份 `pnpm-lock.yaml`、一次 Angular 建置、一份靜態網站。** 不建立子套件，不合併 manifest，不發布 npm 套件。

- 保留 [package.json](../../ro-survivors-ng/package.json) 的私有專案設定與根目錄指令。保留 [pnpm-workspace.yaml](../../ro-survivors-ng/pnpm-workspace.yaml) 的 `packages: ['.']`、`allowBuilds`、`storeDir`、`verifyDepsBeforeRun`。不新增工作區成員。
- Angular 只負責網頁介面與瀏覽器整合。遊戲可在 Node 中執行。移除畫面與音效後，同樣的輸入仍須產生相同戰鬥結果。
- 第 1 節列出主要實作與測試。[模組邊界](../../ro-survivors-ng/docs/architecture.md#ad-2-四個模組的邊界)由架構檢查驗證。需要追查舊檔名時，查閱 [T51 逐檔對照](T51-FILES.tsv)。
- 外層 `ro-survivors/` 的其他專案、歷史資料及 Git 結構不變。現有 `game-assets`、`game-splash` 是外層素材的符號連結，`../.pnpm-store` 是共用快取。專案獨立建置前須提供素材來源。

以下程式路徑相對於 `ro-survivors-ng/`。本文件與 [TASK.md](TASK.md) 保留在外層既有的 `docs/battle-fsd-split/`。


### 本次補強的設計

[第 5 節](#5-遊戲畫面與關卡的契約)定義遊戲執行期間的責任。[第 8 節](#8-測試與行為驗收)定義測試方法。P0 是切換前必須維持的行為。P1 須在發布驗收前完成評估與驗證。只有量測證明有需要時才增加新的物件池。

| 優先級 | 設計與查找入口 | 對應任務 |
| --- | --- | --- |
| P0 | 三種時間與固定步進，見 `engine/runtime` | T20、T32、T36 |
| P0 | 有序事件與 Signals，見 `game/events`、`web/adapters/game-session` | T21、T32、T37、T40 |
| P0 | 狀態所有權與生命週期，見 `game/runtime`、`game/saves` | T21、T35、T43 |
| P0 | 渲染資源釋放，見 `renderer/resources` | T31、T34、T42 |
| P1 | 角色屬性與戰鬥公式，見 `game/characters/stats`、`game/combat` | T23、T26、T33 |
| P0 | 怪物推擠與 20 倍敵人密度，見第 8.2 節 | T05、T45 |
| P1 | 效能基準與壓力測試，見第 8.1 節 | T04、T45、T53 |
| P1 | 物件池與快取策略，見第 5.6 節 | T34、T45、T46 |
| P1 | 統一輸入與音效，見 `web/adapters/input`、`web/adapters/audio` | T20、T32、T37 |
| P0 | [世界地圖、自由狩獵與區域掉落](#58-世界地圖與自由狩獵) | T54、T65 |

## 1. 從哪裡開始找

從功能名稱查找實作與測試。路徑以 `ro-survivors-ng/src/` 為基準。

- [Angular 路由](../../ro-survivors-ng/src/web/app/app.routes.ts)決定要載入的頁面。正式戰鬥與訓練場共用[場次宿主](../../ro-survivors-ng/src/web/adapters/battle/battle-session-host.ts)。
- [遊戲模擬器](../../ro-survivors-ng/src/game/runtime/battle-simulator.ts)處理單局。[固定步時鐘](../../ro-survivors-ng/src/engine/runtime/frame-clock.ts)提供步進。[戰鬥場景](../../ro-survivors-ng/src/renderer/scene/battle-scene.ts)讀取畫面資料。
- 測試單局與介面的組合時，從[戰鬥轉接器測試](../../ro-survivors-ng/src/web/adapters/battle/battle-arena-contract.spec.ts)開始。查找歷史檔名時，使用[逐檔對照](T51-FILES.tsv)。

| 要修改的內容 | 先找這裡 | 相關責任 |
| --- | --- | --- |
| 城堡轉職試煉 | [參加資格、練習技能與獎勵預覽](../../ro-survivors-ng/src/game/progression/promotion-trial.rules.ts)、[獎勵設定](../../ro-survivors-ng/src/game/progression/data/promotion-trial.data.json) | [故事結算](../../ro-survivors-ng/src/game/progression/story-rewards.ts)依最新角色資料驗證選擇。[獎勵計畫](../../ro-survivors-ng/src/game/progression/run-settlement.ts)計算入庫內容，寫入成功後由宿主登記結算 ID。 |
| 職業階級、轉職與起始技能 | [jobs](../../ro-survivors-ng/src/game/jobs/index.ts) 及[規則](../../ro-survivors-ng/src/game/jobs/jobs.rules.ts) | 保留跨領域型別入口與翻譯測試。 |
| 技能資料、等級曲線與技能池 | [skills](../../ro-survivors-ng/src/game/skills/index.ts) 及[規則](../../ro-survivors-ng/src/game/skills/skills.rules.ts) | 提示元件、翻譯和數字格式留在 Angular。 |
| 怪物屬性、行為與首領動作樹 | [monsters](../../ro-survivors-ng/src/game/monsters/index.ts) 及[規則](../../ro-survivors-ng/src/game/monsters/monsters.rules.ts) | 名稱翻譯測試透過獨立入口列舉語系鍵。 |
| 關卡解鎖、波次與遭遇 | [stages](../../ro-survivors-ng/src/game/stages/index.ts) 及[規則](../../ro-survivors-ng/src/game/stages/stage.rules.ts) | 顯示文字留在 Angular。城堡與沉船規則見 [T30](T30.md)。演出見 [T34](T34.md)。 |
| 建角、成長與存檔轉換 | [characters](../../ro-survivors-ng/src/game/characters/index.ts) 及[規則](../../ro-survivors-ng/src/game/characters/character.rules.ts) | 角色儲存服務留在 Angular。 |
| 寵物收藏、進化與訓練 | [寵物入口](../../ro-survivors-ng/src/game/pets/index.ts)、[訓練規則](../../ro-survivors-ng/src/game/pets/pet-training.rules.ts) | [訓練設定](../../ro-survivors-ng/src/game/pets/data/pet-training-settings.data.json)管理費用、拾取與冷卻。 |
| 外觀解鎖、穿戴與塔樓染色 | [外觀入口](../../ro-survivors-ng/src/game/cosmetics/index.ts)、[穿戴規則](../../ro-survivors-ng/src/game/cosmetics/cosmetics.rules.ts) | [素材查詢與載入](../../ro-survivors-ng/src/web/adapters/assets/personal-appearance.ts)由顯示層處理。 |
| 成就計數、特權與染色 | [成就入口](../../ro-survivors-ng/src/game/achievements/index.ts)、[成就規則](../../ro-survivors-ng/src/game/achievements/achievement.rules.ts) | 角色選單和成就面板共用 `petAchievementInputs`。 |
| 怪物掉落與實戰道具 | [掉落查詢](../../ro-survivors-ng/src/game/loot/monster-drops.rules.ts)、[實戰道具規格](../../ro-survivors-ng/src/game/run-items/run-item-specs.catalog.ts) | 選關預覽與戰鬥共用追加裝備。舊版單局依規則旗標決定是否加入。 |
| 深潮裂口招式與落點 | [深潮入口](../../ro-survivors-ng/src/game/stages/deep_tide_rift/index.ts) | [行為樹比對](../../ro-survivors-ng/src/game/stages/deep_tide_rift/deep-tide-attacks.spec.ts)核對射程與冷卻。特效和音效留在顯示端。 |
| 戰鬥天賦效果 | [效果與觸發順序](../../ro-survivors-ng/src/game/talents/talent-effects.catalog.ts) | [天賦鉤子](../../ro-survivors-ng/src/game/talents/talent-hooks.ts)仍由戰鬥模擬器執行。 |
| 天賦點數、前置條件與專精 | [天賦入口](../../ro-survivors-ng/src/game/talents/index.ts)、[配點規則](../../ro-survivors-ng/src/game/talents/talent.rules.ts) | [天賦樹](../../ro-survivors-ng/src/web/ui/talent-tree/index.ts)保留顯示及互動。 |
| 難度、獎勵倍率與詞條 | [難度入口](../../ro-survivors-ng/src/game/difficulty/index.ts)、[正規化與倍率](../../ro-survivors-ng/src/game/difficulty/difficulty.rules.ts) | [難度儲存服務](../../ro-survivors-ng/src/web/adapters/difficulty/difficulty.repository.ts)讀寫既有存檔。 |
| 異常狀態、免疫與持續傷害 | [狀態效果入口](../../ro-survivors-ng/src/game/combat/status-effects/index.ts)、[判定與步進](../../ro-survivors-ng/src/game/combat/status-effects/status-effect.rules.ts) | [戰鬥模擬器](../../ro-survivors-ng/src/game/runtime/battle-player-statuses.ts)傳入單局亂數並套用結果。 |
| 怪物推擠 | [separateDiscs](../../ro-survivors-ng/src/engine/spatial/separate-discs.ts) | 遊戲端在 [wave-spawner.ts](../../ro-survivors-ng/src/game/spawning/wave-spawner.ts) 篩選存活怪物、指定推力並處理牆面。 |
| 卡片掉落與加成 | [卡片入口](../../ro-survivors-ng/src/game/cards/index.ts)、[加成規則](../../ro-survivors-ng/src/game/cards/card-modifiers.rules.ts) | 擴充卡片的掉落來源由[跨領域測試](../../ro-survivors-ng/src/game/items/item-references.spec.ts)核對。 |
| 寶石鑲嵌與評分 | [寶石入口](../../ro-survivors-ng/src/game/jewels/index.ts)、[鑲嵌規則](../../ro-survivors-ng/src/game/jewels/jewel.rules.ts) | [顯示格式](../../ro-survivors-ng/src/web/ui/jewel/index.ts)留在 Angular。 |
| 局內道具與寶箱 | [道具入口](../../ro-survivors-ng/src/game/run-items/index.ts)、[寶箱目錄](../../ro-survivors-ng/src/game/run-items/data/chest-items.data.json) | 百科和選卡共用品質點數。提示文字留在 Angular。 |
| 物品稀有度與詞綴階級 | [物品入口](../../ro-survivors-ng/src/game/items/index.ts)、[擲值規則](../../ro-survivors-ng/src/game/items/affix-tiers.rules.ts) | [介面色碼](../../ro-survivors-ng/src/web/shared/rarity/rarity.ts) 留在 Angular。 |
| 裝備、符文與評分 | [裝備入口](../../ro-survivors-ng/src/game/equipment/index.ts)、[分數](../../ro-survivors-ng/src/game/equipment/gearscore.rules.ts) | 裝備詞綴修補見 [gear-affix-repair.rules.ts](../../ro-survivors-ng/src/game/equipment/gear-affix-repair.rules.ts)。 |
| 倉庫與舊存檔 | [倉庫規則](../../ro-survivors-ng/src/game/inventory/account-stash.ts)、[篩選與排序](../../ro-survivors-ng/src/game/inventory/inventory-query.ts) | [讀寫服務](../../ro-survivors-ng/src/web/adapters/account-stash/read-account-stash.ts) 驗證並保存遷移結果。 |
| 鍛造品質與精煉 | [七個品質](../../ro-survivors-ng/src/game/equipment/data/forge-qualities.data.json)、[精煉表](../../ro-survivors-ng/src/game/equipment/data/forge-tables.data.json) | [讀取入口](../../ro-survivors-ng/src/game/equipment/forge.catalog.ts)與[盾牌效果](../../ro-survivors-ng/src/game/equipment/forge-shield.rules.ts) |
| 裝備部位詞綴 | [部位權重](../../ro-survivors-ng/src/game/items/data/affix-slots.data.json) | [屬性映射](../../ro-survivors-ng/src/game/items/affix-slot-effects.rules.ts) |
| 戰場版面與樣式 | [battle.page.html](../../ro-survivors-ng/src/web/pages/battle/ui/battle.page.html)、[battle.page.css](../../ro-survivors-ng/src/web/pages/battle/ui/battle.page.css) | 頁面負責組裝，快捷列由 HUD 投影。 |
| 首領決策與招式 | [通用行為樹](../../ro-survivors-ng/src/engine/ai/behavior-tree/index.ts)、[首領選招](../../ro-survivors-ng/src/game/bosses/behavior-tree.ts) | [首領樹資料](../../ro-survivors-ng/src/game/monsters/data/boss-trees.data.json)、[招式登記與到期結算](T33-BOSS-ATOMS.md) |
| 怪物與技能動作樹 | [節點執行與修飾器](../../ro-survivors-ng/src/engine/ai/combat-action/index.ts) | [Zod 結構驗證](../../ro-survivors-ng/src/game/combat/action-node-schema.ts) 位於遊戲層，引擎不依賴 Zod。 |
| 落點與牆面碰撞 | [地面位移](../../ro-survivors-ng/src/engine/navigation/nearest-walkable.ts)、[碰撞遮罩](../../ro-survivors-ng/src/engine/navigation/collision.ts) | `GroundBounds` 只提供位移必需的範圍和通行查詢。 |
| 選單焦點 | [gridNextIndex](../../ro-survivors-ng/src/engine/navigation/grid-navigation.ts) | 手把按鈕映射仍在 `shared/lib/input`。 |
| 固定步進與渲染間隔 | [FrameClock](../../ro-survivors-ng/src/engine/runtime/frame-clock.ts)、[accumulateFixedSteps](../../ro-survivors-ng/src/engine/runtime/fixed-timestep.ts) | 瀏覽器仍由 `shared/lib/game-loop` 排程。 |
| 點擊與移動 | [戰鬥移動](../../ro-survivors-ng/src/game/runtime/battle-click-move.ts)、[固定步輸入](../../ro-survivors-ng/src/game/runtime/battle-input.ts) | 按住跟隨與方位角換算見 [pointer.ts](../../ro-survivors-ng/src/engine/navigation/pointer.ts)。 |
| 事件與畫面資料 | [事件分類](../../ro-survivors-ng/src/game/events/)、[唯讀畫面](../../ro-survivors-ng/src/game/presentation/) | [事件交付](../../ro-survivors-ng/src/game/events/delivery.ts) 保留連擊身分與同幀順序。 |
| 關卡能力與演出 | [關卡規則](../../ro-survivors-ng/src/game/stages/rules.ts)、[場景介面](../../ro-survivors-ng/src/renderer/stages/stage-view.ts) | [劇情註冊](../../ro-survivors-ng/src/game/stages/registry.ts)管理城堡與沉船。[單局註冊表](../../ro-survivors-ng/src/game/stages/gameplay-registry.ts)統一解析正式 ID 和劇情別名。 |
| 行走格與尋路 | [pathTo 和 WalkFlowField](../../ro-survivors-ng/src/engine/navigation/walk-grid/walk-grid.ts) | 共用遮罩、視線與八方向尋路。 |
| 地圖遮罩、高度與主題格 | [地圖目錄](../../ro-survivors-ng/src/game/maps/maps.catalog.ts)、[資源路徑](../../ro-survivors-ng/src/game/maps/map.rules.ts) | 遊戲提供路徑，素材載入由顯示層處理。 |
| 無盡塔樓層、強化與本機重播 | [遊戲規則](../../ro-survivors-ng/src/game/modes/endless-tower/index.ts)、[重播規則](../../ro-survivors-ng/src/game/modes/endless-tower/replay.rules.ts) | [儲存轉接](../../ro-survivors-ng/src/web/adapters/storage/tower/index.ts)讀寫倍速與重播。 |
| 亂數與塔樓抽卡 | [亂數演算法](../../ro-survivors-ng/src/engine/random/deterministic-rng.ts)、[樓層種子](../../ro-survivors-ng/src/game/modes/endless-tower/tower-seed.ts) | [重播](../../ro-survivors-ng/src/game/modes/endless-tower/playback.ts)使用 `createLcg` 重建亂數序列。 |
| 進場條件與角色設定 | [資格與塔樓上限](../../ro-survivors-ng/src/game/modes/expedition/entry.ts)、[續玩與開局](../../ro-survivors-ng/src/game/modes/expedition/start.ts) | [BattlePage](../../ro-survivors-ng/src/web/pages/battle/ui/battle.page.ts) 負責讀取路由與啟動戰場。 |
| 戰鬥步進、技能、生成 | [戰場模擬](../../ro-survivors-ng/src/game/runtime/battle-simulator.ts)、[技能](../../ro-survivors-ng/src/game/skills/skill-executor.ts)、[生成](../../ro-survivors-ng/src/game/spawning/wave-spawner.ts) | 查詢[關卡規則](../../ro-survivors-ng/src/game/stages/gameplay-registry.ts)及[首領招式](../../ro-survivors-ng/src/game/bosses/controller.ts)。 |
| 浮字顏色、動畫與貼圖 | [顏色與暴擊樣式](../../ro-survivors-ng/src/renderer/damage-numbers/critical-number-style.ts)、[顏色測試](../../ro-survivors-ng/src/renderer/damage-numbers/damage-number-color.spec.ts) | [Renderer](../../ro-survivors-ng/src/renderer/damage-numbers/) 持有浮字貼圖與物件池。 |
| 小地圖座標、標記與排版 | [地圖座標](../../ro-survivors-ng/src/web/ui/arena-panels/model/minimap.rules.ts)、[座標測試](../../ro-survivors-ng/src/web/ui/arena-panels/model/minimap.rules.spec.ts)、[組裝](../../ro-survivors-ng/src/web/ui/arena-panels/model/hud/battle-hud.ts) | [HUD](../../ro-survivors-ng/src/web/ui/battle-hud/) 繪製標記。 |
| 倍速循環與自動選擇 | [快捷操作規則](../../ro-survivors-ng/src/web/pages/battle/model/battle-shortcuts.ts)、[倍速循環](../../ro-survivors-ng/src/web/pages/battle/model/battle-speed.spec.ts)、[步進](../../ro-survivors-ng/src/web/pages/battle/model/battle-step.spec.ts)、[偏好](../../ro-survivors-ng/src/web/pages/battle/model/compact-drops.spec.ts) | [快捷操作元件](../../ro-survivors-ng/src/web/pages/battle/ui/battle-shortcuts/battle-shortcuts.component.ts) 發出操作。 |
| 選卡圖示、等級與寶箱容量 | [選卡轉換](../../ro-survivors-ng/src/web/pages/battle/model/progression/picker-view.ts)、[寶箱容量](../../ro-survivors-ng/src/web/pages/battle/model/progression/chest-slots.rules.ts)、[測試](../../ro-survivors-ng/src/web/pages/battle/model/progression/chest-slots.rules.spec.ts) | [選卡元件](../../ro-survivors-ng/src/web/ui/level-up-picker/) 負責畫面。 |
| 掉落通知、暫停摘要與結算清單 | [掉落揭曉](../../ro-survivors-ng/src/web/pages/battle/model/loot/drop-reveal.ts)、[暫停背包](../../ro-survivors-ng/src/web/pages/battle/model/loot/summary-loot.ts)、[結算](../../ro-survivors-ng/src/web/pages/battle/model/summary/summary-view.ts) | [掉落元件](../../ro-survivors-ng/src/web/ui/drop-reveal/) 與 [暫停及結算元件](../../ro-survivors-ng/src/web/ui/pause-summary/) 分別顯示。 |
| 存檔、續玩、重試與發獎 | [續玩快照比對與存檔條件](../../ro-survivors-ng/src/game/saves/run-session/checkpoint.ts) 的 `shouldConsumeSnapshot`、[比對測試](../../ro-survivors-ng/src/game/modes/run-modes.spec.ts)、[快照編解碼](../../ro-survivors-ng/src/game/saves/run-session/snapshot-codec.ts)、[續玩整合測試](../../ro-survivors-ng/src/web/adapters/battle/battle-checkpoint.integration.spec.ts) | [獎勵](../../ro-survivors-ng/src/game/progression/run-rewards.ts) 由遊戲計算。[RunProgress](../../ro-survivors-ng/src/web/adapters/run-progress/run-progress.ts) 負責寫入。 |
| 塔樓重播與劇情對話 | [DemoBarComponent](../../ro-survivors-ng/src/web/pages/battle/ui/demo-bar/demo-bar.component.ts)、[StoryDialogueComponent](../../ro-survivors-ng/src/web/pages/battle/ui/story-dialogue/story-dialogue.component.ts) | 頁面控制播放、換句與獎勵時機。 |

[T40 戰鬥頁](T40.md) 已將場次管理交給 [BattleSessionHost](../../ro-survivors-ng/src/web/adapters/battle/battle-session-host.ts)。[畫布](../../ro-survivors-ng/src/web/ui/game-canvas/) 只提供元素及可見狀態。一般 HUD、能力值和 DPS 的更新條件見 [Web 接點](WEB.md#t40-正式戰鬥頁)。

## 2. 遷移基準與風險

2026-12-12 以 `0d9ae0ae` 加當時工作樹盤點。`node scripts/check-boundaries.mjs` 掃描 1,170 個來源檔、4,786 條本機依賴。`node scripts/battle-arena-baseline.mjs` 的 7 組事件與快照指紋通過。這兩項是規劃基準，正式開工前要重跑完整檢查。

| 已確認的問題 | 遷移要求 |
| --- | --- |
| 基準目錄 `src/widgets/battle-arena/` 內，排除測試後，`model → stages` 有 46 條依賴，`stages → model` 有 80 條。 | 先分開關卡註冊、共用契約與具體實作。不可直接整包搬到 `game`。 |
| [關卡介面](../../ro-survivors-ng/src/web/adapters/battle/stages/stage-module.ts) 在 T21 前同時引用戰鬥狀態、Three.js、角色外觀。[城堡入口](../../ro-survivors-ng/src/renderer/stages/prt_castle/index.ts) 曾同時註冊劇情與畫面。 | [T30](T30.md) 已拆開兩關的規則與畫面。 |
| [回歸工具](../../ro-survivors-ng/scripts/battle-arena-baseline.mjs) 會載入 `@angular/compiler`，執行時也載入 Three.js。 | 先保留原工具作比對。最終使用正式遊戲入口，在沒有 DOM、Angular 編譯器或 Three.js 的環境驗證。 |
| [邊界檢查器](../../ro-survivors-ng/scripts/check-boundaries.mjs) 以舊 FSD 路徑分類，依賴圖只收錄 `src/` 內的目標。 | 在過濾外部套件前判斷禁用匯入。保留舊路徑檢查，新增四模組檢查與反例測試。 |
| `BattlePage` 同時處理模板、生命週期、HUD、選卡、快照、結算與重播。訓練場另有複本與工具操作。 | 共用遊戲介面與 Web 畫面轉換。兩個頁面各自組裝。訓練場新玩法由[訓練場計畫](../training-ground/PLAN.md)追蹤。 |

**範圍**涵蓋整個 `src/`，優先用戰鬥驗證。保留玩法、數值、素材網址、語系鍵、路由、存檔鍵、快照版本與重播相容性。禁止為通過搬移測試改寫期望值。重構與新增玩法分批進行。

## 3. 目標結構與相依規則

```text
ro-survivors-ng/
├── src/
│   ├── engine/                 # 通用運算
│   │   ├── runtime/            # 固定步進與排程
│   │   ├── collections/        # 有跨用途需求時才抽取純容器
│   │   ├── random/             # 可擷取狀態的亂數
│   │   ├── spatial/            # 依位置篩選可能碰撞的配對
│   │   ├── navigation/         # 格網、尋路、碰撞查詢
│   │   ├── ai/                 # 通用行為樹執行機制
│   │   └── index.ts
│   ├── game/                   # 遊戲規則與內容
│   │   ├── runtime/            # 建立單局、組合系統與步進順序
│   │   ├── events/             # 有序事件契約，依領域分檔
│   │   ├── presentation/       # HUD、場景與劇情的唯讀型別
│   │   ├── modes/              # expedition、training、endless-tower（含錄製與重播）、festival
│   │   ├── combat/             # 命中、傷害、投射物與狀態
│   │   │   └── status-effects/ # 狀態施加、免疫、持續傷害與怪物攻擊
│   │   ├── difficulty/         # 難度設定、獎勵與掉落倍率
│   │   ├── pets/               # 收藏、親密度、進化與訓練
│   │   ├── cosmetics/          # 外觀解鎖、穿戴與塔樓染色
│   │   ├── achievements/       # 成就計數、特權與舊染色轉換
│   │   ├── talents/            # 天賦樹、配點、專精與實戰效果
│   │   ├── characters/         # 角色、屬性與成長
│   │   │   └── stats/         # 基礎、衍生屬性與來源明細
│   │   ├── jobs/
│   │   ├── items/              # 稀有度、詞綴階級與物品公開入口
│   │   ├── equipment/          # 裝備、鍛造與評分
│   │   ├── inventory/          # 倉庫規則與舊存檔轉換
│   │   ├── cards/              # 卡片掉落與加成
│   │   ├── jewels/             # 寶石合成、鑲嵌與評分
│   │   ├── run-items/          # 局內道具目錄、實戰規格與寶箱
│   │   ├── skills/
│   │   ├── monsters/
│   │   ├── bosses/
│   │   ├── maps/               # 地圖目錄、遮罩與主題格路徑
│   │   ├── stages/             # 每個關卡一個目錄
│   │   │   └── deep_tide_rift/ # 深潮招式與落點
│   │   ├── story/              # 共用劇情執行規則
│   │   ├── loot/               # 怪物掉落、別名與追加裝備
│   │   ├── progression/        # 單局結算、故事獎勵、轉職試煉與選卡
│   │   ├── saves/              # 共用入場裝備驗證
│   │   │   └── run-session/    # 單局 v1 快照與續玩規則
│   │   ├── replay/
│   │   └── index.ts
│   ├── renderer/               # Three.js 與視覺資源
│   │   ├── scene/
│   │   ├── camera/
│   │   ├── terrain/            # 地面、牆、模型、水面與主題
│   │   ├── sprites/
│   │   ├── effects/
│   │   ├── resources/          # 貼圖、材質與資源生命週期
│   │   ├── pools/              # 多種效果共用的渲染物件池
│   │   ├── damage-numbers/
│   │   ├── stages/             # 依同一關卡 ID 查找演出
│   │   └── index.ts
│   └── web/                    # Angular 應用
│       ├── app/                # 啟動設定、路由、全域 provider
│       ├── pages/              # 各路由的流程、廣場對話框與選角面板
│       ├── ui/                 # 控制項、HUD、DPS、選卡、百科與更新紀錄
│       ├── adapters/           # 單局連接、輸入、音效、儲存、資源載入
│       │   ├── game-session/   # 影格排程、事件分派、離場清理
│       │   ├── input/          # 鍵鼠、觸控與手把
│       │   ├── audio/          # 播放與戰鬥音效
│       │   ├── assets/         # 素材索引及網址
│       │   ├── locale/         # 語系切換與目錄載入
│       │   └── storage/        # 共用儲存與獨立 tower 入口
│       ├── shared/             # 共用格式、品質色與全域樣式
│       ├── index.html
│       ├── main.ts
│       └── styles.css
├── public/                     # 靜態資源、語系、Service Worker
├── game-assets                 # 素材連結
├── game-splash                 # 啟動畫面連結
├── release/                    # 本機發布產物，含授權造型，Git 忽略
├── scripts/                    # 建置、驗證與發布
├── qa/
├── docs/
├── angular.json
├── tsconfig*.json
├── package.json
├── pnpm-lock.yaml
└── pnpm-workspace.yaml
```

只建立有實作的目錄。第 4 節補充其他遊戲領域。單元測試跟隨實作。外部透過明確入口使用模組，模組內以相對路徑引用。入口不要一次匯出全部內容，避免 Web 首頁載入所有關卡或 Three.js。

| 匯入方 | 允許的本機目標 | 禁止事項 |
| --- | --- | --- |
| `engine` | 自身 | 遊戲 ID、遊戲資料、上層、Angular、Three.js、DOM、瀏覽器儲存 |
| `game` | 自身、`@engine` | Web、Renderer、Angular、Three.js、DOM、瀏覽器 I/O、直接讀取真實時鐘推進模擬 |
| `renderer` | 自身、`@engine`、`@game` 的唯讀畫面契約 | Angular、Web、遊戲命令、修改模擬狀態 |
| `web` | 自身、`@game`、八個遊戲領域別名、`@renderer`、`@renderer/preview`，需要通用運算時才引用 `@engine` | 直接操作 Three.js 場景、跨頁面匯入、複製戰鬥公式 |

正式程式與單元測試都檢查模組邊界。只有 `web/adapters/battle/` 的 `*.spec.ts` 可從 [@renderer/testing](../../ro-survivors-ng/src/renderer/testing.ts) 直接匯入場景測試所需的物件。核心測試使用 Node 的測試環境，不在正式程式中引入 Node 專屬 API。

`tsconfig.json` 已設定 `@engine`、`@game`，分別指向模組的 `index.ts`。T21 啟用 `@game/presentation` 唯讀型別入口。T23 加入 `@game/jobs`、`@game/skills`、`@game/monsters`、`@game/stages`、`@game/characters`、`@game/items`、`@game/equipment`、`@game/inventory`。這八個別名只指向各領域的 `index.ts`。禁止設定 `@game/*`。T31 啟用 [`@renderer`](../../ro-survivors-ng/src/renderer/index.ts) 的正式場景入口。T42 加入 [`@renderer/preview`](../../ro-survivors-ng/src/renderer/preview/index.ts)，讓 2D 預覽單獨載入。禁止設定 `@renderer/*`。Web 已使用 `@web/adapters/storage`。同一模組內避免透過自己的根入口回引。禁止任意深層別名。

Web 內由 `app` 組裝路由，`pages` 組合 UI 與轉接器。共用 UI 使用輸入與事件，不引用頁面。轉接器不引用 UI。T40、T44 將介面服務按使用目錄與公開入口逐項登記。詳見 [Web 依賴規則](../../ro-survivors-ng/docs/architecture.md) 和 [T40 驗證](T40.md)。`web/shared` 不依賴具體頁面。延遲路由、型別、轉匯、測試與 DI 都要符合方向。跨模組整合測試放在合法的上層使用端或 `qa/`。

## 4. 遷移分工與歷史對照

下表的新舊路徑都相對於 `src/`。按責任拆檔。每次移動一組正式程式、測試、公開介面與使用端。

| 現有入口 | 目標與分界 |
| --- | --- |
| `shared/lib/game-loop`、`walk-grid`、`combat-action`、`battle-arena/model/deterministic-rng.ts` | 純步進、格網、行為節點及亂數演算法進 `engine`。塔樓種子組合留在 `game/modes`。瀏覽器排程進 `web/adapters`。 |
| `entities/character、job、difficulty、talent、pet、cosmetics、achievement` | 分別進 `game/characters、jobs、difficulty、talents、pets、cosmetics、achievements`。名稱、規則與資料同組。注入服務、翻譯與素材載入分出。 |
| `entities/item、card、jewel、run-item、account-stash` | 物品資料、裝備公式、卡片、寶石、局內道具、倉庫進 `game/items、equipment、cards、jewels、run-items、inventory`。 |
| `entities/skill、monster、map、stage、status-effect、tower` | 進 `game/skills、monsters、maps、stages、combat/status-effects、modes/endless-tower`。通用首領行為進 `game/bosses`。 |
| `entities/run-session、save-game、player-settings、chat-log` | 純編解碼、快照與資料修補進 `game/saves`。聊天事件及設定規則歸遊戲或對應 Web 畫面。儲存與通知由 `web/adapters` 執行。 |
| `features/run-progress、settle-run、save-transfer、auto-backup` | 續玩資格、發獎、重複結算防護與資料格式進 `game/progression、saves`。批次寫入、失敗處理與檔案下載進 Web。保留同一筆交易的寫入順序。 |
| 其餘 `features/*` 與非戰場 `widgets/*` | 角色建立、商店、裝備、寵物、天賦、配裝等純規則進對應遊戲領域。表單、設定、圖鑑、公告、法律資訊與面板進 `web/ui` 或所屬頁面。訓練工具和指令解析輸出遊戲命令。 |
| `widgets/battle-arena/model、data` | `runtime` 只組合與排程。將傷害、技能、怪物、生成、掉落、成長、劇情、快照分給 `game` 對應目錄。靜態資料與 schema 跟隨擁有者。 |
| `widgets/battle-arena/stages` | 劇情、機制、生成、首領特例、快照進 `game/stages/<id>`。演出與資源進 `renderer/stages/<id>`。 |
| `widgets/battle-arena/lib`、`pages/battle/lib`、`shared/lib/world-renderer` | Three.js 場景、地形、角色、技能特效、浮字與物件池進 `renderer`。保留原有排序與清理。浮字的暫時轉匯已移除。 |
| `widgets/battle-arena/ui`、`shared/lib/input、audio、assets、storage` | Canvas 宿主進 `web/ui/game-canvas`。單局連接、裝置、音訊、網路與儲存進 `web/adapters`。貼圖與材質快取歸 Renderer。 |
| `pages/battle/model`、`ui/battle.page.ts` | `battleConfig` 分為路由輸入與遊戲開局規則。`battleRewards` 歸遊戲。拆開 `battle-view-builders.ts`，HUD、統計、選卡、道具與結算畫面依使用端分組。頁面只保留組裝和導向。 |
| `app、pages、shared/ui、shared/styles` 與其他瀏覽器工具 | 分別進 `web/app、web/pages、web/shared` 和對應轉接器。保留 8 個既有路由頁面、延遲載入、PWA、語系與焦點管理。 |

例如修改沉船劇情先找 `game/stages/sunken/index.ts`。若要改演出，找 `renderer/stages/sunken/`。修改浮字顏色找 `renderer/damage-numbers/`。修改 HUD 佈局找 `web/ui/battle-hud/`。修改傷害公式找 `game/combat/`。

### 4.1 T23 靜態資料規範

T23 已完成八批搬移，涵蓋 22 個遊戲領域。`src/` 已無 `*.data.ts`。T65.1 新增世界地圖後，64 份資料表中，61 份位於 `src/game/`。[T44](T44.md) 已將三份百科與更新紀錄顯示資料移至 `web/ui`，並移除舊資料路徑例外。詳見[轉職試煉與收尾盤點](T23-CLOSEOUT.md)。

| 批次 | 領域與公開入口 |
| --- | --- |
| [第一批](T23.md) | 職業、技能、怪物、關卡與角色使用 `@game/jobs`、`@game/skills`、`@game/monsters`、`@game/stages`、`@game/characters`。 |
| [第二批](T23-INVENTORY.md) | 物品、裝備與倉庫使用 `@game/items`、`@game/equipment`、`@game/inventory`。 |
| [第三批](T23-CARDS.md) | 卡片、寶石與局內道具共用 `@game/items`。 |
| [第四批](T23-TALENTS.md) | 天賦、難度與狀態效果依序使用 `@game/skills`、`@game/stages`、`@game/monsters`。 |
| [第五批](T23-COLLECTIONS.md) | 寵物、外觀與成就使用 `@game/inventory`。 |
| [第六批](T23-RUNS.md) | 地圖與無盡塔使用 `@game/stages`。單局存檔與入場裝備驗證使用 `@game`。無盡塔六個讀寫函式由 `@web/adapters/storage` 提供。 |
| [第七批](T23-BATTLE-DATA.md) | 怪物掉落與深潮招式使用 `@game/stages`。實戰道具規格與天賦效果分別使用 `@game/items` 與 `@game/skills`。 |
| [第八批](T23-CLOSEOUT.md) | 城堡轉職試煉由 `game/progression` 維護，經 `@game/stages` 延遲載入。首頁初始檔案維持 912.86 kB。 |

[T51](T51.md) 已移除資料與戰鬥公式的過渡轉接。Web 使用第 3 節的精確別名。架構檢查核對來源、目標、路徑與引用方式。

每個領域的可調整數值只在 `data/*.data.json` 維護。由同領域的 `*.schema.ts` 使用 Zod 驗證。建置工具產生 `data/*.schema.json`。正式程式透過 `*.catalog.ts` 讀取已驗證的資料。只在載入時建立衍生索引。存檔識別碼與常數用 `*.constants.ts`，型別用 `*.types.ts`，動態計算用 `*.rules.ts`。按實際責任建立檔案。

- `game/items` 沿用既有部位詞綴 JSON。將讀取入口和屬性映射分開。
- `game/equipment` 保留鍛造表。七個品質的數值與詞條資格移到 `data/forge-qualities.data.json`。保留品質識別碼 −1 至 5。盾牌效果依技能清單計算，避免維護兩份表。
- 舊使用端經公開入口轉接。同步更新資料來源、裝備量測、語系與 Schema 清單。架構檢查拒絕 `src/**/*.data.ts`。保留原有 90 組指紋的 ID、筆數和雜湊。第三批加入 `run-items.chest`。第五批加入 `pet.trainingSettings` 與 `cosmetics.towerDyes`。第七批保留前 93 組指紋，新增 `battle.dropAliases`、`battle.standaloneWeaponDrops` 與 `battle.deepTideAttacks`。第八批加入 `progression.promotionTrial`，共核對 97 組指紋。

### 4.2 T41 韓文識別碼英文化

2026-12-13 已完成[識別碼轉換與驗收](T41-WEAPON-TYPES.md)。七份 JSON 的 329 處識別碼已改用英文。舊版雙持素材鍵只在 Web 載入時轉換。舊存檔與塔樓重播沿用物品 ID。

遊戲內部的類別識別碼統一使用英文。每個領域以一份 `as const` 物件定義值，再推導同名型別。成員使用 PascalCase，資料值使用小寫 snake_case。JSON 存英文值。TypeScript 規則使用具名常數。顯示文字沿用語系鍵。

由 [`game/items`](../../ro-survivors-ng/src/game/items/item-identifiers.ts) 定義 `WeaponType`，透過 `@game/items` 公開。首頁紙娃娃從 `@game/characters` 取得同一份常數，避免預載物品目錄。以下示範兩個成員。完整對照見下表。

```typescript
/** 供裝備、技能與天賦共用的武器類型識別碼。 */
export const WeaponType = {
  Bow: 'bow',
  TwoHandSword: 'two_hand_sword',
} as const;

/** 限制遊戲內部只接受已登記的武器類型。 */
export type WeaponType = (typeof WeaponType)[keyof typeof WeaponType];
```

| 原值 | 英文值 | 原值 | 英文值 |
| --- | --- | --- | --- |
| 검 | `sword` | 양손검 | `two_hand_sword` |
| 단검 | `dagger` | 카타르 | `katar` |
| 도끼 | `axe` | 양손도끼 | `two_hand_axe` |
| 창 | `spear` | 양손창 | `two_hand_spear` |
| 클럽 | `mace` | 책 | `book` |
| 롯드 | `staff` | 양손지팡이 | `two_hand_staff` |
| 활 | `bow` | 너클 | `knuckle` |
| 악기 | `instrument` | 채찍 | `whip` |
| 권총 | `pistol` | 라이플 | `rifle` |
| 샷건 | `shotgun` | 수리검 | `shuriken` |

[裝備表](../../ro-survivors-ng/src/game/equipment/data/equipment.data.json)使用其中 19 種。[體型修正表](../../ro-survivors-ng/src/game/monsters/combat-tables.ts)另接受 `two_hand_staff`。保留空手的 `unarmed` 回退行為。只有體型修正將 `pistol`、`rifle`、`shotgun` 對應到 `gun`。保留三者各自的武器類型。

1. 依[轉換紀錄](T41-WEAPON-TYPES.md)核對裝備、外觀、稀有度、精煉、技能、天賦與天賦效果七份 JSON。掃描原始碼、測試與工具中的韓文鍵和值。若發現其他類別，按領域建立各自的英文常數與型別。
2. 同步轉換 `wtype`、`weapons`、`gearStatWeapons` 與類型清單。以 `z.enum(WeaponType)` 驗證類型欄位，重新產生 JSON Schema。[詞綴規則](../../ro-survivors-ng/src/game/equipment/affix-slots.rules.ts)等集合使用 `ReadonlySet<WeaponType>` 與 `WeaponType.Bow` 等成員。
3. 檢查存檔、匯入、續玩、塔樓重播及素材索引。若外部資料含舊值，只在讀取邊界轉換。新寫入的類別識別碼使用英文。沿用物品 ID、素材路徑與語系鍵。Renderer 維持既有依賴方向。
4. 以對照表反向核對轉換後的資料。確認差異僅限識別碼後，才更新受影響的資料指紋。移除已失效的韓文例外。保留舊格式相容測試，防止韓文識別碼重新進入正式資料與規則。

### 4.3 T41 非戰鬥規則

2026-12-13 已完成[非戰鬥規則與 Web 接點](T41.md)，並核對 [T00 的 81 筆舊路徑](T41-FILES.md)。沿用現有精確別名。Web 透過公開入口查詢資格及執行命令。核心只接收一般資料、時間或亂數來源。

- 裝備分數、職業限制、配裝、鐵匠與鑲嵌由 `@game/equipment` 提供。創角使用 `@game/characters`。帳號收藏、商店及存檔轉換使用 `@game/inventory`。
- 廣場移動、寵物巡遊、故事資格、特殊副本、塔樓配技和節慶獎勵由 `@game/stages` 提供。選關與角色轉換共用裝備分數。
- `@game` 提供基礎存檔編解碼與備份保留規則。Web 保留瀏覽器儲存、失敗還原、下載、素材查詢與顯示。Renderer 維持唯讀畫面契約。

## 5. 遊戲、畫面與關卡的契約

### 5.1 單局資料流

1. Web 讀取路由、角色、偏好與快照。將種子、地圖邊界、可走資料、局別和玩家輸入轉為普通資料。遊戲不透過場景物件查詢碰撞。
2. [場次宿主](../../ro-survivors-ng/src/web/adapters/battle/battle-session-host.ts) 以 [掛載設定](../../ro-survivors-ng/src/web/adapters/battle/battle-arena-session.ts) 連接 [BattleSimulator](../../ro-survivors-ng/src/game/runtime/simulator.ts)。遊戲建立單局，持有狀態、模擬時鐘、亂數與事件順序。保留現行 `expedition` 和 `training` 的外部相容性。塔樓與重播可共用內部模式，無須改寫既有快照判別欄位。
3. Web 將裝置輸入轉成命令。單局每個固定步只推進一次。遊戲交付同一步的唯讀畫面與有序事件。由單一使用端取出事件後分送畫面、音效與聊天，避免多次消耗。每幀插值不得推進模擬。
4. Web 依局別執行持久化。正式局保留暫停、續玩、獎勵及回城。訓練局使用角色複本與記憶體狀態，不修改正式存檔。重播只讀取已錄製輸入，不結算。
5. 離場時先停止輸入和排程。依局別完成必要存檔。取消訂閱與未完成工作，釋放畫面與單局。延遲完成的素材不可寫回舊場景或新局。

[T35 模式入口](T35.md)沿用 `@game/stages` 公開入口。正式入場依序使用 `resolveExpeditionStart`、`prepareExpedition`、`startExpedition`。`TowerPlayback` 管理播放游標和倒轉。`clonePracticeConfig` 建立訓練複本。訓練與重播不建立正式獎勵。[T43](T43.md) 讓兩頁共用 `BattleSessionHost`、`BattleArenaCanvasComponent` 與 `@web/ui/arena-panels`。每次入場都建立獨立場次。訓練局停用波次、通關與存檔通知。

[T36 無畫面驗證](T36.md)使用固定的角色、裝備與地形，透過 `resolveExpeditionStart` 和 `startExpedition` 重跑七組樣本。帳號解鎖與實際存檔另由場次測試和瀏覽器驗證。塔樓首次播放與倒轉必須使用同一份錄製規則。`pnpm run check` 透過獨立 Node 行程檢查傳遞依賴與指紋。保留原始基準。

### 5.2 關卡與共用引擎

[T33](T33.md) 將單局模擬移至 `game/runtime`。`game/stages` 管理出場條件與關卡能力。`game/bosses` 管理可跨關卡使用的招式。`game/modes/festival` 管理節慶規則。畫面端依同一份關卡清單附加音樂、火把、特效素材與演出。

- 將 `StageModule` 分成遊戲規則和獨立的場景註冊。共用契約只含必要欄位、回呼和事件。`game/runtime` 建立單局時從註冊表取得關卡。關卡依賴契約，共用模擬不反查個別關卡。
- [T30](T30.md) 已以 `prt_castle` 驗證劇情、首領演出、存檔還原，再以 `sunken` 和 `sunken_story` 驗證共用地圖與獨立入口。保留找不到模組時的共用行為及重複 ID 檢查。
- 逐一解除 `wave-spawner.ts`、`boss-runtime/controller.ts`、掉落與節慶對特定關卡的直接匯入。共用招式跟隨首領，特殊出場條件跟隨關卡。使用既有機制新增關卡時，只修改關卡、註冊、資料與必要演出。
- 分離舊 `battle-state.ts` 的必要讀取與操作。子系統只取得所需欄位與能力。禁止以全域服務或單一大型 `index.ts` 重新公開所有內部狀態。

### 5.3 三種時間與主迴圈

| 時間 | 持有者 | 更新條件 |
| --- | --- | --- |
| 真實時間 | `web/adapters/game-session` | 瀏覽器以 `requestAnimationFrame` 提供時間戳。Web 在 Angular 外排程，處理背景切換、UI 節流與量測。離場取消排程。 |
| 模擬時間 | `game/runtime` 使用 `engine/runtime` | 累積經過時間後執行固定步。技能冷卻、怪物 AI、波次與持續傷害只依模擬步前進。無畫面測試直接提供步數與輸入。 |
| 渲染時間 | `renderer` | 使用渲染間隔與插值比例更新鏡頭、精靈和浮字。保留現有受擊停幀的影響範圍。視覺停幀不得修改模擬時鐘。 |

保留[現行主迴圈](../../ro-survivors-ng/src/web/adapters/game-session/game-loop.ts)對過大幀間隔、單幀最大步數、餘數與暫停的處理。倍速由單局決定推進步數，禁止 Web 和遊戲重複乘上倍速。重播使用錄製時的步頻及既有相容條件。訓練場和正式頁每局只保留一個驅動來源。

### 5.4 事件、輸入與音效

[T32](T32.md) 已接入以下瀏覽器流程。[T37](T37.md) 由 `BattleArenaSession` 串接模擬器、場景和頁面回呼。[SessionEvents](../../ro-survivors-ng/src/web/adapters/game-session/events.ts) 負責單局的有序事件。語系與偏好使用 `@web/adapters/storage`。無盡塔從 `@web/adapters/storage/tower` 讀寫倍速與重播，避免首頁預載戰鬥資料。

1. `web/adapters/input` 接收鍵盤、觸控、滑鼠與手把。對話與選單先處理焦點。Renderer 將指標位置轉成世界座標，遊戲決定能否移動。引擎沿用[八方向 BFS、不穿角與視線平滑](../../ro-survivors-ng/src/engine/navigation/walk-grid/walk-grid.ts)。保留回放的移動輸入格式。
2. `game/events` 按戰鬥、技能、掉落與劇情分檔。每個事件只由一個模組定義。保留原事件順序與序列化欄位。單局先處理會影響玩法的事件，再交付唯讀呈現資料。禁止靠全域 EventBus 或訂閱順序驅動遊戲。
3. **擊殺當步通知劇情。** [死亡結算](../../ro-survivors-ng/src/game/runtime/battle-monster-death.ts)在確認擊殺後通知當局控制器。畫面延後或停止繪製時，城堡和沉船仍須符合 [T04 同步樣本](STORY.md)的指令、時鐘、換句與檢查點。
4. `web/adapters/game-session` 每局只取出一次同批事件。若一幀執行多步，每步先保留戰鬥事件，再接同一步的過場事件。一般地圖沿用模擬器的佇列，讓待展示掉落能擋住後續步進。下一幀即使沒有新模擬步也不能再播放同一筆事件。重播保留既有略過進度寫入與通知的條件。跳轉只顯示目標步的戰況，不補播沿途特效和聲音。
5. `web/adapters/audio` 依原限制處理音量、同音效並發、最短間隔及連擊音高。保留每個呈現批次的拾取音效上限。音效變體使用獨立亂數。靜音、載入失敗和離場不影響戰鬥結果。
6. Web 只將需要顯示的資料投影到 Angular Signals。沿用 HUD 一般更新間隔 100 ms，能力值視窗與 DPS 開啟時一般更新間隔為 500 ms。保留 HUD 強制刷新與 DPS 換秒、立即更新例外。關閉面板時跳過對應組裝。傷害浮字由 Renderer 繪製。

### 5.5 狀態所有權與數值計算

| 狀態 | 唯一寫入責任 | 生命週期與限制 |
| --- | --- | --- |
| 帳號、倉庫與角色進度 | 遊戲計算變更，Web 儲存轉接器執行寫入 | 跨局保存。沿用存檔鍵、交易與失敗重試規則。 |
| 戰鬥、關卡、輸入序列與 RNG | 單局及所屬關卡控制器 | 新局初始化，續玩由快照還原。沿用每 10 秒波次時間的存檔檢查及離場、操作觸發條件。 |
| 訓練角色與測試目標 | 訓練模式 | 使用獨立複本。離場捨棄，不得回寫正式角色。 |
| 鏡頭、動畫與圖形資源 | Renderer | 跟隨場景。畫面狀態不參與傷害計算或重播判定。 |
| 畫面投影、視窗與偏好 | Web | 投影唯讀。修改角色須送出遊戲命令。只有既有跨局偏好允許持久化。 |

`game/characters/stats` 計算基礎屬性、衍生屬性與各來源明細。`game/combat` 負責命中、暴擊、攻速、傷害、屬性與詠唱等現有規則。裝備、天賦、局內增益與塔樓加成由對應領域提供輸入。以[戰鬥數值投影](../../ro-survivors-ng/src/game/runtime/battle-stat-projection.ts)盤點套用順序、捨入、上限及溢出。

角色面板、圖鑑、裝備預覽、正式戰鬥與訓練場共用適用的純計算。相同輸入和模式必須得到相同結果。若預覽未套用某項局內加成，測試要明列該差異。保持既有玩法，不引入其他遊戲版本的公式。

[T26 驗收](T26.md)已將裝備、天賦、屬性來源和局內加成交給 [角色計算](../../ro-survivors-ng/src/game/characters/stats/index.ts)。圖鑑由 [六項素質換算](../../ro-survivors-ng/src/game/characters/stats/primary-stats.ts)取得基礎數值。[戰鬥公式](../../ro-survivors-ng/src/game/combat/index.ts)維護威力、受擊、攻速、詠唱與溢出。完整計算沿用 `@game/stages` 延遲載入。[T43](T43.md) 已用[固定樣本](../../ro-survivors-ng/scripts/combat-stats.test.mjs)比對兩個單局的屬性、攻速、HUD、傷害明細和 DPS。

### 5.6 渲染資源、物件池與快取

[T31](T31.md) 已讓正式戰鬥使用 `BattleViewport`。鏡頭修改在 `renderer/camera`，插值與繪製順序在 `renderer/scene`，精靈批次在 `renderer/sprites`。地形由 `TerrainRenderer` 載入，由 `TerrainResources` 統一釋放。詳見[資源清單](RENDERING.md#t31-資源生命週期)。[T34](T34.md) 已將角色和怪物移入 `renderer/sprites`。關卡演出、技能和浮字分別由 `renderer/stages`、`renderer/effects/skills` 和 `renderer/damage-numbers` 管理。[T42](T42.md) 已將廣場與南門接到 `PlazaViewport`。

據點相機從 `@engine` 取得軌道參數、縮放與平滑運算。Renderer 只接收 NPC 座標、素材來源及寵物姿勢介面。Web 依據點建立巡邏實例。遊戲保留巡邏和尋路規則。切換據點時，Web 先停用外觀請求，再釋放舊場景和畫布。

創角、選角、裝備與寵物預覽從 `@renderer/preview` 取得 2D 繪製能力。戰鬥和據點也使用相同的動作、影格及紙娃娃圖層。新增預覽時，保持這個入口的相依鏈不載入 Three.js。

- 依場景或共用快取指定唯一釋放者。使用端借用貼圖，歸還物件時解除引用。最後一個使用端離開後，由擁有者依快取政策釋放。部分載入失敗、快速換場、重複銷毀不得造成資源殘留或重複釋放。
- 保留[浮字精靈池](../../ro-survivors-ng/src/renderer/damage-numbers/damage-number-sprite-pool.ts)現有的 120 個閒置精靈上限。重用前重設位置、可見性、透明度、貼圖與動畫狀態。超過保留上限或場景已銷毀時釋放物件自有材質。其他池各自量測容量。
- 優先量測投射物、粒子、魔物與掉落物。專用物件池跟隨對應模組。只有多處共用相同圖形生命週期時才放入 `renderer/pools`。只有完全不依賴 Three.js 的容器才可下移 `engine/collections`。未發現效能瓶頸時，保留現有實作並附量測結果。

[T46 的投射物批次](T46.md#批次的適用範圍與回收)由場景持有。普通不透明光球使用實例矩陣，僅在容量不足時擴充。每幀覆寫有效位置，離場時釋放。半透明與法杖特效使用原網格和排序。

### 5.7 資料驅動的首領行為樹與動作樹

[T38、T39](TASK.md#t38-與-t39-首領系統) 延續 [T33 的招式分派](T33-BOSS-ATOMS.md)。當新首領只需要既有機制時，作者應能只改首領資料就完成決策、連招與後續效果。新增通用機制時才擴充節點與對應測試。首領出場、場景物件與劇情仍由關卡提供。

| 責任 | 實作位置 | 契約 |
| --- | --- | --- |
| 決定何時出招 | `engine/ai/behavior-tree` | 提供選擇、序列、平行、裝飾、等待、搶占與還原。宿主提供純條件、時鐘、亂數及可取消的動作。每份定義共用節點索引，每隻首領獨立保存執行狀態。 |
| 解讀遊戲規則 | `game/bosses`、`game/monsters` | 定義血量、距離、階段、技能、移動與召喚。保留相容樹的快速選招路徑，兩條路徑使用相同的招式與排程。 |
| 描述招式流程 | `engine/ai/combat-action`、`game/combat` | 保留現有同步登記語意。顯式等待節點才暫停後續動作。區分預警結束、實際命中、擊殺與自然到期。取消不得觸發到期效果。命中、傷害與地形判定由遊戲層執行。 |
| 排程與狀態 | `game/bosses/resolution` | 沿用模擬時鐘與有序佇列。只抽出與遊戲無關的排程演算法到引擎。以施放識別碼隔離黑板資料，保存鎖定座標、亂數、待續節點與必要的命中紀錄。取消、死亡或完成時釋放資料。 |

**[T39.1 的動作時間軸](T39-TIMELINE.md)** 使用 `Timeline` 根節點。每個 `after` 指向先前的節點 ID。等待自然到期發出 `OnExpire`。有效預警開始結算時發出 `OnResolve`。實際扣血或消耗護盾後才發出 `OnHit`。復活判定後死亡才接著發出 `OnKill`。同一通知的分支依資料順序登記。接續資料跟隨尚未完成的佇列工作。

**[Kraken 的內外圈](../../ro-survivors-ng/src/game/monsters/data/boss-trees.data.json#L2588) 使用時間軸。** 在施放時鎖定中心。外圈半徑 95 至 230，預警 1,300 ms，傷害倍率 2。外圈結算時依原順序發出十個觸手特效並登記內圈。即使外圈未命中，也要在原中心產生半徑 95 的內圈預警。再過 900 ms 以 2.5 倍傷害結算。若外圈已取消，內圈不得出現。兩圈共用同一次施放的歸屬。通用結算器不得依 `krakenOuter` 等特效名稱決定下一招。

**[Kraken 其餘招式](T39-KRAKEN.md) 使用同步動作樹。** 若施放時已能決定所有工作，依序登記即可。列陣使用 `RadialRows`。交叉波使用 `RotatingLines`。墨雲沿用 `FallingCircles`，由資料指定週期傷害。漩渦依序登記 `Pose`、`Vortex` 和 `Circle`。半血召喚只覆寫當次 `Summon` 的數量。場地只提供地形與物件能力。舊快照缺少參數時，由讀檔端補齊。

**[T39.3 第一批](T39-BACSOJIN.md) 已遷移 `bacsojin` 的四招與兩個階段。** 兩種扇形共用 `ConeSweep`。平行線與交錯圓環分別使用 `ParallelLines` 和 `CircleRings`。漩渦沿用 Kraken 的節點。洪水依序公告、播放音效和向內收縮。新增首領只需沿用這些機制時，直接組合 JSON。資料驗證會計算巢狀重複與波次展開量，單次同步登記不得超過快照佇列的 4,096 筆上限。

**[T39.3 第二批](T39-PYRAMID.md) 已遷移金字塔五招。** 金殼串接防護、音效與圓形預警。金顎沿用扇形節點。棋盤、連線與帶缺口的扇形分別使用 `Checkerboard`、`LinkedCircles` 和 `SplitCone`。施放時鎖定幾何與亂數。結算時以原預警判定傷害，額外特效不增加命中。只有存讀檔時才轉換版本 1 的 `pyramidCue`。

**[T39.3 第三批](T39-WORKSHOP.md) 已遷移四位首領的十招。** 跳躍、直線衝刺與環形衝刺分別使用 `Leap`、`LineDash` 和 `OrbitDash`。地面區域可在施放時建立，也可等預警結算才建立。只有玩家進入傷害範圍時才套用 `onHit`。棋盤的格距與判定寬度分開設定。讀取版本 1 快照時，先將舊工作轉為共用排程，保留施放識別碼、到期時間與已抽取的素材。

**[T39.3 第四批](T39-FIELD.md) 已遷移原野十招。** 受傷階段只在施放時決定數量。追蹤俯衝共用同一個預警與判定座標。孵化依物件存活狀態取消，只有存活的物件消耗召喚方向亂數。同次施放的孵化與螺旋落物都完成或取消後才釋放亂數。擊退可使用施放方向或命中時的徑向。薩滿格線可共用一次偏移。能無損還原的蛛網、蛛卵與監看工作在單局存檔時沿用版本 1 代碼。

**[T39.3 第五批](T39-INK.md) 已移除 `InkEncounter`。** 路徑圖樣、波形、瞄準曲線和放射召喚共用草稿、筆尖與殘墨的排程。首領資料可指定自訂折線，或引用儀式共用的九筆符文。印記、安全圈和移動走廊各自保存進度。圓形預警命中後可啟動視野限制。取消時依施放識別碼清理軌跡、待執行工作和視野效果。

**[T39.3 第六至八批與 T39.4](T39.md) 已完成。** 犬妖、哥布林和節慶的 46 種腳本已在 54 個位置改用動作樹。共用節點掌握預警、施放亂數、投擲物、追蹤與接力。場地提供隊員、旗幟、王座和活動事件。版本 1 可還原的工作沿用既有格式。讀檔保留自訂參數。52 棵樹在正式選招與強制通用路徑各自通過比對。20 倍密度的無畫面步進 p95 中位數為 4.50 ms。瀏覽器負載另由 T45 驗證。

**相容性與回復。** 先沿用 `boss-trees.data.json` 及其 Schema，避免搬檔改變載入順序。分檔時以穩定 ID 合併並檢查重複、失效參照、深度及最大工作量。行為樹節點索引、冷卻、工作順序、亂數消耗及事件次序都屬於續玩契約。若索引或存檔形狀改變，先提供版本對應與舊檔轉換測試。每批以相同輸入比對舊版與新版，再移除舊分支。若結果不同，保留重現樣本並回復該招式的資料與讀取路徑，禁止以更新指紋消除差異。

**效能。** 定義只編譯一次。等待中的招式由佇列在到期時接續，普通魔物沿用輕量 AI。依第 8.1、8.2 節複測 1、5、10、20 倍密度，分別記錄模擬與瀏覽器成本。確認沒有每幀重建樹或重複註冊回呼。

### 5.8 世界地圖與自由狩獵

M6 以 `8973285c` 合併的 `main`（`f2dabb58`）為內容基準。對照[原版更新紀錄](../../ro-survivors-frontend-2026-12-02/release.json)、劇情、資料與測試，將單機內容整合到四個模組。保留原版程式供比對。全服世界王、組隊、配對及 PvP 留待連線需求確定後評估。

[T65.1](T65.1.md) 已將 19 個既有入口登錄到[世界地圖目錄](../../ro-survivors-ng/src/game/stages/data/world-map.data.json)。選單和正式出發共用[資格規則](../../ro-survivors-ng/src/game/stages/world-map.rules.ts)。原有線性前置已轉為指定 ID，保留玩家現有解鎖進度。

[T65.2](T65.2.md) 已把地圖設為廣場遠征視窗的預設檢視。米德加爾特與國際分頁共用 15 個地點。底圖座標採左上角為原點，按寬高比例校準。鍵盤、觸控與清單使用同一個選取入口。地圖只讀取預覽圖。玩家確認出發後才建立戰場。

#### 世界、區域與三轉、四轉的擴充方式

參考仙境全書的[世界地圖](https://ro.ntome.com/map/world)與[洞穴索引](https://ro.ntome.com/map/dungeon)。世界分頁可容納米德加爾特、伊斯加爾特、異世界與國際各地。洞穴索引和世界標記連到同一個目的地。M6 先上架已有內容的目的地，避免顯示空分頁。外站提供位置與分類參考。以自製或已取得發布權的底圖隨遊戲離線交付，不依賴外站圖片或 API。

| 層級 | 穩定識別與用途 | 擴充方式 |
| --- | --- | --- |
| 世界與區域 | `worldId → regionId` 對應底圖、地理分區及標記座標。 | 新世界可增加分頁。世界名稱與職業階段各自獨立。 |
| 地點與樓層 | `locationId → floorId` 對應城鎮、原野、洞穴及樓層。單層地點使用預設入口。 | 吉芬原野與地下密穴為不同地點。2 樓可先開放，缺少的樓層不得推定為必經關卡。 |
| 玩法入口 | `entryId` 指向既有 `stageId`、模式、資格及掉落表版本。`mapId` 只指定戰場素材。 | 同區可提供狩獵、劇情與高階挑戰。共用戰場時各自驗證資格及掉落。 |
| 職業進度 | 以穩定的職業里程碑及適用職業路線判斷資格。分開二轉、進階二轉、覺醒、三轉、四轉。 | 未來三轉可開放舊區深層或新地區，四轉可追加高階入口。保留舊區基礎入口。特殊職業依明訂的等效資格處理。 |

三轉、四轉只規劃相容性。T65.1 已用測試資料驗證同一地點不同樓層、同一樓層不同職業入口及舊角色回訪。不得用 `rank === 3`、地圖順序、裝備 T3／T4 或地獄層級推定轉職。M6 不發放未實作的職業資格。

以吉芬為測試範例。地圖只放一個地下密穴地標。玩家點開後可看到 2 樓基礎狩獵、假設需要三轉的深層，以及假設需要四轉的另一個挑戰。未達標時可查看條件與專屬掉落。四轉角色仍可返回 2 樓選地獄 6 刷取原有裝備。這組測試不新增正式樓層或調整原作職業設定。

#### 玩家如何選擇狩獵地點

1. 在廣場開啟 RO 世界地圖。參考使用者提供的 Midgard 地圖，以地理位置排列城鎮、原野和地下城。遠景顯示區域名稱、地標及建議等級。放大後展開相鄰入口及樓層。底圖使用專案可發布的素材，文字與互動標記分開繪製。
2. 點選區域或搜尋目標物品。例如搜尋「黑暗之王卡片」時，地圖標出古城，詳情列出對應 MVP。若同一地點有多個樓層，先選樓層。地圖支援拖曳、縮放及觸控。鍵盤與小螢幕可改用同步清單。
3. 查看魔物、首領、建議等級與裝備分數（GS），以及卡片、裝備、鑲嵌物的來源。選擇「自由狩獵」或該地點提供的「劇情」。鎖定入口仍可查閱掉落表。逐項顯示目前值、需求值、缺少的轉職或劇情，以及可前往的解鎖地點。
4. 解鎖後可自由選區。出發前調整難度及追加規則。確認敵人變化、可取得的獎勵和倍率後出發。結算後可用同一設定再戰，或返回原地圖位置改選區域。

世界地圖負責選擇目的地。選定後沿用既有單局、場景載入與結算流程。只載入所選戰場的 3D 資源。

#### 入場與角色進度

| 入口 | 入場條件 | 可寫入的進度 |
| --- | --- | --- |
| 自由狩獵 | 保留既有 GS、等級及轉職限制。條件滿足後可自由選區。已解鎖地點不強制依地圖排列順序逐一重打。 | 正常取得經驗、掉落、擊殺與狩獵紀錄。擊殺只滿足明訂的擊殺條件。不得代寫劇情完成、跳過或轉職旗標。 |
| 劇情與職業任務 | 按原作逐項核對角色資格、前置事件、完成及可跳過條件。古城救援與進階二轉保留單人流程。 | 依原作分開處理完成、跳過、首次獎勵和轉職資格。重玩不得重領。古城救援期間不掉卡，不套用狩獵加成。 |
| 特殊模式 | 無盡塔、限時活動及轉職試煉沿用各自條件。巢穴練習與訓練場共用 Maya 的首領定義。 | 各模式沿用各自結算。練習與重播不得取得正式狩獵獎勵或推進劇情。 |

[T54 區域對照表](T54.md#區域與入口)列出兩版實際條件。既有地區先沿用 Angular 版的 GS、Job 與轉職判斷，並保留舊版入場資格。新地區以原版門檻為初始值。將現有 `levels` 顯示區間和實際 Base／Job 最低等級分開。只有明定的最低等級才會鎖定入口。[T65.4](T65.4.md#gs-入場路徑) 比對兩版 GS 門檻。三條職業路線都能用先行區域裝備和安全精煉達標，保留現行門檻。

例如古城救援要求本人擊敗巴風特並達 Job 50，無 GS 門檻。古城一般狩獵的起始門檻為 GS 460。吉芬地下密穴 2 樓為 GS 490。一般狩獵和救援分開驗證，狩獵不必先完成救援。進階二轉仍依原作完成救援或合法跳過。既有轉職與劇情旗標不得因改版遺失。

M6 預設只保留明訂的前置條件，包含劇情、特殊模式與個別區域指定的 MVP／通關要求。既有目錄中僅因索引相鄰而產生的前一關要求，須先對照 T54 再移除，避免重排地圖產生隱形門檻。新局按目前裝備重驗 GS。換裝後若低於門檻，保留探索與通關紀錄，並顯示缺少的分數。已開始的有效單局沿用舊版續玩條件。

將[關卡資格](../../ro-survivors-ng/src/game/stages/stage.rules.ts)與[正式入場](../../ro-survivors-ng/src/game/modes/expedition/entry.ts)改為依入口類型及穩定 ID 判斷。地圖、清單、直接路由與正式入場共用判斷。關卡排列順序不再決定狩獵資格。仍須攔截無效區域、停用內容、錯誤模式、未完成的鍛造選擇及衝突中的單局。不得以狩獵模式啟動劇情專用關卡。

#### 存檔碼與還原

[T56](T56.md) 保留原作相容 v1 與單機完整 v2 的 JSON 匯入、預覽及檔案下載。選角畫面的「複製存檔碼」預設保存完整 v2。要轉回原作時，先選「原作相容匯出」，再從預覽選擇「存檔碼」。ROS1 與 ROS1Z 只決定字元編碼。存檔版本仍以解壓後的 JSON 為準。

手動備份、匯入前備份與還原前備份共用三個本機紀錄。只按進度內容去重。IndexedDB 交易提交後，重新核對進度及選角視窗，再要求下載原存檔並執行既有替換與回滾流程。未能完成備份時，保留原進度。紀錄屬於目前瀏覽器。清除網站資料會一併刪除紀錄。

#### 首領階段與召喚

[T57](T57.md) 沿用行為樹決定階段，動作樹執行招式。新狩獵局以 `bossPhaseRules = 1` 鎖定規則。技能、連擊與持續傷害在下一個必要門檻停止。進入階段後，按資料設定短暫無敵。續玩保留已執行的階段、剩餘保護時間與召喚者關係。既有存檔維持開局規則。

海怪、月夜貓與犬妖首領先採用必要階段。召喚者共用自己各次召喚的存活上限。離場時回收所屬召喚物，不計為玩家擊殺。第四階狩獵首領另有一次半血狂暴。[T64](T64.md) 已驗證密穴首領的半血門檻、保護期及存檔還原。

#### 螞蟻地獄與 Maya

[T58](T58.md) 從遠征地圖選擇「螞蟻地獄」，以巢穴練習進入 `anthell02`。四波蟻群從第 0、60、120、300 秒開始。Maya 在第 120 秒出現。結算只保留角色與職業的等級和經驗。訓練場可直接挑戰同一套 Maya 行為樹，受到致命傷時自動恢復，不回寫進度。

Maya 的兩個必要階段沿用 T57 規則。生命值降到 66% 時先產六顆卵，往後每次產四顆。玩家有八秒可以打破蟻卵。降到 33% 時進入狂怒，傷害與移速提高 30%，並開放會留下酸液的女王衝鋒。續玩保留孵化進度與已觸發的階段。

#### 遠征特殊區域與洛陽造型

螞蟻地獄、Ms008 的挑戰和洛陽燈籠節都由遠征地圖出發。地圖詳情提供區域故事引言、入場條件和獎勵。移除特殊副本與節慶的獨立 NPC。各區沿用各自的結算規則。

洛陽保留裝備分數 470 的門檻。指定魔物掉落對應碎片，玩家可直接選擇造型。花燈、白素貞、蛇王三組各需 10、3、2 片，可選 31、8、8 件。兌換或製香時，舊活動球逐顆折抵同色碎片。既有造型保留。洛陽首次擊敗白素貞或蛇王，各解鎖一項成就與一件專屬造型。其他區域和訓練場不計入。

#### 技能傷害與連擊浮字

在 `src/game/skills/data/skill-specs.data.json` 中為技能選擇一種 `damageNumbers` 設定。省略時逐筆顯示。浮字不參與扣血、觸發判定或 DPS 統計。

| 設定 | 技能 | 顯示與結算 |
| --- | --- | --- |
| `{ "hitCount": 8 }` 或 `{ "hitCount": 12 }` | 音速投擲、雷鳴術 | 一筆傷害拆成多段白字。整數餘數分給前幾段，最後一段同步顯示總傷黃字。已有實際多段序列時不再拆分。 |
| `{ "sumHits": true }` | 二連矢 | 依同次施法與目標累計實際命中。至少兩次命中才在序列結束時顯示黃字。視覺回音不計入。 |

六段以內的白字每 70 毫秒升高 24 像素，超過六段改用 50 毫秒與 18 像素。暴擊星芒提早 20 毫秒出現。暴擊和總傷使用 Ease-Out Back。沿用舊存檔的「多段攻擊只顯示累計」偏好，新設定預設顯示單段和總傷。

#### 卡片及裝備觸發

[T59](T59.md) 讓裝備及卡片在 `bonuses[].trigger` 指定命中、受傷或擊殺事件、機率、冷卻、技能及等級。同一效果合併機率，使用單局亂數。自動施法的延遲傷害不再觸發同類效果。戰鬥及 GS 共用技能等級曲線，存檔保存剩餘冷卻及尚未落地的波次。

首例為鞋子上的黑暗之王卡片（4168）。角色實際扣血且存活時，有 10% 機率對傷害來源施放 Lv.5 隕石術。每次共六波，沒有額外冷卻。卡片冊與圖鑑可查效果。[T61](T61.md) 已將此卡限定在古城自由狩獵的黑暗之王。

#### 難度、追加規則與獎勵

| 選擇 | 作用 | 計算原則 |
| --- | --- | --- |
| 區域與樓層 | 決定地圖、魔物、首領、基礎強度及掉落來源。 | 同一區域可重複挑戰。裝備階級與玩家選擇的難度各自獨立。 |
| 難度 | 參考《暗黑破壞神》的分級選擇。共九級，依序為普通、困難、惡夢、地獄 1～6。 | 將每級映射到既有數量、傷害、生命、移速、事件頻率。顯示相對於普通的差異。舊滑桿設定保留為自訂值。 |
| 追加規則 | 每局可不選或複選。先評估現有 `bossUp`、`revenge`、`totem`、`caster`。 | 每條列出敵人變化、適用區域、衝突與獎勵增幅。無首領的區域不能靠強化首領取得加成。重複、互斥或無效組合不得入場。 |
| 戰鬥倍速 | 1／2／3 倍只改變時間推進。 | 相同模擬步、輸入與種子下，獎勵及掉落相同。 |

沿用[難度規則](../../ro-survivors-ng/src/game/difficulty/difficulty.rules.ts)。[T65.3](T65.3.md) 按獎勵類別計算 `min(類別上限, 難度基礎倍率 × (1 + 有效追加規則加成總和))`。普通無規則為 1 倍。難度預設先轉成現有設定，再計算一次基礎倍率。原有詞條加成由同一處計算，避免重複放大。達上限時顯示實際增幅。若規則無法提升任何獎勵，出發前須明示。

經驗、裝備與鑲嵌物分別設定受益項目及上限。卡片依來源表明訂掉率與是否受加成，保留禁止掉落的條件。機率最高為 100%。劇情和一次性獎勵不乘倍率。九級難度各有穩定 ID。地獄 1～6 可在同一已解鎖入口選擇，不會放寬區域資格或直接授予轉職。現行上限為角色經驗 3 倍、裝備掉率 3.5 倍、指定卡片 2.5 倍、區域寶石 3 倍。追加規則沿用 Tier 3 限制，每條加 20%。[T65.4 的 504 組樣本](T65.4-HUNTS.tsv)支持保留現行上限。地獄 6 加兩條後，後續規則仍影響品質及敵人。玩具工廠及深潮裂口的新狩獵另用第 2 版掉落，原局保留原池。

#### 區域專屬掉落

[T65.3](T65.3.md) 已在吉芬原野、哥布靈王座、斐揚洞穴、金字塔與獸人村設定九筆來源。搜尋可使用名稱或編號，包含尚未達標的狩獵入口。新局以入口 ID 對照區域和樓層，先排除不適用的物品再抽取。單機完整備份保留選擇與亂數狀態。未含狩獵版本的舊局沿用原掉落表。古城與吉芬地下密穴都已接入。

[T60](T60.md) 保留擴充區域的入口與資格。迷宮森林 `maze` 仍須通過金字塔的前置檢查並達 GS 685。獸人村 `orc_village` 仍須通過迷宮的前置檢查並達 GS 770。兩區均解鎖後，可任選一區。狩獵的魔物等級只影響該區的經驗計算，不增加入場限制。

兩區新局採用 `hunt.selection.version = 2`。入口、圖鑑和戰鬥共用六波原生魔物、兩名小王和一名 MVP 的資料。區域掉落增加九張卡片及六筆裝備來源。第 1 版單局保留原排程、首領衝鋒與掉落。獸人嬰兒卡 `4375` 沿用既有擴充效果與立繪。

[T61](T61.md) 在同一個古城地標提供 `hunt_glast_heim` 和 `story_glast_rescue`。兩者共用 `gl_chyard`。一般狩獵依 GS 460 開放。救援只核對本人巴風特戰績與 Job 50。停用擴充仍接受原有的巴風特紀錄。護送與決鬥各有 180 秒，續玩沿用原期限。只有完成尾聲或符合條件並確認跳過，才會寫入 `glastRescued`。[T62](T62.md) 只在救援完成或合法跳過時，依當前職業提供進階選項。狩獵擊殺黑暗之王不授職。

[T55](T55.md) 沿用卡普拉與 `ro-survivors.presets.v1`。每名角色有五格方案，舊方案按原編號保留。配裝記錄兩個專精。背包每頁 48 件，換裝候選每頁 24 件。先篩選及排序，再切頁。直接換裝與載入方案共用職業、部位和雙持限制。直接換裝時可選擇飾品欄或刺客副手，移轉卡片前須確認。

[T63](T63.md) 依本人城堡通關紀錄判定忍者及神槍手覺醒，沿用原職業，Job 上限 100。覺醒資格獨立判定。忍者的分身術由天賦解鎖，僅吸引一般魔物。跆拳轉為拳聖可沿用拳套，轉為悟靈士則改用法杖。原拳套、精煉及卡片保留在背包。

進階後保留二轉職業、經驗與裝備。以 `advancedJob` 記錄 13 條路線之一，詩人依角色性別分流。Job 上限升至 100，關卡經驗衰減規則不變。每條路線的三個分支各有兩個進階天賦，選兩個專精，共用二轉天賦點數。每招投入第一點後加入新局候選。洗點不追溯移除舊局已取得的技能。角色預覽、正式戰鬥與訓練場共用數值及外觀規則。

[T64 吉芬地下密穴 2 樓](T64.md) 在吉芬地標下新增獨立的密穴入口。角色須達 GS 490 並擊敗黑暗之王。無須進階二轉。狩獵持續 12 分鐘，第 3、6、9 分鐘依序出現夢魘領主、雄壯小惡魔與死靈。三名首領第一次降到半血時中斷招式，獲得 0.6 秒保護，傷害、移速與攻速加倍。死靈的狂怒另提高攻速，冷卻獨立計時。T4 裝備與六張新卡沿用同一份狩獵來源表。

由 `src/game/loot` 維護區域掉落表。以區域、樓層、來源魔物或首領、物品類別和物品 ID 指定來源。每筆記錄適用模式、條件、機率或權重、數量及加成方式。區分共通掉落、區域專屬掉落及多區共享掉落。鑲嵌物沿用 `game/jewels` 的寶石種類與品質規則。

| 類別 | 首批驗證案例 | 必須排除的情況 |
| --- | --- | --- |
| 卡片 | 古城自由狩獵的黑暗之王可掉落對應卡片。 | 救援劇情、其他區域的同名首領、通用隨機卡池不得繞過限制。 |
| 裝備 | 吉芬地下密穴 2 樓的綠腐屍與死靈分別對應龍爪拳套及風靈拳套。 | 其他樓層相同魔物不得因共用魔物 ID 取得專屬裝備。 |
| 鑲嵌物 | T65 先以兩區不同的寶石種類或品質池驗證，再依供需決定正式配置。 | 提高難度不能抽到該區未配置的專屬寶石。 |

先篩選合法來源，再套用倍率並抽取。通用掉落、首領寶箱與額外抽取都要通過相同檢查。地圖預覽、物品反查及實際掉落共用同一份資料。預覽不消耗戰鬥亂數。資料檢查須拒絕無效參照、重複來源、矛盾的專屬設定及無法取得的指定物品。

#### 實作邊界與相容性

- `src/game/stages` 保存區域、樓層、地圖標記位置與既有 `stageId` 的對照。多個入口可共用場景。關卡、劇情和首領分別沿用 `StageModule`、`game/story`、行為樹與動作樹。遵守第 4.1 節的 JSON 與 Schema 規範。
- `src/game/difficulty` 計算有效規則與獎勵。`game/modes/expedition` 驗證並固定當局選擇。`game/saves` 保存入口、區域、關卡、難度、規則、資料版本與亂數狀態。續玩沿用開局設定。舊局缺少新欄位時依舊版規則還原，不重抽或補發。
- `src/web/pages/plaza` 擴充既有選關與難度視窗，將地圖、目的地詳情、追加規則與獎勵預覽拆成獨立元件。Web 只管理選取、焦點與顯示。Renderer 負責戰場及演出。Engine 維持通用運算。
- [T54](T54.md) 已列出差異與來源。T65 分批先交付入場、地圖、難度及掉落，T60 已完成兩區整合。T61、T62 已完成古城與進階二轉。[T55](T55.md) 已完成每角色五格配裝及分頁換裝，[T63](T63.md) 已完成覺醒、分身及拳套。[T64](T64.md) 已完成地下密穴。[T65.4](T65.4.md) 已完成收益校準。[T66](T66.md) 已完成效能複測。[T67](T67.md) 已通過舊檔續玩、乾淨安裝及離線升版驗證。

## 6. 遷移順序與回復方式

| 批次 | 工作 | 進入下一批的條件 |
| --- | --- | --- |
| M0 | 盤點基準與所有來源路徑。凍結回歸樣本並建立效能基準。 | 任務清單、舊入口、受影響工具、現有失敗與進行中修改已記錄。 |
| M1 | 先建立新舊路徑並存的檢查器、型別設定與測試入口。 | 反例可攔下越界。舊程式仍可運行。 |
| M2 | 抽取通用純函式、遊戲契約與資料。分開 Angular 服務和純規則。 | 新程式不回引舊目錄。舊使用端可透過受控轉接呼叫新入口。 |
| M3 | 分開關卡與演出，抽出單局和模式。遷移其餘系統、資料及關卡。 | 無畫面模擬、續玩與重播通過。關卡不再依賴 Three.js。 |
| M4 | 完成 T38、T39 首領決策與招式資料化。接入 Renderer 與 Web。讓正式戰鬥和訓練場共用單局介面、畫布及 HUD。完成其餘頁面，複測負載與資源清理。 | 有畫面與無畫面的模擬結果相同。使用端不依賴舊私有實作。 |
| M5 | 切換 Angular 入口、移除舊目錄與轉接，複核效能後完成發布驗證。 | 第 8、9 節通過。四個模組以一份建置交付。 |
| M6 | 整合上游單機內容。以世界地圖選區狩獵，逐步解鎖地圖並保留職業進度。 | 第 5.8 節及 T54～T67 通過。驗證區域掉落、進階二轉、舊存檔、20 倍密度及離線發布。 |

[T25 轉接清單](T25.md)保留 M2 基準。[T51](T51.md) 已移除舊入口、舊別名和轉接登記。架構檢查會拒絕重新引入舊路徑。若驗證失敗，先停止相依任務。整合端依批次回復實作與使用端，保留其他工作樹修改。不得改寫存檔格式或重錄基準來迴避失敗。

## 7. 根目錄指令與單一發布流程

- 保留 `pnpm install`、`pnpm start`、`pnpm run build`、`pnpm run check`。T11 已加入 `pnpm run test:core`。[T52](T52.md) 已加入 `pnpm run release`。
- `test:core` 先在無 DOM 的 TypeScript 設定下分別檢查核心程式與測試，再以 Vitest 在 Node 執行 `engine` 與 `game` 測試。找不到核心測試時檢查失敗。Angular 執行其餘測試。
- 本機與 CI 共用 `pnpm run check`。此指令涵蓋架構、兩套測試、資料、工具測試、回歸樣本與正式建置。[測試清單檢查](../../ro-survivors-ng/scripts/check-test-discovery.test.mjs)逐檔比對兩套工具的實際清單，防止漏跑、重複執行或使用錯誤環境。
- [T50](T50.md) 已結束 [T44 雙入口驗證](T44.md)。開發與正式建置共用 Web 入口。`@web/app/build-info` 優先讀取產生檔，缺檔時使用開發備援。正式網站輸出到 `dist/ro-survivors-ng/browser/`。
- `angular.json` 保留 `sourceRoot: "src"`，涵蓋四模組。`browser`、`index`、`styles` 分別指向 `src/web/main.ts`、`src/web/index.html`、`src/web/styles.css`。[逐檔對照](T51-FILES.tsv)涵蓋 T00 基準、後續新增檔及建置產生檔。
- [發布指令](../../ro-survivors-ng/scripts/release.mjs)先檢查素材，再由 `pnpm run build` 產生正式建置。把網站、`game-assets → assets/` 和 `game-splash → splash/` 實體複製到 `.release-tmp/next/`，通過預載驗證後才替換 `release/`。缺檔或驗證失敗時保留上一版。
- 發布必須包含本機授權的 `game-assets/personal-cosmetics/`。只允許兩個素材根目錄與這個造型入口指向外部來源。發布結果沒有符號連結、相依套件目錄或 TypeScript 原始碼。Git 忽略授權來源、發布目錄與暫存目錄。不得把這些檔案上傳 GitHub。
- 本機用靜態伺服器驗證入口、深層路由回退、素材、語系、PWA 更新與快取。交付靜態目錄即可。此計畫不執行對外部署。


## 8. 測試與行為驗收

遊戲模組須能在無瀏覽器環境執行固定步進、快照還原與重播測試。訓練場離場後，比對角色、倉庫、成就與塔樓紀錄，確認內容未變。

每批由整合負責人在 `ro-survivors-ng/` 執行 `pnpm run check`。核對架構邊界、靜態資料、正式建置與單元測試。新增或修改的具名宣告依 [AGENTS.md](../../AGENTS.md) 補齊中文文件註解。

| 情境 | 必須保留的結果 |
| --- | --- |
| 新局、續玩與塔樓下一層 | 新局與下一層取得新識別碼。有 `runId` 的續玩沿用原值。重試使用同一結算識別碼，不重複發獎。 |
| M6 自由狩獵 | 依 [M6 必測案例](TASK.md#m6-必測案例)驗證逐區解鎖與轉職條件、難度加成、跨區掉落限制及舊局還原。 |
| 劇情快照 | 新開劇情不清除其他快照。續玩先比對 `stage`。有 `runId` 時比對識別碼。舊版雙方均無識別碼時比對 `savedAt` 與 `time`。快照已被替換時保留新快照。 |
| 結算失敗與重播 | 保留非劇情局既有清除條件。寫入失敗時可重試。播放重播時不結算。重播保存失敗不撤銷已完成的結算。 |
| HUD、選卡與暫停 | DPS 一般更新間隔為 500 ms，保留立即更新例外。一般寶箱 6 格，塔樓 5 格。核對連升、對話焦點、手動暫停、背景自動暫停與快捷鍵。 |
| 浮字與場景 | 核對暴擊、累計、遮蔽、透明排序、減少動態效果、倒轉與離場清理。相同種子與輸入在相同模擬步的事件、快照及掉落一致。 |
| 重載與離場 | 舊局的非同步回呼不更新新局。重複進出不增加計時器、事件監聽或場景資源。 |
| 訓練場 | 正式戰鬥和訓練場共用相同唯讀輸出與呈現。訓練局不得發獎或寫入正式進度。 |
| 遊戲模擬 | 比對 7 組樣本的事件與快照 SHA-256。固定步數相同時，1× 與 4× 結果相同。舊版快照與塔樓重播可讀取。 |

### 8.1 效能基準與壓力測試

T04 在搬移前建立基準，T45 在正式戰鬥與訓練場接入後複測，T53 在最終建置複核。使用同一裝置、瀏覽器版本、解析度、像素比、畫質、幀率限制與正式建置設定。記錄提交、工作樹、種子、輸入及起訖步。訓練場若尚無可比基準，先記錄首次接入結果，另以相同正式局樣本比較遷移前後。

| 情境 | 記錄與驗收 |
| --- | --- |
| 固定輸入、不同更新率 | 用 30、60、120 Hz 時間戳驅動到相同模擬步。比對事件、快照與 RNG。另測長幀、背景恢復、暫停、受擊停幀及 30／60 Hz 舊重播。 |
| 大量怪物、投射物、暴擊、掉落同時出現 | 記錄模擬步耗時、幀時間 p50／p95／p99、每秒物件配置量、GC 停頓、繪製呼叫、池命中與峰值。分別測開關浮字、音效與 HUD。 |
| 同一畫面連續進出 10 次 | 每次清理後記錄活躍訂閱、計時器、音效、材質、貼圖、幾何物件與池容量。舊局工作必須歸零。共用快取預熱後不得無界成長。 |

每個負載先預熱，再以相同腳本至少量測三次。保存各次原始值與中位數。T04 依基準波動記錄可接受範圍和理由，複測前固定。超出範圍時先重跑並定位差異。缺少量測能力時註明缺項與替代證據，不以零值代替。新增物件池須附同場景前後對照及行為一致性證據。

[T53 正式入口複測](T53.md)沿用 T04 與 T45 的腳本。固定步、混合壓力與正式局均通過既有告警值。硬體加速另以 WebGL 回報裝置識別，與軟體繪製分開判讀。

### 8.2 20 倍敵人密度與 ECS 決策

T05 已通過。[實測](STRESS.md)的 20 倍密度步進 p95 中位數為 4.64 ms，複測為 4.65 ms。沿用 TypeScript 和四模組。暫不導入 Unity 或通用 ECS 框架。依[密度基準](STRESS.md)，75、375、750、1,500 隻的每步 p95 中位數依序為 0.27、3.48、12.18、47.13 ms。1,500 隻每步要檢查 1,124,250 組配對。CPU 取樣指向移動與攻擊更新，其中包含推擠。

1. T05 在 `engine/spatial` 使用空間分區排除遠距配對。保留原始配對順序、浮點精度、推擠後的位置更新和牆面修正。遊戲端保留半徑倍率、推力與死亡判斷。先以原演算法做逐座標對照。
2. 固定 `mvp_arena`、種子 40702、300 步。各組預熱一次後量三次。比對[遷移前紀錄](measurements/density.json)的事件與快照指紋。原始資料不得覆寫。目標是 1,500 隻、投射物峰值 500 時，三次步進 p95 的中位數低於 5 ms。低密度若超過原基準兩倍，先複測並排查。
3. [T45](T45.md) 已分開量測 CPU、繪製呼叫、HUD 和 GC。SwiftShader 的 20 倍密度步進 p95 為 3.9 ms，幀間隔 p95 達 350 ms，超過 60 FPS 的 16.67 ms 預算。[T46](T46.md) 已合批普通光球、減少預警圈提交並快取 HUD 節點與小地圖畫面。20 倍的分析輪每幀繪製呼叫由 202.10 降至 57.65。長幀仍超出預算。保留既有浮字池和 TypeScript 模擬。[T53](T53.md) 已在相同裝置分開量測 Metal 與 SwiftShader。20 倍密度的步進 p95 分別為 4.1 和 4.0 ms，幀間隔 p95 為 16.8 和 350 ms。後續優先評估預警圈繪製，保留即時 HUD。
4. [T66](T66.md) 將狂怒欄位改為生效時才寫入。20 倍密度的 Node 步進 p95 由 6.37 ms 降至 4.66 ms，複測為 4.96 ms。Metal 一倍速約 59.5 FPS，三倍速約 48 FPS。Maya 與黑暗之王卡的壓力輪中，隕石精靈占約 83% 的繪製呼叫。優先評估精靈合批及透明排序，維持現行模擬。
5. 若逐物件讀寫仍是瓶頸，先在怪物或投射物試驗連續陣列。只有多個系統都需要共用元件查詢且有量測收益時，才評估 ECS。若主執行緒仍遭阻塞，再計入 Worker 通訊與同步成本。劇情與 Angular UI 維持現有責任。

## 9. 完成與查找驗收

- `src/` 僅保留 `engine/`、`game/`、`renderer/`、`web/` 四個來源目錄。舊別名、臨時轉接與舊 FSD 規則的例外清單均已清除。四個模組沒有自己的 `package.json` 或鎖檔。
- 根目錄的架構檢查、純核心測試、全量檢查及靜態發布均通過。從乾淨安裝驗證，確認工具實際收錄搬移後的測試、資料表與語系來源。
- 單元測試緊鄰實作。拆開 `battle-shortcuts.spec.ts` 的倍速、固定步進與偏好案例。將 `battle-view-builders.spec.ts` 內的控制列測試移至控制列旁。
- 僅驗證開局與獎勵的規則測試移入遊戲。涉及路由、倉庫寫入或圖鑑畫面的整合測試留在 Web。單獨驗證戰場核心的案例隨核心放置。保留消費端的公開介面測試。
- 搬移 `picker-view.rules.ts` 時，同批更新 [check-static-data.test.mjs](../../ro-survivors-ng/scripts/check-static-data.test.mjs) 載入 `resolvePickerCardIcon` 的固定路徑。搜尋測試、QA 腳本、語系檔相對路徑與文件連結。
- 從第 1 節分別查找「小地圖座標」「倍速循環」「寶箱容量」「浮字顏色」「續玩快照比對」。每項都要能直接定位主要實作及對應測試，無須沿轉匯檔追查。
- `battle.page.ts` 以 300～500 行作為本期估算。若仍超出，記錄剩餘職責與保留原因。避免為達行數拆出沒有獨立責任的檔案。

## 10. 跨頁需求出現時的分層條件

第一階段先保留戰鬥頁私有的模擬與場景。當第二個頁面需要同一套模擬與畫面時，再評估共用介面。2026-12-10 決定將訓練場做成獨立頁面，後續由[戰場核心下移與關卡分組](../battle-arena/PLAN.md)承接。該計畫的實作紀錄可用來追查場景和關卡的搬移。

## 11. 使用者決定與偏離原作

| 日期 | 決定 | 狀態 |
| --- | --- | --- |
| 2026-12-10 | 戰鬥頁依 FSD 拆分。先分組頁面私有模組。 | 第一階段已完成 |
| 2026-12-10 | `battle-simulator.ts` 與拆出的每個實作檔以約 500 行為目標。 | 第一階段已完成 |
| 2026-12-10 | 將 `model/boss-attacks/` 改名為 `model/bosses/`，同步更新文件連結。 | 第一階段已完成 |
| 2026-12-12 | 重寫本計畫。重新評估頁面模型與 UI 的分層，改善檔案查找。 | 第二階段規劃。 |
| 2026-12-12 | 使用 `ro-survivors-ng/` 作為工作區根目錄。外層既有專案與資料維持原位。 | 根目錄已確定，尚未搬移。 |
| 2026-12-12 | 共用一份 `package.json`，採用 `src/engine`、`src/game`、`src/renderer`、`src/web`。保留根目錄 pnpm 設定。 | 已定案，取代先前的多套件提案。 |
| 2026-12-12 | 補入時間、事件、狀態、資源、數值、效能、物件池與輸入音效的遷移規範。 | 保留單機架構，驗收尚未執行。 |
| 2026-12-13 | 首領系統採用資料驅動的行為樹與動作樹。 | [T38](T38.md) 已抽出通用執行器。T39 以 Kraken 驗證並逐批移除首領特例。 |
| 2026-12-13 | 將韓文類別識別碼統一改為英文 `const` 物件與同名推導型別。 | 已完成 [T41 識別碼驗收](T41-WEAPON-TYPES.md)。[其餘非戰鬥規則](T41.md)已通過。 |
| 2026-12-14 | M6 使用 RO 世界地圖。保留 GS、等級和轉職限制，逐步解鎖地圖。解鎖後自由選區，使用九級難度及追加規則。地獄分 1～6。各區配置特定卡片、裝備及鑲嵌物。進階二轉依原作辦理。 | [第 5.8 節](#58-世界地圖與自由狩獵)已實作，驗收見 [T67](T67.md)。 |

M0～M5 只調整內部結構。M6 依上述決定擴充玩法。保留地圖解鎖條件，為三轉、四轉預留可擴充的地點與樓層。

## 12. 實作紀錄

第一階段以 `d7fd956e` 為拆分前基準。以下是當時的結果，不代表第二階段已通過驗收。

- 完成 `lib/` 與 `model/` 分組。拆分場景、掉落物、鏡頭、角色、首領預警、技能特效與浮字呈現。精靈批次、浮字池與光柱仍含戰鬥規則，未移入 `shared`。
- 模擬器主檔從 6,714 行降到 409 行。讀檔模組約 510 行。完成首領目錄改名，保留 `63b2f045` 的第 12 版首領行為樹快照。
- 當時 `pnpm run check` 通過。架構檢查掃描 1,025 個來源檔及 4,271 條本機依賴。正式建置、17 項工具測試與 5,181 項 Angular 測試通過。

第二階段已完成 T00 至 T05、T10 至 T12、T20 至 T23、[T26](T26.md) 及 [T25 整合](T25.md)。T23 已移除 `*.data.ts`，並搬移[第一批五個領域](T23.md)、[物品、裝備及倉庫](T23-INVENTORY.md)、[卡片、寶石及局內道具](T23-CARDS.md)、[天賦、難度及狀態效果](T23-TALENTS.md)、[寵物、外觀及成就](T23-COLLECTIONS.md)、[地圖、無盡塔及單局存檔](T23-RUNS.md)、[戰鬥資料、深潮攻擊及天賦效果](T23-BATTLE-DATA.md)與[轉職試煉](T23-CLOSEOUT.md)。參見[基準盤點](BASELINE.md)、[逐檔清單](MIGRATION.md)及[執行紀錄](TASK.md#6-回報與完成條件)。

2026-12-13，T11 將 12 個過渡入口切換至公開別名。核心與 Angular 分別執行 11 個和 349 個測試檔。兩份清單合併後與拆分前相同。本機 `pnpm run check` 複測通過。

2026-12-13，T20 完成合成時間戳、固定步、格網、亂數與通用動作節點驗證。T21 將輸入、37 種事件、唯讀畫面、v1 快照及關卡能力移至 `game`。既有頁面與模擬器透過舊入口使用這些契約。詳見[狀態所有權與生命週期](SIMULATION.md#t21-狀態所有權與生命週期)。[T30](T30.md) 已切換兩關的註冊及劇情擊殺判定。
