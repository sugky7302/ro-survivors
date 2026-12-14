# T02 畫面與渲染基準

以下為 `ea693a5b` 的重現步驟。歷史畫面僅供定位，尚未以本版重拍。程式路徑以 `ro-survivors-ng/` 為根目錄。

## T46 戰鬥高密度繪製

[量測與驗證](T46.md)含固定鏡頭像素比對、普通怪物預警圈、四組密度與 HUD 開關。普通不透明光球使用 [ProjectileBatch](../../ro-survivors-ng/src/renderer/scene/projectile-batch.ts)。擴容共用幾何與材質，只替換實例緩衝區。離場由 BattleScene 釋放批次。單枚、半透明與法杖網格由 BattleSceneEffects 釋放。技能專用圖層維持原有責任。

## T42 據點與角色預覽

| 資源 | 持有者與回收方式 |
| --- | --- |
| 地形、燈光、NPC、鏡頭 | [PlazaViewport](../../ro-survivors-ng/src/renderer/scene/plaza/plaza-viewport.ts) 接受場景尺寸與素材來源。原始錨點與鏡頭偏移分開保存。離場先卸下精靈、地形與燈光，再關閉世界。重複釋放不會重複刪除資源。 |
| 角色與寵物 | [PlazaActors](../../ro-survivors-ng/src/renderer/scene/plaza/plaza-actors.ts) 按部位重用圖層。換裝釋放舊圖層。更換或卸下寵物時才重設巡邏並回收該寵物的貼圖。圖像仍由素材快取持有。 |
| 非同步素材 | [PlazaLookRequests](../../ro-survivors-ng/src/web/adapters/plaza/plaza-look-requests.ts) 合併相同請求。僅最新請求可套用。必要素材載入失敗可重試。離場後不再套用 NPC 或外觀。 |
| WebGL context | [PlazaScene](../../ro-survivors-ng/src/web/adapters/plaza/index.ts) 對即將移除的據點畫布要求釋放 context。同畫布重用時，`PlazaViewport.dispose()` 預設保留 context。 |
| 2D 預覽 | [預覽入口](../../ro-survivors-ng/src/renderer/preview/index.ts) 借用畫布及解碼圖像。Web 持有動畫排程與畫布，離開時停止排程。測試在 [plaza-smoke.mjs](../../ro-survivors-ng/qa/plaza-smoke.mjs) 固定減少動態效果，並檢查返回選角後的畫布。 |

## T34 圖層與資源

[搬移清單](T34.md)列出實際檔案。下方 T02 章節保留盤點當時的路徑和行號。

| 建立者 | 持有範圍 | 卸載行為 |
| --- | --- | --- |
| [關卡演出](../../ro-survivors-ng/src/renderer/stages/registry.ts) | 註冊表只保存工廠與素材設定。每場各自建立城堡演員、沉船傳送陣及金字塔火把。 | 沉船等第一個傳送陣影格才載入貼圖。卸載後才送達的私有貼圖立即釋放。城堡不再接收過期紙娃娃與 STR。 |
| [浮字池](../../ro-survivors-ng/src/renderer/damage-numbers/damage-number-sprite-pool.ts) | 每場保留最多 120 個閒置精靈。材質由精靈池管理，貼圖由 [DamageNumberTextures](../../ro-survivors-ng/src/renderer/damage-numbers/damage-number-textures.ts) 管理。 | 歸還時先脫離場景並清除貼圖參照。超額歸還只釋放材質。場景卸載時連同借出的精靈一起回收。 |
| [拾取物](../../ro-survivors-ng/src/renderer/effects/pickups/battle-pickup-visuals.ts)與[技能](../../ro-survivors-ng/src/renderer/effects/skills/mage-skill-visuals.ts) | 貼圖、網格、光柱與動畫屬於場景。素材載入器可共用解碼結果。 | 延遲回呼須確認場景仍有效。拾取圖示另核對精靈身分，避免套用到重複使用編號的新物件。 |

## T31 資源生命週期

正式戰鬥的入口是 [BattleViewport](../../ro-survivors-ng/src/renderer/scene/battle-viewport.ts)。下表列出 2026-12-13 的資源分工。舊路徑對照見 [T31](T31.md)。

| 建立者與資源 | 借用者 | 快取範圍 | 釋放時機與責任 |
| --- | --- | --- | --- |
| Web 宿主的畫布 | `BattleViewport` 與 `WorldRenderer` | 同一畫布可換場 | 宿主先停止排程。換場保留 context，畫布退役才要求 `releaseContext`。 |
| `WorldRenderer` 的場景、透視相機、WebGL 後端、監聽與重載計時器 | `BattleCamera`、場景圖層、HUD 投影 | 單次掛載 | 圖層與地形離場後，由 `WorldRenderer.dispose` 拆除監聽、取消重載並釋放後端。`BattleViewport` 移除自己建立的兩盞燈。 |
| [TerrainResources](../../ro-survivors-ng/src/renderer/resources/terrain-resources.ts) 登記的網格、幾何、材質、地圖貼圖 | 地面、牆、模型、原始水面、主題水面 | 單張地圖。同一解碼影像只建立一張貼圖 | 地圖載入失敗或離場時依實例去重，包含 uniform 貼圖與未顯示的影格。未掛載的水面幾何由載入流程回收。其他圖層自己清理。 |
| `TerrainRenderer` 的地圖資料、行走遮罩、小地圖、主題 UV 與水面清單 | 尋路、點地、HUD、樓層主題 | 同地圖跨樓層重用 | 離場時清空清單並解除引用。舊下載可完成，但不能在離場後掛載。新主題優先於逾期的請求。 |
| `SpriteBillboard` 的私有幾何、材質與自建圖集 | 角色與怪物圖層 | 單隻精靈 | 換圖集時只釋放自建貼圖。銷毀時移除網格並釋放私有資源。外部圖集與共用影格幾何由提供者在最後一隻精靈離開後回收。 |
| `BattleSpriteBatches` 的批次網格、動態幾何、材質 | 怪物與浮字圖層 | 單次掛載，逐幀重用 | 先由來源圖層撤銷登記並回收來源精靈。批次只釋放自有繪製資源並清空索引，不釋放借來的貼圖。 |
| `BattleInterpolation` 的雙緩衝與 ID 索引、`BattleHitFeedback` 的受擊期限 | 同步繪製與死亡停幀 | 單局。取樣結果可用到下一次取樣結束 | 由場次持有插值器，結束後隨場次回收。`BattleScene.dispose` 清除受擊期限和上一幀名單。 |

## T02 基準接點與遷移邊界

| 責任 | 現行接點與必須保留的條件 |
| --- | --- |
| 固定步進與真實時間 | `src/engine/runtime/fixed-timestep.ts:13` 的 `accumulateFixedSteps` 是純函式。`game-loop.ts:29`、`:91` 使用瀏覽器時間戳，預設 60 Hz、單幀間隔上限 250 ms、最多 10 步。達到步數上限時清空累積值。先跑各固定步，再依 FPS 上限送出渲染，附上 `alpha` 與 `renderDeltaMs`。隱藏頁籤會取消待跑 rAF 並清除時間基準，恢復時不補跑背景時間。`BattleArenaSession.mount`:328 在 Angular 外啟動。純累積可交 T20，rAF、頁籤及 FPS 排程留 Web。 |
| 戰鬥步、倍速與事件 | `arena/ui/battle-arena-session.ts:410` 先分流重播、對話、演出和掉落遮罩，再依一般局 `pace`、塔速或作弊倍率決定固定步數。`stepReplay`:514 依錄製頻率，未填 `tickRate` 時沿用 30 Hz。`render`:664 只取出一次模擬事件，先交頁面，再串接演出事件，按原序處理擊殺和音效，最後交給場景。`story.defeated`:689 仍由此處觸發，受渲染排程牽動。T04 應記錄擊殺、劇情狀態切換、換句、存檔所在步，以及一幀多步時的相對順序。T30 再移出繪製路徑。 |
| 碰撞、地形與點地 | `src/shared/lib/world-renderer/terrain.ts:248` 以有效的半格 `altitude.bin` 插值角色高度，否則採地面 `heights.bin`。`:263`、`:276` 提供 `walk.bin` 遮罩、格距與原點偏移。`arena/ui/battle-arena-session.ts:282` 從場景取得相同的 `WalkGrid`，以 `scene.isWalkable` 傳給故事及 `arena/model/arena-expedition-config.ts:40` 的戰鬥設定。`arena/model/battle-click-move.ts:29` 處理邊界、可走格和 `pathTo`。跨區目標可透過 `findClickWarp`:46 選入口，真正傳送後在 `applyStoryCommand`:602 從落點重找路。移動最後由 `simulation/battle-player-motion.ts:95`、`nearest-walkable.ts:27` 做地面掃掠，生成與追怪在 `spawning/wave-spawner.ts` 亦使用可走檢查。T20 保留 `src/engine/navigation/walk-grid/walk-grid.ts:258` 的八向 BFS、不穿角與平滑。T21 應交付普通資料的遮罩與座標，維持遊戲對原點和半格的解讀。 |
| 素材與首次顯示 | `game-assets`、`game-splash` 指向外層既有素材。`angular.json` 開發建置跟隨 `game-assets` 內符號連結。`src/shared/lib/assets/manifest-loader.ts:75` 讀素材索引及可選的個人造型索引。`BattleArenaSession.mount`:219 解析關卡 ID、劇情入口與素材地圖 ID，依索引讀取地圖描述及小地圖 URL。`BattleScene`:196 以 `TerrainRenderer` 建立地面、牆、光影、水面與模型。宿主等待地形、紙娃娃、怪物與翻譯等資料，再繪製首幀及標為可見。`qa/serve.py` 可為既有建置供應同源 `/assets/`、`/splash/` 和路由回退。 |
| 渲染、動畫與浮字 | `arena/lib/scene/battle-interpolation.ts:149` 依實體 ID 插值，生成、移除、瞬移與劇情剪接保留原本切換行為。`BattleScene.render`:280 先更新地形、鏡頭、動畫、怪物和攻擊特效，再合成浮字、血條、提示及透明精靈。受擊停幀由 `lib/hit-feedback/battle-hit-feedback.ts:49` 計時，`battle-monster-visuals.ts:341` 取樣精靈姿勢。這段不推進模擬。鏡頭跟隨與震動在 `lib/scene/battle-camera.ts`。`lib/battle-sprite-batches.ts:298` 負責透明排序。`src/pages/battle/lib/damage-numbers/page-damage-number-options.ts:6` 供應浮字工廠。大部分浮字呈現在同層的 `battle-damage-numbers.ts`，字形、貼圖及精靈池有戰場共用實作。倒轉清浮字，`prefers-reduced-motion` 與選卡停住時使用各自的視覺路徑。原有閒置精靈上限為 120。T31、T34 應交同一份畫面樣本和資源所有權，供 Web 用既有入口對照。 |
| 關卡演出 | `arena/stages/registry.ts` 與 `stage-module.ts` 目前共用規則與視覺註冊。`BattleScene.mountStageView`:269 掛載演出，`:735` 先讓專屬 view 接事件，`:377` 提供 `StoryFrame` 與相機。`prt_castle/index.ts` 將存檔關卡 `prt_castle` 指向素材 `prt_throne`，同時登記控制器、首領掛鉤、視覺及續玩還原。`castle-elite-fight.ts` 產生精銳戰影格，`castle-elite-fight-view.ts:85` 繪製演員、箭矢及 STR。`sunken/index.ts` 分享 `sunken` 模組給 `sunken_story`，只有後者建立劇情控制器並使用素材 `sunken`。一般 `sunken` 由關卡資料讀取 `sunken_deck`。`sunken/story-view.ts:32` 延遲載入傳送陣與引導演員。判定樓梯、鎖陣與首領階段留在 `story-controller.ts`。T30 管遊戲判定，T34 管演出資源。 |
| 離場、錯誤與快取 | `src/pages/battle/ui/battle.page.ts:436` 先解除路由訂閱並檢查存檔，再清公告計時器、通知和畫布。`BattleArenaCanvasComponent`:63 拆除場次，元件銷毀另關掉音效。`BattleArenaSession.dispose`:204 使生命週期失效，清滑鼠和輸入、停止 loop、場景及 BGM。`BattleScene.dispose`:461 釋放關卡 view、精靈、特效、浮字、地形及 renderer。離開頁面可強制釋放 WebGL context，同畫布換塔層保留 context。`WorldRenderer.dispose`:98 移除 WebGL 與可見性監聽並取消重載計時器。角色、怪物、傳送陣與塔主題有各自的延遲回呼防護。現行 `TerrainRenderer.load`:355 在碰撞下載後直接建幾何，這一段未見第二次 `disposed` 檢查。`:302` 明確釋放幾何及去重後的材質，未見逐一釋放地形圖集、水面及模型貼圖。兩點是程式閱讀結果，尚無殘留或洩漏實測。列入 T31 的延遲下載離場、同畫布重掛及貼圖所有權驗證。 |

## 可重現的畫面基準流程

以下是後續擷取流程。先選同提交且已存在的本機建置。若使用 QA 腳本讀取 `window.ng`，須使用有 Angular 除錯介面的建置。以 `python3 qa/serve.py <建置目錄> 4173` 提供本機素材及路由，使用隔離瀏覽器設定檔及測試角色。`qa/cdp.mjs` 有關閉瀏覽器及記錄對外請求的工具。先固定視窗、DPR、瀏覽器版本、語系、畫質、FPS、音效、震動、鏡頭及減少動態效果狀態。若比較相同模擬步，保存種子、逐步輸入及選卡序列。一般新局種子由時間和亂數產生，現有瀏覽器截圖流程只固定狀態或斷點，不能當固定種子像素基準。

### 一般局 `prontera`，素材 `prt_fild08`

1. 從角色選擇進廣場，向遠征隊長選普隆德拉原野。若沿用 `qa/play-through.mjs`，依其步驟開簡易模式、關累積升級並確認難度。等待戰場可見、角色立繪與小地圖就緒，再拍 HUD、地形和角色。可改用 `qa/compare-battle.mjs --dist <建置目錄> --out <暫存目錄> --profiles desktop-zh,mobile-zh --screens 26-battle-hud`，取 `1280×800` 及 `390×844` 的原作與 Angular 對照。該腳本用測試存檔及等待條件，`QA_HUD_PIXEL_SHOT` 會隱藏畫布，只能比 HUD 樣式。
2. 在第一個命中、投射物或拾取事件後取同一模擬步畫面，記錄事件與玩家位置。再取同一鏡頭的暫停畫面，確認浮字含暴擊、累計與遮蔽情況。若腳本只等待固定毫秒，保留為操作基準。T04 固定種子樣本可從 `battle-arena-baseline.json` 的 `prontera` 起步，種子 `40701`、2,400 步、60 Hz，依 `movementAt` 循環靜止、向右、靜止、向左，每段 180 步。該樣本提供事件與快照 SHA，沒有瀏覽器像素。既有第 430 批普隆德拉截圖是 `1440×900` 對照，可核對地形及小地圖標題。

### 城堡劇情 `prt_castle`，素材 `prt_throne`

1. 在隔離角色使用 `qa/play-through.mjs` 的擴充驗收段。依 `qa/play-through-expansion.mjs:38` 準備 Base 99、Job 50、有防禦裝備並已擊敗前置首領的未轉職角色。從遠征選單進城堡劇情。等待婚禮對話，記錄對話位置及 Esc 後仍有繼續入口。完成對話並等戰鬥時間滿 90 秒。用說話者及演出狀態定位精銳戰，不以瀏覽器等待時間代替波次時間。
2. 沿用腳本的命名斷點。`21-castle-elite-melee` 取震幅 4、護衛與 Paladin 入鏡的近戰。`22-castle-elite-signum` 取鏡頭切換、震幅 8 及 `str_cross` 可見的合擊。`23-castle-high-orc-battle` 取過場關閉後，實戰 High Orc 與 MVP 血條出現。另保存箭矢落點及 `castle_arrow`、STR、震動事件的相對步序。用守城、過場與實戰三種存檔時機核對重返結果。過場快照依既有規則重播對話段，避免要求逐幀還原過場。
3. 可用證據為城堡控制器的 90 秒測試、`castle-elite-fight.spec.ts` 的 10 ms 箭擊與合擊時序，以及種子 `40704` 的 1,200 步 SHA。該 SHA 使用合成地圖、可走替身及劇情起始段，無法覆蓋完整守城或精銳戰。此次找到第 430 批的王座室內靜態畫面，沒有找到上述三張精銳戰斷點 PNG。三張精銳戰基準列為待擷取。

### 沉船劇情 `sunken_story`，素材 `sunken`

1. 用已解鎖沉船的隔離測試角色，從遠征選單進劇情。若用 QA 直達，使用 `/battle?stageId=sunken_story&characterId=<測試角色>`。先拍島上開場對話、繁中說話者及萊恩引導演員。逐句確認後進 1F，在相同位置與鏡頭取木紋牆面、相鄰水面、藍色傳送陣及「失事輪 1F」小地圖。第 430 批牆面基準的小地圖座標是 `(68,69)`，是除錯定位樣本。
2. 經 1F 開放傳送點走向樓梯。見到樓梯劇情後往東側船艙救援，擊敗 Ghostring，確認救援對話並處理選卡。回樓梯並抵達 2F，取同一張中可確認的玩家位置、樓層標題、傳送陣與鎖陣目標。另記錄三個鎖陣、Drake 入場及勝利對話的步序。第 429 批 `ro-wave429-t3q-capture.mjs` 有可重用的除錯斷點。它以 `moveStoryPlayer` 放到固定位置、用正式 `moveTo` 穿過傳送點，再用 `killMonster` 觸發幽靈波利死亡。之後於 2F 格座標約 `[302,171.79]` 擷取。此證據涵蓋碰撞、導航與換樓，不代表全程自然遊玩。
3. 第 429 批另有種子 `429` 的事件與快照 SHA，該筆沉船指紋另立於七組標準樣本。`story-controller.spec.ts` 提供救援、三鎖陣、雙首領及離場對話的程式案例。第 429、430 批上述 PNG 均可讀取，尺寸為 `1440×900`。它們來自當時的隔離建置，並非本提交重跑結果。素材 `sunken_deck` 的一般沉船局不能替代這組劇情畫面。
