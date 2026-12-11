# 首領行為樹規格

第 390 批。狀態為規格提案。程式依據為 `fb1bd4eb` 的戰鬥模擬。

## 1. 目標與相容基準

首領行為樹負責選擇行為、判斷切階及管理持續中的動作。技能原子負責實際執行投射物、範圍、召喚、移動及狀態。戰鬥模擬器繼續掌管角色、傷害、碰撞、掉落及事件順序。

| 來源 | 可觀察行為 | 規格處理 |
| --- | --- | --- |
| 原作 `main-B5fPZH1M.js` 的 `$p`、`Ec`、`QF`、`ZF` | 依登記順序檢查下一個血量門檻。符合時先施放階段招式。一般招式各有冷卻，再以固定種子從可用清單抽選。原作一般冷卻使用遞減計數。 | 對照招式、順序、切階和死亡後處理。 |
| 新版 `BossAttackController` | 先推進到期動作、移動及區域，再推進專屬腳本，然後檢查切階、施放鎖、控制及一般冷卻。以絕對模擬時間保存到期點。 | 遷移雜湊以這個控制器為基準。 |
| 新版續玩 | `bossPhase`、月夜貓鐘、哥布林王座與吉芬相遇有各自的快照。金字塔另保存部分冷卻、施放鎖及傷害寬限。一般延遲招式使用閉包，尚無通用儲存格式。 | 舊局沿用既有還原流程。新局先具備可保存的動作格式，再啟用對應的樹。 |

原作海神的 `Za` 安排逐道落雷。未發出的落雷在首領死亡時跳過。已建立的預警由 `ke` 停止傷害判定並淡出。原作邪骸浪人在 50% 切階，之後的共用冷卻係數為 0.6。月夜貓在原野用 66% 和 33% 門檻，在塔樓用 50% 門檻。對照位置為同一 bundle 中的 `strouf:[K(`、`wanderer:[{at:.5`、`moonlight:[{at:.66` 與 `aA`。 [原作 bundle](../../ro-survivors-frontend-2026-12-02/build/main-B5fPZH1M.js)

現行程式會在每隻怪物的既有順序中更新首領。控制器回傳是否暫停通用移動及攻擊。首版維持這個呼叫位置與輸出。舊版的 T3 薩滿與深潮菁英特例列入相容測試。只有已登記行為樹的首領或菁英才進入樹的執行器。普通怪物維持目前的移動及攻擊流程。 [控制器](../../ro-survivors-ng/src/widgets/battle-arena/model/boss-runtime/controller.ts) · [怪物更新](../../ro-survivors-ng/src/widgets/battle-arena/model/spawning/wave-spawner.ts)

## 2. 每個模擬步的順序

1. 戰鬥模擬器完成原位置以前的傷害、狀態及通用預警更新後，按現有順序交給首領模組。
2. 若首領已死亡或遭移除，取消以該首領為所有者的待命中動作、預警、區域及移動控制，再返回。已交給世界管理的獨立實體依原技能規則決定存續。
3. 依到期時間及登記序更新待執行動作。每次到期處理前，先推進該時點的移動和牽引。再推進至當前的模擬時間。
4. 推進該首領登記的專屬腳本。腳本暫停一般行為時，這一步直接回傳目前的移動控制狀態。
5. 形成當前的唯讀戰況，再最多評估根節點一次。先看下一個血量階段。若開始階段招式，該步停止選招。
6. 如果同一步新排入立即執行的動作，依既有順序處理該時點的事件。根節點不再評估。將移動控制結果交回通用怪物流程。

所有時間使用模擬時鐘。遊戲暫停時，樹與待執行動作一起停止。1× 與 4× 的相同模擬步輸出應一致。施放提示、命中和鏡頭特效走既有事件通道。

### 2.1 舊調度設定 `legacy-boss-v1`

- 建立首領時，按模式、關卡、召喚許可及 T3 條件先過濾技能清單。依保留下來的登記順序，為每一招抽取 0 至未滿 3,000 ms 的初始冷卻。準備時間起點為 `min(nowMs, bornAtSec × 1000)`。首次共用冷卻為 2,500 ms。
- 如果目標有效、下一個階段的 HP 比例達門檻且首領可見，先遞增階段索引，再施放對應招式，並把共用冷卻設為 `nowMs + 3000`。若一擊穿過多個門檻，每一步最多觸發一個階段。切階優先於一般控場、持續施放鎖及一般冷卻。保留先前已排入的待執行動作。
- 一般選招先檢查施放鎖、隊形鎖、目標、現行控制清單、通用弓箭預警和共用冷卻。候選依技槽限制、各招冷卻、與目標距離及跨首領群組冷卻篩選。相容模式用 `Math.hypot` 和既有的含邊界比較。
- 有候選時依既有次序均勻抽一招。只有一招也消耗一次亂數。先登記個別及群組冷卻，再設定共用冷卻，最後發出施放事件。個別冷卻為 `cooldownMs / cadence`。群組冷卻使用設定期間。
- 共用冷卻使用 `baseMs × gcdMultiplier × bossBrainHaste × phaseHaste / cadence`。MVP 基值為 2,200 ms，其餘一般首領為 3,000 ms，既有薩滿特例為 4,000 ms。首版沿用塔樓 MVP 的 0.7 倍設定與原野 T3 首領強化的 `cadence`。已通過的階段以最後一個有設定的 `haste` 為準。
- 施放開始與持續施放鎖分開記錄。若招式的鎖時間為零，仍完成這次選招並登記冷卻。原野限定的招式只依原判定納入。既有模式的召喚資格由模擬器提供，包括塔樓 MVP 與其他首領的差異。

## 3. 節點語意

執行結果固定為 `Success`、`Failure` 或 `Running`。只有 `Running` 需要持續回訪。同一節點每個模擬步最多評估一次。節點依資料順序執行。根返回終態後，下個模擬步才重新啟動。短暫的游標和狀態隨該次啟動結束清掉。時間、已消耗次數與冷卻按下表保留。

| 節點 | 語意與狀態 |
| --- | --- |
| `Selector` | 預設 `priority` 策略，從左至右找第一個成功或執行中的子節點。每步從高優先順序重新檢查純條件。若決定切換，先取消原先執行中的子節點，再啟動新動作。可搶占的分支須提供無副作用的啟動資格查詢。`uniformReady` 政策限施放招式葉節點。先用無副作用查詢收集可用候選，再按順序抽一個。啟動失敗時當步不再抽第二次。 |
| `Sequence` | 子節點成功就繼續，失敗即結束。遇到 `Running` 保存子節點索引，下步從該處繼續。若需每步重查條件，用外層優先分支或具取消條件的裝飾節點。 |
| `Parallel` | 在同一執行緒按子節點順序各推進一次。保存子節點的終態，避免同一輪重複做事。首版以全部成功為成功。任一子節點失敗時停止該平行分支，並取消仍在執行的子節點。編譯時拒絕並行搶寫同一所有者的位移或施放鎖。 |
| `Decorator.Cooldown` | 未到期限時回傳失敗。可指定在子節點接受啟動時或成功時起算，執行中的子節點繼續推進。相容選招的共用冷卻由舊調度設定處理。 |
| `Decorator.Repeat` | 成功一次後累加計數，失敗時終止。達指定次數才成功。下一輪至少等到下一模擬步，且須滿足指定間隔。技能內同一步或不同時點的多段排程用第 391 批的 `Pulse` 或技能內 `Repeat`。 |
| `Decorator.Chance` | 每次進入只抽一次，直到該次終止或取消才清除結果。0 和 1 也遵守同一抽樣契約。候選查詢不經過機率裝飾節點。 |
| `Decorator.Inverter` | 交換成功與失敗。執行中繼續保持執行中。 |
| `Decorator.TimeLimit` | 以進入時刻加上限得到期限。到期時先取消子節點，再回傳失敗。取消不撤銷已完成的傷害或已提交的召喚。 |
| `Decorator.Once` | 依明定作用域保存完成標記。預設同一首領本次登場只成功一次。若設定為階段作用域，切入新階段時重置。未成功的嘗試可再進入。 |
| `Condition` | 純查詢，只回傳成功或失敗。支援 `HpRatio`、`PlayerDistance`、`MinionCount`、`Phase`、`PlayerStationary`、`Time`。相容設定另有 `CanSelectAttack`，集中處理既有施放資格。 |
| `Action` | 支援 `Cast`、`Move`、`Summon`、`Hide`、`Wait` 及直接執行技能原子的 `Atom`。相容設定另有 `AdvancePhase`。動作完成回傳成功，持續中保存執行識別碼，無效目標或碰撞規則拒絕時回傳失敗。 |

HP 比例採當步的 HP 與最大 HP。距離無有效目標時失敗。場上小怪數須明定範圍為全場或該首領召喚的活怪。按召喚者計數時，來源識別碼須由召喚動作寫入。靜止判定讀取模擬端在角色移動完成後的實際位移，並以設定的速度上限和連續時間檢查。時間條件明定場次、樓層、首領登場或當前階段起點。`Hide` 由現有的可鎖定及碰撞機制生效。`Wait` 可等指定模擬時間，並明定是否持有移動控制。

### 3.1 取消與擁有者

`Move`、等待中的動作及可取消的原子由執行識別碼持有資源。分支替換、超時或首領離場時，只釋放該識別碼的控制。死亡取消由模擬器原有的 `killMonster` 路徑負責。首領已發出且需追隨施放者的預警與傷害使用首領所有權。可獨立存續的實體，須在動作契約明定何時交付世界及何時自行結束。相容切階會打斷一般決策，但保留已提交的排程，直到到期、所有者死亡或原招式另有取消條件。

## 4. JSON、驗證與載入

資料預定放在 `ro-survivors-ng/src/entities/monster/data/boss-trees/`。每個首領一份 JSON。怪物實體提供資料、Zod schema 及查詢介面。戰鬥頁層負責編譯、交叉驗證原子和舊招式登記表，以及讀寫模擬狀態。共用的原子值型別及 schema 依第 391 批放在 `shared/lib/combat-action/`。實體透過該格式交換資料，組合邏輯放在戰鬥頁層。畫面層只讀既有戰鬥狀態與事件。

| 欄位 | 用途與驗證 |
| --- | --- |
| `schemaVersion`、`treeId`、`revision`、`monsterId` | 格式、穩定識別碼、內容版本及已登記的怪物。首版 `schemaVersion=1`。相同行為版本的資料不得原地覆寫。 |
| `scheduler` | 明定預設調度。`legacy-boss-v1` 啟用第 2.1 節的時間、選招及 RNG 契約。 |
| `attacks` | 依原本順序登記每招的 `id`、`range`、`cooldownMs`、`effect`、翻譯用的 `announcement`。選用欄位 `summon`、`fieldOnly`、`fieldStageId`、`tier3`、`sharedCooldown` 對應現行設定。 |
| `phases` | 按 `field` 與 `tower` 分別列出階段。每列有 `hpAtMost`、`announcement`、`effect`，可附 `haste`。門檻在 0 至 1，按由大至小排列。空清單合法。 |
| `adapters` | 允許已登記的專屬腳本接入既有的前置推進、狀態查詢與取消。名稱與狀態版本須與登記表一致。可省略。 |
| `root` | 一棵有序樹。每節點具有檔內唯一 `id`，依 `type` 及 `kind` 驗證。引用技能、階段或原子前須能在登記表解析。 |

以 `z.lazy` 宣告遞迴節點。以 `z.discriminatedUnion` 驗證 `type`，並用對應的嚴格子 schema 驗證 `kind` 及參數。著作參數中的時間使用非負整數毫秒。比例、座標與速度須有限。編譯時檢查重複 ID、缺少引用、錯誤資源所有權、機率範圍、循環引用、互斥階段及同模式下的技能順序。首版建議上限為 128 個節點、16 層及每個節點 16 個直接子節點。循環只能由有上限的 `Repeat` 或受控的技能排程表達。

### 4.1 節點欄位

| 節點 | JSON 專屬欄位 |
| --- | --- |
| `Selector` | `policy` 為 `priority` 或 `uniformReady`，附有序的 `children`。 |
| `Sequence`、`Parallel` | 有序的 `children`。序列的游標及平行子節點的已完成狀態由執行器保存。 |
| `Decorator` | `kind`、`child`，另依類型提供 `durationMs`、`startsOn`、`count`、`intervalMs`、`probability` 或 `scope`。`Inverter` 只有 `child`。 |
| `Condition` | `kind` 明定量測。數值型條件使用 `op` 的 `lte`、`gte` 或 `eq` 及 `value`。計數附 `scope`，時間附 `from`，靜止附 `speedLimit` 與 `heldMs`。 `CanSelectAttack` 不帶額外參數。 |
| `Action` | `Cast` 指定 `attack`。`Atom` 指定已驗證的原子描述。`Move`、`Summon`、`Hide` 各帶對應的方向、位置、數量或期間等參數。`Wait` 帶 `durationMs` 與 `holdMovement`。`AdvancePhase` 讀取當前模式的 `phases`。 |

JSON 的 `effect` 使用已登記的 `legacy`、`summon`、`encounter` 或 `program` 形狀。`legacy` 暫時繫結已知的現有招式 factory。`summon` 使用現行拆分站位及召喚規則，含怪物 ID、數量、環半徑及施放鎖。`encounter` 先由專屬腳本登記依型別驗證。`program` 依第 391 批的原子組合格式載入。編譯時須解析全部引用。資料禁止任意函式名稱、腳本字串與任意事件名稱。新版樹的缺檔、未知版本與驗證失敗須明確回報並保留存檔。

## 5. 三份完整的行為樹範例

以下範例定義各首領的完整行為樹、普通招式、切階及相容效果引用。現有招式的工廠參數留在登記表，後續分批改用技能原子。所有範例都以第 2.1 節的調度為準。

### 5.1 海神 `strouf`｜一般選招

```json
{
  "schemaVersion": 1,
  "treeId": "strouf",
  "revision": 1,
  "monsterId": "strouf",
  "scheduler": "legacy-boss-v1",
  "attacks": [
    {"id":"coletazo","range":260,"cooldownMs":6000,"announcement":"Coletazo","effect":{"legacy":"strouf.coletazo"}},
    {"id":"thunderstorm","range":650,"cooldownMs":9000,"announcement":"Thunderstorm","effect":{"legacy":"strouf.thunderstorm"}},
    {"id":"marejada","range":650,"cooldownMs":13000,"announcement":"Marejada","effect":{"legacy":"strouf.marejada"}},
    {"id":"shoal","range":700,"cooldownMs":18000,"announcement":"¡Banco de peces!","summon":true,
     "effect":{"summon":{"monsterId":"phen","count":4,"ringRadius":110,"castLockMs":800}}}
  ],
  "phases": {"field":[],"tower":[]},
  "root": {
    "id":"root","type":"Sequence","children":[
      {"id":"can-attack","type":"Condition","kind":"CanSelectAttack"},
      {"id":"choose","type":"Selector","policy":"uniformReady","children":[
        {"id":"cast-coletazo","type":"Action","kind":"Cast","attack":"coletazo"},
        {"id":"cast-thunderstorm","type":"Action","kind":"Cast","attack":"thunderstorm"},
        {"id":"cast-marejada","type":"Action","kind":"Cast","attack":"marejada"},
        {"id":"cast-shoal","type":"Action","kind":"Cast","attack":"shoal"}
      ]}
    ]
  }
}
```

登記表繫結現有的水屬扇形 `cone(240, 0.65, 900, 2, WATER_CONE)`、`fallingCircles(3, 105, 1100, 350, 230, 2, THUNDER)` 及 `coneWaves(3, 3, 620, 1500, 2)`。召喚依 `MONSTER_SUMMON_SPECS` 的原順序排在最後。回歸場景在三道落雷的第一道之後擊殺海神，再核對後兩道的預警取消與玩家生命值。 [招式表](../../ro-survivors-ng/src/widgets/battle-arena/model/boss-runtime/catalog.ts) · [召喚表](../../ro-survivors-ng/src/entities/monster/model/monster-behaviors.ts)

### 5.2 邪骸浪人 `wanderer`｜血量切階

```json
{
  "schemaVersion": 1,
  "treeId": "wanderer",
  "revision": 1,
  "monsterId": "wanderer",
  "scheduler": "legacy-boss-v1",
  "attacks": [
    {"id":"thousand-cuts","range":650,"cooldownMs":9000,"announcement":"Mil cortes","effect":{"legacy":"wanderer.thousand-cuts"}},
    {"id":"shadows","range":650,"cooldownMs":11000,"announcement":"Sombras errantes","fieldOnly":true,"effect":{"legacy":"wanderer.shadows"}},
    {"id":"draw-sword","range":300,"cooldownMs":13000,"announcement":"Desenvaine","effect":{"legacy":"wanderer.draw-sword"}},
    {"id":"spinning-cross","range":650,"cooldownMs":8000,"announcement":"Cruz giratoria","effect":{"legacy":"wanderer.spinning-cross"}}
  ],
  "phases": {
    "field":[{"hpAtMost":0.5,"announcement":"battle.announcement.wanderingSpirit","haste":0.6,"effect":{"legacy":"wanderer.spirit"}}],
    "tower":[{"hpAtMost":0.5,"announcement":"battle.announcement.wanderingSpirit","haste":0.6,"effect":{"legacy":"wanderer.spirit"}}]
  },
  "root": {
    "id":"root","type":"Selector","policy":"priority","children":[
      {"id":"phase","type":"Action","kind":"AdvancePhase"},
      {"id":"ordinary","type":"Sequence","children":[
        {"id":"can-attack","type":"Condition","kind":"CanSelectAttack"},
        {"id":"choose","type":"Selector","policy":"uniformReady","children":[
          {"id":"cast-thousand-cuts","type":"Action","kind":"Cast","attack":"thousand-cuts"},
          {"id":"cast-shadows","type":"Action","kind":"Cast","attack":"shadows"},
          {"id":"cast-draw-sword","type":"Action","kind":"Cast","attack":"draw-sword"},
          {"id":"cast-spinning-cross","type":"Action","kind":"Cast","attack":"spinning-cross"}
        ]}
      ]}
    ]
  }
}
```

五個效果依序繫結 `thousandCuts`、`wanderingShadows`、`drawSword`、`spinningCross` 及 `wanderingSpirit`。當 HP 恰為一半時立即觸發階段招式，即使一般招式仍在鎖定。第二階段的普通選招才使用 0.6 的共用冷卻係數。塔樓排除 `shadows`，並維持剩餘招式的登記順序及初始 RNG 呼叫數。 [龍之城招式](../../ro-survivors-ng/src/widgets/battle-arena/model/boss-runtime/louyang-attacks.ts)

### 5.3 月夜貓 `moonlight`｜專屬腳本與模式切階

```json
{
  "schemaVersion": 1,
  "treeId": "moonlight",
  "revision": 1,
  "monsterId": "moonlight",
  "scheduler": "legacy-boss-v1",
  "adapters":[{"id":"moon-bell","stateVersion":1,"advance":"beforeDecision"}],
  "attacks": [
    {"id":"ember-rain","range":650,"cooldownMs":10000,"announcement":"Fuego fatuo","effect":{"legacy":"moonlight.ember-rain"}},
    {"id":"moon-step","range":650,"cooldownMs":9000,"announcement":"Paso de la luna","effect":{"legacy":"moonlight.moon-step"}},
    {"id":"moon-dance","range":650,"cooldownMs":13000,"announcement":"Danza lunar","effect":{"legacy":"moonlight.moon-dance"}},
    {"id":"flame-fan","range":280,"cooldownMs":7000,"announcement":"Abanico de llamas","effect":{"legacy":"moonlight.flame-fan"}},
    {"id":"fire-moon","range":260,"cooldownMs":12000,"announcement":"Luna de fuego","effect":{"legacy":"moonlight.fire-moon"}},
    {"id":"nine-tails","range":700,"cooldownMs":20000,"announcement":"Las nueve colas","summon":true,
     "effect":{"summon":{"monsterId":"nine_tail","count":3,"ringRadius":110,"castLockMs":800}}}
  ],
  "phases": {
    "field":[
      {"hpAtMost":0.66,"announcement":"battle.announcement.moonBell",
       "effect":{"encounter":"moon-bell","durationMs":9000,"sealed":false}},
      {"hpAtMost":0.33,"announcement":"battle.announcement.sealedBell",
       "effect":{"encounter":"moon-bell","durationMs":23000,"sealed":true}}
    ],
    "tower":[
      {"hpAtMost":0.5,"announcement":"battle.announcement.moonBell",
       "effect":{"encounter":"moon-bell","durationMs":10000,"sealed":false}}
    ]
  },
  "root": {
    "id":"root","type":"Selector","policy":"priority","children":[
      {"id":"phase","type":"Action","kind":"AdvancePhase"},
      {"id":"ordinary","type":"Sequence","children":[
        {"id":"can-attack","type":"Condition","kind":"CanSelectAttack"},
        {"id":"choose","type":"Selector","policy":"uniformReady","children":[
          {"id":"cast-ember-rain","type":"Action","kind":"Cast","attack":"ember-rain"},
          {"id":"cast-moon-step","type":"Action","kind":"Cast","attack":"moon-step"},
          {"id":"cast-moon-dance","type":"Action","kind":"Cast","attack":"moon-dance"},
          {"id":"cast-flame-fan","type":"Action","kind":"Cast","attack":"flame-fan"},
          {"id":"cast-fire-moon","type":"Action","kind":"Cast","attack":"fire-moon"},
          {"id":"cast-nine-tails","type":"Action","kind":"Cast","attack":"nine-tails"}
        ]}
      ]}
    ]
  }
}
```

一般招依序繫結 `emberRain`、`shadowBlink`、三次 `shadowBlink`、`blazeCone` 及 `circle` 的現有招式。封印鐘 600 ms 後召出 `cat_o_nine_tail`，解封期從當時起算 20 秒。腳本保留可到達的安全區、封印解除、鐘聲、擊中及首領出現的順序。鐘響後施放鎖另有 1,600 ms 恢復期。更新前後均核對首領存活。快照以可解析的實體識別碼記錄守衛關聯；需要恢復時先建立實體，再繫結守衛及首領。 [月夜貓鐘](../../ro-survivors-ng/src/widgets/battle-arena/model/boss-runtime/moon-bell.ts)

## 6. 第 391 批技能原子介面

首領模組的對外介面由既有戰鬥流程呼叫。初始化時選定整局版本。每步只傳目前模擬時間、首領識別碼及重用的戰況檢視。每步回傳是否暫停通用移動與攻擊。快照及還原使用同一模組的專用入口。既有受傷反應、護衛減傷、隱身查詢和呈現讀取沿用原接點。受傷反應依原事件時序處理，不額外評估根節點。

| 責任 | 首領行為樹 | 技能原子模組 |
| --- | --- | --- |
| 做哪個動作 | 用條件、階段、冷卻及 RNG 選一個葉節點。記錄施放所有者及最初目標。 | 接受已驗證的技能程式或其中的原子及綁定參數。 |
| 執行環境 | 提供共用施放上下文。欄位含 `actorId`、`ownerId`、`castId`、來源技能 ID、節點 ID、陣營、鎖定目標或座標、已解析的修正值、模擬時間及 RNG。 | 經戰鬥介面使用 `Emit`、`Area`、`Pulse`、`Chain`、`Summon`、`ApplyStatus`、`Move/Dash` 等。傷害、移動與狀態仍走現有模擬流程。 |
| 何時結束 | 處理選招生效、切階、取消和移動控制。相容調度的 `Cast` 葉在施放獲接受後回傳成功。 | 回報失敗、成功或執行中。對執行中的原子提供可重連的識別碼及序列化狀態。 |
| 後續事件 | 只處理與決策有關的結果，例如守衛死亡解鎖階段。 | `OnHit`、`OnKill`、`OnExpire` 由原子執行器依技能事件順序推進。修飾器用 `wrap`、`append`、`patch`，在施放前完成解析。 |

首領的 `Action.Atom` 內嵌第 391 批的原子描述。原子使用固定的 `id`、`type` 及嚴格驗證的 `params`。編譯器共用原子 schema 並解析核可的 `$…` 參照。外層樹節點 ID 與技能原子 ID 各屬自己的作用域。`Action.Cast` 能啟動完整技能程式。兩者共用一個原子執行介面。範例換成原子時，海神落雷用 `Pulse` 註冊三次投放。第一段在投放時取得玩家座標。後兩段在各自的投放時刻重新取樣。各波在子樹取目標座標，並以當前施放目標綁定。每次先提交預警，延遲後由 `Area` 查詢合格目標，再由 `Damage` 結算。預警與持續動作依原所有權取消。

共用的動作契約如下。首領相容施放用第 391 批的 `join: "scheduled"` 語意。必須等結果的葉可用 `join: "finished"`。同時刻的動作依共同排程順序執行。事件沿用 `castId`、`nodeId`、`ownerId`、`event.id` 及 `rootCauseId`。立即執行與 `Delay(0)` 使用各自的排程階段。事件鉤子依附掛順序排入當前階段的尾端。事件鉤子不做同步遞迴呼叫。下列方法名為介面提案。

- `start(programOrAtomRef, castContext)` 接收已編譯引用。回報是否接受、持續動作識別碼、施放鎖期限和當步即可觀察的結果。
- `advance(handle, simFrame)` 僅由一個模組呼叫。若技能排程器已推進動作，樹只讀狀態。這個規則避免首領和技能在同一步各推進一次。
- `cancel(handle, reason)` 為冪等操作。已完成的事件保留原順序。每項待執行資料保存所有者及其可取消範圍。
- `capture` 與 `restore` 保存必要的動作資料及型別版本。首領樹只保存動作識別碼。技能排程器保存該動作的進度。還原時先恢復所有者和技能動作，再恢復樹中的引用。

玩家配裝、天賦與符文的修飾器只作用於技能程式中已宣告的適用來源與掛點。首領沿用自身招式的效果與修飾器集合。首領的血量門檻、移動鎖及共用冷卻由樹管理。專屬相遇腳本可保留自己的資料與事件，但使用相同的技能原子排程。以上契約依第 391 批簡報及 t28 的工作草稿第 1、3、4 節對齊。 [技能原子化規格](../skill-atoms/PLAN.md)

## 7. 決定性、儲存與還原

### 7.1 亂數及順序

沿用 `createMulberry32`。相容調度器使用現有共享首領 RNG，其種子為場次種子與 `0xb055a77a` 做 XOR。每次施放依同一呼叫位置，從共享 RNG 取一次值，使用 `floor(value × 0x80000000)` 建立該招的子 RNG。既有王座等專屬派生種子維持原公式。就緒查詢、取消和繪製不另取亂數。沒有可用招式時，選招流程不抽樣。已排定的技能仍依原時序使用各自的子 RNG。遷移測試記錄抽樣次數與各子 RNG 的建立次序。 [亂數實作](../../ro-survivors-ng/src/widgets/battle-arena/model/deterministic-rng.ts)

RNG 快照保存可恢復的 32 位元內部狀態。可保存種子與抽樣次數，再依 Mulberry32 的固定步進量算出狀態。還原從下一次應抽的值開始，不在載入時額外抽樣。排序鍵採精確到期時間及遞增的登記序。遇到同時間的動作，依原登記順序結算。計時及方向等數值沿用現行運算順序。跨角色候選的順序沿用模擬器的怪物登記順序。

### 7.2 新舊局的版本分派

| 輸入 | 選擇 |
| --- | --- |
| 續玩或塔樓重播省略 `bossBehaviorTreeRules` | 執行既有控制器與既有快照還原。舊塔樓重播沿用檔案所載 tick 速率，省略時使用原流程的 30 Hz。 |
| 新開戰鬥且正式啟用樹 | 保存 `bossBehaviorTreeRules: 1` 及已發布的樹集版本。該局未移植的首領維持既有控制器，分類由該樹集固定。 |
| 新版快照或重播載明已知版本 | 載入記錄的樹集版本與技能程式版本。快照從已保存進度恢復。輸入重播依種子、記錄的步進速率及指令重新模擬。 |
| 新版資料缺少必要內容或版本未知 | 回報不可恢復或不可重播。保留原檔供玩家後續重試。 |

在 `RunSnapshotV1` 及 `LocalTowerReplay` 加入選用版本資訊。新局記錄確切樹集版本和內容識別。不讓遊戲更新把既有局換到新樹。首版可透過開局設定逐隻啟用。正式版與舊重播仍可選擇各自版本。 [續玩格式](../../ro-survivors-ng/src/entities/run-session/model/run-snapshot.ts) · [塔樓重播格式](../../ro-survivors-ng/src/entities/tower/model/types.ts)

### 7.3 新版快照內容

- 場次時鐘基準、規則版本、樹集和技能原子程式版本。共用首領 RNG 狀態、下一個事件登記序、下一個預警識別碼及群組冷卻。
- 每個已登記首領或菁英的穩定識別碼、樹版本、階段、執行中的節點、各組合節點的游標及完成狀態，以及冷卻、機率取樣結果、次數、期限、`Once` 標記、持續動作識別碼。
- 已排入但未完成的動作保存 `dueMs`、登記序、所有者、動作型別及必要參數。若動作能觸發事件鉤子，另保存其 `castId`、`rootCauseId` 及仍需使用的事件去重狀態。預警、牽引區、位移、施放鎖、守衛與其他腳本狀態保留各自資料及版本。已處理的事件不寫回待執行清單。
- 還原分兩步。先依穩定識別碼建立本局保存的實體和持續動作，再繫結樹與實體參照。新快照為已移植的菁英提供可重建的最小戰鬥資料，因為既有 `bosses[]` 只列小頭目和 MVP。已死亡或取消的所有者不會重啟行為。
- 首版保證已移植的首領連續還原。一般怪物、掉落和其他場上狀態仍遵循現行局中快照的保留範圍。驗證中斷後的雜湊時，測試場景須保留比較所需的非首領參照。

現有閉包效果只供離線同種子對照，正式可續玩樹要先將它改成可保存的技能排程資料，或由有完整快照的專屬腳本接手。如果該首領仍有不能還原的活躍動作，保留舊控制器，避免存讀中斷或重發一項傷害。

## 8. 效能與驗證門檻

令 `B` 為使用樹的活躍首領及菁英數，`V` 為每棵樹在該步實際走訪的節點。決策成本為 `O(B × V)`，未使用樹的怪物不進入此流程。技能的範圍命中、導航和待執行動作成本另外量測。`MinionCount` 使用既有怪物索引或每步重用的計數，同一條件不重複掃描全場。

- 載入時解析 JSON、編譯連續節點索引、選招遮罩和逾時配置。每步重用狀態陣列、候選陣列、戰況檢視、隊列及事件槽。熱路徑避免 `flatMap`、排序臨時陣列、閉包、物件展開與即時解析 JSON。根節點與候選查詢無新配置。專屬招式熱路徑仍有配置時，移植前先用現有池移除或量測後保留舊控制器。
- 典型估算用 4 個首領、每棵實訪 24 個節點，約 96 次節點訪問／步。壓力組用 8 個、每棵 128 個，最多 1,024 次／步。60 Hz 時分別約 5,760 與 61,440 次／秒。4× 每秒模擬步數最多乘四。
- 若狀態、計數、游標與期限分別以 1、1、2、8 bytes 保存，128 節點約 1.5 KiB／首領。8 個首領約 12 KiB，技能排程、實體及共用資料另計。這是陣列的資料量估算，不含物件、對齊及池開銷。
- 第 354 批的 240 怪雷暴術樣本，模擬占主執行緒活躍時間的 17.3%（1×）及 26.0%（4×）。該樣本尚未量測行為樹。建議以相同裝置、種子和正常場景做 A/B。額外測 8 個首領的場景。首版目標為典型時決策 p95 ≤ 0.10 ms／模擬步、壓力時 ≤ 0.25 ms／步，且決策迴圈穩態配置為零。報告同時列出全模擬 p95 和既有招式成本。

## 9. 分階段遷移及 SHA-256 驗收

1. **擷取基準。** 在基準版本用固定動作、選卡、遭遇、種子與步進頻率跑現有控制器。先確認同一基準重跑兩次雜湊一致。保存資料版本、環境、取樣清單及原始事件。
2. **建立選招相容層。** 先移植海神的所有招式選擇，再做邪骸浪人。保留現有技能工廠，以相同戰鬥介面對照新舊控制器。檢查施放順序、掉落、階段與 RNG 呼叫數。這一步先在測試中啟用。
3. **導入通用原子與快照。** 由海神落雷等規則清楚的招式開始，逐招替換排程和命中。一次只改一個可觀察行為的來源。通過完整快照測試後，再讓該首領進入可續玩的新局版本。
4. **依專屬腳本移植。** 月夜貓先使用可保存狀態的專屬腳本，然後驗證金字塔的冷卻、哥布林王座階段、吉芬組合、白素貞湖面及蛇王墨跡。共享冷卻的首領成組驗收。每次改動後驗證真實戰鬥、續玩及塔樓。
5. **依版本發佈。** 新樹集只納入完成驗收的首領。保留既有控制器供舊格式與尚未驗收的首領使用。後續設計若刻意改變招式或戰術，使用新版本並記錄預期差異。

### 9.1 重播比對格式

每步依實際發生順序輸出 UTF-8 的逐行 JSON。每列包含 tick、事件順序、來源與目標的穩定識別、事件類型及業務欄位。物件鍵用固定順序，陣列順序保留，最後保留換行。浮點數保留 JS 可往返的精度，沒有非有限值。把 gameplay 與視覺診斷分成兩份紀錄。gameplay 至少含候選決策、施放、階段、預警建立與取消、位移、命中、生命值、狀態、召喚、死亡、獎勵及 RNG 抽樣數。只供繪製的亮度等變動另查。事件記錄不可重新按事件類型排序。

對逐行 JSON 算 SHA-256。遇到差異時保留第一個不一致 tick 前後的事件、時鐘、招式及 RNG 計數。每個首領需比對舊控制器與相容樹。引入快照後，還須比對新版不中斷執行與新版保存再恢復的同段後綴。舊快照及舊重播另與舊版基準比對。

### 9.2 最低測試矩陣

- 至少 10 個固定種子。包含原野、塔樓、召喚允許或禁用、T3 設定，以及兩隻首領同時作戰的順序案例。
- 同距離多招、唯一可用招式、沒有可用招式、距離恰等於射程。驗證候選、冷卻、共同冷卻與 RNG。
- HP 恰等於門檻、一擊跨兩個門檻、切階時失去目標、控制中、施放鎖中及隱身中。驗證切階和一般招式的優先順序。
- 在海神第一道落雷後、月夜貓守衛生成前後或解封前，以及已登記的移動中存檔。核對還原後的時間、動作取消、實體關聯、傷害、掉落與經驗。
- 在死亡、撤離、過場或變更樓層時取消一個正在執行的分支。驗證已提交的效果依原所有權處理。舊版 30 Hz 與 60 Hz 重播各保留至少一份樣本。
- 套用 `pnpm run check`、正式建置效能量測、零配置檢查及至少一局有該首領的畫面驗收。以上為實作驗收條件。本批驗證規格與資料範例。

## 10. 第一手參考資料

- **Unreal Engine。** Epic 使用 Blackboard 集中決策資料，以觀察條件和事件驅動方式減少重複查詢。Simple Parallel 限制並行的範圍。這份規格採用集中戰況與明確取消條件。模擬仍以本作的固定步進為準。 [Behavior Tree Overview](https://dev.epicgames.com/documentation/unreal-engine/behavior-tree-in-unreal-engine---overview)
- **Halo 2。** Bungie 的 Damian Isla 說明行為樹如何把共享的感知、行為可用性、選擇及執行狀態分開管理。這份規格採用唯讀戰況與持續動作狀態，並把專屬相遇留給有清楚介面的腳本。 [Damian Isla，GDC 2005 論文全文](https://www.gamedeveloper.com/programming/gdc-2005-proceeding-handling-complexity-in-the-i-halo-2-i-ai) · [GDC 議程](https://www.gdcvault.com/play/1020270/Managing-Complexity-in-the-Halo)
- **BehaviorTree.CPP。** 官方文件區分會記住執行中子節點的 Sequence 與每步重查的 ReactiveSequence。Parallel 在同一執行緒逐一推進子節點。可取消的長時間動作以明確的執行中狀態及停止契約呈現。 [Sequences](https://behaviortree.dev/docs/nodes-library/SequenceNode/) · [Parallel Nodes](https://behaviortree.dev/docs/nodes-library/ParallelNode/) · [Asynchronous Actions](https://behaviortree.dev/docs/guides/asynchronous_nodes/)

## 11. 待決問題

| 問題 | 建議 |
| --- | --- |
| 哪些菁英首波啟用行為樹？ | 先用有明確既有招式與回歸案例的首領。首領過關後才選現有相容菁英。 |
| 要不要導入事件觸發重評？ | 先維持固定模擬步及一次根節點評估。待量測後可快取不變的純讀取結果。 |
| 切階是否要抹除已投出的攻擊？ | 相容版本維持現行待執行動作。若將來某首領要取消舊招式，明定所有權及新版本。 |
| 月夜貓鐘、王座、墨跡是否都要改為純 JSON？ | 先保留有獨立事件和續玩契約的專屬腳本。重複邏輯足以共用時，再拆成可保存的原子。 |
| 何時淘汰舊樹集和快照版本？ | 首版保留已發佈的版本。等有相容期限、匯出流程和玩家提示後另案定奪。 |
| JSON 由誰編輯？ | 先由開發者在 repo 編輯，並用 schema、回歸測試及磨合紀錄審查。正式使用者的編輯器另案。 |
| 攻擊權重、隨機支線及玩家靜止應否改成平衡措施？ | 先只用現行抽選、門檻與冷卻。需要改玩法時，另寫案例及版本。 |

## 12. 使用者裁決（2026-12-10）

- 實作順序：先完成技能原子第一階段，再做首領行為樹，海神先開。
- JSON 先只給開發者在 repo 編輯。
- 月夜貓封印鐘、哥布林王座、墨跡等專屬腳本先保留，由行為樹以節點呼叫；同樣邏輯出現兩次以上再拆成原子。

## 13. 第 393 批第一階段

海神是第一個使用行為樹的首領。開發者以 [首領樹資料](../../ro-survivors-ng/src/entities/monster/data/boss-trees.data.json) 編輯四個技能程式。普通冷卻、射程、關卡限制與召喚許可沿用既有招式表。技能資料以 `legacySlot` 繫結舊招式表。JSON Schema 由 `pnpm run generate:data-schemas` 產生。專屬腳本保留既有實作，行為樹執行器提供 `Script` 葉節點，供後續遷移呼叫。

相容樹可把沒有持續葉的均勻選招編譯成有序候選表。一般樹使用固定長度的節點狀態。兩條路徑都重用決策狀態。技能開始或發出預警時，才為新工作建立資料項目。技能 `Cast` 與 `Atom` 走第 392 批的共用技能樹入口。 `join: "finished"` 可讓父節點等到該葉的工作完成。取消只清除指定工作識別碼的待執行動作和預警。

新的一般戰鬥保存 `bossTreeRules: 1`。缺少旗標的舊快照及塔樓繼續使用既有控制器。新版續玩保存首領亂數、冷卻、工作、預警識別碼及執行狀態。落雷在各道投放時重新讀取目標位置。首領死亡後，尚未投放的落雷和畫面上仍在等待的命中一併取消。

首階段驗收使用 12 組種子逐步比較施放、預警、效果、傷害和召喚。另核對死亡取消、續玩後綴及相容路徑。八隻海神一起更新的微基準涵蓋正常施放和射程外查詢。這項量測只計首領控制器。其他首領的技能與快照遷移依第 9 節分批處理。

## 14. 第 395 批第二階段

邪骸浪人與月夜貓加入共用樹資料。邪骸浪人在 HP 達 50% 時先進入階段招式，再以 0.6 的係數計算之後的共用冷卻。月夜貓在原野使用 66% 與 33% 門檻。樹先經由 `Script` 葉推進既有的封印鐘，再檢查下一階段和一般招式。配對測試核對守衛生成、解封、錯過解封及鐘響。

新版一般戰鬥保存 `bossTreeRules: 2`。版本 1 的局只使用海神的行為樹。缺少旗標的局及塔樓重播沿用原控制器。塔樓仍使用原有的血量門檻、招式過濾與 RNG。JSON 繼續由開發者維護。

兩隻首領的預警、待命中動作、瞬移亂數與火區可經快照續玩。月夜貓沿用封印鐘快照保存守衛參照，再接回已還原的樹與鐘聲計時。控制器比較 24 組種子的事件、預警、傷害、姿勢與位置。另核對在封印守衛生成前後、解封後及鐘響時中斷的事件。

## 15. 第 396 批遷移清冊與順序

依 `bossAttackDefinitions`、第三階加招表、階段表、召喚表與控制器的專屬腳本盤點。共有 52 個不同的攻擊登記 ID。包含使用名稱相同但依模式分流的首領、第三階施法者及深潮菁英。召喚表的 ID 均已有普通攻擊登記。第 396 批開工前已完成海神、邪骸浪人與月夜貓。其餘 49 個項目的遷移順序如下。

| 批次 | 首領與施法者 ID | 共用工作與本批範圍 |
| --- | --- | --- |
| 396a | `drake`、`cat_o_nine_tail` | 環形波、延遲扇形、既有狐火、瞬移及召喚。 |
| 396b | `eclipse`、`vocal`、`mastering`、`angeling` | 共用跳躍、塵土命中、落點雨及圓形。 |
| 396c | `hyegun`、`vagabond_wolf`、`baphomet`、`orc_hero` | 共用連續跳躍、蓄力衝鋒及直線碰撞。 |
| 396d | `king_dramoh`、`deviace`、`eddga`、`penomena` | 水屬招式、火區、毒液潮與鑽地排程。 |
| 396e | `dragon_fly`、`gef_dragon_fly`、`gef_argiope`、`t3_caster` | 吉芬模式過濾、飛行、毒網、孵化與第三階施法。 |
| 396f | `skeleton_general`、`toad`、`tarou_bite`、`tarou_plague` | 多種召喚、追蹤泡泡、毒霧及重複衝鋒。 |
| 396g | `tarou_burrow`、`golden_thief_bug`、`ghostring`、`deviling` | 鑽地、外殼及金字塔加招。以腳本維持金字塔既有進場與加招條件。 |
| 396h | `osiris`、`hatii`、`stormy_knight`、`goblin_steamrider` | 金字塔召喚、冰凍及蒸氣騎士的場地效果。 |
| 396i | `goblin_leader`、`goblin_king`、`goblin_king_t` | 區分營地與王座。以 `Script` 推進王座與既有施放鎖。 |
| 396j | `kobold_axe`、`kobold_hammer`、`kobold_mace`、`kobold_leader` | 共用群組冷卻及隊形。以 `Script` 保留吉芬決鬥與領袖腳本。 |
| 396k | `dancing_dragon`、`live_peach_tree`、`wooden_golem`、`rice_cake_boy` | 龍之城與節慶的位移、階段、護衛、安全區及多段投放。 |
| 396l | `spring_rabbit`、`bacsojin`、`dark_snake_lord`、`kraken` | 連跳、鑽地，以及可保存的湖面與墨跡腳本。 |
| 396m | `tide_merman`、`tide_sentry`、`tide_spirit`、`deep_tide_lord` | 深潮菁英、護衛、環形安全缺口、潮波與潮柱。 |

每個小批以自己的相容旗標啟用新登記。舊局保持建立時的選招範圍。塔樓回放保持舊控制器。首領的相容驗收包括同種子事件 SHA-256、續玩事件、死亡取消及效能。若同一首領在多個模式出現，先保存各模式的招式過濾和腳本狀態，再啟用該首領。

### 15.1 第 396a 批

海盜之王和九尾狐使用 `minRules: 3`。海盜之王的環形波保存初始中心及每一環的內外半徑。九尾狐的第二次爪擊在原定時間重新取得目標座標，未發出的爪擊可存檔。較舊的局繼續使用各自版本的首領樹。九尾狐作為月夜貓的封印守衛時，同樣依場次版本選用招式。

### 15.2 第 396b 批

藍瘋兔、蝗蟲之王、波利之王與天使波利使用 `minRules: 4`。跳躍開始時鎖定可落地的位置，保存出發點、落點及飛行時間。連續跳躍在各次起跳前重新取得目標。藍瘋兔的衝鋒依地形縮短預警和位移，塵土依移動軌跡結算。波利之王保留分裂與環形波，四隻首領共用落點雨、圓形及扇形排程。舊局及塔樓照原規則選擇控制器。

### 15.3 第 396m 批

深潮裂口的四個登記使用 `minRules: 5`。深潮招式沿用原有冷卻、倍率與地圖限制。潮柱靠實體 ID 連到自己的預警。擊破潮柱時，其預警提早解除。快照保存環形缺口、魚人衝鋒位移，以及尚未結算的潮柱。舊版場次依建立時的規則選擇控制器。

深潮之主的一致性測試按 12 個種子獨立執行。每案保留原有 48 秒模擬、步進間隔和時限，並驗證三項招式。

### 15.4 第 396c 批

妖君、流浪之狼、巴風特與獸人英雄使用 `minRules: 6`。流浪之狼每次咬擊重新瞄準，未發出的扇形可續玩。妖君沿用暗屬落點雨、連續跳躍與召喚。巴風特與獸人英雄重用衝鋒預警、牆面判定與塵土排程。本批保留已發布場次的首領規則。

### 15.5 第 396l 批

春兔、白衣女子、蛇王與深海異形使用 `minRules: 7`。春兔保存連跳位移和鑽地的起訖時間。白衣女子與深海異形透過湖面腳本登記各波預警、持續區域與召喚。蛇王透過墨跡腳本保存筆畫、墨印擦除進度、清水位置及剩餘墨染時間。舊場次依建立時的版本選擇控制器。

### 15.6 第 396d 批

大腳龍蝦、狄奧斯、虎王與梅納海葵使用 `minRules: 8`。水、火衝鋒保留地形阻擋與沿線效果。狄奧斯每次衝鋒前重新取得目標。虎王的火花和火區保留原有投放時刻、傷害與到期時間。梅納海葵的鑽地沿用第 396l 批的排程，並保留原野限制、下沉進度和金色落點。三隻首領各自沿用螃蟹、大腳熊與海葵的召喚規則。

### 15.7 第 396k 批

舞獅、猴桃木、機木人和元宵童子使用 `minRules: 9`。舞獅保存龍舞位移、鞭炮落點與待結算預警。猴桃木保存安全區、桃子落點及半血攻勢。機木人保存護甲時間、延遲落點及階段招式。元宵童子保存黏麻糬區域、減速時鐘及傳球搭檔。各首領沿用原本的招式時序和傷害。

### 15.8 第 396j 批

犬妖小隊與領袖使用 `minRules: 10`。小隊的第三階合擊沿用 16 秒共用冷卻。隊形與旋刃的位移、警示和命中分別保存。領袖沿用吉芬遭遇腳本。跑者與旗幟透過實體 ID 續接，保留旗幟已套用的加成、決鬥邊界及反擊冷卻。

### 15.9 第 396e 批

龍蠅、吉芬龍蠅、巨蜈蚣與第三階薩滿施法者使用 `minRules: 11`。兩版龍蠅共用衝鋒排程。吉芬版另保存俯衝的追蹤與鎖定位置，以及推風進度。巨蜈蚣保存毒區、蛛網、蛋囊識別碼與第三階招式過濾。薩滿保留真實傷害的三秒保護及待投放的落焰。正式續玩以實體識別碼接回蛋囊和薩滿。

### 15.10 第 396f 批

邪骸戰士長、蛙王、啃咬白鼠與瘟疫白鼠使用 `minRules: 12`。邪骸戰士長分別召喚戰士和弓箭手。蛙王每輪泡泡施放前重新取得玩家位置，快照保存施放亂數及各泡泡的飛行參數。啃咬白鼠沿用三次衝鋒和地形遮擋。瘟疫白鼠的快照保存毒區、到期時間與各次傷害。

### 15.11 第 396i 批

哥布林首領、營地之王與王座之王使用 `minRules: 13`。營地與王座各自保留選招、召喚限制及第三階真實傷害。快照可接回拖鉤、黏網、長矛、旋轉電臂與王座電圈。王座沿用三輪進退場、外圈箭雨節奏及最終 MVP 倒數。舊版場次及塔樓依原規則選擇控制器。

### 15.12 第 396h 批

俄塞里斯、卡崙、冰暴騎士與蒸汽哥布靈使用 `minRules: 14`。俄塞里斯沿用金字塔的召喚限制與第三階墓穴環陣。卡崙與冰暴騎士保存落點、寒域、位移及擊退。蒸汽哥布靈保存漂移路徑、轉角火區和蒸氣棋盤。場次依建立時的版本選擇控制器。

蛇王一致性測試按八個種子獨立執行。每案保留原步進區間及時限，並驗證九項招式。

### 15.13 第 396g 批

鑽地白鼠、黃金蟲、幽靈波利與惡魔波利使用 `minRules: 15`。鑽地白鼠與黃金蟲沿用原野的鑽地排程。黃金蟲保存金殼減傷、棋盤落幣和連續衝鋒。幽靈波利保存淡出、重新瞄準與落點。幽靈波利及惡魔波利只在金字塔啟用原有第三階加招，且保存黑泡泡落點和每隻首領的真實傷害保護。續玩從快照恢復金字塔首領狀態與選招亂數。至本批，清冊內 52 個登記 ID 都已完成遷移。

## 16. 使用者決定與偏離原作

| 日期 | 需求 | 和原作差異 | 狀態 |
| --- | --- | --- | --- |
| 2026-12-10 | 先遷移清冊尾端的深潮裂口首領與菁英。保留舊版場次。 | 沿用第 278 批新增的深潮玩法。新版以行為樹調度招式並保存進度。 | 第 396m 批已實作。 |
| 2026-12-10 | 接續遷移春兔、白衣女子、蛇王與深海異形。各批依合併順序啟用。 | 沿用舊版招式與血量階段。新版可保存正在進行的連跳、漩渦與墨跡。 | 第 396l 批已實作。 |
| 2026-12-10 | 接續遷移舞獅、猴桃木、機木人和元宵童子。 | 沿用龍之城及節慶的既有行為。新版增加未結算的預警、護甲和地面區域續玩。 | 第 396k 批已實作。 |
| 2026-12-10 | 接續遷移犬妖小隊與領袖。 | 原有隊形、決鬥、旗幟與第三階真實傷害規則照舊。新版能保存尚未結算的招式及遭遇狀態。 | 第 396j 批已實作。 |
| 2026-12-10 | 接續遷移哥布林首領、營地與王座。 | 沿用既有選招、退場條件及箭雨。新版能保存未結算的招式和外圈箭雨。 | 第 396i 批已實作。 |
| 2026-12-10 | 接續遷移俄塞里斯、卡崙、冰暴騎士與蒸汽哥布靈。依種子拆分蛇王測試。 | 沿用既有招式、冰凍、第三階真實傷害與火區。新版能保存未結算的落點、位移與場地效果。 | 第 396h 批已實作。 |
| 2026-12-10 | 依種子拆分深潮之主一致性測試，降低整套測試的逾時風險。 | 測試沿用既有招式、模擬區間及時限。 | 已實作。 |
| 2026-12-11 | 移植 1.4.0 #32 的獸人英雄與巴風特招式。保留舊版場次。 | 舊續玩沿用原有候選與冷卻索引。塔樓重播沿用原有控制器。 | 第 406 批已實作。 |

## 17. 第 406 批 1.4.0 首領招式

新版場次保存 `bossTreeRules: 16`。獸人英雄新增地震斬與四隻獸人戰士。巴風特新增傳送與三隻小巴風特。符合第三階並開啟強化首領詞條時，獸人英雄新增獸人狂怒，巴風特新增深淵落雷。

地震斬以每波投放時的玩家位置為準。傳送保存淡出、重新取樣落點用的亂數及傷害預警。兩招強化技能共用既有的首領真實傷害機制。每隻首領在三秒內最多造成一次該類傷害。

召喚物沿用普通怪物的戰鬥規則。存檔保存各召喚物的識別碼、生命及來源。召喚物沒有獨立的存活時限。後續召喚可與原來的召喚物同時存在。

舊場次保持原首領樹的節點順序和招式冷卻。原作招式可在啟用對應規則的地圖與副本使用。本批沒有新增首領登記 ID。
