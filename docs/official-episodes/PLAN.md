# 官網版本主題關卡（擴充內容 E6）

## 1. 目標

依照仙境傳說台灣官網「遊戲指南 → 版本介紹」（`https://ro.gnjoy.com.tw/Notice/Guide_List?type=14`）的版本主題，新增擴充關卡。

- 擴充關卡只在「擴充內容」開啟時出現。關閉時，選關畫面與原作完全相同。
- 只使用現有素材：原作的素材，加上 `my-ro-survivors/public/assets/` 中的地圖與 sprite。不使用沒有素材的主題。
- 關卡結構沿用原作：波次、精英、Mini 頭目、MVP 頭目、限時、結算、掉落、解鎖條件。

## 2. 官網資料的範圍

- 2026-12-07 讀取。版本介紹共 74 篇，日期從 2017-07-04 到 2026-10-12。清單由頁面的 `/Notice/forAjax_GuideNews` 載入（分類 14）。
- 大部分內文是圖片，網頁上的文字只有標題與日期。所以官網只提供「版本主題」。各關卡的怪物、頭目與機制依 RO 本身的設定安排，並在各關卡的小節寫明依據。
- 不照抄官網文字或圖片。

## 3. 關卡選擇

只選「官網有這個版本，而且現有素材足夠」的主題。

| 順序 | 關卡 | 官網版本介紹 | 地圖 | 一般怪物（sprite 來源） | 頭目 |
|---|---|---|---|---|---|
| 1 | 普隆德拉迷宮 | 幻影系列七「迷宮幻影」（2020-09-22） | `prt_maze02`（參考專案） | Baphomet Jr.、Hunter Fly、Side Winder、Killer Mantis（參考專案），加上原作已有的迷宮系怪物（Argos、Argiope） | Mini：Vagabond Wolf（4:00）、Dragon Fly（7:00）；MVP：Baphomet（原作 sprite，原作已有 4 招：`main @396550`） |
| 2 | 獸人村 | 「獸人的記憶」（2020-11-02） | `gef_fild10`（參考專案） | Orc Baby、Orc Archer（遠程）、Orc Zombie（參考專案），Orc Warrior、Orc Skeleton、Orc Lady（原作） | Mini：High Orc（5:00）；MVP：Orc Hero（原作 sprite，沿用原作既有 4 招：`main @396186`） |
| 3 | 玩具工廠 | 「恐怖玩具工廠」（2020-12-04，入口在 `xmas` 薑餅城） | `xmas`（參考專案） | Cookie、Christmas Goblin、Myst Case、Cruiser（遠程）、Siroma、Gazeti（遠程）、Ice Titan（參考專案） | Mini：Garm Baby（3:30）、Garm（6:30，新設計 3 招）；MVP：Stormy Knight（10:00，新設計 4 招） |

沒有選的主題（缺地圖或 sprite）：波利村、霸肋門德生物圈、伊斯加爾特（EP19）、不死者（EP20）、英雄的時代（EP21）、鐘塔地下室、沉沒之塔、飛空艇失事地等。若之後取得素材，再依同一流程加入。

## 4. 共用規則

1. **解鎖：** 擴充關卡排在原作關卡之後。前一個擴充關卡的 MVP 擊倒後，解鎖下一個；第 1 個擴充關卡為普隆德拉迷宮，前置是原生夢羅克金字塔的 MVP 俄塞里斯。
2. **難度與數值：** 怪物等級、HP、攻擊照原作同區段關卡的曲線外推，不另創公式。寫明每個怪物的數值來源。
3. **素材：** 地圖與 sprite 從 `my-ro-survivors/public/assets/` 複製到 `ro-survivors-ng/public/expansion/`（`maps/<map>/`、`sprites/<id>.json|png`）。只複製素材檔，不複製任何程式或設定檔，不讀取 `.env`。
4. **新頭目的招式：** Baphomet、Orc Hero、Osiris 使用原作已有的招式。Stormy Knight、Garm 原作沒有招式，用現有的頭目招式機制（`bosses/cast.ts` 的預警、環形波、持續區域、位移、召喚）設計，並以 RO 的技能主題命名（例如暴風雪、冰凍）。
5. **擴充內容的其他規則照常套用：** 屬性相剋、擴充卡片、異常狀態都以 `entities/monster` 的屬性、種族、體型為準。新增怪物要補齊這三項，資料依 RO。
6. **語系：** 關卡名稱、說明、怪物名稱四種語系都要有。中文用台版名稱。
7. **百科：** 擴充內容開啟時，百科的關卡章列出擴充關卡，並標上「擴充」。
8. **續玩與快照：** 擴充關卡的續玩照原作關卡規則。

## 5. 實作順序

1. **E6-1 共用基礎：** 擴充關卡的資料結構、選關畫面的顯示與解鎖、素材載入路徑、`expandedContent` 關閉時完全隱藏。初版曾以金字塔驗證整條流程。現由上游原生關卡提供金字塔。
2. **E6-2 普隆德拉迷宮與 Baphomet。**
3. **E6-3 獸人村與 Orc Hero。**
4. **E6-4 玩具工廠、Stormy Knight 與 Garm。**

每一步都要：模擬器從正式關卡入口驗證登場與結算、瀏覽器截圖確認地圖與 sprite 正確顯示、`expandedContent` 關閉時的黃金比對。

## 6. 進度

| 步驟 | 狀態 |
|---|---|
| E6-1 共用基礎 | 已完成（commit `8f661f8`、`9455e74`）。金字塔由上游 1.2.0 原生關卡取代。 |
| E6-2 普隆德拉迷宮 | 已完成（commit `dc4e028`、`3e110f2`） |
| E6-3 獸人村 | 已完成（commit `39633db`） |
| E6-4 玩具工廠 | 已實作，等待瀏覽器截圖驗收 |

### E6-1 夢羅克金字塔

上游 1.2.0 的原生金字塔取代先前的擴充關卡。原生關卡使用 `moc_pryd06`，推薦等級 41–44，時長 12 分鐘。擊敗哥布靈王座的 Goblin King 且裝備分數達 370 後即可出發。實作與驗收見 [上游同步 U1](../upstream-sync-1.2.0/PLAN.md#3-要移植的項目依順序)。

### E6-2 普隆德拉迷宮

普隆德拉迷宮（`maze`）列在金字塔（`pyramid`）之後，僅於擴充內容開啟時出現；關閉時關卡清單與原作完全一致。開啟後，角色須先擊敗金字塔 MVP 俄塞里斯（`osiris`）且裝備分數達 **1,400**方可出發，建議等級為 **`51–60`**。

戰鬥使用 `prt_maze02`（起點取自 `map.json` 的 `start: [85, 127]`，對應世界座標 `(2736, 4080)`）與既有 `payon` 森林音樂。前四段波次涵蓋原作已有迷宮系怪物（`argos`、`argiope`）、金字塔共用 `side_winder` 以及三種新增迷宮怪物（`hunter_fly`、`killer_mantis`、`baphomet_jr`）；第 4 分鐘生成流浪之狼（`vagabond_wolf`）、第 7 分鐘生成龍蠅（`dragon_fly`），第 10 分鐘生成 MVP 巴風特（`baphomet`）並啟用 120 秒 MVP 限時。

| 怪物 | 等級 | HP | 攻擊 | RO 屬性／種族／體型 | 數值依據 |
|---|---:|---:|---:|---|---|
| 毒蜘蛛（`argos`） | 32 | 4,100 | 38 | 毒 1／昆蟲／大 | 直接沿用原作 `monsters.data.ts` 迷宮既有怪物（前段暖身波次） |
| 巨蜈蚣（`argiope`） | 34 | 5,600 | 43 | 毒 1／昆蟲／大 | 直接沿用原作 `monsters.data.ts` 迷宮既有怪物（前段與次段波次） |
| 黑蛇（`side_winder`） | 49 | 10,800 | 64 | 毒 1／動物／中 | 直接沿用 E6-1 `expanded-monsters.data.ts` 數值 |
| 獵蠅（`hunter_fly`） | 52 | 12,200 | 68 | 風 2／昆蟲／小 | 接在 `side_winder`（Lv 49，HP 10,800，攻 64）之後等比上調；移速 145 沿用高速飛行怪定位（對照 `matyr` 140） |
| 殺手螳螂（`killer_mantis`） | 55 | 14,000 | 73 | 地 1／昆蟲／中 | 依 `side_winder` → `hunter_fly` 梯度延伸中後段近戰主力 |
| 小巴風特（`baphomet_jr`） | 58 | 16,200 | 78 | 暗 1／惡魔／小 | 依 `killer_mantis` 延伸末段波次惡魔主力 |
| 流浪之狼（`vagabond_wolf`，Mini） | 55 | 540,000 | 86 | 地 1／動物／中 | RO `prt_maze02` 既有 Mini 與招式；以舊版擴充金字塔 `ancient_mummy`（Lv 50，HP 460,000，攻 79）為基準上調，僅套用於迷宮 |
| 龍蠅（`dragon_fly`，Mini） | 58 | 620,000 | 92 | 風 1／昆蟲／小 | RO `prt_maze02` 既有 Mini 與招式；接在 `vagabond_wolf` 之後上調，僅套用於迷宮 |
| 巴風特（`baphomet`，MVP） | 60 | 3,850,000 | 122 | 暗 3／惡魔／大 | 以舊版擴充金字塔 `osiris`（Lv 50，HP 3,100,000，攻 108，EXP 2,200）為基準等比延伸（×1.24 HP、+14 攻、EXP 2,600），僅套用於迷宮 |

- **巴風特原作四招（`main-B5fPZH1M.js` `@396550`，以 Python `bytes.find` 核對）**：
  1. `Tormenta oscura`（CD 10 s、射程 700、`fallingCircles(12, 76, 1200, 150, 250, 1.8, THUNDER)`）
  2. `Guadaña`（CD 6 s、射程 290、`cone(280, 0.75, 950, 2.8, { areaFx: 'slash' })`）
  3. `Embestida`（CD 8 s、射程 560、`lineCharge(560, 110, 1000, 2.6)`）
  4. `Terremoto`（CD 12 s、射程 290、`circle(260, 1700, 2.8, dustImpact(260))`）
  - 施法音效 `baphomet_attack` 取自原作 `assets/sprites/baphomet.json` 的 `actions.attack.sounds`。沿用原作巴風特精靈與 `#4147` 卡片掉落。
- **`prt_maze02` 地圖渲染檢核與修正**：
  - 全部 16 張 3D 模型貼圖（`models/t0.png`–`t15.png`）經逐像素檢查皆具正常明度（無全黑貼圖），保留原始模型幾何與 UV。
  - `map.json` 啟用 `"texturedWalls": true` 與 `"clipWaterToTerrain": true`，使 `walls.bin` 高低差牆面改用地面圖集與光照圖（避免灰色方塊），並將 `water` 裁切至實際低於水位的有效河道地格（避免鋪滿無效空地）。
  - 來源 `minimap.png` 的起點 `[85, 127]` 落在透明區域且可行走區為深灰；已依 `walk.bin`、`cells.bin` 與 `heights.bin` 重建 400×400 小地圖，清楚呈現南北林地空地、中央河道與橋樑，並與 HUD 座標像素對齊。

### E6-3 獸人村

獸人村（`orc_village`）列在普隆德拉迷宮（`maze`）之後，僅於擴充內容開啟時出現；關閉時關卡清單與原作完全一致。開啟後，角色須先擊敗迷宮 MVP 巴風特（`baphomet`）且裝備分數達 **1,600**（接在迷宮 `1,400` 之後）方可出發，建議等級接在迷宮 `51–60` 之後為 **`61–70`**。

戰鬥使用 `gef_fild10`（200×200 地格、400×400 碰撞格，起點取自 `map.json` 的 `start: [200, 216]`，對應世界座標 `(6416, 6928)`）與既有 `geffen` 音樂，橫幅使用 `public/expansion/stages/orcs.jpg`。前四段波次由原作已有獸人系怪物（`orc_skeleton`、`orc_warrior`、`orc_lady`，皆沿用原作精靈）與三種新增擴充怪物（`orc_baby`、`orc_zombie`、`orc_archer`）組成；第 5 分鐘生成獸人戰士長（`high_orc`，沿用原作精靈），第 10 分鐘生成 MVP 獸人英雄（`orc_hero`，沿用原作精靈、`#4143` 卡片掉落與已移植的原作四招）並啟用 120 秒 MVP 限時。

| 怪物 | 等級 | HP | 攻擊 | RO 屬性／種族／體型 | 數值依據 |
|---|---:|---:|---:|---|---|
| 邪骸獸人（`orc_skeleton`） | 1 | 300 | 18 | 不死 1／不死／中 | 直接沿用原作 `monsters.data.ts` 與原作精靈（前段暖身波次） |
| 獸人戰士（`orc_warrior`） | 31 | 3,900 | 36 | 地 1／人形／中 | 直接沿用原作 `monsters.data.ts` 與原作精靈（前兩段波次） |
| 獸人女戰士（`orc_lady`） | 32 | 3,500 | 34 | 地 2／人形／中 | 直接沿用原作 `monsters.data.ts` 與原作精靈（前兩段波次） |
| 獸人嬰兒（`orc_baby`） | 61 | 17,600 | 82 | 地 1／人形／小 | 接在迷宮 `baphomet_jr`（Lv 58，HP 16,200，攻 78，EXP 41）之後延伸，定位為中高速小型近戰 |
| 獸人腐屍（`orc_zombie`） | 64 | 19,800 | 86 | 不死 1／不死／中 | 接在 `orc_baby` 之後提高血量、降低移速（88），對應不死系慢速耐打定位 |
| 獸人弓箭手（`orc_archer`，遠程） | 67 | 18,600 | 90 | 地 1／人形／中 | 遠程血量略低於同段近戰，直接沿用原作 `skel_archer`／`kobold_archer`／`goblin_archer` 箭矢機制（`range: 380, cd: 3.2, windup: 0.3, fx: 'fx_arrow', arrow: 560`） |
| 獸人戰士長（`high_orc`，Mini） | 68 | 720,000 | 102 | 火 2／人形／大 | 沿用原作 `high_orc` 精靈與 RO 屬性；接在迷宮 `dragon_fly`（Lv 58，HP 620,000，攻 92，EXP 1,250）之後上調，僅套用於獸人村 |
| 獸人英雄（`orc_hero`，MVP） | 70 | 4,750,000 | 138 | 地 2／人形／大 | 沿用原作 `orc_hero` 精靈、四招與卡片掉落；接在迷宮 `baphomet`（Lv 60，HP 3,850,000，攻 122，EXP 2,600）等比延伸（×1.23 HP、+16 攻、EXP 3,100），僅套用於獸人村 |

- **獸人英雄原作四招核對（`main-B5fPZH1M.js` `@396186`，以 Python `bytes.find` 驗證）**：
  - `Hachazo`（`aa(260, .6, 1e3, 2.6)`）、`Grito de guerra`（`ba(230, 1600, 2.4, "sound")`）、`Carga orca`（`Qa(520, 110, 1e3, 2.4)`）、`Salto del héroe`（`Na(110, 1300, 2.6)`），與 `src/widgets/battle-arena/model/boss-runtime/catalog.ts` 既有的 `orc_hero` 定義完全一致，直接沿用不重複撰寫。
- **`gef_fild10` 地圖渲染檢核與修正**：
  - 全數 60 張模型貼圖（`models/t0.png`–`t59.png`）逐像素檢核：59 張具正常明度；唯一全黑貼圖 `models/t31.png`（32×32）經核對 `models.json` 與 `models.bin` 僅用於 4 座水井（`외부소품\우물.rsm`）底部 `y = 0.0` 處之 18 頂點井底黑洞（非柱頂或建築外觀），屬正常設計故保留不動。
  - `map.json` 啟用 `"texturedWalls": true`（749 面非平坦高差牆使用地面圖集與光照圖）與 `"clipWaterToTerrain": true`（水面裁切至 2,646 個低於水位 `level: 25` 的有效河道地格）。
  - 來源 `minimap.png`（512×512）經核對與 `walk.bin` 方向完全一致（可行走格 71.9% 亮草地、非可行走僅 2.2%），起點 `[200, 216]` 對應 `(256, 277)` 為明亮草綠色 `RGBA(171, 194, 90, 255)`，品質良好直接沿用。

### E6-4 玩具工廠

玩具工廠（`toy_factory`）列在獸人村（`orc_village`）之後，為 E6 官網版本系列最終關卡，僅於擴充內容開啟時出現；關閉時關卡清單與原作完全一致。開啟後，角色須先擊敗獸人村 MVP 獸人英雄（`orc_hero`）且裝備分數達 **1,800**（接在金字塔 `1,200` → 迷宮 `1,400` → 獸人村 `1,600` 之後）方可出發，建議等級接在獸人村 `61–70` 之後為 **`71–80`**。

戰鬥使用薑餅城 `xmas`（150×180 地格、300×360 碰撞格，起點取自 `map.json` 的 `start: [150, 195]`，對應世界座標 `(4816, 6256)`）與既有 `byalan` 音樂，橫幅使用 `public/expansion/stages/xmas.jpg`。全部 10 種怪物／頭目精靈於原作皆不存在，均自 `my-ro-survivors/public/assets/sprites/` 複製至 `public/expansion/sprites/`。

- **頭目配置與 10 分鐘節奏理由**：
  - 原作關卡結算與 `StageDefinition.mvp` 為單一 MVP 結構（10:00 登場並觸發 120 秒 MVP 限時）。因此安排 **3:30 卡崙寶寶（`baby_hatii`）**作為前中段暖身 Mini、**6:30 卡崙（`hatii`）**作為高血量後段冰雪 Mini（配專屬 3 招）、**10:00 冰暴騎士（`stormy_knight`）**壓軸 MVP（配專屬 4 招），既契合 10 分鐘三段高潮節奏，亦不更動 `battle-simulator.ts` 結算核心。
- **頭目卡片掉落（第 163 批，擴充開啟時生效，關閉時完全不變）**：
  - 原作 `battle-tables.data.ts` 無玩具工廠頭目卡片；擴充模式於 `EXPANDED_CARD_CATALOG`／`EXPANDED_CARD_DROPS`／`EXPANDED_STAGE_ENCOUNTERS` 補上兩張 RO 官方卡片（卡圖自 `my-ro-survivors/public/assets/cards/{4318,4324}.png` 複製至 `public/expansion/cards/`），掉落率比照原作 `CARD_DROP_RATE_BOSS`（1% × `dropMult`），`baby_hatii` 維持無專屬卡不虛構。
  - **E3 補齊「玩家對怪物冰凍（`freeze`）」**：沿用 `entities/status-effect` 的冰凍基準時長（2.0 s）與抗性／免疫規則（頭目與不死屬性／種族免疫），怪物冰凍期間停止移動與攻擊且**受擊不會解除**；場景顯示頭頂冰凍圖示 `❄` 與淡藍著色。
  - **#4318 冰暴騎士卡片（Stormy Knight Card，武器，Tier 3，由 `stormy_knight` 掉落）**：
    - RO 原作依據（iRO Wiki / RateMyServer / roidv.com）：武器插槽；物理攻擊時 20% 機率令敵人冰凍、2% 機率自動施放暴風雪 Lv 1。
    - 實作：`statusInflicts: [{ statusId: 'freeze', chance: 0.2 }]`（攻擊時 +20% 機率令目標冰凍）。
    - **缺少（不做、不捏造替代數值）**：攻擊時 2% 自動施放暴風雪 Lv 1（新版無卡片自動施放主動技能機制）。
  - **#4324 卡崙卡片（Garm Card，鎧甲，Tier 3，由 `hatii` 掉落）**：
    - RO 原作依據（iRO Wiki / RateMyServer / roidv.com）：鎧甲插槽；受到近戰物理攻擊時 50% 機率令攻擊者冰凍；與卡崙寶寶卡片搭配套裝時機率提升。
    - 實作：`statusOnHitTaken: [{ statusId: 'freeze', chance: 0.5, melee: true }]`（僅在怪物近戰命中玩家結算時判定，遠程與頭目招式不觸發）。
    - **缺少（不做、不捏造替代數值）**：與卡崙寶寶卡片的套卡連動效果。

| 怪物 | 等級 | HP | 攻擊 | RO 屬性／種族／體型 | 數值依據 |
|---|---:|---:|---:|---|---|
| 邪惡薑餅人（`cookie`） | 71 | 21,200 | 94 | 聖 1／人形／小 | 接在獸人村 `orc_zombie`（Lv 64，HP 19,800，攻 86）與 `orc_archer`（Lv 67，攻 90）之後 |
| 聖誕哥布靈（`christmas_goblin`） | 72 | 22,400 | 96 | 風 1／人形／中 | 接在 `cookie` 之後，中高速（118）前段波次主力 |
| 邪惡禮盒（`myst_case`） | 73 | 24,200 | 99 | 無 1／無形／中 | 偏慢高血量厚箱定位（速 92） |
| 玩具士兵（`cruiser`，遠程） | 75 | 23,000 | 102 | 無 2／無形／中 | 遠程火槍步兵，沿用原作箭矢投射物（`range: 400, cd: 3.0, fx: 'fx_arrow', arrow: 600`） |
| 雪獸（`siroma`） | 76 | 25,600 | 104 | 水 3／無形／小 | 進入後段冰雪波次，中高速水 3 屬性 |
| 蓋俄斯提（`gazeti`，遠程） | 77 | 24,800 | 106 | 水 2／惡魔／中 | 遠程寒霜法師，沿用原作地面預警施法（`range: 380, cd: 3.2, warn: 1.1, radius: 42, fx: 'fx_hydra_atk'`） |
| 寒冰巨人（`ice_titan`） | 79 | 30,500 | 112 | 水 3／無形／大 | 末段大型重裝冰雪怪（HP 約為同波 `siroma` ×1.19） |
| 卡崙寶寶（`baby_hatii`，Mini 3:30） | 76 | 820,000 | 112 | 水 2／動物／中 | 接在獸人村 `high_orc`（Lv 68，HP 720,000，攻 102）之後上調 |
| 卡崙（`hatii`，高階 Mini 6:30） | 78 | 1,450,000 | 128 | 水 4／動物／大 | 高階中後段冰雪頭目，承上啟下銜接 10:00 MVP |
| 冰暴騎士（`stormy_knight`，MVP 10:00） | 80 | 5,800,000 | 154 | 風 4／無形／大 | 接在獸人村 `orc_hero`（Lv 70，HP 4,750,000，攻 138，EXP 3,100）等比延伸（×1.22 HP、+16 攻、EXP 3,700） |

- **新頭目招式設計（`src/widgets/battle-arena/model/boss-runtime/toy-factory-attacks.ts`，沿用 `cast.ts` 原語）**：
  - **冰暴騎士（`stormy_knight`，4 招）**：
    1. `Ventisca`（暴風雪）：CD 11 s、射程 700、持續 3.6 s 緩速漩渦（半徑 270、緩速 35%、每 0.6 s 0.55×）＋9 道隨機落點冰霜打擊（半徑 82、預警 1.1 s、1.7×、命中 `1/3` 基礎機率施加 E3 冰凍，依據 RO 暴風雪第 3 次命中必凍換算每次命中約 1/3 機率）；對照 `baphomet` `Tormenta oscura`（CD 10 s、12×1.8）。
    2. `Nova gélida`（冰凍新星）：CD 9 s、射程 320、自身內圈 `0→180` 與外環 `180→340` 兩段環形波（間隔 0.45 s、預警 1.05 s、2.3×、命中 `50%` 基礎機率施加 E3 冰凍，依據 RO 冰凍新星 Lv 1=38%–Lv 10=83% 採中段 50%）；對照 `kraken`／`strouf` `ringWaves` 升級至 Tier 3。
    3. `Corte vendaval`（烈風斬）：CD 7 s、射程 300、半徑 290／半角 0.7 扇形（預警 0.9 s、2.6×、命中擊退 140）；對照 `baphomet` `Guadaña`（CD 6 s、2.8×）與 `orc_hero` `Hachazo`（CD 6 s、2.6×）。
    4. `Carga de ventisca`（寒風突擊）：CD 9 s、射程 560、560×110 直線衝鋒（預警 0.95 s、2.5×、沿途 3 段霜爆與命中緩速 40%）；對照 `baphomet` `Embestida`（CD 8 s、2.6×）。
  - **卡崙（`hatii`，3 招）**：
    1. `Lanza de hielo`（冰箭連發）：CD 7 s、射程 620、5 發追蹤圓形落點（半徑 68、間隔 0.24 s、預警 0.95 s、1.6×、命中緩速 35%；RO 冰箭術不會冰凍，故維持緩速）；對照 `osiris` `Maldición de la momia`（CD 9 s、8×1.7）。
    2. `Estallido glacial`（寒霜衝擊）：CD 10 s、射程 280、自身半徑 240 圓形冰爆（預警 1.3 s、2.3×）並留存 3.2 s 緩速漩渦（半徑 220、0.45×／0.6 s）；對照 `orc_hero` `Grito de guerra`（CD 11 s、2.4×）。
    3. `Salto glacial`（冰狼撲擊）：CD 9 s、射程 500、`jumpTo` 落點半徑 130（預警 1.2 s、2.4×、命中緩速 40%）；對照 `orc_hero` `Salto del héroe`（CD 9 s、2.6×）。
- **`xmas` 地圖渲染檢核與修正**：
  - 全部 134 張 3D 模型貼圖（`models/t0.png`–`t133.png`）逐像素檢核皆無全黑貼圖（0 張）。
  - `map.json` 啟用 `"texturedWalls": true`（224 面非平坦牆使用地面圖集與光照圖）與 `"clipWaterToTerrain": true`（水面裁切至 865 個有效低窪水域格）。
  - 來源 `minimap.png`（512×512）與 `walk.bin` 方向一致（可行走格 87.1% 亮雪地，起點 `[150, 195]` 為不透明亮灰紫 `RGBA(135, 124, 130, 255)`），直接沿用。

## 7. 使用者決定與偏離原作

| 日期 | 需求 | 和原作差異 | 實作 commit | 狀態 |
| --- | --- | --- | --- | --- |
| 2026-12-07 | 依台灣 RO 官網「版本介紹」製作關卡。第一批包括夢羅克金字塔、普隆德拉迷宮、獸人村與玩具工廠。 | 新增 E6 關卡。E6 金字塔後續改由 1.2.0 原生金字塔提供。 | [8e1fd4e](https://github.com/sugky7302/ro-survivors/commit/8e1fd4e76f43ca42136d8c9c36a9c806f243064f)、[8f661f8](https://github.com/sugky7302/ro-survivors/commit/8f661f8745e32aee4605a810d15b21110a4314b7)、[dc4e028](https://github.com/sugky7302/ro-survivors/commit/dc4e0283f74a12bf762695cf413f4fb75be67ca7)、[39633db](https://github.com/sugky7302/ro-survivors/commit/39633db4f978d3e8abed0835a96597478f116b59)、[f2263eb](https://github.com/sugky7302/ro-survivors/commit/f2263eb1e2394fc9a845e2306ab6b86d06e6e5df)、[339eab9](https://github.com/sugky7302/ro-survivors/commit/339eab9180ffb72474f262da03abd60ac0f00fcc) | 已完成（首批） |
| 2026-12-07 | 補齊擴充頭目的掉落預覽，以及冰暴騎士和卡崙的卡片與冰凍效果。 | 新增擴充頭目及其 RO 掉落和效果。 | [f6ca2ea](https://github.com/sugky7302/ro-survivors/commit/f6ca2eaf25c35c2f92caa68c8f72c82acb26b40f)、[842e078](https://github.com/sugky7302/ro-survivors/commit/842e078308888e6881821e5159a7f4ff6962a7f4)、[d5c4ffe](https://github.com/sugky7302/ro-survivors/commit/d5c4ffe4b13840a90bc3baa785670959abc05124) | 已完成 |
| 2026-12-08 | 使用原生夢羅克金字塔。擊敗哥布林之王且裝備分數達 370 後開放。 | 原生金字塔取代 E6 版本，並移出擴充開關。 | [339eab9](https://github.com/sugky7302/ro-survivors/commit/339eab9180ffb72474f262da03abd60ac0f00fcc) | 已完成（U1） |
| 2026-12-09 | 顯示玩具工廠冰暴騎士暴風雪的完整預警。 | 在現有霜擊落點之外，顯示第一波漩渦傷害的範圍與爆發。 | 待提交 | 已交件（第 263 批） |
