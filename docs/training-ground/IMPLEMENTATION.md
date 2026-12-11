# 訓練場實作設計

本設計補充 [訓練場規劃](PLAN.md)。程式碼依 `a273023f`。等第 396 批與 [戰場核心下移](../battle-arena/IMPLEMENTATION.md) 的必要批次完成後，再接入訓練場。下文 `src/`、`public/` 路徑相對於 `ro-survivors-ng/`。冒號後是基準行號。

## 1. 進入、返回及儲存隔離

1. 在 `src/pages/plaza/model/npc-registry.ts:31` 的 `PLAZA_NPCS` 增加 `training_ground`。使用 manifest 的 `poring` 精靈，現有 `sprites/poring.json` 有八方向 idle。 `src/pages/plaza/lib/plaza-scene.ts:145`、`:157` 可直接載入。按規劃放廣場中央，先用 walk grid 驗證相鄰可走格、玩家出生點及最近 NPC 的互動距離。現有 `PLAZA_START` 在 `:28`。精確座標待一次遊戲畫面驗收。
2. NPC 互動沿用 `src/pages/plaza/ui/town.component.ts:590` 的入口。在窗口查表前辨識訓練場，將目前使用的角色 ID 交路由。入口不要求正式局已結算，也不使用既有正式出征守門流程。選擇既有角色、未完成的續玩及資料仍由正常頁面管理。
3. 在 `src/app/app.routes.ts:18` 旁增 `training-ground` lazy route。以 `@pages/training-ground` 公開入口載入 `TrainingGroundPage`。resolver 預載 training、battle、hud、skill、monster、chat、attribute、talent，以及實際使用的道具名稱領域。無有效角色時導回角色選擇。重新載入或直接打開訓練路由時，從可用的角色建立新複本。
4. 進入時用現有角色庫的查詢 API 找角色。參考正式入口 `src/pages/battle/ui/battle.page.ts:637`–`:665` 的讀取模式。深複製角色、天賦、屬性、裝備參照、鑲嵌、符文、局內效果使用的屬性及目前寵物／外觀。倉庫只複製所需的裝備實體到 `AccountStash` 相容的記憶體資料。成就與已啟用加成若納入戰鬥計算，只讀複本。佈建時可 `structuredClone` 整組入參再產生 arena 設定。預設使用當前角色的戰鬥配置。正式局已有的配裝鎖定見 `src/widgets/battle-arena/model/simulation/battle-initialization.ts:64`–`:83`。
5. 訓練頁只持有 `PracticeConfig` 和訓練 handle。禁用自動波次、MVP 計時、普通掉落、進度 / 寵物訓練、結算、成就與塔樓。 `BattleEvent` 仍供畫面、傷害、連擊與 DPS。用核心模式在生成、擊殺獎勵、計時器和完成判定入口阻擋正式副作用。便捷命令可建立短期選卡或局內道具效果。訓練內的狀態也在離開時捨棄。
6. 任何離場路徑先停止 tick 和輸入，取消尚未完成的資源載入，釋放 WebGL、音效和監聽。正常按鈕導回 `/town?characterId=…`。返回鍵、換路由、重新載入和瀏覽器關閉都走同一冪等清理。較晚完成的非同步資源回呼不得寫入已銷毀狀態。清理以 `src/pages/battle/ui/battle.page.ts:896`、`:913` 為現行參考。

訓練頁沒有 `RunProgress`、`LOCAL_STORAGE_PORT`、保存按鈕、`visibilitychange` 存檔或戰鬥結算 callback。正式頁現有寫入點在 `src/pages/battle/ui/battle.page.ts:972`、`:977`、`:1423`、`:2468`、`:2539`。訓練專屬測試以 spy 攔截所有進度寫入。先記錄角色、帳號倉庫、成就、寵物、關卡進度、run 快照及塔重播的序列化值。對普通操作、全部作弊命令及全部離開方式重跑後鍵和值應相同。複本可共享不可變的靜態資料，其他物件與來源的參照必須分離。

## 2. 公開介面及 FSD

`features/training-tools/index.ts` 匯出訓練表單、指令意圖、驗證及假人格點函式。Feature 管驗證與使用者輸入。頁面把意圖交 `widgets/battle-arena`。戰場掌握真正的技能、目標、效果資料和固定步，提交前再做驗證。工具沒有對角色庫、存檔或 arena widget 的匯入。

```ts
/** 假人資料從怪物的現有屬性、種族及體型清單取值。 */
interface DummySetup {
  readonly hp: number;
  readonly defense: number;
  readonly magicDefense: number;
  readonly element: MonsterElement;
  readonly race: MonsterRace;
  readonly size: MonsterSize;
}

/** 工具輸出可序列化的意圖。由訓練頁在下一個固定步提交。 */
type TrainingIntent =
  | { readonly type: 'replaceDummies'; readonly count: number; readonly setup: DummySetup }
  | { readonly type: 'updateDummies'; readonly setup: DummySetup }
  | { readonly type: 'clearDummies' }
  | { readonly type: 'grantRunItem'; readonly itemId: string; readonly quality: number }
  | { readonly type: 'useRunItem'; readonly instanceId: string }
  | { readonly type: 'setSkill'; readonly skillId: string; readonly level: number }
  | { readonly type: 'removeSkill'; readonly skillId: string }
  | { readonly type: 'setTalent'; readonly talentId: string; readonly rank: number }
  | { readonly type: 'setStat'; readonly stat: TrainingStat; readonly value: number }
  | { readonly type: 'setLevel'; readonly level: number };

/** 從戰場外層收到工具需要的可用選項，維持功能 slice 的獨立性。 */
interface TrainingToolsView {
  readonly skillOptions: readonly TrainingSkillOption[];
  readonly talentOptions: readonly TrainingTalentOption[];
  readonly runItemOptions: readonly TrainingItemOption[];
  readonly dummies: readonly TrainingDummyView[];
  readonly level: number;
  readonly status: TrainingToolStatus;
}

/** 讓頁面顯示已接受或拒絕的訓練操作。 */
type TrainingToolResult = { readonly ok: true } |
  { readonly ok: false; readonly key: TrainingErrorKey };
```

- Feature 提供 `validateTrainingIntent(raw, view)`、`planDummySlots(count, origin, facing, spacing)` 和工具面板。幾何值與驗證是純函式。候選格點可由頁面傳給 arena 命令。Arena 重驗 walk grid、ID、技能池與待執行時序後一次生效。把雙方都要使用且無上層相依的資料契約放在單一合法位置，例如由 arena 匯出命令契約，頁面將 feature 的意圖轉成該命令。避免 arena 和 feature 分別組合各自的戰鬥規則。
- 現行 FSD 檢查對所有不同 feature slice 的同層匯入回報 `CROSS_SLICE_IMPORT`，見 `scripts/check-boundaries.mjs:80`。由訓練頁同時組合 training-tools、chat-log 和現有作弊 API。Arena 已可匯入較低層的 `CheatCommand`。不增可繞過邊界的 barrel。
- Arena 匯出訓練局的唯讀畫面資料、`applyTraining`、`applyCheat`、暫停／繼續和 dispose。正式局 handle 保留正式快照匯出，訓練 handle 不提供匯出或寫入。畫布 mount API 可用泛型或模式辨識聯集。訓練頁依需要組裝 `battle-hud`、`dps-meter`、`level-up-picker`、聊天及暫停。掉落展示和正式獎勵跳過。

## 3. 假人

### 3.1 執行期資料及命中

新增 arena 私有、只在訓練模式建立的 `TrainingDummy` 執行期資料。使用一個既有精靈外觀，例如波利，及穩定的訓練識別碼。從正常 runtime monster 建立流程重用碰撞、命中、狀態、HP 條、目標索引與浮字。`src/widgets/battle-arena/model/simulation/battle-test-actions.ts:23` 已示範建立 runtime monster、註冊 ID 和發出 `monster_spawn`，其參數目前沒有防禦、屬性或 isDummy。`src/widgets/battle-arena/model/spawning/wave-spawner.ts:535`、`:548` 會按 catalog 查怪，缺定義回退成波利。建議由訓練 factory 提供獨立的唯讀 monster 參數及 runtime metadata，與現有資料查找分開。

- 假人保持一般可命中目標，進入 skill targeting、區域、飛彈、DOT、連擊與傷害統計。把假人放入戰場索引，並在訓練模式送 AI 前濾掉。普通怪及作弊 `/spawn` 產生的測試怪走原有效移動與攻擊。
- 對假人停用移動、反擊、召喚與位移。普通怪移動入口參考 `src/widgets/battle-arena/model/spawning/wave-spawner.ts:1348`–`:1356`。另驗證吸引、擊退、互相擠壓和首領登記，避免以速度 0 的方式漏掉技能位移或首領 AI。訓練目標不注入正式怪物、塔、成就、卡片或掉落資料。
- 現行傷害管道用 `monsterDefId` 從靜態定義讀屬性，見 `src/widgets/battle-arena/model/simulation/battle-monster-damage.ts:186`、`src/widgets/battle-arena/model/combat/damage-pipeline.ts:414`–`:444`。若只更新假人表單或精靈，數值不會變。命中參數須帶 `targetAttributes`，讓屬性相剋、種族／體型及不死判定共用同一個核准來源。基礎版保留原屬性規則。擴充版依現有 RO 屬性表與卡片乘區，假人屬性階級預設 1。來源無 override 時依現行資料與 fallback。
- 現行對敵傷害沒有通用怪物 DEF。 `damage-pipeline.ts:399` 是圖騰護甲，`:590` 是玩家防禦。建議訓練假人的 DEF 重用 `battle-constants.ts:406` 的 `defToDr`，只對假人增加一個在取整前的乘區。DEF 0 時為 1。固定傷害是否吃 DEF 見下文決策。保留正常技能的狀態、暴擊及浮字事件順序。
- 假人被擊倒後建議在下一固定步重置相同格點，更新實體 ID 並清掉對舊 ID 的目標、命中狀態與排程。避免留下會被追蹤的已死對象。手動清除或替換假人不累加擊殺、獎勵及掉落。調整血量時更新 maxHp 並補滿，調整其他欄位即時供下一命中讀取。

### 3.2 格點與驗證

1. 驗證 1–20 的整數。欄 `ceil(sqrt(n))`，列 `ceil(n / 欄)`。以施作瞬間玩家前方固定距離為中心，使用面向及其垂直向量。單隻在中心。保留列優先的生成順序。間距依假人碰撞半徑和安全邊距設定。
2. 用地圖邊界與 walk grid 驗證格點。某格不可走時，採固定順序搜尋最近可走且可達格，避開玩家、牆及既有候選。不使用 RNG。若可用位置不足，在同一呈現步顯示原因，保留原假人群。
3. 全部格點通過才一次替換。返回已生成的 ID 和位置供面板呈現。驗收 1、9、20，對應單隻、3×3、5×4，另驗 0、21、小數、牆邊、重疊與沒有足夠位置。
4. HP 與 DEF 用非負且有限的數值範圍。HP 至少 1。race、element、size 來自 `src/entities/monster/index.ts:16`–`:45` 公開定義。固定種子各選一個實際能產生數字差異的武器／屬性／種族裝備與 DEF，證明假人使用新參數。

## 4. 角色工具、道具與作弊

| 工具 | 實作契約 |
| --- | --- |
| 等級、素質、天賦 | 由記憶體角色或 run 狀態承接，不寫經驗進度。明確顯示「戰鬥等級」。能改到超過自然升等的已驗證範圍，例如現有 /lv 的 1–999。素質沿用現行 /stat 的非負整數驗證。天賦使用目前職系樹，允許測試未點亮節點及等級，迴圈重算。保留既有 HP／最大值比例規則，測試立即刷新 HUD。現行 `calculateStats`、`recomputeStats` 見 `src/widgets/battle-arena/model/simulation/battle-stat-projection.ts:88`、`:129`。 |
| 技能 | 從 `job`／`promotion` 取得目前職系實際可見的主動、被動與二轉技能。以 `entities/skill` 的 `getJobSkillPool` 與正式職系 picker 的集合規則為基礎，略過正式局等級和槽位等解鎖門檻。 `isRunSkillAllowed` 在 `src/widgets/battle-arena/model/simulation/battle-run-items.ts:22` 只擋二轉技能版本。需額外驗證職系。採現有 slot 建立及戰況投影。降級或移除時取消未觸發續段、場地、神祇和持續效果，其他招式不動。各職至少驗一主動和一被動或職業資源技能。 |
| 局內道具 | 讀 `entities/run-item` 與現有品質資料。給予時加入記憶體候選品，使用時經既有局內槽規則，即同物疊加、異物替換。 `src/widgets/battle-arena/model/simulation/battle-run-items.ts:27`、`:43` 可重用。沿用擴充開關、效果取值、品質、替換提示與重算。道具使用不扣帳號物品、貨幣或材料。 |
| 裝備 | 表單不提供裝備調整。支援的裝備作弊只影響本次訓練。現行 `/item` 和 `/card` 將裝備／卡放入戰利品暫存，見 `src/widgets/battle-arena/model/simulation/battle-test-actions.ts:100`–`:110`。若要可實測裝備，需決定訓練層如何從命令結果套用到複本。建議同一命令語法新增訓練限定的裝備套用步驟，驗證部位、職業、雙手與卡槽。現有正式局命令保留原行為。 |

- 使用 `features/cheat-commands` 的 `parseCheatCommand`、`CHEAT_USAGE` 和錯誤 key。`src/widgets/chat-log/ui/chat-log.component.ts:194` 目前讀全域開關。可由頁面提供只在此聊天實例生效的啟用輸入。維持玩家原偏好。使用頁面 scoped `ChatLog`，離開清掉訓練的訊息與歷史。
- 使用 `battle-test-actions.ts:64` 的既有 handler。把所有影響進度與時鐘的指令由訓練模式收束。 `/time` 只調整訓練時間，無正式倒數與結算。`/boss` 要有明確測試目標；建議在意圖層用指定首領或回覆「請用 /spawn」。`/levelup`、`/exp`、`/chest` 若產生選卡，只更新當局資料。 `/spawn` 可測一般怪、精英或首領，同樣無戰利品／成就。 `/kill` 清測試怪。假人依重置規則處理。
- `/skill` 的現行參數 1–5 及已驗證語法在 `src/features/cheat-commands/model/cheat-commands.ts:75`。訓練表單與斜線指令共用執行端的職系驗證。是否允許突破技能係數資料可用範圍由下節決策。若命令無適用資料，顯示明確用法或限制。
- UI 不修改模擬中的既有物件。每筆意圖在模擬步開始前完整驗證，然後套用。觸發重算、更新查詢和事件後，再用正常節流方式顯示。離場後丟棄未提交的意圖。

## 5. 語系鍵與檢查

五語使用 `public/locales/{zh-tw,en-us,es-es,pt-br,ja-jp}/` 的同一組鍵。正式支援清單見 `src/shared/lib/i18n/locale.ts:11`，領域路由預載見 `src/app/app.routes.ts:18`。新增 `training.json` 時，連同 `public/locales/index.json` 註冊。保留既有技能名稱、職業、種族、屬性、體型、HUD、道具、聊天命令及通用按鈕鍵。下表是需新增的鍵與繁中語意。錯誤應盡量顯示可操作的原因。

| 鍵 | 顯示用途 |
| --- | --- |
| `npc.names.trainingGround`、`npc.interact.trainingGround` | 訓練場波利、進入訓練場 |
| `training.title`、`training.tools.title`、`training.exit`、`training.status.applied` | 訓練場、訓練工具、返回廣場、已套用 |
| `training.dummy.title`、`training.dummy.count`、`training.dummy.hp`、`training.dummy.defense`、`training.dummy.element`、`training.dummy.race`、`training.dummy.size` | 假人、數量、血量、防禦、屬性、種族、體型 |
| `training.dummy.spawn`、`training.dummy.update`、`training.dummy.clear` | 召喚、套用設定、清除假人 |
| `training.items.title`、`training.items.quality`、`training.items.grant`、`training.items.use` | 局內道具、品質、給予、使用 |
| `training.skills.title`、`training.skills.level`、`training.skills.add`、`training.skills.remove` | 技能、技能等級、加入技能、移除技能 |
| `training.talents.title`、`training.talents.rank`、`training.stats.title`、`training.player.level` | 天賦、天賦等級、素質、戰鬥等級 |
| `training.errors.noCharacter`、`training.errors.loadFailed`、`training.errors.invalidValue`、`training.errors.dummyCount`、`training.errors.noWalkableSpace` | 找不到角色、載入失敗、數值超出範圍、假人限 1–20、附近沒有足夠可走位置 |
| `training.errors.skillNotInJob`、`training.errors.skillLevelUnsupported`、`training.errors.itemUnavailable`、`training.errors.bossNeedsId`、`training.errors.equipmentIncompatible` | 技能不在目前職系、技能等級未支援、此道具不可用、請用 /spawn 指定首領、裝備與角色不相容 |
| `training.status.ephemeral` | 訓練中的調整會在返回廣場時捨棄 |

## 6. 驗收及需要決定的項目

- 先跑工具純函式、arena 整合與存檔隔離。驗證命令及一般操作的成功和拒絕路徑。確認正規的原有出征、塔、成就、三種場景與舊續玩保持基準。每次送件執行完整 `pnpm run check`。
- 一次啟動一組 Chrome。截圖訓練 NPC、9 與 20 隻假人、工具面板、連擊／多段累計浮字與 DPS。用對應的正式戰鬥做顯示對照。觸控與鍵鼠都測。離開後確認瀏覽器、暫存 profile、場景資源及監聽均已關閉。
- **用哪張地圖？** 建議第一版重用普隆德拉平坦可走區的現有地圖素材，以訓練配置停用正式遭遇。若要專用場景，另選地圖素材及鏡頭。
- **假人歸零後怎麼處理？** 建議在下一固定步重建。可選原地保留到手動重設。兩種方案要固定連擊、DOT 及場地傷害的行為。
- **假人 DEF 適用哪些傷害？** 建議普通物理和魔法用現有 DEF 曲線，固定傷害沿用自身語意。可選 DEF 只作用於物理，或另提供 MDEF。首版預設定義一個 DEF 欄，訓練值只給假人。
- **技能能試到多高？** 建議保留職系限制，允許資料涵蓋的所有 rank，不受訓練前角色等級、局內卡片或槽位限制。超出資料範圍時顯示原因。若要任意更高，需額外裁決插值或末級上限。
- **裝備作弊怎麼套用？** 建議 `/item` 先保留生成效果，再於訓練內用同一命令結果套用兼容裝備。須裁決多件、雙手與卡槽的選取。可選只測試命令的既有戰利品語意，或另許可訓練限定的命令參數。
- **`/boss` 在沒有預設關卡首領時怎麼做？** 建議顯示用法引導 `/spawn <id> 1 boss`。可選設定一個固定示範首領。
