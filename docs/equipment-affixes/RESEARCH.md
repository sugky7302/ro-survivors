# 裝備屬性研究紀錄

查核日期為 2026-12-08。本文涵蓋 18 款遊戲，優先引用開發商、營運商或官方 Wiki。Brotato 的武器分類與商店標籤細節另引社群 Wiki，並標明來源。不同版本分別記錄。優點、缺點和適合本作的部分是設計分析。具體方案見[裝備屬性重新設計提案](PLAN.md)。

## ARPG

### Diablo II

- **核心機制。** 底材提供基礎能力。魔法與稀有裝備可抽隨機前綴或後綴。赫拉迪姆方塊製作裝備同時帶有配方指定的固定詞條與隨機詞條。鑲孔可容納寶石、珠寶和符文。符文之語要求合格的非魔法底材、精確的孔數與指定的鑲嵌順序。成功後啟用整組追加效果。經典版規則以上游指南為準。重製版會追加配方，且部分配方依版本和模式開放。[Blizzard 裝備指南](https://classic.battle.net/diablo2exp/items/) · [製作裝備](https://classic.battle.net/diablo2exp/items/crafteditems.shtml) · [符文之語](https://classic.battle.net/Diablo2exp/items/runewords.shtml) · [重製版賽季公告](https://news.blizzard.com/en-gb/article/23899624/diablo-ii-resurrected-ladder-season-three-has-concluded)
- **優點。** 固定詞條讓底材和配方有辨識度。隨機詞條使同一件裝備仍有比較空間。組合配方也讓普通底材具有收集價值。
- **缺點。** 底材、孔數、材料、順序會同時影響結果。高效配方可能壓縮其他配裝。漏看順序也可能浪費材料。
- **適合本作。** 用固定詞條區分裝備身份，讓同名掉落的隨機詞條提供取捨。若之後試作組合，先用兩種材料、公開配方和操作前預覽。讓組合改變用途，並限制額外倍率。

### Diablo IV

- **核心機制。** 裝備的數值詞條與傳奇特效分層。第 4 賽季起，分解可將傳奇特效的更高版本記錄到力量聖典，供日後銘印。淬鍊用已習得的配方替裝備新增詞條。第 4 賽季曾從配方內抽取詞條。第 11 賽季更新改為選定已學會的詞條，再擲該詞條。3.0 版開放獨特與神話裝備淬鍊。第 16 賽季有額外配方可升級淬鍊詞條，屬賽季制度。[Blizzard 第 4 賽季物品重製](https://news.blizzard.com/en-us/article/24077223/galvanize-your-legend-in-season-4-loot-reborn) · [2.5 更新紀錄](https://news.blizzard.com/en-us/article/24244466/diablo-iv-patch-notes-2-5) · [《憎恨之王》3.0 改動](https://news.blizzard.com/en-us/article/24267729/prepare-for-the-reckoning-lord-of-hatred-draws-near) · [第 16 賽季公告](https://news.blizzard.com/en-gb/article/24316979/advance-the-war-against-death-in-season-of-tyraels-gambit)
- **優點。** 掉落時先比較數值。工匠再提供定向調整。傳奇特效另列，讓會改變玩法的效果容易辨認。
- **缺點。** 銘印、淬鍊與強化各有資源和限制。若同時導入，玩家要學多種加工流程，詞條平衡也容易累積成多層乘區。
- **適合本作。** 把精煉門檻效果和掉落詞條分行。若玩家需要修補掉落缺口，先提供一種可預覽的定向調整。專門測試裝備加成、鑲嵌與升級卡疊加，避免相同概念重複相乘。

### Path of Exile

- **核心機制。** 一代裝備的隨機詞條分前綴與後綴。官方詞條表按等級列出不同數值範圍。3.30 起，第六章以後部分魔法與稀有裝備可帶裝備階級，辨識時影響詞條層級評級，也會影響鑲孔與連結數的機率。主動技能寶石鑲入裝備。輔助寶石強化同組相連且符合條件的技能。3.29 起取消同色鑲嵌門檻，同色改為提供寶石品質加成。[Grinding Gear Games 裝備指南](https://www.pathofexile.com/item-data) · [詞條表](https://www.pathofexile.com/item-data/mods) · [技能寶石概覽](https://www.pathofexile.com/game) · [3.29 鑲孔改動](https://www.pathofexile.com/forum/view-thread/3985332) · [3.30 裝備階級與連結](https://www.pathofexile.com/forum/view-thread/4013680)
- **優點。** 詞條層級提供清楚的追裝目標。輔助寶石可改變同一技能的攻擊形態，裝備價值也能反映配裝需求。
- **缺點。** 連結和相容條件會增加學習負擔。若主力技能綁定多連結裝備，換裝時容易遇到整套搭配失效的問題。
- **適合本作。** 讓技能鑲嵌看得出支援哪些已學技能。先用一個技能標籤或一個明列的相容條件。把增加投射物、增加脈衝和擴大範圍分開。換裝預覽應說明何處會失去加成。

### Last Epoch

- **核心機制。** 普通、魔法、稀有與崇高裝備具有鍛造潛力。鍛造消耗一定範圍內的隨機點數。潛力耗盡後仍能使用裝備。詞條碎片可新增詞條或逐級升階。一般鍛造可製作 T1–T5。T6–T7 通常由掉落取得，始源裝備另有以 T7 進化至 T8 的特殊流程。[Eleventh Hour Games 鍛造潛力](https://support.lastepoch.com/hc/en-us/articles/46361900702363-What-is-Forging-Potential) · [詞條與層級](https://support.lastepoch.com/hc/en-us/articles/46361996533147-Affixes) · [詞條碎片](https://support.lastepoch.com/hc/en-us/articles/46361980576027-Affix-Shards) · [始源裝備](https://support.lastepoch.com/hc/en-us/articles/46361924471067-Primordial-Items)
- **優點。** 能強化接近理想的掉落品。高階天然詞條仍有價值。耗盡潛力也不會使裝備報廢。
- **缺點。** 隨機消耗可能在最後一步用盡潛力。玩家還需要辨認詞條層級、碎片和剩餘加工次數。
- **適合本作。** 讓更高層級有可辨認的數值區間，並把最高層留給掉落。若要限制加工，初版用固定成本或固定次數。工匠可在操作前顯示結果與剩餘次數。

### Grim Dawn

- **核心機制。** 元件可以附著在相容裝備上。武器元件可提供獨立的主動技能。部分怪物偏向掉落特定元件，玩家可以選擇刷取目標。發明家拆除元件時，玩家只能取回裝備或元件其中一件。[Crate Entertainment 元件指南](https://www.grimdawn.com/guide/items/components/) · [發明家服務](https://www.grimdawn.com/guide/gameplay/service-npcs/)
- **優點。** 同一件裝備可以按需要補足屬性或取得額外能力。定向刷取使缺口有可預期的補強途徑。
- **缺點。** 有損拆除提高嘗試成本。裝備若能提供過多額外技能，也會稀釋職業和局內選擇的影響。
- **適合本作。** 沿用珠寶取得與鑲嵌流程。先讓少量珠寶增強玩家已學的技能。提供可預覽、可卸除的配置，並讓關卡掉落清單顯示目標珠寶的來源。

## 倖存者類

### Vampire Survivors

- **核心機制。** 玩家在局內選擇武器與被動道具。多數武器進化要求基礎武器升滿、持有指定的被動道具，再打開符合條件的寶箱。部分配方另有道具等級或材料要求。這是局內進化機制。 [poncle 官方 Wiki｜進化](https://vampire.survivors.wiki/w/Evolution)、[poncle 官方 Wiki｜被動道具](https://vampire.survivors.wiki/w/Passive_items)、[poncle｜官方 Wiki 公告](https://store.steampowered.com/news/app/1794680/view/529839807839340229)
- **優點。** 配方給玩家一個可追蹤的局內目標。玩家先取得的被動道具也能立即發揮效果。
- **缺點。** 指定配方會占用被動道具選擇。條件太多或配對太窄時，玩家可能只記住固定套路。
- **適合本作。** 讓局外裝備提供一個起步方向，再由局內升級卡完成一次轉折。顯示所需條件與已達成項目。基礎技能仍可獨立成形。

### Halls of Torment

- **核心機制。** 玩家依裝備槽調整配裝。部分局內取得的裝備可送回地面，供未來開局使用。局內仍有角色與技能特性可選。裝備另有稀有變體。 [Chasing Carrots｜商店機制](https://store.steampowered.com/app/2218750/Halls_of_Torment/)、[Chasing Carrots｜裝備槽與手套變體](https://steamcommunity.com/games/2218750/announcements/detail/4164221237587769598)
- **優點。** 裝備讓下一局有清楚的起點。局內特性保留每局的選擇。
- **缺點。** 若少數裝備的特效強度過高，同槽選擇會集中。裝備觸發物若可吃到多種特性，效果來源也較難讀。
- **適合本作。** 各裝備槽設定一種主要用途。局外裝備提供方向，局內特性提供實際行為變化。由道具觸發的效果需要標明能接收哪些技能加成。

### Brotato

- **核心機制。** 玩家可同時攜帶多把武器。武器可掛多種分類。同類武器湊足數量會提供分類加成。商店也會偏向玩家已持有的武器分類。道具標籤可與角色偏好對應。武器分類加成和道具標籤偏好是兩條規則。社群 Wiki 提供兩條規則的細節。本文不採用版本相關的精確機率。 [Blobfish｜商店機制](https://store.steampowered.com/app/1942280/Brotato/)、[Blobfish｜1.1 更新](https://store.steampowered.com/news/app/1942280/view/4529024857187287124)、[社群 Wiki｜武器分類](https://brotato.wiki.spellsandguns.com/Weapon_class)、[社群 Wiki｜道具標籤](https://brotato.wiki.spellsandguns.com/Items#Item_Tags)
- **優點。** 類別加成讓玩家知道哪些武器能互相支援。局內候選偏好縮短尋找搭配的時間。
- **缺點。** 候選偏好和類別加成若同時太強，第一次選擇就可能決定後續路線。收到符合標籤但用途不合的選項時，玩家也需要多一層判斷。
- **適合本作。** 起步版本只讓標籤解釋詞條適用的技能，並在卡片上高亮受益技能。若日後加入候選偏好，先保留一部分通用選項。

### 20 Minutes Till Dawn

- **核心機制。** 玩家在局內依前置條件選擇升級樹的後續節點。部分條件組合會開啟協同升級。1.0 版公告也列出局內達到指定等級後的武器進化分支。這些是不同的局內成形路徑。本文只採用 1.0 公告能確認的機制，不推定預告的測試分支已上線。 [flanne｜升級路徑與協同升級設計](https://steamcommunity.com/games/1966900/announcements/detail/3208263159382620137)、[flanne｜1.0 更新](https://steamcommunity.com/games/1966900/announcements/detail/3675547066618941165)
- **優點。** 前置節點能把早期選擇和後期效果連起來。武器進化也提供一個明確的局內節點。
- **缺點。** 分支需要足夠的有用節點。若前置節點只是代價，玩家會覺得前幾次升級都在等最後一張卡。
- **適合本作。** 特殊局內卡只用一至兩個可見前置條件。裝備可增加達成條件的路徑。每張基礎卡仍有獨立收益。

### Soulstone Survivors

- **核心機制。** 技能類型供升級與符文判斷。共同類型可形成協同，但亦可獎勵混搭。Game Smithing 的 1.5d 公告中，Synchrony 依重複類型給予有上限的傷害加成。Adaptive Empowerment 則依火焰技能數量提高非火焰技能的傷害。 [Game Smithing｜1.5d 更新](https://store.steampowered.com/news/posts/?enddate=1781286620&feed=steam_community_announcements)、[Game Smithing｜技能選擇提示更新](https://store.steampowered.com/news/posts/?enddate=1663816332&feed=steam_community_announcements)
- **優點。** 一條標籤加成可共用於多個技能。獎勵重複類型與獎勵跨類型可以引導不同配法。
- **缺點。** 多標籤如果在同一效果重複計算，會讓面板難以預測，也會使少數廣標籤技能成為首選。
- **適合本作。** 先區分屬性、技能行為及實際可強化參數。效果應列出受益技能。同一條詞條對同一技能只結算一次。

### Death Must Die

- **核心機制。** 玩家在局內接受神祇祝福，並帶回具隨機詞條或獨有效果的裝備。兩者形成跨局與局內的分工。Act III 更新證實，當時有裝備詞條影響高階祝福出現機會，也曾調低其單條強度。Act IV 的神祇系統重做列為開發中公告。本文不把它視為既有規則。 [Realm Archive｜遊戲機制](https://store.steampowered.com/app/2334730/Death_Must_Die/)、[Realm Archive｜Act III 修正](https://store.steampowered.com/news/app/2334730/view/502823294872846684)、[Realm Archive｜Act IV 開發公告](https://store.steampowered.com/news/posts/?enddate=1787011390&feed=steam_community_announcements)
- **優點。** 局外掉落有長期價值。神祇祝福仍能改變當局打法。
- **缺點。** 裝備若同時增加戰力及指定祝福的出現率，固定配裝就可能主導局內方向。開發者也指出，神祇與祝福擴充會稀釋選項池。
- **適合本作。** 讓裝備詞條強化已選到的技能。把神祇與升級卡的出現率留在局內系統。若未來測試機率詞條，應為其保留獨立上限並驗證選項多樣性。

## Roguelite

下列版本註記用來定位機制，未沿用原遊戲的數值。優點、缺點及本作的採用方式皆為設計分析。

### Hades I

- **核心機制。** 玩家在局內取得神祇祝福。祝福可強化攻擊、特攻等動作，也可形成雙神祝福。代達羅斯之錘提供依武器而異的升級。以官方更新列出的盾為例，其中一個錘子升級讓衝鋒攻擊改為發射投射物。 [Supergiant Games 更新紀錄](https://www.supergiantgames.com/blog/hades-superstar-update-patch-notes/)
- **優點。** 祝福讓玩家建立局內方向。錘子把武器招式的變化放在另一種獎勵，使玩家容易辨認何時取得玩法上的轉折。
- **缺點。** 如果武器變招的出現率偏低，玩家難以成形。祝福與變招之間的相容規則也需要逐一驗證。
- **適合本作。** 局外裝備先確立技能方向。把改變施放形態的獎勵留給局內升級卡。每個技能同時只允許一個主要變招。

### Hades II

- **核心機制。** 神祇祝福仍可強化不同動作，包含施法與 Ω 招式相關效果。代達羅斯之錘依夜之武器給升級，某些隱藏型態另有專用升級。開發者在更新紀錄也列出互斥的錘子升級。這裡採用遊戲公開更新中可核對的機制，未推定各版本沿用相同的出現次數。 [Supergiant Games 發行後第一版更新](https://store.steampowered.com/news/app/1145350/view/499462068471074277) · [The Unseen Update 官方紀錄](https://steamcommunity.com/games/1145350/announcements/detail/512960174905888549)
- **優點。** 獎勵可以依武器型態收窄。玩家個別強化普通動作或強化版動作時，容易看出效果作用於何處。
- **缺點。** 武器型態、動作與獎勵的組合越多，互斥清單和提示維護的成本越高。
- **適合本作。** 在升級選單排除與技能型態不相容的選項。鑲嵌物只對通過能力檢查的技能生效，並在預覽寫明哪些子效果會受加成。

### Slay the Spire

- **核心機制。** 玩家沿路調整牌組，也會取得能與牌組互動的遺物。遺物的價值取決於玩家目前的牌組與路線。開發者以遺物和牌組之間的強力互動來說明這套設計。 [Mega Crit 官方遊戲頁](https://store.steampowered.com/app/646570/Slay_the_Spire/)
- **優點。** 遺物讓玩家根據已取得的資源改變牌組方向。同一件遺物能在不同牌組有不同價值。
- **缺點。** 條件過於狹窄時，遺物可能在大半局內沒有作用。條件組合也比單一面板數值難估算。
- **適合本作。** 少數稀有詞條採用可預覽的條件效果。例如「以控制技能命中後，下一次符合條件的攻擊得到加成」。設置觸發冷卻，並在說明列出可觸發的技能。

### Risk of Rain 2

- **核心機制。** 取得同種道具可以增加堆疊。每件道具定義哪些數值會隨堆疊改變。例如官方更新讓 Ben’s Raincoat 的每層增加可阻擋的減益次數，並為效果加入冷卻。開發者也說明，逐次命中的觸發效果會受攻擊的觸發係數調整。本文以這些公開版本範例核對規則，未套用各道具的當前公式。 [官方更新紀錄](https://store.steampowered.com/oldnews/?appgroupname=Risk+of+Rain+2&appids=632360&enddate=1672560000&feed=steam_community_announcements&l=spanish) · [Hopoo Games 開發筆記](https://steamcommunity.com/games/632360/announcements/detail/1720845946887212685)
- **優點。** 重複掉落仍能推進配裝。每件道具可設定不同的成長方式，讓玩家決定要集中還是分散投資。
- **缺點。** 如果連鎖效果可反覆觸發，攻擊頻率與堆疊可能一起把效果推高。不同成長規則也容易降低面板的可讀性。
- **適合本作。** 同組詞條先相加，再套用一個上限。發數、觸發次數等離散項目另設上限。觸發型鑲嵌效果使用明示的冷卻與再觸發限制。

### Dead Cells

- **核心機制。** 裝備的顏色決定吃哪種素質加成。雙色裝備取兩項相容素質中較高者。官方第 30 次更新讓無色傳奇武器只依最高素質成長，並在隨機詞條之外保留該武器的傳奇固定詞條。早期版本與行動版的細節可能不同。 [官方第 4 次更新](https://dead-cells.com/patchnotes/4) · [官方第 30 次更新](https://dead-cells.com/patchnotes/30)
- **優點。** 親和標記讓玩家快速判斷裝備適用哪個方向。固定詞條讓同名傳奇武器保有辨識度，隨機詞條則保有比較空間。
- **缺點。** 玩家把素質集中後，其他顏色的掉落可能失去吸引力。如果多個相容項都可吃到加成，同一件裝備也可能取得重複收益。
- **適合本作。** 保留武器的固定身分詞條。用文字與圖示標示技能適用範圍。若同一技能同時符合多個親和選擇，只套用同組最高值。

### Noita

- **核心機制。** 玩家組合法術來改變施放效果。開發者把部分法術分類為修飾法術，並在更新紀錄列出追蹤可影響召喚出來的物體。其他法術可安排在觸發或計時結構中。實際施放仍取決於法杖與法術組合。本文未採用進階抽取循環與例外公式。 [Nolla Games 官方遊戲頁](https://store.steampowered.com/app/881100/Noita/) · [官方更新紀錄](https://noitagame.com/release_notes/)
- **優點。** 同一種修飾法術可在多個基礎法術上產生不同用途。改變追蹤或彈道能帶來可直接看見的差異。
- **缺點。** 當修飾效果、觸發效果和施放順序互相影響時，玩家難以預測結果。連鎖或遞迴也會增加效能及測試成本。
- **適合本作。** 先提供單一明確的技能修飾，例如投射物穿透加一次。用相容技能清單及裝備預覽說明效果。第一版限制同一技能只套用一個形態修飾。

## RO 原作

### Ragnarok Online

- **核心機制。** 怪物卡片各有能力。卡片插入有相容插槽的裝備後生效。裝備的卡片插槽與卡片適用部位可從道具資料辨認。韓版官方指南記載武器與防具可逐級精煉至 +20。精煉材料依裝備等級而異，包含五級武器與二級防具的專用材料。裝備等級、穿戴等級、階級強化及精煉值是不同欄位。 [Gravity 卡片指南](https://ro.gnjoy.com/guide/systeminfo/systemBeginner2.asp) · [Gravity 精煉指南](https://ro.gnjoy.com/guide/systeminfo/systemBeginner3.asp) · [Gravity 道具資料](https://ro.gnjoy.com/guide/runemidgarts/itemview.asp?ID=300660&itemSeq=5)
- **附魔與套裝。** 韓版指南區分開孔與能力附魔。有些能力附魔使用空的指定插槽。拉丁美洲營運商的 Honor 裝備更新則列出依裝備可用的附魔孔與隨機效果。國際版 Glacier 鞋的 +7、+9、+10 分別有追加能力。兩件指定裝備同時穿戴可觸發套裝加成。這些是具名裝備和地區實例。其他伺服器的附魔、失敗與門檻規則可能不同。 [Gravity 附魔指南](https://ro.gnjoy.com/guide/systeminfo/systemBeginner5.asp) · [GnJoy Americas Honor 裝備](https://ro.gnjoyamericas.com/en/news/notice/242) · [iRO Glacier 裝備](https://renewal.playragnarok.com/news/updatedetail.aspx?id=422)
- **優點。** 卡片讓玩家可用怪物掉落調整裝備用途。精煉門檻與套裝條件讓玩家有明確目標。固定能力也讓同部位裝備有不同價值。
- **缺點。** 精煉、附魔、裝備等級、階級與套裝可同時疊加。若再加失敗銷毀或部位綁定，玩家可能為了保住資源而拒絕嘗試。跨地區版本也容易被誤讀成同一套規則。
- **適合本作。** 保留怪物卡片與裝備部位。先用 +7、+10 表現清楚可預覽的門檻。保留卡片與寶石各自的用途。若需參考套裝，先試兩件組與單一效果。韓版 +20 是研究參照，本作現行上限仍為 +10。

## 綜合取捨

| 設計問題 | 證據帶來的選擇 |
| --- | --- |
| 如何看懂掉落 | Diablo II、Dead Cells 和 RO 都提供裝備識別。保留基底與固定詞條。以限定數量的隨機詞條創造同名裝備的取捨。 |
| 如何在掉落後調整 | Diablo IV、Last Epoch 與 Grim Dawn 提供定向加工或相容元件。先沿用本作珠寶匠與寶石孔。公開成本和適用技能。 |
| 局外如何支援局內 | Halls of Torment 和 Death Must Die 把局外獲得的裝備與局內獎勵分工。Vampire Survivors、20 Minutes Till Dawn 和 Hades 則提供可辨認的局內成形節點。本作局外先定方向，局內再取得發數或變招。 |
| 如何讓同一條詞條能支援多技能 | Brotato 與 Soulstone Survivors 用類別建立協同。Path of Exile 與 Noita 提醒，相容性與數量要逐技能核對。同一條詞條對同一技能只套一次，追加發數另需資格檢查。 |
| 如何避免堆疊失控 | Risk of Rain 2 提供堆疊與觸發係數的例子。Slay the Spire 展示條件協同的價值。本作先用同類加總、上限及觸發冷卻，再試少量配方。 |

先驗證固定與隨機詞條能否增加換裝選擇。技能標籤與寶石共享已有養成流程。順序配方、高階精煉和套裝屬後續評估。
