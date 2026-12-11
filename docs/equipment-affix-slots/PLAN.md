# 裝備部位詞綴設計規格

第 321 批，2026-12-09。程式盤點基準為 `69bc0dc7`。以下權重、數值與推出順序是首版建議。使用者已確定的分配規則見第 1 節。

## 1. 目標與已確認規則

- 讓玩家從部位看出掉落的用途。武器強化輸出，護甲提供生存，飾品補暴擊率或尋寶。戰鬥內的升級卡維持當局成長。
- 新生成裝備的直接暴擊詞綴中，武器只出暴擊傷害，暴擊率只出在飾品。護甲不生成貫穿或尋寶率。第 3 節列出隨機池和固定效果的適用方式。
- 使用者回報的史詩「體力之天使之守護」同時有 +1% 貫穿與 +3% 尋寶率。前者來自舊制第 3 欄，後者來自第 4 欄。舊品保留，之後的新護甲走部位池。

## 2. 同類遊戲的部位分工

| 遊戲 | 可查證的分工 | 本作可用原則 |
| --- | --- | --- |
| Path of Exile 1 | 魔法最多各 1 條前綴與後綴，稀有最多各 3 條。官方 3.16 以護甲型胸甲和盾的物理減傷後綴、腰帶藥劑池，以及高物品等級的高階詞綴作例。3.30 在該版掉落改動把詞綴種類的出現率和階級評級分開。 [物品概覽](https://www.pathofexile.com/item-data) · [詞綴表](https://www.pathofexile.com/item-data/mods) · [3.16](https://www.pathofexile.com/forum/view-thread/3186390) · [3.30](https://www.pathofexile.com/forum/view-thread/4013680) | 底材類型先限定可抽效果，再分別決定出現率與數值。保留本作的既有詞綴欄數。 |
| Diablo II 經典版 | 可用前綴和後綴依底材及詞綴等級篩選。稀有品每組前綴或後綴限一條。高階力量與敏捷有不同的底材清單。聖騎士盾也有依物品等級分流的固有效果。 [魔法物品](https://classic.battle.net/diablo2exp/items/magic.shtml) · [前綴](https://classic.battle.net/diablo2exp/items/magic/pre.shtml) · [後綴](https://classic.battle.net/diablo2exp/items/magic/suf.shtml) · [聖騎士盾](https://classic.battle.net/diablo2exp/items/normal/paladinshields.shtml) | 底材的固有定位與隨機效果分開。用同類互斥避免一件裝備堆相同詞綴。 |
| Diablo III 的 Loot 2.0 | 直接影響強度的主要屬性和金幣、拾取等次要屬性分開。Smart Loot 依角色偏好主屬性。部分職業專用底材排除不適合的屬性。官方手套與戒指各有明列暴擊率的例子。既有物品保留。 [Loot 2.0](https://news.blizzard.com/en-gb/article/12671560/patch-2-0-1-now-live) · [手套](https://eu.diablo3.blizzard.com/en-gb/item/gloves/) · [戒指](https://us.diablo3.blizzard.com/en-us/item/ring/) | 主屬性做小幅偏重。尋寶可以佔用其他效果的位置。既有裝備繼續按原規則結算。 |
| Diablo IV | 官方 2.5 版把生命回復的不同強度分到不同部位。1.0–1.2 曾更新特定職業武器詞綴。3.1 版部分獨特裝備保證主要核心屬性。Legendary Aspect 可依類別限制部位，Hulking Aspect 有具名部位移動實例。第四季把傳奇能力收進力量聖典，當季也縮減掉落詞綴行數。 [2.5](https://news.blizzard.com/en-us/article/24244466/diablo-iv-patch-notes-2-5) · [1.0–1.2](https://news.blizzard.com/en-us/article/24092662/diablo-iv-patch-notes-1-0-1-2) · [3.1](https://news.blizzard.com/en-us/article/24287406/diablo-iv-patch-notes-3-1) · [Hulking Aspect](https://news.blizzard.com/en-gb/article/24092663/diablo-iv-patch-notes-1-0-1-2) · [Loot Reborn](https://news.blizzard.com/en-us/article/24077223/galvanize-your-legend-in-season-4-loot-reborn) | 一般數值和特殊能力各有資格。先讓掉落容易比較，再把微調交給鍛造。 |
| Last Epoch | 標準裝備最多 2 前綴與 2 後綴。開發者曾把職業技能詞綴分配到該職業的胸甲、頭盔或 Relic。常規鍛造可做 T1–T5，T6／T7 為掉落詞綴，至少一條即屬 Exalted。Idol 有獨立格及尺寸限制，Omen Idol 後續加入明列例外。 [部位開發文章](https://forum.lastepoch.com/t/affixes-defenses-and-minions/29539) · [詞綴與層級](https://support.lastepoch.com/hc/en-us/articles/46361996533147-Affixes) · [Exalted](https://support.lastepoch.com/hc/en-us/articles/46363247127963-What-do-item-colors-mean) · [Idol](https://forum.lastepoch.com/t/beta-0-7-6-patch-notes/17347) · [Omen Idol](https://forum.lastepoch.com/t/last-epoch-shattered-omens-patch-notes/80571) · [重鑄材料指南](https://support.lastepoch.com/hc/en-us/articles/46361877750043-Runes-and-Glyphs) | 掉落與同類重鑄可共用部位資格。保留本作已定的品質層級。 |

其他遊戲的例子依所引版本解讀。暴擊傷害與暴擊率的分配是本作的使用者決定。在倖存者類的取捨上，沿用現有少量詞綴欄位，先讓玩家從武器、護甲和飾品辨識用途。詳細權重供比對或驗證。一般提示以短動詞、現有品質及直接數值呈現。局外裝備先決定起點，局內升級卡再提供變招。 [本專案的倖存者類比較](../equipment-affixes/RESEARCH.md#倖存者類)

## 3. 裝備部位與候選權重

`GearSlotKind` 有九種。角色欄位有十格，因 `acc1` 和 `acc2` 共同使用 `acc` 池。盾牌與武器獨立。雙手武器仍屬 `weapon`。底材有多個覆蓋欄位時，以裝備目錄的 `slot` 為準。 [部位識別碼](../../ro-survivors-ng/src/entities/item/model/item-identifiers.ts)

### 3.1 一般掉落

維持舊制品質欄數。普通 0 條，優秀 1 條主屬性，稀有 1 條主屬性及 1 條功能詞綴，史詩以上 2 條主屬性及 2 條功能詞綴。傳說與聖物另附既有普攻效果。表中第 3、4 欄沿用原來的抽取位置，兩欄均依部位決定候選。 [欄數與詞綴表](../../ro-survivors-ng/src/entities/item/data/rarity.data.json) · [一般掉落](../../ro-survivors-ng/src/widgets/battle-arena/model/loot/loot-system.ts)

STR、AGI、VIT、INT、DEX、LUK 在每個部位都是主屬性候選。表內偏重項各為權重 2，其餘各為 1。武器依現有武器類型分偏重項。法杖與書沿用 `MAGIC_WEAPON_TYPES`，偏 INT、DEX。弓、手槍、步槍、霰彈槍、手裏劍、樂器及鞭偏 DEX、AGI。其他武器和缺少類型的底材偏 STR、AGI。類型取自底材，篩選不讀目前角色或撿取者。可在帳號內把裝備交給其他角色。

| 裝備部位 | 主要用途 | 偏重主屬性 | 第 3 欄與權重 | 第 4 欄與權重 |
| --- | --- | --- | --- | --- |
| 武器 `weapon` | 輸出及施放 | 依前段武器類型 | 暴擊傷害 4、冷卻 3、貫穿 2、範圍 1 | 暴擊傷害 3、冷卻 2、範圍 2、貫穿 1、詠唱加速 1 |
| 盾牌 `shield` | 生存、格擋系技能 | VIT、STR | 護甲 4、最大 HP 3、迴避 1 | 最大 HP 4、護甲 3、迴避 2、傷害減免 1 |
| 護甲 `armor` | 承傷 | VIT、STR | 護甲 5、最大 HP 3、迴避 1 | 最大 HP 5、護甲 3、迴避 1、傷害減免 1 |
| 頭飾上段 `head_top` | 施放與首要防護 | INT、VIT | 冷卻 4、範圍 3、最大 HP 1 | 最大 HP 4、迴避 2、範圍 1 |
| 頭飾中段 `head_mid` | 技能輔助 | INT、DEX | 範圍 4、冷卻 3、迴避 1 | 最大 HP 3、範圍 2、迴避 1 |
| 頭飾下段 `head_low` | 小幅生存 | VIT、LUK | 最大 HP 3、迴避 2、範圍 1 | 最大 HP 4、迴避 2 |
| 披肩 `garment` | 迴避與機動 | AGI、VIT | 迴避 4、護甲 2、最大 HP 2 | 迴避 4、護甲 3、移動速度 2 |
| 鞋 `shoes` | 移動與迴避 | AGI、DEX | 移動速度 4、迴避 3、最大 HP 1 | 移動速度 5、迴避 3、最大 HP 2、拾取半徑 1 |
| 飾品 `acc` | 暴擊率與物資 | LUK、DEX | 暴擊率 5、範圍 2、冷卻 2、尋寶率 1 | 尋寶率 4、最大 HP 3、暴擊率 2、範圍 1 |

- 暴擊率 `crit`、暴擊傷害 `critDmg`、最大 HP `hp`、護甲 `armor`、迴避 `flee`、移動速度 `spd`、範圍 `area`、冷卻 `cd`、詠唱加速 `cast`、貫穿 `pierce`、尋寶率 `discovery`、拾取半徑 `pickup`、傷害減免 `damageReduction`。`cd` 使用現有加速點數。貫穿只對 `PIERCE_ELIGIBLE_WEAPON_TYPES` 開放，沿用武器資格。兩個飾品欄各自產生裝備，同一件飾品最多一條直接暴擊率。LUK 的既有戰鬥換算繼續作用。
- 先篩選部位、底材資格、品質和重複項，再按剩餘候選的整數權重抽取。單項機率為 `該項權重 ÷ 合格權重總和`。同件同效果與同目標只能出現一次。主屬性兩欄也不重複。例如可貫穿武器的第 3 欄暴擊傷害機率是 4/10。抽中後第 4 欄排除暴擊傷害。無貫穿資格時先排除貫穿，再用總重 8 計算第 3 欄。空池屬資料錯誤，發布驗證須阻止啟用。
- 首版不新增全域 `ilvl` 門檻。一般裝備的詞綴強度仍由 T1／T2／T3 決定，品質決定欄數。`ilvl` 目前由撿取時的局內等級填入。以其改變候選會讓同階關卡較晚撿取的裝備佔優，先維持現有用途。方案 C 由品質另外決定詞綴層級。

#### 3.1.1 第 371 批裁決（版本 2）

上表同時保留版本 1 的權重紀錄。版本 2 從頭飾上、中、下段的第 3、4 欄移除迴避。其餘候選保留權重。若原欄位已無合格的功能效果，改用該部位未抽過的主屬性，保留 2:1 偏重。

傳說及聖物的武器與飾品繼續給予普通攻擊加成。其他部位將該條換成一次額外抽取。先合併本部位第 3、4 欄的合法功能候選。同一效果取兩欄中的較高權重。若功能候選用完，從該部位的主屬性池補足。兩種抽法皆排除已用效果並沿用一般詞綴數值。

### 3.2 既有底材的內建效果

部位限制管制新裝備直接給出的固定、稀有隱性與隨機詞綴。卡片、寶石、符文、角色屬性、天賦與套裝效果走各自的資格。例如，舊目錄的拳刃 `1250` 有固定暴擊率，擊刺長劍 `1110` 有稀有隱性暴擊率。舊實例按原目錄結算。新版本實例應以版本化底材對照套用合法效果。 [固定及隱性目錄](../../ro-survivors-ng/src/entities/item/data/equipment.data.json) · [效果合流](../../ro-survivors-ng/src/entities/item/model/gear-effects.rules.ts)

建議逐件核對並列出替換表。武器的直接暴擊率改成相近 GS 的暴擊傷害，其他非飾品改成該部位的合法固定詞綴。護甲上若有內建貫穿或尋寶，也用同方式改成生存詞綴。替換只對新版本底材生效。新手、商店和固定獎勵如使用同一底材，也走該版本的固定效果，並維持原獎勵品質與條數。發布前檢查所有新版本來源及罕見底材的直接效果。

版本 2 的頭部底材若有直接迴避效果，包括版本 1 換算的迴避，則改用相同百分比的範圍。卡片、寶石、符文及其他來源依各自規則結算。

第 323 批把九部位池及固定替換放入 [部位詞綴資料](../../ro-survivors-ng/src/entities/item/data/affix-slots.data.json)。換算比率以近似相同 GS 為目標。先按部位及底材資格篩選，再排除與固定效果相同的隨機候選。披肩 `2515` 已有移速和迴避。當品質包含第四欄時，第三欄保留第四欄唯一合格的護甲效果。披肩 `20813` 既有固定及隱性回復照目錄分別結算，隨機詞綴不再加上同名效果。

| 部位 | 舊固定或隱性效果 | 新生實例的替換 |
| --- | --- | --- |
| 武器 | 直接暴擊率 | 暴擊傷害，原值 × 3.6 |
| 頭飾上段 | 直接暴擊率 | 冷卻縮減，原值 × 0.72。底材 `2234` 已有冷卻縮減，改為範圍，原值 × 1.8 |
| 頭飾中段 | 直接暴擊率、暴擊傷害 | 分別改為冷卻縮減 × 0.72、迴避 × 0.2273 |
| 頭飾上段及中段 | 尋寶率 | 範圍，原值 × 0.8 |
| 護甲 | 直接暴擊率、尋寶率 | 分別改為傷害減免 × 0.72、最大 HP × 320 |
| 披肩 | 直接暴擊率 | 迴避，原值 × 0.8182 |

### 3.3 方案 C 的固定與隨機詞綴

武器、盾牌、護甲、披肩、鞋是目前 `isForgeBase` 支援的部位。頭上、頭中、頭下、飾品先只用一般掉落表。鞋等部位的開孔與可精煉資格仍由既有規則決定。圓盾 `2104` 維持首批測試掉落。 [鍛造資格與候選](../../ro-survivors-ng/src/entities/item/model/forge.rules.ts) · [方案 C 的品質表](../equipment-affixes/PLAN.md#21-詞條與開孔資格)

| 方案 C 部位 | 建議固定次序，取有效品質需要的前 N 條 | 特殊候選族 |
| --- | --- | --- |
| 武器 | 近戰 STR、AGI、DEX。遠程 DEX、AGI、STR。施法 INT、DEX、VIT | 稀有開職系主動技能。史詩開元素。傳說開適用的範圍與冷卻。神兵開可用召喚或治療 |
| 盾牌 | VIT、護甲、最大 HP | 沿用已登錄的盾系技能和元素。神兵開適用召喚或治療 |
| 護甲 | 最大 HP、護甲、VIT | 基礎生存池 |
| 披肩 | AGI、迴避、護甲 | 基礎生存與移動池 |
| 鞋 | 移動速度、AGI、迴避 | 基礎移動池 |

- 隨機基礎池使用同部位的主屬性權重，加上第 3、4 欄的聯集。同名效果取兩欄中較大權重。排除整個固定詞綴次序，讓後續品質升階新增固定詞綴時無須替已選的隨機詞綴換名。特定底材若另有相同直接效果，依底材資料避免同件重複。
- 每個已開放且有合法目標的特殊候選族給總權重 2。族內目標平分權重。增加元素或技能數量時，該族的整體比重維持相同。套用品質限制和特殊額度，再從相容職系、武器與實際技能能力篩選目標。限定形態或能力的效果沿用[逐技能資格與上限](../equipment-affixes/PLAN.md#6-技能標籤數值上限與局內分工)。
- 品質條數、特殊額度、I–IV 層級與 75/25 低高層擲值沿用方案 C。固定條數依品質為 1／1／1／2／2／2／3／3，隨機條數為 0／1／2／2／3／4／4／5。稀有及史詩最多 1 條特殊，傳說起最多 2 條。每個開放底材都要在全部可達品質通過候選數驗證。若底材因固定效果或武器資格排除候選，先確認每次重鑄仍有三個合法選項。只開放通過驗證的新版本底材，其餘保留一般掉落。操作前檢查合法選項，候選不足時保留資源。

## 4. 數值與裝備分數（GS）

程式已有 `critMult` 戰鬥欄位、稀有隱性 `critDmg` 與顯示 key `equipment.affix.critMult`。一般裝備副屬性表目前只有 `crit → critChance`。新增明確的隨機詞綴 stat `critDmg → critMult`，可與同名隱性效果識別共用名稱，並維持來源區別。`+6` 百分點保存為 `0.06`，對既有暴擊倍率做加法。例如 1.60 變 1.66，暴擊率不變。既有暴擊溢出公式使用累加後倍率。 [目前副屬性表](../../ro-survivors-ng/src/entities/item/data/rarity.data.json) · [戰鬥屬性](../../ro-survivors-ng/src/widgets/battle-arena/model/player/player-init.ts) · [顯示](../../ro-survivors-ng/src/entities/item/model/gear-affix-lines.ts)

| 效果 | 一般裝備 T1／T2／T3 的 +0 基準 | 方案 C 數值層級 I／II／III／IV |
| --- | --- | --- |
| 暴擊傷害 `critDmg` | +3／6／9 百分點 | +3–4／5–7／8–10／11–14 百分點 |
| 暴擊率 `crit` | +1／2／3 百分點 | +1／2／3／4 百分點。保留給日後支援鍛造的飾品 |
| 貫穿 `pierce`、迴避 `flee` | 各 +1／2／3 百分點 | 各 +1／2／3／4 百分點 |
| 冷卻 `cd`、詠唱加速 `cast` | 各 +1／2／3 點 | 各 +1–2／3–4／5–6／7–8 點 |
| 範圍 `area`、移速 `spd`、拾取半徑 `pickup` | 各 +1／2／3% | 各 +2–3／4–5／6–7／8–9% |
| 傷害減免 `damageReduction` | +1／2／3 百分點 | +1／2／3／4 百分點 |
| 尋寶率 `discovery` | +3／6／9 百分點 | +2–3／4–5／6–7／8–9 百分點。保留給日後支援鍛造的飾品 |
| 主屬性、最大 HP、護甲 | 沿用 `getLegacyDropAffixValue` | 沿用方案 C 的整數與護甲一位小數區間 |

一般裝備沿用舊精煉乘數。方案 C 的詞綴依有效品質及保存分位取值，精煉倍率只作用於基礎攻防。一般傷害、暴擊率、暴擊倍率等沿用當前戰鬥結算。首版以單件唯一效果與部位控制數量，再以配裝樣本驗證高暴擊和溢出。卡片等其他來源同樣參加既有戰鬥公式。

`cast` 和 `pickup` 沿用既有相容鍵及單位。拾取半徑以基準半徑 130 換算，區別於尋寶率。新開放的隨機傷害減免重用現有 `damageReduction` 結算、全域減免上限、顯示 key 及 GS 權重 250。

GS 使用已存在的 `critMult` 權重 50。+6 百分點對單件未四捨五入的本體分貢獻 3 分，之後照常四捨五入及計入雙手武器補償。`critChance` 維持 150，依職業成長類別可覆寫為 180。新裝備因抽到不同效果可能有不同 GS。舊裝備的基底效果、詞綴數值、權重、精煉倍率與分數都用原規則。轉換才按新實例重新算分，並保留既有合格關卡門檻。 [GS 屬性權重與分數](../../ro-survivors-ng/src/entities/item/model/gearscore.rules.ts) · [轉換及門檻](../equipment-affixes/PLAN.md#7-舊裝備與存檔)

## 5. 詞綴產生路徑盤點

| 路徑 | `69bc0dc7` 的行為 | 分部位實作落點 |
| --- | --- | --- |
| 怪物、Mini、MVP、關卡與塔掉落 | 先決定底材及品質。`collectPickup` 撿取裝備時才呼叫 `rollDroppedGearInstance`。一般掉落取 `rarity.data.json` 的主屬性及兩個共用池。`getOffensiveAffixPool` 對護甲或合格武器加入貫穿。T3 品質擲骰屬上游步驟。 | `rollDroppedGearInstance` 依開局規則選舊池或部位池。保留掉率、品質及卡片孔規則。 [掉落產生](../../ro-survivors-ng/src/widgets/battle-arena/model/loot/loot-system.ts) · [撿取與保存](../../ro-survivors-ng/src/widgets/battle-arena/model/simulation/battle-pickup-collection.ts#L183) |
| 方案 C 圓盾試行掉落 | `rollDroppedGearInstance` 先呼叫 `rollForgePilot`。試行資料指定 `2104`。`rollChoices` 目前讀共同基礎池與盾牌特殊池，`materializeForge` 另外生成固定詞綴。 | 把底材 ID 與規則版本傳至固定與隨機詞綴處理。通過試行開關與資格才走方案 C。 [試行資料](../../ro-survivors-ng/src/entities/item/data/forge-tables.data.json) · [試行產生器](../../ro-survivors-ng/src/entities/item/model/forge.rules.ts) |
| 舊制精煉 | `performLocalRefine` 的鐵匠流程結算成功、失敗與既有詞綴乘數。舊制跨等級無新增詞綴。 | 沿用原精煉行為。既有隨機詞綴照所屬版本解讀。 [精煉規則](../../ro-survivors-ng/src/entities/item/model/refine.rules.ts) · [鐵匠入口](../../ro-survivors-ng/src/widgets/blacksmith/model/blacksmith.rules.ts) |
| 方案 C 精煉跨門檻 | `attemptForge` 跨品質時以 `forgeChoices` 保存三候選。`selectForgeAffix` 選已存候選。轉換時若尚有空欄，會再產生下一欄候選。 | 依該件規則及部位產生。品質提升只改原有效果的數值層級。已保存的候選沿用原始規則。 [精煉與選詞](../../ro-survivors-ng/src/entities/item/model/forge.rules.ts) |
| 方案 C 單條重鑄（介面稱重擲） | `beginForgeReroll` 排除其他已選詞綴後生成三個候選。`finishForgeReroll` 換入選定結果。鎖定控制重擲資格。 | 掉落與重鑄共用合法池。候選不重複、不跨部位。原詞綴另外保留供玩家選擇。保持成本與成功換詞次數。 [重鑄與鎖定](../../ro-survivors-ng/src/entities/item/model/forge.rules.ts) |
| 舊品主動轉換 | `previewForgeConversion` 的舊詞綴對應使用試行盾牌清單。`confirmForgeConversion` 建立方案 C 實例並生成空欄候選。角色背包也用同一函式預覽。 | 預覽列出允許保留、因部位不符排除、數值變動、返還鑲嵌物與 GS 差異。確認後才寫入新版本，缺欄沿該部位三選一。 [轉換規則](../../ro-survivors-ng/src/entities/item/model/forge-conversion.rules.ts) · [背包預覽](../../ro-survivors-ng/src/widgets/character-panel/ui/inv-tab.component.ts) |
| 建角與武器商 | `assignStarterGear` 直接建立新手裝備。`buyArmoryStarterWeapon` 發放指定新手品。兩者都沒有隨機詞綴。 | 保留原卡片孔及綁定。若有更新固定效果的底材，依第 3.2 節處理新發放實例。 [建角](../../ro-survivors-ng/src/pages/character-select/model/roster-progress.ts) · [武器商](../../ro-survivors-ng/src/pages/plaza/model/armory.rules.ts) |
| 道具商、鐵匠材料、珠寶匠、活動 | 道具商購買礦石並出售庫存。珠寶匠鑲嵌、拆卸或處理既有鑲嵌物。節慶及特殊副本有材料、外觀與卡片來源。這些入口沒有裝備隨機詞綴產生器。 | 這些入口維持既有獎品與交易。將來若販售或贈送帶隨機詞綴的裝備，送到版本化產生器。 [道具商](../../ro-survivors-ng/src/features/npc-shop/model/shop.ts) · [珠寶匠](../../ro-survivors-ng/src/widgets/jeweler/ui/jeweler-dialog.component.ts) · [節慶](../../ro-survivors-ng/src/widgets/festival/model/festival.rules.ts) · [特殊副本](../../ro-survivors-ng/src/widgets/special-dungeons/model/special-dungeons.rules.ts) |
| 劇情與試煉獎勵 | `storyPayout` 建立指定武器或城堡徽章。`promotionTrialGear` 給指定第 2 階普通練習底材。`RunProgress` 把它們轉成倉庫格式。來源只給底材、階級、品質或已保存的詞綴。 | 保持固定獎勵內容與一次性旗標。另以第 3.2 節檢查底材固定效果。使用新規則的來源隨獎勵保存版本。 [故事獎勵](../../ro-survivors-ng/src/features/run-progress/model/story-rewards.ts) · [試煉](../../ro-survivors-ng/src/features/run-progress/model/promotion-trial.ts) · [結算](../../ro-survivors-ng/src/features/run-progress/model/run-progress.ts) |
| 戰利品結算、讀檔修補與匯出 | `RunProgress` 將已有詞綴寫入帳號。另有 `settleRunLoot` 純轉換。倉庫載入會把已存零值修補為規格下限。`forge-projection.rules.ts` 的共用池只用於原作 v1 形狀轉換。 | 結算只傳遞已決定的詞綴及版本。零值修補按來源版本，合規篩選不可拿來刪舊裝備效果。原作 v1 保留獨立投影表。 [舊轉換入口](../../ro-survivors-ng/src/features/settle-run/model/settle-run.ts) · [零值修補](../../ro-survivors-ng/src/entities/item/model/gear-affix-repair.rules.ts) · [相容投影](../../ro-survivors-ng/src/entities/item/model/forge-projection.rules.ts) |
| 開發者測試道具 | 戰鬥作弊 `item` 指令直接建立普通底材，沒有隨機詞綴。作弊進度另分流。 | 測試詞綴則明確指定產品產生器及版本，結算依原規則排除作弊。 [戰鬥測試指令](../../ro-survivors-ng/src/widgets/battle-arena/model/simulation/battle-test-actions.ts#L64) |

品質各管欄數，部位各管候選，來源各管是否生成詞綴。建議資料使用 `entities/item` 的 JSON、Zod 與單一公開查詢入口。戰鬥、鐵匠與轉換只傳現有底材 ID、有效品質、來源版本和 RNG。預覽與正式寫入共用規則。存取和扣款保留在原入口。

## 6. 與其他裝備系統的分工

- 品質與精煉採[方案 C](../equipment-affixes/PLAN.md#3-精煉至-15)的八個品質及 +4／+7／+10／+12／+14／+15 六個門檻。新增欄才開啟三選一。已開孔、已鑲嵌物、鎖定、已保存候選、失敗保底與費用沿用既有資料和操作。若新規則底材有未完成候選，匯入和續玩從該候選接續。
- 技能詞綴先依部位及品質篩選。元素用實際傷害元素，範圍與冷卻要有對應技能能力，召喚與治療按事件結算。沿用方案 C 已定的裝備傷害 +35%、範圍 +30%、冷卻縮減 20%、治療 +20% 及發數限制。暴擊倍率使用全域暴擊流程。首版維持額外主投射物的配方資格。 [技能預算](../equipment-affixes/PLAN.md#62-逐技能上限)
- 卡片的掉落、效果、可鑲部位與孔位照舊。寶石、符文及符文之語仍以相容部位、品質、孔位和配方判定。套裝的件數及固定效果走套裝定義。若新增套裝效果另立規格，並在提示列出啟動條件。列表將隨機詞綴、底材固定效果和鑲嵌效果用既有來源識別呈現。 [孔位與符文](../equipment-affixes/PLAN.md#4-鐵匠與鑲嵌操作)

## 7. 既有裝備、續玩、重播及備份

### 7.1 裝備實例與分數

新生成的一般裝備記錄 `affixPoolRules: 2`。值 1 是第 323 批部位池，缺欄時使用更早的共用池。裝備實例的旗標控制詞綴規則，鍛造狀態的版本繼續管理存檔結構。以同一版本讀底材固定效果、已保存詞綴、GS 和詞綴修補。對已存在的舊品，包括既有方案 C 實例，保留 `uid`、底材、效果、數值、品質、精煉、孔位、鎖定與候選。舊方案 C 繼續使用它原本的選詞及重鑄表。這會讓舊裝備仍可使用獨有組合，單機請保留其養成價值。

玩家主動轉換時，預覽新部位可保留的效果與新 GS。違反部位規則的舊隨機效果不可直接搬入新池。依舊制數值轉換表保留合法效果的擲值分位，空欄逐一選擇。取消或儲存失敗時保留原品與庫存。採方案 C 的既有關卡門檻保留做法。舊方案 C 的跨版本轉換待另案，現有升階照舊。

### 7.2 戰鬥快照與塔樓重播

在新局把 `affixPoolRules: 2` 鎖入戰鬥設定，並保存進 `RunSnapshotV1` 與無盡之塔本機重播。處理比照 `earlyExpRules`、`meatPickupRules`。值 1 或缺欄的續玩和重播各自使用當時的掉落演算法，保留原候選順序與 RNG 呼叫次數。已拾取的 `runLoot` 以原資料讀回。未拾取的地面裝備在原局版本下產生詞綴。新版重播按錄製版本和種子執行。新版續玩及重播以 `affixLoadout` 保存入場實例、穿戴參照、孔位和選用的符文之語。`build.equippedItemIds` 繼續提供底材摘要。舊重播保留現有配裝讀取方式，無法從過去未保存的裝備 ID 還原詞綴。 [續玩格式](../../ro-survivors-ng/src/entities/run-session/model/run-snapshot.ts) · [重播讀取](../../ro-survivors-ng/src/entities/tower/model/local-replay.ts) · [戰鬥版本接線](../../ro-survivors-ng/src/pages/battle/ui/battle.page.ts)

新規則把候選順序、過濾、擲值次數與 RNG 來源固定在版本內。未知新版旗標不可默默當成舊規則播放，應提示需要相容版本。即使裝備詞綴對當前局傷害無影響，撿取時多擲一次仍可能改變同局後續的掉落或技能事件。版本測試要比較拾取物、後續 RNG 事件與結算序列。未來改候選順序或權重時，保存原版本供既有局使用。 [發放掉落與隨機數](../../ro-survivors-ng/src/widgets/battle-arena/model/simulation/battle-pickup-collection.ts#L26)

### 7.3 備份相容

單機完整備份保留帳號和角色裝備的版本、詞綴與目前選詞。續玩資料保留規則版本和完整的 `runLoot`。自動備份及匯入前備份都需辨識有新版本的實例，即使該件沒有 `forge` 欄位。匯入舊原作 v1 時保持舊版本。 [存檔移轉](../../ro-survivors-ng/src/features/save-transfer/model/transfer-save.ts)

原作 v1 匯出走舊詞綴位置和上限。已知可映射的值使用原規格。原作以底材 ID 讀取內建詞綴，因此可能重新顯示該底材的原作固定效果，匯出預覽須明示。無法表示的 `critDmg` 與新版專用項目在匯出副本省略。預覽列出受影響的裝備和欄位。省略規則旗標後，若進行中的快照無法兼容原作的舊規則，提示改用完整備份，或由玩家確認在相容匯出中省略該快照。原本存檔保留完整資料。 [現行投影](../../ro-survivors-ng/src/features/save-transfer/model/forge-transfer.ts)

## 8. 分批實作與驗收

| 批次 | 交付 | 驗收 |
| --- | --- | --- |
| A．資料、效果與版本 | 建立 9 部位權重資料與共用查詢。增加 `critDmg`、顯示與 GS。盤點底材的固定、隱性衝突。加入實例及開局旗標。先以測試旗標驗證。 | 驗證每個部位、品質及武器類型。檢查封存的合法效果、整數權重、去重與空池。驗證 1.60 → 1.66、GS +3、暴擊率不變及高暴擊溢出。驗證舊 GS 快照和五語系提示。 |
| B．新局一般掉落及固定來源 | 把新規則接進撿取、固定效果與獎勵發放。保存續玩及本機塔重播版本。 | 固定種子確認舊局在相同入場配裝輸入下完整序列一致。新局換裝後仍可讀回原入場詞綴。新局驗證武器無直接暴擊率、飾品暴擊率、護甲無貫穿及尋寶率。比較掉率、品質、頭目和塔來源。再檢查商店、建角、故事與試煉沒有額外隨機詞綴。 |
| C．試行鍛造與轉換 | 接入方案 C 的固定詞綴、門檻選詞、重鑄及轉換。先驗證圓盾。武器和其他底材需通過資料及候選驗證才列入試行。 | 全部有效品質的詞綴數、固定詞綴互斥、三個合法候選、同族權重、扣費與候選同次保存的交易一致性。涵蓋同次選擇重送、重開後未決候選、鎖定、取消與儲存失敗。舊圓盾照舊。 |
| D．存檔、實機與推出 | 完成完整備份、相容匯出的版本與差異提示。跑關卡樣本後再打開正式入口。 | 驗證 v1、完整備份、匯入前自動備份與換裝不改舊品分數。用 T1–T3、近戰／遠程／法系、單雙手、雙飾品、暴擊溢出代表組，以固定種子比較 GS、首領擊殺、入場門檻、掉落收益與換裝判斷。卡片效果與裝備各自的孔位須通過回歸。 |

資料驗收須含九部位、兩個飾品格、全品質、每個開放底材與武器類型。每個合法候選的權重用固定 RNG 驗證邊界。配裝量測先比較新舊詞綴分布與相同底材的 GS，再比較高暴擊溢出、尋寶收益和目標關卡。保留使用者截圖對應的舊護甲樣本及新護甲實例的對照。

## 9. 待使用者裁決

| 問題 | 建議選項 | 可選方案 |
| --- | --- | --- |
| 主屬性偏重程度 | 每部位保留六種主屬性。偏重項用 2:1，讓跨角色移用仍可行。 | 全部等權，或加強至 3:1。 |
| 武器暴擊傷害起始值 | 一般 T1／T2／T3 採 +3／6／9 百分點。方案 C 依第 4 節試算。 | 低風險起步採 +2／4／6，再依高暴擊實測調整。 |
| 尋寶率分工 | 飾品專屬，讓它和暴擊率形成同槽取捨。 | 也讓披肩以低權重抽到。護甲仍無尋寶率。 |
| 新版底材的既有違規固定效果 | 舊品保留，新生同底材按公開的合法替換表，優先維持同品質的預估 GS。 | 新品移除該效果，讓底材以既有其他效果定位。 |
| 推出範圍 | 先在隔離試行驗證九部位的一般掉落，方案 C 保持圓盾試行，待存檔與重播驗證後一起啟用。 | 通過相同驗收後先開一般掉落，再分批開啟新的鍛造底材。 |

### 9.1 使用者裁決結果（2026-12-09）

第 323 批實作 A 與 B。新局一般掉落啟用九部位詞綴。建角、武器商及新版固定獎勵保存相同的裝備版本。圓盾 `2104` 繼續使用獨立的鍛造試行規則。

| 問題 | 決定 |
| --- | --- |
| 主屬性偏重程度 | 每部位保留六種主屬性，偏重項 2:1。 |
| 武器暴擊傷害起始值 | 一般 T1／T2／T3 採 +3／6／9 百分點；方案 C 依第 4 節。 |
| 尋寶率分工 | 飾品專屬；護甲、披肩都不出尋寶率。 |
| 新版底材的既有違規固定效果 | t24 採建議：舊品保留，新生同底材按合法替換表，維持同品質預估 GS。 |
| 推出範圍 | 九部位一般掉落先上；方案 C 維持圓盾試行，其他鍛造底材之後分批開啟。 |

### 9.2 戰鬥裝備提示（第 371 批）

戰利品揭曉、暫停及結算共用角色視窗的裝備提示內容與逐孔圖示。提示保留標題、品質、Tier、部位、詞綴及最下方的 GS 標籤。空孔各列一行。沒有攻防數值時省略該列。
