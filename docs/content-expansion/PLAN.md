# 擴充內容

## 1. 目標

使用者要求以 [天野幻境](https://roidv.com/)（台版 RO 的玩家資料庫）為參考，加入更多樣的內容（2026-12-07）。

擴充內容在原作移植之外，加入 RO 本身的規則與資料，讓戰鬥與養成有更多變化。

## 2. 原則

1. **先完成原作移植。** 擴充內容不能改變原作的規則。模擬器的設定 `expandedContent` 預設為關閉，所以原作的黃金值測試不受影響。遊戲中由設定開啟，新存檔預設開啟。
2. **資料來源。** 資料取自 RO 本身的規則與資料。roidv 用來核對台版的名稱與數值。不照抄 roidv 的說明文字，也不大量抓取它的資料庫。每筆資料要記錄來源。
3. **素材。** 只使用 `game-assets` 中已有的素材。新怪物只能使用現有、尚未使用的 sprite（例如 `baphomet`）。需要新圖片的內容不在範圍內，除非使用者另外提供素材。
4. **語系。** 名稱使用各地區官方的 RO 名稱。效果說明優先重用原作已翻譯的句型（例如卡片效果的句型）。沒有現成翻譯的新句子，集中放在擴充內容的語系資料，並在語系檢查中列出例外。
5. **FSD。** 規則放在 `entities` 或 `pages/battle/model`，資料與規則分開，並且每條規則都有測試。

## 3. 現況（2026-12-07）

| 項目 | 數量 | 備註 |
|---|---|---|
| 怪物 | 141 種 | 原作 `jr` 表已有 139 種的屬性、種族與體型，但沒有屬性等級 |
| 卡片 | 119 張 | 卡片圖 110 張 |
| 道具圖示 | 782 個 | 很多未用於裝備 |
| 介面圖示 | 1512 個 | |
| 未使用的 sprite | 126 個 | 多為寵物、特效與飾品；可當怪物的很少 |

技能已有屬性欄位（`entities/skill/model/skill.ts`）。

原作已有簡化的屬性規則（main @468280，`wS`）：克制時傷害 ×1.5，同屬性（水、火、地、風、聖）×0.75，其他 ×1，沒有屬性等級。克制關係是水→火→地→風→水、聖→暗與不死、念→念。新版已移植這條規則（`battle-constants.ts` 的 `elementalMultiplier`）。擴充內容的 RO 相剋表只在 `expandedContent` 開啟時取代它。

選關介面的怪物說明在原作中也列出種族、屬性、體型、弱點（`Débil a`）與抗性（`Resiste`）。這屬於原作功能，不是擴充內容。

## 4. 階段

| 階段 | 內容 | 依賴 |
|---|---|---|
| E1 屬性等級與相剋表 | 已完成資料、純規則、`jr` 合一並於 `expandedContent` 開啟時接入戰鬥傷害管線（72a8825、c680c26、wave138）；關閉時維持原作 `wS`（×1.5／×0.75）。（武器體型修正待後續階段接入，選關屬性等級顯示待續。） | 無 |
| E2 卡片與裝備 | 已完成 6 張種族／屬性／體型擴充卡片資料、RO 同類相加不同類相乘純規則、設定開關、卡片冊與百科顯示、以及戰鬥傷害／防禦減傷與 Mini／MVP 頭目額外掉落接線（66f3002、02ac813、eeeaa33、wave138）。待續：屬性武器。 | E1 |
| E3 異常狀態 | 已完成原作雙向盤點、純規則與怪物對玩家接線（e68e1c4、2fd14e9），並於 wave146 移除黑蛇王召喚物 `ink_serpent` 重疊、完成玩家對怪物的睡眠／詛咒／沉默戰鬥規則、場景視覺提示與卡片詞綴契約；待裁決三種狀態卡的素材來源（25 張候選卡圖中無 RO 睡眠／詛咒／沉默卡）。 | E1 |
| E4 料理與消耗品 | 已完成原作兩包 bundle 盤點與 6 種 RO 料理／消耗品擴充建議（wave146，詳見第 5 節 E4 小節），待裁決後實作。 | 無 |
| E5 新頭目 | 使用現有、未使用的 sprite 加入新頭目。Baphomet 已在原作 `Q()` 中（MVP），要先確認原作是否在某個關卡使用它。招式沿用頭目排程器。 | 頭目招式移植 |

## 5. 已核對的資料

### 武器體型修正

來源：roidv `/size`（2026-12-07 讀取），與 RO 規則一致。

| 武器 | 小 | 中 | 大 |
|---|---:|---:|---:|
| 空手 | 100% | 100% | 100% |
| 短劍 | 100% | 75% | 50% |
| 單手劍 | 75% | 100% | 75% |
| 雙手劍 | 75% | 75% | 100% |
| 單手矛 | 75% | 75% | 100% |
| 雙手矛 | 75% | 75% | 100% |
| 單手斧 | 50% | 75% | 100% |
| 雙手斧 | 50% | 75% | 100% |
| 單手杖 | 100% | 100% | 100% |
| 雙手杖 | 100% | 100% | 100% |
| 拳刃 | 75% | 100% | 75% |
| 鈍器 | 75% | 100% | 100% |
| 弓 | 100% | 100% | 75% |
| 書本 | 100% | 100% | 50% |
| 拳套 | 100% | 100% | 75% |
| 樂器 | 75% | 100% | 75% |
| 舞鞭 | 75% | 100% | 75% |
| 槍炮 | 100% | 100% | 100% |
| 手裏劍 | 75% | 75% | 100% |

roidv 的屬性表、異常狀態、寵物與料理頁面由 JavaScript 載入，靜態讀取時沒有內容。這些資料要在實作時另外核對。

### E2 擴充卡片（種族／屬性／體型）

- **卡圖來源**：自使用者先前專案 `my-ro-survivors/public/assets/cards/` 挑選不在原作 `CARD_CATALOG`（119 張）中、且在 RO 官方確實具備種族／屬性／體型攻防效果的 6 張卡片立繪，複製至 `ro-survivors-ng/public/expansion/cards/<id>.png`（由 `public/` 提供，不更動原作 `game-assets`）。
- **核對來源**：RO 官方設定（`roidv.com` 台版名稱與數值、RateMyServer / Divine Pride 輔助複核；2026-12-07）。
- **資料位置**：`ro-survivors-ng/src/entities/card/model/data/expanded-cards.data.ts`（獨立於原作 `cards.data.ts`，皆標記 `expanded: true`）。
- **掉落來源（wave138 決議與實作）**：6 張卡片對應之 RO 怪物皆不在既有 141 種中；擴充模式下擊倒 Mini／MVP 頭目時額外抽一次擴充卡片（機率同原作頭目掉卡率 `CARD_DROP_RATE_BOSS * dropMult`，6 張平均抽選，走原作拾取／揭曉／結算／卡片冊流程）；非擴充模式完全不抽。

| ID | 台版名稱 | 英文名稱 | 部位 | RO 效果（種族／屬性／體型與基礎加成） | 圖檔 |
|---:|---|---|---|---|---|
| `4071` | 獸人腐屍卡片 | Orc Zombie Card | 披肩（`garment`） | 不死屬性抗性 +30%、FLEE +5 | `expansion/cards/4071.png` |
| `4116` | 蛇女伊絲卡片 | Isis Card | 披肩（`garment`） | 暗屬性抗性 +30%、FLEE +5 | `expansion/cards/4116.png` |
| `4126` | 米洛斯卡片 | Minorous Card | 武器（`weapon`） | 對大型目標增傷 +15%、ATK +5 | `expansion/cards/4126.png` |
| `4188` | 狂暴大腳熊卡片 | Leib Olmai Card | 頭飾（`headgear`） | 火屬性抗性 +10%（火靈礦石掉落略） | `expansion/cards/4188.png` |
| `4340` | 玩偶熊卡片 | Teddy Bear Card | 盾牌（`shield`） | 不死種族減傷 +30% | `expansion/cards/4340.png` |
| `4375` | 獸人嬰兒卡片 | Orc Baby Card | 披肩（`garment`） | 無屬性抗性 +10%、FLEE +10（+9 精煉加成待續） | `expansion/cards/4375.png` |

### E3 異常狀態（盤點與擴充規則）

#### 1. 原作 bundle 盤點（2026-12-07）

檢查範圍：`ro-survivors-frontend-2026-12-02/build/main-B5fPZH1M.js`（下稱 `main`）與 `soul_linker-JI7_ZzFw.js`（下稱 `sl`），偏移皆以 Python `bytes.find` 驗證。

##### (A) 玩家對怪物（`player_to_monster`）

| 名稱 | bundle 偏移（`bytes.find`） | 效果 | 持續時間 | 新版對應程式位置 |
|---|---|---|---|---|
| 暈眩（`stunUntil`） | `main` `@609752`、`@618351`、`@619064`、`@628651`；`sl` `@2759422`（`stopped` `@2762295`） | 無法移動與攻擊；Boss 免疫（`!e.def.boss`）。註：`Sandman`（`sl` `@3160761`）與 `Lullaby`（`sl` `@3175893`）敘述寫睡眠但實際借用 `stunUntil`（Boss 減半）。 | 被動 `stunChance` 固定 1 s；技能／天賦依欄位（`Sandman`／`Lullaby` 基礎 2.5 s；拉聚附帶 0.1 s） | `src/widgets/battle-arena/model/combat/damage-pipeline.ts`（`stunMs` L144、L579–586、L622–626、L690）、`bosses/controller.ts`（L123–124） |
| 冰凍（`freezeUntil`） | `main` `@609738`、`@615670`、`@617880`、`@628571`（常數 `KS=1.5` `@532315`）；`sl` `@2759375` | 無法移動與攻擊、清除 `petrified`、觸發 `frozenBonus` 增傷；Boss 免疫。 | 預設 `KS = 1.5` s（或技能指定秒數） | `src/widgets/battle-arena/model/combat/damage-pipeline.ts`（`freezeMs` L145、L588–591、L692）、`bosses/controller.ts`（L123–124） |
| 石化（`petrified` + `freezeUntil`） | `main` `@603819`、`@619111`、`@619166`、`@623682`（`petrifiedMult`）；`sl` `@2759396`、`@2979966`（`stone_curse`） | 借用 `freezeUntil` 定身並設 `petrified = true`，所有傷害與 DoT 乘以 `1 + petrifyVuln`；Boss 免疫。無 RO 轉地屬性／持續扣血。 | 固定 2 s（`main` `@619166`；新版目前 2.5 s） | `src/widgets/battle-arena/model/combat/damage-pipeline.ts`（`petrifyMs` L146、L593–595、L693）、`bosses/controller.ts`（L123–124） |
| 寒意（`chillUntil`） | `main` `@615695`、`@627616`；`sl` `@2758969` | 水屬性技能施加緩速時同步標記，作為 `frozenBonus` 增傷條件（不額外降速）。 | 同該次 `slow` 秒數（Boss 減半） | 尚未獨立欄位（冰凍增傷目前查 `freezeMs`） |
| 緩速（`slowUntil`／`zoneSlowUntil`） | `main` `@605986`、`@606011`、`@624375`、`@627500`（`i7=.75` `@533483`）；`sl` `@2758854`、`@2758876`、`@2826800` | `slowUntil` 移速 ×0.5；`zoneSlowUntil` 地面緩速區移速 ×0.75；對 Boss 時間減半。 | 依技能（地面區每 tick 刷新 `tick + 0.1` s） | `src/widgets/battle-arena/model/combat/damage-pipeline.ts`（`slowMs`／`slowFactor` L140–141、L599–603、L694–695）、`battle-simulator.ts`（L2662） |
| 黑暗／致盲（`blindUntil`／`blindDir`） | `main` `@605861`、`@607047`、`@609776`、`@611077`、`@611396`、`@628759`；`sl` `@2759444`、`@3001129`（`sand_attack`）、`@3138091`、`@3176015`（`lokis_veil`） | 怪物無法攻擊並隨機方向 `blindDir` 漫遊（移速 ×0.45）；Boss 免疫。 | 依技能（如 `Sand Attack`／`Thunderstorm` 2 s） | `src/widgets/battle-arena/model/combat/damage-pipeline.ts`（`blindMs`／`blindAngle` L142–143、L691）、`battle-simulator.ts`（L2466）、`skill-executor.ts`（L580） |
| 中毒（`poisonUntil`／`addPoison`） | `main` `@603628`、`@606044`、`@615158`、`@628058`、`@632079`（`XS=3` `@532386`）；`sl` `@2758992`、`@3033508`（`JE=.65`） | 每 0.5 s 結算毒傷（非簡易 Boss ×0.65），同源最多疊 3 層；天賦可附 `poisonVuln`、`poisonSlow`、`spreadPoison`。 | 基礎 `3 + poisonTime` s（受 `poisonFast` 縮短） | `src/widgets/battle-arena/model/combat/damage-pipeline.ts`（`poisonMs`／`poisonBySource` L131、L214–233、L649–660、L719–734） |
| 燃燒（`burnUntil`／`ignite`） | `main` `@547500`、`@547649`、`@604596`、`@633158`（`H8=10` `@532380`）；`sl` `@2759247` | 每 0.5 s 結算火傷 DoT，可觸發 `burnCrit` 與火球 `burnRamp` 疊傷、`fire_arrow` 擊殺傳染。 | 預設 `H8 = 10` s（`Magnum Break` 依天賦） | `src/widgets/battle-arena/model/combat/damage-pipeline.ts`（`burnMs`／`burnDps` L132–135、L639–646）、`battle-simulator.ts`（L2648） |
| 出血（`bleedUntil`／`bleedDps`／`wound`） | `main` `@604133`、`@617177`、`@617455`、`@633062`；`sl` `@2759108` | 每 0.5 s 結算流血 DoT（含永久傷口 `wound`），支援 `bleedLifesteal` 吸血。 | 固定 3 s（`main` `@617455`） | `src/widgets/battle-arena/model/combat/damage-pipeline.ts`（`bleedMs`／`bleedDps` L136–139、L629–636） |
| 弱化（`weakUntil`／`weak`） | `main` `@628235`、`@661722`；`sl` `@2759756` | 怪物對玩家傷害乘以 `1 - weak`（上限 0.75）。 | 預設 6 s（`weakenTime ?? 6`） | `src/widgets/battle-arena/model/combat/damage-pipeline.ts`（`weakMs`／`weakFactor` L152–153、L614–619、L701–702）、`battle-simulator.ts`（L3381） |
| 易傷標記（`markUntil`／`zenyMarkUntil`／`preyUntil`／`vendMarkUntil`） | `main` `@615071`、`@615223`、`@628340`、`@628416`；`sl` `@2759488`、`@2759582`、`@2759608`、`@2759634` | 目標承受傷害乘以 `1 + markSum`（含 Provoke 等多來源標記；`zenyMark` 另增傷 +50%／Boss +30%）。 | 預設 4 s（`markTime ?? 4`） | `src/widgets/battle-arena/model/combat/damage-pipeline.ts`（`vulnMs`／`markedMs`／`signumMs`／`preyMs`／`zenyMarkMs` L147–164、L606–611、L696–714） |
| 擊退／拉聚（`kx`/`ky`、`vortexPull`、`chainedUntil`） | `main` `@607119`、`@620459`、`@624306`、`@628875`（`YS=.3` `@532391`）；`sl` `@2759731`、`@2759907` | 非 Boss 且未定身怪物受推力位移；旋渦拉聚附緩速與 0.1 s 暈眩；鎖鏈拉向玩家並死後回血。 | 擊退每幀阻尼衰減；拉聚 `YS = 0.3` s | `src/widgets/battle-arena/model/combat/damage-pipeline.ts`（`knockForce` L662）、`battle-simulator.ts`（L2470–2475、L2976–2981） |

##### (B) 怪物對玩家（`monster_to_player`）

| 名稱 | bundle 偏移（`bytes.find`） | 效果 | 持續時間 | 新版對應程式位置 |
|---|---|---|---|---|
| 緩速（`addBuff("slow", ...)`） | 套用移速 `main` `@575035`；頭目來源：`RO` 麻糬黏地 `@331324`（-45%）、`rF` 狗頭人繩索 `@347907`（-45%）、`yF` 哥布靈捕網 `@358168`（-85%）、`SF` 毒蜘蛛蛛網 `@363756`（-35%） | 玩家移速乘以 `1 - buffValue("slow")`。 | 0.4 s（區域每 250 ms 刷新）、0.8 s（繩索）、1.3 s（捕網） | `src/widgets/battle-arena/model/simulation/battle-simulator.ts`（`slowPlayer` L814）、`bosses/goblin-attacks.ts`（L148）、`geffen-attacks.ts`（L107）、`controller.ts`（L427–431、L577） |
| 墨水遮蔽＋洗滌 DoT（`JO`／`F2`） | `main` `@339514`（`F2` `ink-vignette`）、`@340001`／`@340152`／`@340574`（`JO`）、黑蛇王招式 `@392932` | 畫面暗角遮蔽並每 0.5 s 受 0.12× 傷害，走入水窪即解除（頭目專屬機制，非通用黑暗異常）。 | 最長 10 s（踩水提前解除） | 尚未實作於 `boss-attacks`（語系僅留提示字串） |
| 吸引／鉤爪拉拽（`WT`／`gF`） | `main` `@319316`／`@320028`（白素貞旋渦 `WT`）、`@355818`（哥布靈首領鉤爪 `gF`） | 強制將玩家拉向旋渦中心或頭目身前，純位移不封鎖技能。 | 旋渦 3.2 s；鉤爪 0.45 s | `src/widgets/battle-arena/model/boss-runtime/controller.ts`（`pullPlayer` L28、L433–445、L575–583）、`catalog.ts`（L418） |
| 擊退（`nF`／`iF`） | `main` `@345656`（`nF`）、`@346897`（`iF`）、`@393614`（`Aleteo` 拍翅） | 沿扇形方向將玩家緩出推離 300 px。 | 0.32 s（320 ms） | 尚未獨立實作 `nF` |
| 地面毒沼／火徑區域（`VT`／`xF`／`trailFire`） | `main` `@317777`、`@362880`、`@393010` | 僅為地面定時傷害區，離開即停，不在玩家身上留下中毒或燃燒狀態。 | 依招式（2–5 s） | `src/pages/battle/model/bosses/geffen-attacks.ts`（L91）、`catalog.ts`（L318、L591、L638） |

#### 2. E3 擴充範圍決議

依「**只有原作完全沒有的狀態才算擴充內容**」原則，比對 9 種 RO 異常狀態與上述兩張盤點表：

- **雙向全新（`player_to_monster` + `monster_to_player` 原作皆完全沒有）**：**3 種**
  - **`sleep`（睡眠）** — 原作 `Sandman`／`Lullaby` 僅借用 `stunUntil`，無獨立睡眠狀態、受擊驚醒或暴擊易傷。
  - **`curse`（詛咒）** — 原作完全沒有（`curse` 僅出現於高塔詞綴文字與 `Stone Curse` 技能名）。
  - **`silence`（沉默）** — 兩包 bundle 皆 0 hits，完全不存在。
- **僅「怪物對玩家」方向屬於擴充（`monster_to_player` 原作完全沒有；`player_to_monster` 原作已有，不重複列為新內容）**：**6 種**
  - **`stun`（暈眩）**、**`freeze`（冰凍）**、**`petrify`（石化）**、**`poison`（中毒）**、**`blind`（黑暗）**、**`bleed`（出血）**。

純規則實作位於 `ro-survivors-ng/src/entities/status-effect/`（`EXPANDED_STATUS_CATALOG` 每筆皆附 `expanded: true` 與 `expandedDirections`，後續接線可自動依方向把關，不覆蓋原作既有對怪規則）。

#### 3. RO 規則換算與簡化說明

核對來源：RO 官方規則（`roidv.com` 台版異常狀態名稱與基本特徵、iRO Wiki / rAthena `status.cpp` 抗性與免疫機制；2026-12-07）。

**對本遊戲的共通簡化規則與理由**：
1. **持續時間依彈幕生存節奏壓縮**：RO MMORPG 原時長達 5–120 s，在本遊戲（單場 5–10 分鐘、頭目冷卻 5–15 s、玩家無敵幀 1.5 s）中過長會造成單次失誤即死，故保留各狀態相對長短順序，將硬控壓縮至 `1.5–4.0 s`、軟控／削弱壓縮至 `4.0–6.0 s`、持續傷害壓縮至 `6.0–8.0 s`（DoT 結算間隔沿用原作 `0.5 s`）。
2. **無獨立 MDEF 欄位，以 INT 代理**：本遊戲角色僅有 `str / agi / vit / int / dex / luk / def`，沒有 `mdef`。冰凍與石化的 RO MDEF 抗性改採 `effectiveMdef = stats.mdef ?? stats.int`（預設以 `INT` 1:1 代理，未來若擴充 `mdef` 欄位可無縫優先使用），並保留 `LUK / 3` 輔助抗性。
3. **抗性歸一化公式**：以 `100` 點等效抗性達 `100%` 免疫（`clamp(0, 1, score / 100)`），同時套用於觸發機率衰減 `baseChance * (1 - chanceResist)` 與持續時間衰減 `baseDuration * (1 - durationResist)`；省略 RO 的施放者與目標等級差項，避免固定波次怪物跨等產生負抗性溢位。
4. **沉默採 INT 抗性**：依 RO Renewal 規則與本遊戲技能定位，沉默由 `INT + LUK/3` 抗性（100 滿抗）。
5. **怪物無六維素質時由等級推導**：對一般怪物施加擴充狀態時，提供 `deriveMonsterStatusStats(level)` 依 `floor(level * 0.4)` 推導等效素質（Lv100 小怪約 40% 抗性，避免滿等小怪完全免疫）；`mini` 與 `mvp` 階級依 RO `MD_STATUSIMMUNE` 頭目協議免疫全 9 種異常狀態。

| ID | 台版名稱 | 擴充方向 | RO 原時長／效果 | 本遊戲時長／每 tick 與數值效果 | 抗性公式（100 滿抗） | 免疫條件 | 可否疊加 |
|---|---|---|---|---|---|---|---|
| `sleep` | 睡眠 | 雙向 | 30 s；無法行動、FLEE=0、受擊醒且暴擊 ×2 | **4.0 s**；無法行動、`fleeMult=0`、受擊即醒、`incomingCritBonus=+0.5` | `INT + LUK/3` | Boss／MVP、不死屬性、不死種族 | 否（刷新取較長） |
| `curse` | 詛咒 | 雙向 | 30 s；LUK=0、ATK -25%、移速劇降 | **6.0 s**；`lukOverride=0`、`atkMult=0.75`、`moveSpeedMult=0.6` | 機率 `LUK`；時長 `VIT` | Boss／MVP、不死屬性、不死種族 | 否（刷新取較長） |
| `silence` | 沉默 | 雙向 | 30 s；禁止施放主動技能（可移動與普攻） | **4.0 s**；`cannotCastSkills=true` | `INT + LUK/3` | Boss／MVP | 否（刷新取較長） |
| `stun` | 暈眩 | 怪→玩家 | 5 s；無法行動、FLEE=0 | **1.5 s**；無法行動、`fleeMult=0` | `VIT + LUK/3` | Boss／MVP | 否（刷新取較長） |
| `freeze` | 冰凍 | 怪→玩家 | 12 s；無法行動、FLEE=0、水 1、DEF -50%、受擊解 | **2.0 s**；無法行動、`fleeMult=0`、`defMult=0.5`、`elementOverride='water'`、受擊即解 | `(mdef ?? INT) + LUK/3` | Boss／MVP、不死屬性、不死種族 | 否（刷新取較長） |
| `petrify` | 石化 | 怪→玩家 | 20 s；無法行動、地 1、DEF -50%、每 5 s 扣 1% HP（下限 25%）、受擊解 | **2.5 s**；無法行動、`defMult=0.5`、`elementOverride='earth'`、受擊即解、每 0.5 s 扣 `0.5% MaxHP`（保留 ≥25% HP，不致死） | `(mdef ?? INT) + LUK/3` | Boss／MVP、不死屬性、不死種族 | 否（刷新取較長） |
| `poison` | 中毒 | 怪→玩家 | 60 s；DEF -25%、禁自然回血、每秒 3% MaxHP（≤25% 停扣） | **6.0 s**；`defMult=0.75`、`blockNaturalRegen=true`、每 0.5 s 扣 `1.5% MaxHP`（保留 ≥25% HP，不致死） | `VIT + LUK/3` | Boss／MVP、不死屬性、不死種族、毒屬性 | 否（刷新取較長） |
| `blind` | 黑暗 | 怪→玩家 | 30 s；HIT -25%、FLEE -25%、視野縮減 | **5.0 s**；`hitMult=0.75`、`fleeMult=0.75`、`visionScale=0.6` | `(VIT + INT)/2 + LUK/3` | Boss／MVP | 否（刷新取較長） |
| `bleed` | 出血 | 怪→玩家 | 120 s；禁自然回血、持續扣血（可致死） | **8.0 s**；`blockNaturalRegen=true`、每 0.5 s 扣 `1.0% MaxHP`（最低 1 點、可致死 `lethal=true`） | `(VIT + AGI)/2 + LUK/3` | Boss／MVP、不死屬性、不死種族 | 否（刷新取較長） |

#### 4. 第二步實作紀錄（wave144：怪物對玩家接線）

- **範圍**：僅接「怪物對玩家」方向（玩家對怪物的睡眠／詛咒／沉默留待後續擴充卡片或裝備，不改動原作技能）；Mini／MVP 頭目不施加擴充狀態（避免與已移植的頭目招式疊加）。
- **一般怪物附帶狀態表**：置於 `ro-survivors-ng/src/entities/status-effect/model/data/monster-status-attacks.data.ts`，涵蓋 141 種目錄內 37 種 RO 對應一般怪（每怪最多 1 種狀態，觸發機率 6%–10%，對齊彈幕生存高頻接觸節奏）。
- **硬控防連控保護**：暈眩／冰凍／石化／睡眠任一硬控自然結束或受擊解除後，給予 **2.0 秒**（`HARD_CC_IMMUNITY_SEC = 2.0`）同狀態免疫期。
- **戰鬥、HUD 與續玩**：接入 `battle-simulator.ts`（接觸攻擊與一般投射物命中判定、移動／普攻／主動技／回血／命中／傷害／LUK／25% 中毒下限／出血致死）、`battle-hud` 玩家異常狀態列與 `expansion.ts` 四語系（`zh-TW`、`en`、`es`、`ja`，並附 `pt-BR`），並隨 `RunSnapshotV1` 完整保存與還原。
- **第三步實作紀錄（wave146：玩家對怪物睡眠／詛咒／沉默引擎與視覺提示）**：
  - 已將黑蛇王召喚物 `ink_serpent` 移出一般怪附帶狀態表（餘 36 種），避免與黑蛇王專屬 `inkVignette` 疊加。
  - 已於 `entities/card` 補齊 `CardStatusInflictModifier` 與 `collectExpandedCardStatusInflictors` 契約，於 `battle-simulator.ts`／`damage-pipeline.ts`／`wave-spawner.ts`／`player-init.ts` 完成玩家對怪物睡眠（定身、受擊驚醒與 +50% 暴擊率）、詛咒（移速 ×0.6、攻擊 ×0.75）、沉默（封鎖遠程／投射物技能；純近戰一般怪原無主動技故不受影響）與頭目／不死免疫判定，並於 `battle-scene.ts` 加上怪物頭頂狀態標記與精靈著色。
  - **第四步實作紀錄（wave148：原作卡片狀態來源 — 方案 A）**：
    - 全面核對原作 `CARD_CATALOG` 全部 119 張卡片對照 RO 官方效果：
      - **睡眠（`sleep`）**：`#4024` **浮游生物卡片（Plankton Card，武器槽）**。RO 官方效果為「攻擊時 5% 機率使敵人陷入睡眠、ATK +5」；擴充開啟後保留原作既有的武器加成，並額外賦予 `statusInflicts: [{ statusId: 'sleep', chance: 0.05 }]`（直接沿用 RO 原值 5%，不偽造或膨脹）。
      - **詛咒（`curse`）**：原作 119 張卡片中**尚無對應卡片**（RO 官方詛咒卡為 `#4062` Magnolia Card，不在原作 `CARD_CATALOG` 中）。
      - **沉默（`silence`）**：原作 119 張卡片中**尚無對應卡片**（RO 官方沉默卡為 `#4057` Metaller Card，不在原作 `CARD_CATALOG` 中）。
      - 缺口記錄：目前玩家對怪物的**詛咒**與**沉默**暫無卡片來源；不偽造非對應卡片效果，未來若引入新卡圖（如 Magnolia / Metaller）或裝備詞綴時再掛接既有 `CardStatusInflictModifier` 契約。
    - 介面顯示：卡片圖鑑（`cards-tab.component.ts`）與百科（`wiki-reference.component.ts` / `.html`）於 `expandedContent` 開啟時，在原本卡片加成下方加註一行附帶「擴充」徽章的異常狀態說明；關閉時完全不顯示且數值與原作一致。

### E4 料理與消耗品（盤點、裁決與實作紀錄）

#### 1. 原作 bundle 盤點（2026-12-07）

檢查範圍：`main-B5fPZH1M.js`（`main`）與 `soul_linker-JI7_ZzFw.js`（`sl`），偏移皆以 Python `bytes.find` 驗證。

| 分類／名稱 | bundle 偏移（`bytes.find`） | 效果 | 持續時間 | 取得方式 | 新版對應程式位置 |
|---|---|---|---|---|---|
| 局內道具六槽架構（`uk`：`potion`／`elixir`／`blessing`／`dish`／`deity`／`skill`） | `sl` `@2850646` | 每槽最多持有一項；重複開到同項可升級累加數值。 | 全場永久（該局結束清空） | 場內花費 Zeny 開啟寶箱三選一 | `src/entities/run-item/model/run-item.ts`、`src/widgets/battle-arena/model/simulation/battle-simulator.ts` |
| 藥水 `potion`（12 種：`p_regen`, `p_cd`, `p_hp`, `p_armor`, `p_area`, `p_pickup`, `p_greed`, `p_discovery`, `p_speed`, `p_cast`, `p_reach`, `p_dmg`） | `sl` `@2851548`（起）–`@2853193`（末） | 涵蓋每 5 s 回血、冷卻加速、最大生命%、護甲、範圍、拾取半徑、Zeny%、發現率、移速、詠唱加速、射程、總傷（圖示 `501–505, 545–547, 656–657, 12016`）。 | 全場永久 | 局內寶箱 | `src/entities/run-item/model/data/run-items.data.ts`、`chest-item-descriptions.ts`、`src/widgets/battle-arena/data/battle-tables.data.json` |
| 秘藥 `elixir`（10 種：`e_crit`, `e_dmg`, `e_hp`, `e_critdmg`, `e_surprise`, `e_dot`, `e_dodge`, `e_cast`, `e_area`, `e_armor`） | `sl` `@2853347`（起）–`@2854719`（末） | 暴擊率、總傷、固定 MaxHP、暴擊傷害、發現率、DoT 增傷、FLEE、詠唱加速、範圍、減傷%（圖示 `506, 522, 525–526, 607, 645, 7308, 12114, 12259, 12299`）。 | 全場永久 | 局內寶箱 | 同上 |
| 祝福 `blessing`（10 種：`b_dmg`, `b_regen`, `b_cd`, `b_lifesteal`, `b_double`, `b_plenty`, `b_cast`, `b_area`, `b_reach`, `b_wisdom`） | `sl` `@2854880`（起）–`@2856351`（末） | 總傷、每 5 s 百分比回血、冷卻加速、吸血、雙重施法、Zeny+發現率、詠唱加速、範圍、射程、EXP%（圖示 `686, 715, 717, 7433, 12215, 12219–12220, 12279, 12303, 12315`）。 | 全場永久 | 局內寶箱 | 同上 |
| 料理 `dish`（6 種：`d_str`, `d_agi`, `d_vit`, `d_int`, `d_dex`, `d_luk`） | `sl` `@2856518`（`mc` 工廠）、`@2856683`（6 筆呼叫） | 單一基礎素質 `+1 ~ +5`（依品質與升級累加；圖示直接取自 RO 料理 `12202–12207`）。 | 全場永久 | 局內寶箱 | `src/entities/run-item/model/chest-item-descriptions.ts`（L45–50）、`src/widgets/battle-arena/data/battle-tables.data.json`、`player-init.ts` |
| 肉塊掉落 `meat` | `main` `@647282`（`dropMeat`）、`@656139`（`collect`） | 拾取立即回復 `max($7, maxHp * M7) * potionMult` HP（頭目掉 2 倍）。 | 即時生效（無持續） | 擊殺一般怪機率掉落／頭目必掉 | `src/widgets/battle-arena/model/loot/loot-system.ts`（L324、L338）、`battle-simulator.ts`（L3924） |
| 升級兜底 `Carne`（`id: "potion"`） | `main` `@185429` | 升級候選池耗盡時出現，選取立即回復 50 HP。 | 即時生效 | 升級選卡兜底 | `src/widgets/battle-arena/model/progression/picker-system.ts`（L204） |
| 祭典線香 `incense` | `main` `@101292`（`$b`） | 洛陽祭典戰前開關，調整頭目球數與獎勵（非角色數值增益）。 | 該場開局生效 | 選關畫面開啟（洛陽） | `src/widgets/battle-arena/model/battle-state.ts`（`useIncense`） |

#### 2. E4 實作裁決與數值規格（wave148）

- **架構裁決**：不另起「限時／主動消耗品」新系統；改在 `expandedContent` 開啟時，將以下 **5 種**新道具併入既有的局內寶箱道具池（沿用 `potion`／`elixir`／`blessing`／`dish` 既有槽位、品質分級與同項重複升級累加規則，全場持續生效）。**綠草解毒湯不加入**。
- **零新增圖片**：全數復用 `game-assets/items/` 既有圖示（`554`、`12216`、`525`、`12204`、`607`）；寶箱選卡、HUD 局內道具列與結算畫面（`summary-run-items`）皆正常顯示圖示、名稱與四語系說明。
- **非擴充不變**：`expandedContent === false` 時，寶箱池維持原作 38 項完全一致，不消耗額外 RNG。

| ID | 品項（繁中／西文鍵） | 槽位 | 圖示 ID | 品質區間（單件） | 同項累加／上限與效果機制 | 對應系統 |
|---|---|---|---:|---|---|---|
| `d_mugwort_mochi` | 艾草麻糬（`Mochi de artemisa`） | `dish` | `554` | `+10% ~ +20%` | 累加至上限 `80%`；對所有 E3 擴充異常狀態同時降低施加機率與持續時間（`× (1 - statusResist)`）。 | E3 異常抗性 |
| `b_agi_scroll` | 敏捷祝福卷軸（`Pergamino de agilidad`） | `blessing` | `12216` | 移速 `+5% ~ +15%`、FLEE `+2% ~ +6%` | 移速與 FLEE 隨品質與重複升級累加；持有時緩速（`buffs.slow`）與 E3 詛咒移速懲罰減半。 | E3 詛咒／走位 |
| `e_panacea_broth` | 萬能藥膳（`Caldo de panacea`） | `elixir` | `525` | `-30% ~ -50%` | 滿品質單件即減半，重複累加至上限 `75%`；減免中毒、出血、石化 DoT 傷害（維持中毒／石化 25% HP 下限）。 | E3 持續傷害 |
| `d_dragon_stew` | 龍息元素燉鍋（`Estofado de aliento de dragón`） | `dish` | `12204` | `-10% ~ -20%` | 累加至上限 `60%`；受到水、火、風、地四屬性怪物攻擊時減免傷害（不影響無／不死／毒等其他屬性與真實傷害）。 | E1 四屬性防禦 |
| `p_yggdrasil_brew` | 天地樹果釀（`Brebaje de Yggdrasil`） | `potion` | `607` | 回復 `25% ~ 45%` MaxHP（中位 35%） | 累加至上限 `80%`；**每局一次**，HP 降至 `≤ 20% MaxHP`（且未死亡）時自動觸發，回復對應比例 MaxHP 並清除所有進行中的擴充異常狀態；觸發狀態隨 `RunSnapshotV1.yggdrasilBrewUsed` 保存與續玩還原。 | E3 淨化／瀕死救急 |

## 6. 驗收條件

- [ ] `expandedContent` 關閉時，所有原作的測試與黃金值不變。
- [ ] 每個階段的每條規則都有測試，資料附來源。
- [ ] 擴充內容的文字在 4 種語言都有顯示，語系檢查通過。
- [ ] 擴充模式下，選關介面顯示屬性等級。

## 7. 使用者決定與偏離原作

| 日期 | 需求 | 和原作差異 | 實作 commit | 狀態 |
| --- | --- | --- | --- | --- |
| 2026-12-07 | 參考天野幻境，增加怪物種族、屬性、體型和相應的戰鬥內容。 | 擴充模式採 RO 資料與倍率。原作模式保留原規則。 | [ab21cd6](https://github.com/sugky7302/ro-survivors/commit/ab21cd6a578d3884f1b536a142381d2264a6bd31)、[72a8825](https://github.com/sugky7302/ro-survivors/commit/72a8825f2adde578faba3374f2ed7764f4e41f93)、[4c7cae9](https://github.com/sugky7302/ro-survivors/commit/4c7cae997d3070bbb8584a32dd6d5be79efd6dcd) | 已完成（E1） |
| 2026-12-07 | 加入依種族、屬性與體型生效的卡片。沿用已有的卡圖。 | 新增六張擴充卡片及攻防效果。 | [66f3002](https://github.com/sugky7302/ro-survivors/commit/66f30025ed8277f0528bf4cd1e8b1fa185e46f6e)、[02ac813](https://github.com/sugky7302/ro-survivors/commit/02ac813bfc3a9ffce4a19125228542f01cf08831)、[4c7cae9](https://github.com/sugky7302/ro-survivors/commit/4c7cae997d3070bbb8584a32dd6d5be79efd6dcd) | 已完成（E2） |
| 2026-12-07 | 提供獨立的擴充內容開關。 | 開啟後加入擴充內容。關閉時沿用原作內容與數值。 | [eeeaa33](https://github.com/sugky7302/ro-survivors/commit/eeeaa336ff7f365f4968412e8587c243b1f08a35)、[4c7cae9](https://github.com/sugky7302/ro-survivors/commit/4c7cae997d3070bbb8584a32dd6d5be79efd6dcd) | 已完成 |
| 2026-12-07 | 讓擴充怪物與擴充卡片可施加對應的異常狀態。 | 加入睡眠、詛咒、沉默、中毒、出血及石化規則和卡片效果。 | [e68e1c4](https://github.com/sugky7302/ro-survivors/commit/e68e1c450862c5dab3a6dc9a9fdd1be533ba12db)、[2fd14e9](https://github.com/sugky7302/ro-survivors/commit/2fd14e9a057294799d1b9d79da830e91fc2fa69f)、[bac642e](https://github.com/sugky7302/ro-survivors/commit/bac642e4144a303742318737e2d07a26f6310a86)、[45ad7c1](https://github.com/sugky7302/ro-survivors/commit/45ad7c18ba9535ca35665dc22a64624a1021a962) | 已完成（E3） |
| 2026-12-07 | 增加五種擴充料理及消耗品，放入既有寶箱槽位。 | 加上麻糬、敏捷卷軸、萬能藥膳、龍息燉鍋及天地樹果釀。 | [45ad7c1](https://github.com/sugky7302/ro-survivors/commit/45ad7c18ba9535ca35665dc22a64624a1021a962) | 已完成（E4） |
| 2026-12-07 | 依台灣 RO 官網「版本介紹」製作關卡。第一批包括夢羅克金字塔、普隆德拉迷宮、獸人村與玩具工廠。 | 新增 E6 關卡。E6 金字塔後續改由 1.2.0 原生金字塔提供。 | [8e1fd4e](https://github.com/sugky7302/ro-survivors/commit/8e1fd4e76f43ca42136d8c9c36a9c806f243064f)、[8f661f8](https://github.com/sugky7302/ro-survivors/commit/8f661f8745e32aee4605a810d15b21110a4314b7)、[dc4e028](https://github.com/sugky7302/ro-survivors/commit/dc4e0283f74a12bf762695cf413f4fb75be67ca7)、[39633db](https://github.com/sugky7302/ro-survivors/commit/39633db4f978d3e8abed0835a96597478f116b59)、[f2263eb](https://github.com/sugky7302/ro-survivors/commit/f2263eb1e2394fc9a845e2306ab6b86d06e6e5df)、[339eab9](https://github.com/sugky7302/ro-survivors/commit/339eab9180ffb72474f262da03abd60ac0f00fcc) | 已完成（首批） |
| 2026-12-07 | 補齊擴充頭目的掉落預覽，以及冰暴騎士和卡崙的卡片與冰凍效果。 | 新增擴充頭目及其 RO 掉落和效果。 | [f6ca2ea](https://github.com/sugky7302/ro-survivors/commit/f6ca2eaf25c35c2f92caa68c8f72c82acb26b40f)、[842e078](https://github.com/sugky7302/ro-survivors/commit/842e078308888e6881821e5159a7f4ff6962a7f4)、[d5c4ffe](https://github.com/sugky7302/ro-survivors/commit/d5c4ffe4b13840a90bc3baa785670959abc05124) | 已完成 |
| 2026-12-10 | 獸人村與迷宮改用原作 1.4 的 BGM（`orc_village`、`labyrinth`）、封面（`stages/orc_village.jpg`、`stages/labyrinth.jpg`）、原生怪物與遭遇波次；31 個 `orc_village_*`／`labyrinth_*` 音效接上怪物攻擊、受傷、死亡與弓箭手的遠程出手。 | 原作 `standalone-orc-village.js`、`standalone-labyrinth.js` 的 `*_MONSTERS` 與 `*_WAVES`。改寫版保留關卡 ID（`maze`、`orc_village`）、開放順序（先迷宮後獸人村）與第 400 批的地圖資產；遭遇改動會改變戰鬥結果，因此新局以 `nativeEncounterRules` 啟用，舊續玩與塔樓重播維持既有波次。原作密度（`maxAlive` 最高 300）未採用，沿用改寫版平衡，僅物種組合照原作。 | 待提交 | 已交件（第 403 批） |
