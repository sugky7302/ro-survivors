# 驗收條件盤點（2026-12-06，HEAD 8f08a9e）

> 方法：`git ls-files src/` + `git grep`（HEAD）逐一對照 `docs/_inventory/FEATURES.md` 50 個 slug 的 PLAN 第 8 節。以下「已滿足」指該 slug 的驗收條件多數可對應到已 commit 的檔案／測試；「部分」指有實作但缺接線或部分條件未達；「未實作」指無 commit 程式。詳細條目只列「未滿足」者。

## 總表

| slug | 層級 | 已滿足/總 | 狀態 |
|---|---|---|---|
| A1 engine | shared | 3/4 | 部分 |
| A2 assets | shared | 5/6 | 部分 |
| A3 input | shared | 3/4 | 部分 |
| A4 audio | shared | 2/4 | 部分 |
| A5 i18n | shared | 5/5 | 已滿足 |
| A6 storage | shared | 4/5 | 部分 |
| A7 ui-kit | shared | 4/4 | 已滿足 |
| A8 pwa | app | 0/5 | 未實作 |
| B1 title-screen | pages | 2/4 | 部分 |
| B2 character-select | pages | 2/5 | 部分 |
| B3 character-create | features | 3/4 | 部分 |
| B4 save-transfer | features | 3/6 | 部分 |
| B5 settings | widgets | 2/5 | 部分 |
| B6 news-legal-credits | widgets | 2/4 | 部分 |
| B7 plaza | pages | 5/5 | 已補離開清理（wave24） |
| C1 jobs | entities | 4/4 | 已滿足 |
| C2 skills | entities | 3/3 | 已補實戰升級驗證（wave24） |
| C3 character-panel | widgets | 1/5 | 部分 |
| C4 equipment | entities | 3/6 | 部分 |
| C5 inventory | entities | 3/5 | 部分 |
| C6 cards | entities | 3/5 | 部分 |
| C7 stats | entities | 4/6 | 部分 |
| C8 talents | entities | 4/6 | 部分 |
| C9 talent-calculator | pages | 2/5 | 部分 |
| C10 loadout-presets | features | 1/5 | 部分 |
| D1 npc-shop | widgets | 2/4 | 部分 |
| D2 blacksmith | widgets | 2/5 | 部分 |
| D3 jeweler | widgets | 1/5 | 部分 |
| D4 pets | entities | 3/5 | 部分 |
| D5 cosmetics | entities | 4/4 | 已補（wave22） |
| D6 achievements | entities | 2/5 | 部分 |
| D7 festival | widgets | 5/5 | 已補（wave22） |
| D8 wiki | widgets | 5/5 | 已補（wave20） |
| E1 stage-select | widgets | 2/5 | 部分 |
| E2 difficulty | features | 2/5 | 部分 |
| E3 story | features | 0/4 | 未實作 |
| E4 maps | entities | 4/4 | 已補（wave26） |
| E5 battle | pages | 2/4 | 部分 |
| E6 monsters | entities | 4/4 | 已補純規則與測試（wave20，待接進 battle-simulator.ts） |
| E7 waves | pages | 1/4 | 已驗證戰鬥模擬器，塔與期限接線仍缺（wave24） |
| E8 boss | pages | 2/4 | 已驗證頭目狀態，HUD 顯示仍缺（wave24） |
| E9 level-up-picker | widgets | 2/4 | 部分 |
| E10 loot | pages | 3/4 | 已驗證掉落與拾取，揭曉動畫仍缺（wave24） |
| E11 run-items | entities | 1/3 | 部分 |
| E12 combo | pages | 1/3 | 已驗證連擊，最佳分數與詛咒接線仍缺（wave24） |
| E13 battle-hud | widgets | 2/4 | 部分 |
| E14 dps-meter | widgets | 1/5 | 部分 |
| E15 pause-summary | widgets | 1/5 | 部分 |
| E16 run-snapshot | entities | 1/4 | 部分 |
| E17 endless-tower | entities | 5/5 | 已補（wave26） |

## 各 slug 未滿足條目

### A1 engine
- 「Angular change detection 不介入每幀渲染」已補（commit 前）— 測試 `遊戲迴圈不觸發 Angular change detection，僅以 requestFrame 驅動`。
- 「強制觸發 WebGL context 遺失…自動復原」已補（commit 前）— 測試 `強制觸發 WebGL context 遺失後，restored 事件自動復原且冷卻內不重複重建`。

### A2 assets
- 「播放未載入的 STR 特效時按需載入…不重複請求」已補（commit 前）— 測試 `播放未載入的 STR 特效時按需載入貼圖，重複觸發不產生重複網路請求`。

### A3 input
- 「手把…十字鍵在選單導航」已補（commit 前）— 測試 `十字鍵對應四個方向，A 為確認、B 為返回`、`方格導航依 row-major 移動且越界時停留在原格`（`grid-navigation.ts` 已接進 `InputRouter.menuNav`）。

### A4 audio
- 「進入戰鬥播放對應地圖 BGM、Boss 切換 boss.mp3」：`game-audio` 有 BGM API，但無戰鬥接線（待 pages/battle 接線）。
- 「分頁切背景 BGM 靜音」已補（commit 前）— 測試 `分頁切到背景時 BGM 靜音，回前景恢復（setHidden）`。

### A6 storage
- 「寫入中途失敗…回滾」已補（commit 前）— 測試 `寫入中途失敗時重建舊值並清理新增資料`、`回滾部分失敗時保留原始錯誤，並繼續還原其他項目`（`entities/save-game/progress.spec.ts`，已存在於 HEAD）。

### A8 pwa（未實作）
- 已補 — `c6657c4`：manifest、安裝圖示、`public/sw.js`、`src/app/pwa/bootstrap-pwa.ts` 與更新提示。實機安裝與兩版部署接管仍待驗證。

### B1 title-screen
- 已補（wave19）「B1 離開標題或選角時停止動畫並釋放兩張 Canvas 的繪圖空間」。
- 已補（wave19）「B1 載入失敗顯示錯誤與重試，就緒後只要求進入選角一次」。

### B2 character-select
- 已補（wave19）「B2/B4 由選角匯入與再匯出 v1，刷新欄位與摘要，重開後保留頭像與偏好」。

### B3 character-create
- 已補（wave19）「B3 建立角色的預覽可繪製八方向與六種動作，取消不建立角色」。

### B4 save-transfer
- 已補（wave19）「B4 檔案選擇拒絕檔案大於 16 MiB，且不寫入或備份」「B4 檔案選擇拒絕重複角色 ID，且不寫入或備份」「B4 檔案選擇拒絕重複角色欄位，且不寫入或備份」。
- 已補（wave19）「B4 匯入前先備份，替換失敗時回滾全部舊值並顯示錯誤」。選角匯入與再匯出的流程測試見 B2。

### B5 settings
- 已補（wave19）「B5 依序開啟選角、廣場與戰鬥共用的設定視窗，讀取同一狀態且只重設目前分頁」。

### B6 news-legal-credits
- 已補（wave19）「B6 法律聲明與製作名單隨語系顯示文件，未提供的語系使用英文」。
- 已補（wave19）「B6 三語發布說明反映單機儲存與第三方素材，日文和葡文回退英文」「B6 新聞視窗開啟後清除紅點，切換語系更新發布文件並保留已讀」。

### B7 plaza
- 已補（wave24）「B7 離開廣場後停止場景與輸入，關閉對話框並取消已啟動和待啟動的預載」「B7 離開時中止行走網格請求，丟棄遲到的結果」。原作 `Ws` 關閉場景與視窗後呼叫 `w3`，後者發出 `warm-stop`。

### C2 skills
- 已補（wave24）「C2 選擇 +damage 後，同條件下 Bash 命中傷害提高」「C2 選擇 +area 後，Magnum Break 命中原範圍以外的敵人」「C2 選擇 -cd 後，兩次實際 Bash 施放的間隔縮短」「C2 選擇 +pierce 後，Acid Terror 的單發投射物穿透並傷及第二隻敵人」。原作 `xu` 與 `DU` 定義升級數值，技能原型套用修飾。

### C3 character-panel
- 已補（wave17）「C3 預設裝備並切換 7 個分頁，點數只在對應分頁顯示」。
- 已補（wave17）「C3 裝備與背包標記本職未讀裝備，查看單件才清除其標記」。
- 已補單機 API 靜態檢查（wave24）「C3 整個 src 無線上 API 請求」。`check:architecture` 掃描 `src/`，檢查線上 API 和 fetch 目的地。動態素材與 PWA 應用程式殼使用指定載入點。這項檢查涵蓋 API 條件。各分頁所有操作的 zoneless 寫回與畫面更新仍需端對端驗證。

### C4 equipment
- 已補（wave17）「C4 Gearscore 雙手武器以 1.6 倍補償本體和卡片，再加寶石分數」。
- 已補（wave17）「C4 確認後拔除身上全部卡片並退回帳號卡冊，產出合法存檔結構」。

### C5 inventory
- 已補（wave17）「C5 九個分類顯示正確數量，素材顯示礦石和轉蛋球並隱藏排序」。
- 已補（wave17）「C5 四種排序正常運作，並保留階級、本職與僅新裝備篩選」。

### C6 cards
- 已補（wave17）「C6 換裝只移至空孔，插卡、替換與拔卡往返後逐種卡片數量守恆」。
- 已補（wave17）`C6 卡片冊載入原作 110 張立繪路徑，詳細資料使用 assets/cards/<id>.png`。

### C7 stats
- 48 點、公式與按鈕停用見 `character-growth`。
- 已補（wave17）「C7 加減點立即更新雷達圖，衍生數值標示 ▲ 與 ▼」。
- 已補（wave17）「C7 衍生屬性的減傷最高 60%、Flee 最高 50%、MaxHP 最低 30」。

### C8 talents
- 已補（wave17）「C8 已二轉角色確認選擇一條專精分支，立即鎖定其餘兩條」。
- 已補（wave17）「C8 一轉天賦免費重置，二轉專精未滿 200 拒絕且滿 200 扣款解除鎖定」。

### C9 talent-calculator
- 已補（wave17）「C9 /talents#sage 與 /talents?job=sage 都開啟賢者三分支」。
- 已補（wave17）「C9 載入天賦模擬器頁面時不載入 Three.js 或 3D 世界渲染器」。另檢查正式建置的靜態 chunk 依賴。

### C10 loadout-presets
- 已補（wave17）「C10 角色面板連接三格本機方案，可儲存、確認覆寫、改名、載入與清空」。
- 已補（wave17）「C10 載入方案還原素質、天賦、穿戴裝備、插卡、外觀、染料與寵物」。
- 已補（wave17）「C10 載入時從本次卸下的裝備借卡並搬移至目標裝備」。
- 已補（wave17）「C10 方案標記遺失裝備，載入時略過欄位並保留底部提醒」。
- 已補（wave17）「C10 刪除角色時同步清除其方案，保留其他角色的方案」。

### D1 npc-shop
- 「受保護/他角色穿戴」已補（commit 前）— 測試 `售出時排除受保護、穿戴中及特殊卡片，退回已鑲嵌卡片`。
- 「取消不保留部分交易」已補（commit 前）— 測試 `取消交易不保留部分交易（重驗證或失敗時原庫存不變）`。

### D2 blacksmith
- 「+8~+10 礦石」已補（commit 前）— 測試 `依目標等級與武器／防具選擇正確礦石與成功率`。
- 「爆裝銷毀卡片不退回」已補（commit 前）— 測試 `精煉嘗試為不可變純函式，失敗爆裝銷毀，滿級不可再精煉`。

### D3 jeweler
- 「5 色部位規則」已補（commit 前）— 測試 `canSocketJewelInSlot 驗證 5 色部位限制`。
- 「拆解粉塵」已補（commit 前）— 測試 `breakJewels 計算粉塵並更新庫存`。
- 「打造權重」已補（commit 前）— 測試 `rollJewelQuality 與 craftJewel 遵循費用與機率分佈`。

### D4 pets
- 「配件扣款」已補（commit 前）— 測試 `依親密度套用 50%、75% 或 100% 數值，配件加成為 1.5 倍`。
- 「進化保留親代」已補（commit 前）— 測試 `進化保留親代個體，僅新增進化後代`。

### D5 cosmetics
- 「儲存後廣場與戰鬥同一造型」已補（wave22）— `src/widgets/battle-arena/lib/scene/battle-scene.ts` 新增 `loadBattlePaperdollAppearance` 與 `BattleScene.setPlayerLook(look, parts, petId)`，改為載入身體服裝染料（`look.cloth`）、髮型髮色（`look.hair`/`look.hairColor`）、全套裝備／外觀（`loadPaperdollEquipment`）與隨行寵物，並每幀動態合成圖層（`composePaperdollLayers`）；`src/pages/battle/ui/battle.page.ts` 改用與廣場相同的 `buildPaperdollLook(manifest, config.character, config.stash.inventory, config.wornCosmetics ?? {})`（對齊 `main-B5fPZH1M.js` `YV` `@1652995`、`Qs` `@66204`、`iI` `@66612`）。單元測試見 `src/widgets/battle-arena/lib/scene/battle-scene.spec.ts`，並以無頭瀏覽器截圖比對廣場與戰鬥同造型確認。

### D6 achievements
- 「六類切換」已補（commit 前）— 測試 `完整收錄 6 類、109 個成就、224 點與 5 項特權`。
- 「能力購買」已補（commit 前）— 測試 `依完成點數購買特權，並讀取使用者已停用的特權`。

### D7 festival
- 全部 5 條驗收條件已補（wave22）—
  - 離線三分頁與活動期間判定：`isFestivalActive()`（單機 `standalone: true` 永久開放，線上依 12/7 截止窗判定，對齊 `main-B5fPZH1M.js` `@1142526`、`@1629497`）、`FestivalDialogComponent`（扭蛋／收藏／香火三分頁零 API 呼叫，自動觸發 `AssetManifestService.load()` 並以 `manifest.items` 顯示正確造型名稱與圖示）。
  - 轉蛋扣球、拉霸捲軸與音效：`rollFestivalBalls` 扣除 `materials[25761|25764|25759]`（單次連抽上限 `em = 9`，對齊 `@992055`、`@102411`）、`buildFestivalReelStrip` 固定停格於索引 27（`b = 28`，對齊 `@997280`）、`computeFestivalAudioSchedule` 與 `GameAudio` 排程播放 `gc_roulette`／`ef_coin`／`peco_egg_crash`／`ef_angelus`／`ef_blessing`（對齊 `@998458`）。
  - 獎勵寫回與本機紀錄：新造型寫入 `ro-survivors.cosmetics.v1.owned`、Boss 卡寫入 `account.v1.cards`、重複外觀轉對應碎片 `materials[22682|6481|11723]`，抽獎歷程寫入 `ro-survivors.festival.v1`（上限 50 筆）。
  - 香火合成與點香進場消耗：`craftFestivalIncense` 扣碎片（`[20, 10, 5]`）並寫入 `account.v1.materials[7555]`；`TownComponent.enterBattle` 於點香進入 `louyang` 時透過 `consumeFestivalIncense` 扣除 1 支香火並寫回倉庫（對齊 `useLocalFestivalIncense` `@104024`、`@1652785`，中斷續玩不重複扣除）。
  - 測試見 `src/widgets/festival/model/festival.rules.spec.ts`、`src/widgets/festival/ui/festival-dialog.component.spec.ts`、`src/pages/plaza/ui/town.component.spec.ts`，並以無頭瀏覽器截圖驗證。

### D8 wiki
- 「素質計算機與 finalizeCombatStats 一致」已補（wave20）— `evaluateWikiCalculator`（`src/widgets/wiki/model/wiki.catalog.ts`）改為精確對齊原作 `jv()` / `MJ` / `P0` / `xr` / `xJ` / `VP` / `L9`（`main-B5fPZH1M.js` `@1011610`、`@1023638`；`soul_linker-JI7_ZzFw.js` `@2488481`），並以 6 組涵蓋 >50 軟上限、精煉裝備與一二轉職階的比對測試驗證與 `computeBattleStats` 完全一致（`src/pages/battle/model/wiki-stats-parity.spec.ts`、`src/widgets/wiki/model/wiki.catalog.spec.ts`）。

### E1 stage-select
- 已補（wave19）「E1 顯示十二張關卡橫幅，鎖定關卡不能出發且不受上一張橫幅失敗影響」。
- 已補（wave19）「E1 點閱新解鎖關卡後清除 NEW 並立即儲存該角色的已讀鍵」。
- 已補（wave19）「E1 只有同帳號其他角色完成故事時才提供跳過故事，發出本機領獎事件」「E1 跳過沉船只發放一次所選武器與故事解鎖，不增加經驗或場次」。

### E2 difficulty
- 已補（wave19）「E2 五項單機滑桿可達 soloMax，基礎倍率最高 2.5 倍並依節奏除算」。
- 已補（wave19）「E2 只有 Tier 3 提供四項詞綴，啟用 easy 後停用並清除詞綴」。
- 已補（wave19）「E2 出發保存 bank 與 easy，並清除低階關卡隱藏的 Tier 3 詞綴」。戰鬥端沿用既有 Bank 測試和 Easy 模式戰鬥規則。

### E3 story（未實作）
- 已補 — `d7af41f`：沉船與王座廳劇情、對話、任務 HUD 與頭目，位於 `src/widgets/battle-arena/model/story/`。

### E4 maps
- 「小地圖座標」已補 — `250bdf0`，小地圖顯示座標與區域名稱。
- 「無盡塔主題切換」已補（wave26）— `TerrainRenderer.setTheme(themeId)`（`src/shared/lib/world-renderer/terrain.ts`）支援 6 主題（`prontera`/`sewer`/`sunken`/`byalan`/`payon`/`payon_cave`）動態切換 `cells_<theme>.bin` UV 緩衝、主題地面光色（`TOWER_THEME_GROUND_LIGHTS`）、主題 3D 模型可見性與 `water_<theme>` 水面；由 `BattleScene.setTerrainTheme` 隨塔區塊切換即時套用。測試見 `src/shared/lib/world-renderer/terrain.spec.ts` 與無頭 Chrome 截圖（第 1 層 prontera vs 第 11 層 sewer）。

### E5 battle
- 「中斷快照恢復且不重複領獎」未驗證。

### E6 monsters
- 「Porings 分裂」已補純規則、模擬器整合與測試（wave20 + wave30）— `src/entities/monster/model/monster-behaviors.ts` 移植 Mastering「¡Me parto en Porings!」（`main-B5fPZH1M.js` `Ec.mastering` `@386234` → `Vt("poring", 8)` + `Co.summon` `@581552`，半徑 110 環形分裂 8 隻 Poring）與孵化（`thief_bug_egg` 15s）、自爆（`marine_sphere` 10s）、破土（`mandragora` 上限 6），模擬器實跑整合測試見 `src/widgets/battle-arena/model/battle-hooks-behaviors.integration.spec.ts`。
- 「擊殺計入成就」已補純規則、模擬器整合與測試（wave20 + wave30）— `shouldCountMonsterKill`（排除 `isT3Unit: true` 臨時單位，`main` `Co.killEnemy` `@632945`）已於模擬器 `killsByMonster` 整合測試驗證。

### E7 waves

- 已驗證（wave24）「E7 擊敗最後頭目後仍可撿寶，滿 15 秒才結束並結算勝利」。原作 `Co` 設 `lootUntil=time+ny`。目前 HUD 尚未顯示這段倒數。
- 差異已驗證（wave24）「E7 塔規格為一般波 60 秒與 MVP 波 120 秒，模擬器尚未在 60 秒切換塔波次」「E7 塔進度能保存最高波次，模擬器的塔關卡目前仍從索引 0 啟動」。原作 `ju` 設波次秒數，`Gg` 產生 `bestWave`。
- 部分（wave24）「E7 MVP 限時到期觸發流星雨和敗北，關卡總期限尚未獨立觸發」。原作 `Co.timeUp` 可回退至 `script.runLength+hostLag`。

### E8 boss

- 已驗證（wave24）「E8 MVP 未在期限內擊敗時進入狂暴，通告只發出一次」「E8 擊殺 Mastering 寫入 MVP 統計，掉落並拾取專屬 4197 卡片」。原作 `Co.meteorRain` 和 `Co.killEnemy` 的期限及狂暴觸發有差異，詳見回報。
- 部分（wave24）「E8 最終 MVP 登場發出通告並設定 120 秒倒數」「E8 頭目受擊依傷害量扣血，公開狀態提供各頭目的 hp 和 maxHp」。模擬器有資料，畫面尚缺通告、倒數和原作 `boss-bar` 的逐頭目顯示。

### E10 loot

- 已驗證（wave24）「E10 怪物死亡落下 Zeny 和裝備，實際拾取後進入本局帳本」「E10 拾取半徑加成讓原範圍外的 Zeny 吸附並進帳」「E10 寶箱餘額不足時保留，商人 12% 折扣使價格從 30 降到 26 Zeny」。原作 `Co.killEnemy`、`Co.updatePickups` 與 `Co.chestCost`。
- 差異已驗證（wave24）「E10 傳說裝備保留稀有度，目前仍只產生一般拾取事件」。原作由 `onDrop` 呼叫 `reveal`。

### E9 level-up-picker
- 「累積升級暫存」已補 — 原作的累積按鈕在 HUD，不在選單內（`#bank-btn`，標籤 `Subidas`，B 鍵）。`battle-hud` 顯示待選數；`battle.page.ts` 的 `pressBank()` 呼叫 `openBankedPicker()`。累積模式排除劇情關卡（原作 `banking`）。測試：「累積模式顯示待選數，按下時送出 bank」「累積模式只在非劇情關卡啟用」。
- 「倒數自動處理」不適用單機版 — 原作 `RC` 只在 `a.coop` 時設定截止時間，單機沒有倒數。
- 「三選一 badge/sub/lines」已補（commit 前）— 移植 `upgrade-text.ts`（`FU`/`zd`/`pP`/`mn`/`su`/`nw`/`Ap`/`Xb`/`_u`/`li`），升級說明行輸出西班牙文原文經 translate（`ga` 數字範本）在地化。測試：「pP 依方向產生原作西班牙文字串」「FU 產生舊值→新值」「zh-TW 翻譯結果不含西班牙文」。

### E11 run-items
- 「三類局內取得顯示 HUD」已補（wave30）— `battle-view-builders.ts`（`buildRunItemHudView`，依 `RUN_ITEM_SPECS` 與 `Hi` 5 格順序，`level = vals.length - 1`）已接進 `battle.page.ts` 傳給 `battle-hud`，並以無頭 Chrome 截圖與單元測試驗證。
- 「曲線套用」既有（`battle-simulator.ts` `applyRunItemCurve`）。

### E12 combo

- 已驗證（wave24）「E12 連續擊殺使連擊遞增，3 秒到期後歸零並保留最高連擊」。原作 `tS=3`。
- 差異已驗證（wave24）「E12 塔計分公式包含連擊加成，目前結算只保留最佳連擊」「E12 塔模式尚未接線連擊詛咒，進塔後仍套用 3 秒」。原作 `Gg` 輸出 `score`。詛咒的證據為語系鍵 `El combo se rompe {v} antes`。

### E13 battle-hud
- 「低血量警示」已補 — 原作 HP 低於 25% 時 HP 條加上 `low`，以 `brightness(1.35)` 脈動，沒有警示文字。測試：「HP 低於 25% 時 HP 條加上 low」。
- 「小地圖縮放」已補 — `250bdf0`，縮放表 `hx=[1,2,4]`。

### E14 dps-meter
- 「K 切換、記住狀態」已補 — `battle.page.ts` 的 `toggleDps()`，以原作鍵 `ro-survivors.dps-open` 記住。
- 「500ms 節流」已補 — DPS 面板開啟時才每 500ms 更新（原作 `fR=500`）。HUD 維持 100ms。

### E15 pause-summary
- 「autoPause」已補 — `battle.page.ts` `saveOnHide()` 依 `PlayerPreferencesRepository.autoPause` 自動暫停。
- 「離開先存快照」既有（`saveOnExit`/`pagehide` 呼叫 `checkpoint()`）。
- 「結算列全部戰利品與 DPS」已補（wave30）— `battle-view-builders.ts`（`buildSummaryLootItems` 涵蓋 `gear`/`card`/`jewel`/`ball`/`egg` 5 類圖示與翻譯名稱、`buildSummaryDps` 由 `damageBySkill` 計算各技能傷害比例與總傷害）已接進 `battle.page.ts` `toSummaryView` 並傳給 `pause-summary`，經無頭 Chrome 截圖與單元測試驗證。

### E16 run-snapshot
- 「恢復保留完整狀態」「失敗重試不重複發獎」部分。

### E17 endless-tower
- 全部 5 條驗收條件已補（wave26）—
  - 進塔資格與樓層推進：`TowerkeeperComponent` 與 `TownComponent` 接線二轉資格檢查、最高解鎖樓層 `towerMaximumFloor`（最高 60 層）、20 項永久強化購買與 500 Kafra 重置，並以路由 `/battle?stageId=endless&characterId=<id>&floor=<n>` 進塔；`DefaultBattleSimulator` 與 `src/widgets/battle-arena/model/endless-tower.ts` 實作樓層節奏（一般層 60s 配額、第 10 層 MVP 120s、過層回血 25%、點數獎勵、塔內永久強化套用、跨區切換 6 主題事件），並強制停用累積升級（`isBankMode() === false`，對齊原作 `banking` 排除 `endless`）。
  - 獎勵與最佳樓層寫回：`RunProgress.settle` 寫回 `character.endless`（`best`、`reached`、`earned`）並於通過第 50 層解鎖 **Blood Savage** 染料（`dyeId: 32`，對齊 bundle `Dg` / `_1` / `MI`）及塔外觀獎勵。
  - 塔內倍速：`#endless-hud` 提供 `1×`/`2×`/`4×` 即時倍速切換並持久化於 `ro-survivors:tower-speed`（對齊 bundle `Bm=[1,2,4]`、`_3`）。
  - 本機重播 `#demo-bar`（AD-8 零後端）：`src/entities/tower/model/local-replay.ts` 儲存決定性 RLE 輸入與選卡紀錄於 `ro-survivors.tower-replays.v1`，`DemoBarComponent`（`src/pages/battle/ui/demo-bar.component.ts`）支援播放／暫停、進度條拖曳定位、`×0.5..×16` 倍速與展開進塔 Build。
  - 測試見 `src/entities/tower/model/tower.spec.ts`、`src/pages/battle/model/endless-tower.spec.ts`、`src/pages/plaza/ui/town.component.spec.ts` 與無頭 Chrome 截圖；`battle-simulator.spec.ts` 黃金值回歸維持全過。

