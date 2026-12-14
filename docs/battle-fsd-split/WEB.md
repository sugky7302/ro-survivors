# A3 T03 戰場 UI 與訓練場盤點

盤點基準為 `ea693a5bb2928222e6177faade8e6aad57804238`。範圍依 `docs/battle-fsd-split/TASK.md` 的 T03，遷移邊界參照同目錄的 `PLAN.md`。以下 `src/` 路徑以 `ro-survivors-ng/` 為起點。結果來自現行原始碼與測試檔的唯讀檢查。程式碼關係索引的基準較舊，因此採用現行檔案確認引用。

[T30](T30.md) 已將擊殺交付移出繪製流程。以下保留 T03 當時的事件順序，現行流程見[劇情步序](STORY.md)。

## T51 測試與共用規則

[戰鬥轉接器測試](../../ro-survivors-ng/src/web/adapters/battle/lib/)使用實際遊戲與場景綁定。只有這個戰鬥轉接器目錄及其子目錄的測試可直接使用 `@renderer/testing`。存檔格式和備份規則直接從 `@game` 取得。訓練場與聊天使用 `@game/stages` 解析指令。詳見 [T51](T51.md)。

## T44 路由與共用服務

[八條路由](../../ro-survivors-ng/src/web/app/app.routes.ts)各自載入翻譯領域與頁面。首頁和選角共用背景、工具列及百科。廣場和選角共用配裝方案與造型。角色面板與天賦計算機使用同一個天賦樹元件。[逐檔對照](T44-FILES.md)列出各頁面、對話框與服務的位置。

[啟動設定](../../ro-survivors-ng/src/web/app/app.config.ts)在根注入器提供路由、版本資訊、PWA 更新、選單音效與備份初始化。戰鬥和訓練場各自提供場次宿主。[T50](T50.md) 已將開發與正式建置統一到同一組根元件與啟動設定。PWA 從根注入器取得與首頁相同的版本。

## T43 訓練場與共用面板

[正式戰鬥](../../ro-survivors-ng/src/web/pages/battle/ui/battle.page.ts)與[訓練場](../../ro-survivors-ng/src/web/pages/training-ground/ui/training-ground.page.ts)各自提供 `BattleSessionHost`。兩頁使用相同的畫布、事件交付與固定步。正式頁管理續玩、選卡與結算。訓練頁只讀取角色複本，使用 `practiceBattleConfig` 建立新局。離場時由宿主取消載入並釋放本局資源。

[共用面板入口](../../ro-survivors-ng/src/web/ui/arena-panels/index.ts)提供 `buildHudView`、`buildDpsView`、`buildStatView` 與 `ArenaPanelClock`。兩頁使用下表的取樣間隔。訓練工具操作會立即更新已開啟的能力值視窗。訓練場預設顯示 DPS，按 K 切換，不讀寫正式局開關。按 C 切換能力值。輸入欄位保留按鍵。

下方第 1 至 5 節保留 T03 盤點。現行訓練功能與驗證結果見 [T43](T43.md)。

## T40 正式戰鬥頁

[BattlePage](../../ro-survivors-ng/src/web/pages/battle/ui/battle.page.ts) 將畫布元素、開局資料與回呼交給 [BattleSessionHost](../../ro-survivors-ng/src/web/adapters/battle/battle-session-host.ts)。每個頁面各有一個轉接器。頁面在掛載前即能讀取場次。換樓時轉接器先釋放舊場次，保留播放器。離頁時一併釋放 WebGL context 與播放器。[驗證紀錄](T40.md)列出測試範圍。

| 畫面 | 一般更新 | 例外與關閉行為 |
| --- | --- | --- |
| HUD、塔樓 | 兩次一般更新至少間隔 100 ms | `immediate` 略過間隔並重設上次更新時間。冷卻遮罩獨立繪製。 |
| 能力值 | 開啟時立即組裝。後續只在 HUD 更新時檢查是否已過 500 ms。 | 強制刷新 HUD 仍檢查能力值間隔。關閉時清除資料並停止組裝。 |
| DPS | 開啟時立即同步 HUD。其後在 HUD 更新時檢查 500 ms 間隔。 | 顯示秒數改變或強制刷新時提早更新。關閉時略過換秒比對及組裝。 |

以上是發佈條件。實際時機取決於下一個可呈現的影格。[時鐘測試](../../ro-survivors-ng/src/web/pages/battle/ui/battle-pause.spec.ts)使用受控時間，涵蓋 99 與 100 ms、500 ms、換秒、暫停及關閉後刷新。

## T37 場次與畫面

[T37 驗證紀錄](T37.md)涵蓋下列接點。下方保留 T03 和 T32 當時的盤點。

| 要修改的行為 | 目前入口 |
| --- | --- |
| 劇情步序、多步合併及重播通知 | [SessionEvents](../../ro-survivors-ng/src/web/adapters/game-session/events.ts) 在當局保留事件身分。重播跳轉捨棄重建期間的事件。 |
| 畫面插值和暫停 | [BattleArenaSession](../../ro-survivors-ng/src/web/adapters/battle/battle-arena-session.ts) 的 `advanceFixedStep` 推進單局。`render` 交付事件與 HUD。`paintScene` 只處理插值和場景。 |
| 樓層地形 | [BattleScene](../../ro-survivors-ng/src/renderer/scene/battle-scene.ts) 比對 `state.endless.themeId`。靜音和跳轉都能套用目標樓層。 |
| 連擊、暴擊與靜音 | [playBattleAudio](../../ro-survivors-ng/src/web/adapters/audio/battle/play-battle-audio.ts) 先記錄命中段數。靜音時不取音效亂數，也不建立聲部。 |
| 場次切換與 Signals | [BattlePage](../../ro-survivors-ng/src/web/pages/battle/ui/battle.page.ts) 以 `arena()` 取得目前場次。`syncState` 管理階段、選卡、公告和結算。`throttleHud` 管理 HUD、塔樓、DPS 與能力值。換局後忽略舊場次的頭像及選卡暖身回呼。 |

## T32 瀏覽器接點

目前掛載順序見 [T32](T32.md)。下方保留 T03 的歷史路徑與欄位盤點。

| 要修改的行為 | 目前入口 |
| --- | --- |
| rAF、背景切換、換局取消及事件分派 | [game-session](../../ro-survivors-ng/src/web/adapters/game-session/index.ts) |
| 滾輪、滑鼠按住、手把、觸控與鍵盤焦點 | [input](../../ro-survivors-ng/src/web/adapters/input/index.ts) |
| 音效解鎖、聲部並發、最短間隔及換局重設 | [audio](../../ro-survivors-ng/src/web/adapters/audio/game-audio.ts) |
| 曲目、連擊音高、暴擊變體、每批拾取上限 | [audio/battle](../../ro-survivors-ng/src/web/adapters/audio/battle/index.ts) |
| 本機設定、語系與素材清單 | [storage](../../ro-survivors-ng/src/web/adapters/storage/index.ts)、[locale](../../ro-survivors-ng/src/web/adapters/locale/index.ts)、[assets](../../ro-survivors-ng/src/web/adapters/assets/index.ts) |
| 無盡塔倍速與重播 | [storage/tower](../../ro-survivors-ng/src/web/adapters/storage/tower/index.ts) |

## 1. 路由、生命週期與跨頁狀態

| 範圍 | 正式戰鬥 | 訓練場 |
| --- | --- | --- |
| 入口與資料 | `battle` 延遲載入。頁面讀取 `characterId`、`stageId`、`returnHub`、`debug`、`replayId`、`resume`、`floor`、`incense`。未指定角色時取作用中角色。關卡預設為 `prontera`。續玩經 `RunProgress` 檢查資格及快照相容性。續玩保留局 ID，新局建立局 ID。 | `training-ground` 延遲載入。廣場波利 NPC 帶角色 ID 進入。明確指定的 ID 找不到時返回選角。省略 ID 時依序取作用中角色、第一個角色。設定以當次路由快照建立。 |
| 依賴注入 | `BattlePage` 注入路由、角色、難度、偏好、`RunProgress`、翻譯、儲存、`ChatLog`、`OverlayService`。角色、偏好、難度、進度、聊天與浮層服務跨頁存活。頁面持有 HUD、選卡、對話、暫停、回放及結算 Signals。 | `TrainingGroundPage` 在注入環境中讀取角色、倉庫、寵物、造型及偏好。讀取後建立訓練用角色與裝備複本。表單與最近一筆有效意圖停留在頁面層。 |
| Canvas 與單局 | `BattleArenaCanvasComponent` 持有 Canvas、怪物血條 Canvas 與單一元件範圍的 `GameAudio`。Canvas 宿主用 `new BattleArenaSession` 建立單局。每局持有模擬器、場景、輸入、排程與中止控制。偏好變更由宿主 effect 套用到當前單局。 | 頁面已有戰場占位。未建立 Canvas 宿主、戰場單局、輸入路由或戰場音效。 |
| 啟動與換局 | `ngAfterViewInit` 啟動並訂閱 query 變更。換局先卸載舊單局，再使用既有 Canvas 宿主建立新局。掛載完成後檢查目前單局與銷毀狀態。 | 載入設定後呈現角色摘要與工具。程式未訂閱 query 變更來重建同一頁面內的單局。 |
| 離場與回城 | 銷毀時解除 query 訂閱，嘗試保存檢查點，再卸載。卸載停止輸入、迴圈及單局聲音，移除場景及監聽，清除提示計時器和聊天緩衝。Canvas 宿主銷毀時釋放 WebGL 與自己的音效。正式頁依角色、關卡和回城參數決定回程。 | 回城連結保留角色 ID。離場後頁面暫態隨之釋放。目前沒有單局資源。 |
| 儲存邊界 | `RunProgress` 處理檢查點、續玩、結算及快照清除。無盡之塔另有回放、進度及獎勵資料。DPS、精簡掉落、塔速分別使用 `ro-survivors.dps-open`、`ro-survivors:battle-compact-drops`、`ro-survivors:tower-speed`。 | 設定讀取包含舊倉庫格式的純轉換。現行訓練頁沒有正式存檔寫入路徑。訓練功能接入單局後仍需驗證正式存檔隔離。 |

路由與生命週期見 `src/app/app.routes.ts:11`、`src/pages/plaza/model/npc-registry.ts:29`、`src/pages/battle/ui/battle.page.ts:295–495`、`src/widgets/battle-arena/ui/battle-arena-canvas.component.ts:32–72`、`src/widgets/battle-arena/ui/battle-arena-session.ts`、`src/pages/training-ground/ui/training-ground.page.ts:19–70`。

### 正式戰鬥的快捷鍵與焦點

- `InputRouter` 將 WASD 與方向鍵轉成移動，將 Q／E 轉成鏡頭旋轉，將 M 轉成靜音，將 Esc 轉成暫停，將 Enter／Space 轉成確認。單局依狀態接收確認與暫停。單局也處理滑鼠移動、觸控和控制器。浮層開啟時由對應輸入閘門限制操作。
- 正式頁使用 Enter 聚焦聊天，K 切換 DPS，B 開啟累積選卡，C 切換能力值。頁面檢查輸入焦點、修飾鍵、重複按鍵及互斥浮層。聊天取得焦點時清除移動意圖。Esc 的暫停請求在能力值開啟且戰鬥尚未暫停時，先關閉能力值面板。
- 訓練場目前只有表單與指令輸入。欄位驗證產生訓練意圖。移動、暫停和戰鬥快捷鍵須等單局接入。接入後需保留工具欄位對文字輸入的控制。

來源見 `src/shared/lib/input/keyboard.ts:18`、`src/shared/lib/input/input-router.ts:59`、`src/pages/battle/ui/battle.page.ts:400–418,499–527`、`src/widgets/battle-arena/ui/battle-arena-session.ts`。

## 2. 正式戰鬥的 UI 欄位與最小輸入

表中的「最小輸入」是遷移時可保留的資料形狀。各 UI 仍可使用現有畫面資料型別。遊戲規則輸出同一步的結果。Web 加入翻譯、素材、焦點、開關及格式。場景提供螢幕座標與渲染資產。

| UI 與現行入口 | 目前取用的資料 | 最小輸入 |
| --- | --- | --- |
| 基本 HUD、頭像、快捷列。 `battle.page.ts:636–653,753–834` | `phase`、`player.{hp,maxHp,exp,expNext,level,name,jobId,promotionId,dead,bankMode,bankedLevels,bankedChests,needsSkillDeity}`、`wave.{elapsedMs,mvpEnrageAtMs,lootUntilMs,stageId,kills}`、`loot.{zeny,chestsOpened}`、`player.stats.chestDiscount`、`combo.count`。正式快捷列另外讀 `difficulty.pace` 與三個自動選擇旗標。 | 角色摘要、生命及經驗現值與上限、局內時間及期限、擊殺、金額、連擊、開箱價格、累積選卡與神祇選卡的可用狀態。模式能力另提供速度及開關。頭像、天氣名稱、翻譯和圖示由呈現層補入。 |
| 技能、冷卻環與提示。 `battle.page.ts:414,795–890,1007` | `player.skills` 的 `id,isBasic,level,cooldownMs,maxCooldownMs,gearLevel,history,mods.dmg` 等顯示資料。另讀 `passives`、`weaponItemId`、`soulCharge`，向模擬器取 `getSkillTooltipStats(id)`。 | 技能 ID、主動或被動、等級、冷卻現值與上限。需要時取得等級來源、升級效果、每擊傷害、施放時間、冷卻與溢出明細。冷卻環的每幀輸入只有 `id,cooldownMs,maxCooldownMs`。普攻圖示由武器或職業資料解析。 |
| 局內道具與暫停戰利品。 `battle.page.ts:204–209,753–766`、`battle-view-builders.ts` | `player.{runItemSlots,runItems,level,needsSkillDeity,skills}` 與關卡模式。暫停面板另讀 `loot.{gear,cards,eggs,jewels,balls}`，用角色職業、素材和語系組成列表。 | 局內道具識別、槽位、品質、可用狀態與冷卻。暫停時另提供可顯示的戰利品摘要。保留正式關卡六槽與塔樓五槽等現有模式差異。 |
| 狀態與裝備效果徽章。 `battle.page.ts:777–781` | `player.buffs`、`player.statuses` 的識別碼、剩餘時間、總時間、層數與增益值。另讀 `soulCharge,soulChargeAgeMs,gearEffectIds,gearEffectState,gearEffectRules`。 | 效果識別、堆疊、強度及時間。裝備徽章使用已判定的作用狀態、計數與進度。Web 解析名稱、圖示和顯示格式。 |
| 首領血條。 `battle.page.ts:777`、`battle-view-builders.ts:330–351` | `wave.activeBossIds` 依順序對應 `monsters` 的 `id,name,tier,hp,maxHp`。只保留 mini 與 MVP。 | 有序首領列，每列只含實例 ID、名稱鍵、階級及生命值。此列可在一次投影中產生。 |
| 小地圖與角色世界血條。 `battle.page.ts:937–944,1019–1047` | 小地圖讀 `mapBounds.width,height`、`player.{x,y,facingX,facingY}`、特殊怪物的 `x,y,tier`、寶箱掉落物的 `kind,x,y`。世界血條另讀 `player.hp,maxHp,dead`，並使用 `scene.projectPlayerFeet` 及演出攝影機狀態。 | 小地圖需要地圖尺寸、角色座標與朝向、標記分類及座標。Web 負責區域名、格線和底圖。世界血條使用場景投影後的腳底座標與可見狀態。遊戲碰撞使用獨立格網資料。 |
| DPS 與能力值。 `battle.page.ts:719–736,1050–1158` | DPS 讀 `damageLog` 的 `skillId,totalDamage,sinceSec,maxHit` 及模擬秒數。能力值讀角色名稱、職業、等級、普攻 ID、`overflowRules`，另呼叫 `statBreakdown()`、`attackSpeedBreakdown()` 和技能提示查詢。 | DPS 使用同一模擬時間點的傷害列。能力值使用分項的基礎、裝備、局內、總計及單位，再附攻速與溢出明細。遊戲提供數值來源，Web 轉譯職業與欄名。 |
| 選卡、寶箱與局內抉擇。 `battle.page.ts:1212–1322,1412–1444`、`battle-state.ts:615–658` | `pendingPicker` 的來源、等級、費用、選項、重抽、放逐、專注的剩餘次數與識別清單。選項含 ID、類型、目標 ID、稀有度、文案鍵及可用動作。面板另讀角色技能、被動、武器、局內道具槽、待升級數與神祇選卡狀態。預覽使用 `previewPickerChoice`，部分限制取自成就進度。 | 選卡實例的來源與選項、各動作能否使用、剩餘次數、切換面板所需的局內資料。依選項 ID 查詢詳細預覽。選擇、重抽、放逐等以命令送回單局。素材、版面與翻譯保留於 Web。 |
| 對話、關卡目標、塔樓及回放。 `battle.page.ts:625–653`、模板 `:154–319` | 對話取自 `story.dialogue`，目標由 `story.objective(player)` 產生，箭頭使用角色與目標座標。塔樓讀 `endless` 的樓層、剩餘時間、配額、得分、首領樓狀態、公告、連擊與倍率。塔樓得分文字另讀 `floorsNext` 與 `score`。回放控制讀當前回放、進度、速度與播放狀態。 | 依模式提供對話及目標、塔樓 HUD 或回放控制資料。暫停、選卡與回放抑制規則根據單局能力和 Web 浮層判定。 |
| 聊天、公告、掉落與結算。 `battle.page.ts:693–713,1503–1598,1646–1693` | 讀取有序戰鬥事件。提示使用 `loot_message` 的鍵與參數、`chest_insufficient_zeny` 的現值與費用及 `horde_announce` 的時長。裝備揭示以 `drop_reveal.id` 對應 `loot.gear.uid`。結算讀 `summary`、角色前後資料、塔樓結算及詞綴／裝備效果規則。 | 提示接收事件與顯示參數。裝備揭示取得事件對應的單件裝備。總結取得結果、時間、等級、擊殺、獎勵、戰利品、攻擊與承傷明細。詞綴規則、快照和寫入資格留在正式結算與存檔轉接器。 |

`BattlePage` 模板由 `BattleArenaCanvasComponent`、`BattleHudComponent`、`DpsMeterComponent`、`BattleStatWindowComponent`、`BattleShortcutsComponent`、`ChatLogComponent`、`LevelUpPickerComponent`、`DropRevealComponent`、`PauseSummaryComponent`、`OptionsComponent`、`StoryDialogueComponent`、`StoryRewardComponent` 和 `DemoBarComponent` 組成。正式頁還組合角色、進度、設定、離場及聊天指令功能。資料縮減可先做在正式頁的單局轉接器與畫面轉換。

## 3. 訓練場已接入與缺項

| 功能 | 已接入 | 待接入 |
| --- | --- | --- |
| 入口與角色 | 廣場 NPC、路由、回城、角色名稱、職業、基礎等級與已裝備件數。使用 `structuredClone` 複製角色、已裝備項目的倉庫子集、寵物及外觀。 | 將角色複本、難度、種子與場地交給訓練單局。由當前單局回傳實際訓練等級及資料。 |
| 場地與操作 | 頁面設定已有 `prontera`、`prt_fild08`、`flat-walkable`、`next-step-same-slot`。頁面顯示待接入提示。 | 實際場景與可走資料、Canvas、鏡頭、角色移動、戰鬥、暫停及戰場音效。 |
| HUD、DPS、能力值 | 現行頁面顯示角色摘要與 `TrainingToolsView`。工具以 `pendingArena`、等級 1、空的假人與可用局內道具列初始化。 | 用共用單局投影供應 HUD、技能與狀態、DPS 及能力值。以遊戲回傳的動作完成結果刷新工具。 |
| 工具與假人 | 工具列出當前職系、天賦授予的技能、擴充內容開關及可用局內道具資料。表單驗證假人、更改技能、天賦、屬性、等級及局內道具的意圖。已有純 `planDummySlots`。 | `onIntent` 目前只顯示 `pendingIntent`。尚無命令執行、假人配置和重生、實戰數值生效與重設流程。既有訓練計畫管理尚未開發的訓練玩法。 |
| 指令 | 沿用 `parseCheatCommand` 檢查輸入。有效指令顯示等待狀態。無預設首領時，`/boss` 提示使用 `/spawn <id> 1 boss`。 | 轉接器將允許的指令送給訓練單局，並回傳執行結果。 |
| 存檔隔離 | 現行頁面只讀正式資料。測試涵蓋角色深複製、擴充選項、表單、指令、回城、路由重建後保留進度原字串，及無效角色 ID 返回選角。 | T43 在單局接入後比對進場前、操作後、離場後的正式角色、倉庫、寵物、成就及塔樓紀錄。回放資料與既有續玩快照也應保留。 |

現行證據見 `src/pages/training-ground/model/practice-config.ts:7–32`、`src/pages/training-ground/api/read-practice-config.ts:13–28`、`src/pages/training-ground/model/training-page-options.ts:13–39`、`src/pages/training-ground/ui/training-ground.page.ts:27–69`、`src/pages/training-ground/ui/training-ground.page.spec.ts:89–186`、`src/features/training-tools/model/training-tools.ts:23–61`。玩法範圍依 `docs/training-ground/PLAN.md`。本輪以原始碼確認測試涵蓋範圍。

## 4. 可共用的轉換及契約缺口

| 轉換 | 現行依賴 | 遷移接點 |
| --- | --- | --- |
| HUD 與冷卻 | `buildHudView`、`buildRunItemHudView`、`buildHudBosses`、`buildPlayerStatusHud`、`buildGearEffectBadges`。頁面方法另外取得本機偏好、素材、翻譯與場景。 | 依 `PLAN.md` 的方向將共用畫面轉換移到 `web/ui`。兩頁提供相同的唯讀戰鬥摘要。素材、語系、偏好和模式能力以明確輸入提供。保留既有資料格式的降級行為，例如排除槽位衝突及舊 `runItems` 回退。 |
| DPS | `BattlePage.buildDpsView` 將明細改成 `buildDpsViewFromEntries` 的輸入。結算另用 `buildSummaryDps`，保留結算的時間下限、傷害比例與排序來源。 | 正式與訓練共用即時 DPS 轉換。遊戲提供同一格式的傷害紀錄。結算使用同一數值來源，沿用現有結算公式和命名行為。 |
| 能力值與提示 | 數值從 `statBreakdown()`、`attackSpeedBreakdown()`、`getSkillTooltipStats()`、`previewPickerChoice()` 取得。頁面負責來源列、單位、語系、技能目錄及圖示。 | 保留遊戲內的純數值計算。正式與訓練共用能力值畫面轉換及適用的技能提示。測試以相同裝備、天賦、增益、模式及時間點比對來源列、捨入和溢出。 |
| 小地圖、Canvas 與輸入 | 小地圖使用 `minimapGridCoord`、`minimapFindArea`、`minimapAreaCoord`。Canvas 宿主、場景、輸入與音效目前由正式頁組合。 | 共用 Canvas、裝置轉接器和最小地圖標記。地圖尺寸、可走格網及出生點交給遊戲。鏡頭、底圖、投影及指標位置轉換交給渲染或 Web。 |
| 選卡、掉落與總結 | `pickerView`、`buildDropRevealItemView`、`buildSummaryLootItems`、`buildIncomingDamageView` 對應不同 UI。正式頁控制浮層互斥、劇情、回放及結果寫入。 | 共用可復用的畫面組件與純轉換。正式局保有劇情、掉落、續玩及結算能力。訓練保有工具列與記憶體操作。由局別供應能力，並保留各自的頁面流程。 |

現有 `arena.types.ts:49–109` 已定義 `ArenaConfig`、`ArenaFrame`、`ArenaUpdate`、`ArenaInput` 與模式操作。正式宿主的 `BattleArenaMountOptions.config` 仍是 `BattleInitConfig`，正式頁仍讀 `BattleState`。訓練頁自有的 `PracticeConfig` 只是角色複本與場地預設。單局契約的同名 `PracticeConfig` 另需 `mode`、`surface`、`player`、`difficulty`、`expandedContent`、`seed`。T37 與 T43 要補上兩者之間的轉換。

`ArenaFrameSource` 以頂層欄位抽取狀態。現行 UI 所需的首領列、小地圖標記、裝備效果狀態、靈魂蓄積及溢出明細需要補齊投影或查詢。型別的遞迴唯讀也應配合同步語意。現行 `battle-state-view.ts` 雖複製多個集合，仍直接回傳 `mapBounds`、`gearEffectState`、`pendingPicker`、`summary` 等參照。保留同一步的資料與事件後，檢查下一步是否能改變已發布的資料。

### 建議交給 T21、T37、T40 與 T43 的最小輸入

1. 入場時提供局別、角色或角色複本、種子、難度、地圖尺寸、出生點和可走格網。只有正式續玩取得快照。現行 `ArenaSurface.walkable` 需要在遷移時轉成普通資料。
2. 單局固定步完成後，交付同一步的階段、模擬時間、角色與 HUD 摘要，以及有序的事件批次。冷卻環讀同一份摘要中的三個欄位。每幀插值使用渲染資料。
3. 開啟 DPS、能力值或技能提示時，按需取得同一步的明細。選卡及摘要以對應資料可用為條件。頁面只依模式能力送命令。跨局偏好、回城、浮層、翻譯、素材與持久化由 Web 管理。
4. 每局由單一轉接器消耗事件，再分送 HUD、聊天、音效與渲染。多步同幀保持順序。零步影格避免重送。單局先完成會影響玩法的事件。正式存檔與訓練命令各自走原有授權範圍。
5. 離場先停止輸入和排程。正式局依條件保存，訓練局丟棄複本。取消訂閱和非同步工作，再釋放單局與 Canvas 資源。

以上是 T03 的契約盤點。公開型別及遊戲事件形狀由 T21 定案。兩頁共用轉接的行為由 T37、T40 與 T43 驗證。

## 5. 提供 T04 的現行觀測點

| 觀測點 | 現行行為 |
| --- | --- |
| 單局步進 | `BattleArenaSession` 在 Angular 外建立一個 `GameLoop`。基礎固定步為 60 Hz。倍速可能令同一回呼執行多個模擬步。回放走獨立分支。一般路徑的 `onState` 在該批步進後通知。劇情、互斥浮層與結算具有各自閘門。 |
| HUD 與冷卻環 | `onPaint` 每次繪製傳冷卻樣本。一般 HUD 使用 `performance.now()` 節流至 100 ms。結算、暫停、開啟 DPS 等有立即刷新路徑。頭像素材完成後也會直接重建 HUD。 |
| 能力值與 DPS | 能力值開啟時立即組裝，其後只在已開啟的 HUD 更新流程檢查 500 ms。DPS 開啟時一般為 500 ms。整秒變化或強制刷新也可在 HUD 更新時觸發 DPS。兩個視窗關閉時跳過各自的 Web 組裝。 |
| 傷害紀錄成本 | `BattleStateView.getState` 每次都呼叫 `buildDamageLogSnapshot`，包含映射、複製、排序與捨入。因此要分開計數 Web 的 DPS 轉換與遊戲的傷害紀錄投影。T40 可用按需讀取達成關閉面板時停止重算。 |
| 事件與劇情 | `render` 先 `drainEvents()`，非回放時將戰鬥事件交給聊天回呼，再合併演出事件。現行 `monster_die` 在此呼叫 `story?.defeated(event.defId, event)`。之後分送呈現事件、繪製與 HUD。T30 前應記錄城堡及沉船在擊殺、對話轉換及快照時的模擬步。 |
| 快照、訂閱及換局 | 每跨過 10,000 ms 的波次模擬時間檢查保存資格。另有頁面隱藏、離場與操作路徑。量測時分開記錄固定步、`onState`、`onPaint`、HUD、能力值、DPS、事件批次、路由訂閱與單局掛載／卸載。 |
| 同頁快速換局 | `teardownBattle` 會清理多個每局 UI 值。此處沒有重置 `statsOpen`、`statView` 與 `lastStatViewAt`。頭像載入完成後以頁面銷毀旗標防護。T40 可用快速換局樣本檢查能力值面板與頭像是否對應當前單局。 |
| 訓練場基準 | 現行只有頁面外殼、表單與指令驗證。訓練場的單局、HUD、DPS、能力值、輸入與 Canvas 計數待接入後才能量測。 |

來源見 `src/widgets/battle-arena/ui/battle-arena-session.ts:330,412–509,664–730`、`src/widgets/battle-arena/model/simulation/battle-state-view.ts:149,267–297`、`src/pages/battle/ui/battle.page.ts:414,444–480,648,719–736,950–1002,1066–1078,1152,1324–1328`。本輪盤點沒有執行測試、建置、瀏覽器或效能量測。T04 可用以上觀測點建立實測基準。
