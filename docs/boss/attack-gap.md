# 頭目招式差距

新版已有頭目排程、召喚、通用遠程攻擊、結算與塔層進度。原作的專屬招式仍缺主要執行流程。46 個 Mini／MVP 與 Tier 3 薩滿共登記 220 筆專屬招式。新版有 23 筆召喚保留怪種、數量、冷卻及距離，但施放時機有差異。其餘 197 筆缺少對應實作。

前期可先驗證普隆德拉的圓形落點、直線衝鋒和扇形攻擊。這三種形狀涵蓋 Eclipse、Toad、Dragon Fly 及 Vocal 的招式。Mastering 加上環形波與排程召喚，可一併驗證頭目循環。這個順序依原作關卡解鎖與出場排程推定。沒有玩家出場次數資料。

## 來源與判讀

- `main @偏移` 指 `ro-survivors-frontend-2026-12-02/build/main-B5fPZH1M.js` 的 UTF-8 位元組偏移。`soul @偏移` 指同套 bundle 的 `soul_linker-JI7_ZzFw.js`。使用 TypeScript AST 擷取 `Ec`（198 筆）、`QF`（13 筆）、`ZF`（1 筆）及 `S1`（8 筆），並交叉核對 `Q()` 怪物定義、`u1` 排程、`We` 關卡順序和原作畫面震動清單。[原作震動呼叫](shake-calls.md)
- `Ec` 的 `K(name, cd, range, run)` 依序是名稱鍵、基礎冷卻秒數、施放距離和招式工廠。形狀表的 `r` 為半徑、`r0` 為內半徑、`half` 為扇形半角（弧度）、`len` 與 `w` 為長和寬。值保留可追查的運算式。不能由單一引數決定的招式取決於位置、局內狀態、種子或回呼。
- 原作 `$p.update()` 初始全域冷卻 2.5 秒，每招初始就緒時間隨機在 0–3 秒。挑選前檢查目標、距離、受控、施放鎖與該招冷卻。可用招式間隨機選一招。MVP 全域冷卻基值 2.2 秒，其他頭目 3 秒。後續乘場景倍率與階段速度，再除以施放頻率倍率。`nA()` 用該次施放種子執行招式。血量階段依序觸發，不使用常規單招冷卻。進階階段詳列在個別招式。 （`main @402970`、`main @404633`）
- `S1` 只有啟用 Tier 3 頭目強化時加入。原作此時生命 ×1.75、傷害 ×1.5、冷卻頻率 ×1.2。部分追加技用 `ti()` 造成玩家最大 HP 比例真傷，同一攻擊者共用 3 秒限流。`ue()` 遇到 `def.t3` 的薩滿同樣轉用 `ti()`。一般 `ue()` 是頭目現有傷害乘上招式倍率。洛陽頭目另受 `lO` 的 ×1.5 係數。表保留招式參數。 （`main @309840`、`main @398240`、`main @404895`、`main @550807`）
- 音效欄列招式內的音效。原作的通用報招 `qf()` 另播放精靈 attack 動作的第一個聲音（若有）。「無」表示該招未找到專屬呼叫。震動參數依序為秒數與幅度。有聲段、首段、命中等條件仍由招式分支控制。 （`main @309401`、[shake-calls.md](shake-calls.md)）
- 已移植表示對應行為可在新版產生。部分移植表示有同一機制的一部分。未移植表示沒有對應觸發流程。小是只缺資料或參數，中是補一招或一次接線，大是新增一套可共用機制。多招共用同一個大缺口，工量不應逐列相加。
- 對照基準為 `56b5187`。新版資料摘錄自 `monsters.data.ts`、`monster-behaviors.ts`、`stages.data.ts`、`tower-catalog.data.ts`。實際觸發核對 `wave-spawner.ts`、`battle-simulator.ts`、`endless-tower.ts` 和 `battle-scene.ts`。一般接觸判定與遠程資料由 `updateMonstersMovementAndAttacks()` 處理，召喚由 `updateMonsterBehaviors()` 處理。這些路徑沒有 `Ec/QF/ZF/S1` 的單招選擇器。
- 有 `Ec` 的原作頭目停用通用接觸攻擊。原作共用遠程仍可依 `ranged` 另行發動。新版會讓符合距離的頭目使用通用接觸攻擊。因此光看血條、碰撞傷害或預警圈，無法確認原作專屬招式已移植。 （`main @607689`）
- 擷取程式與資料在 `ro-survivors-ng/scripts/boss-audit/`。在 `ro-survivors-ng/` 執行 `node scripts/boss-audit/extract-boss-attacks.cjs > scripts/boss-audit/boss-attacks.json` 重新擷取，再執行 `python3 scripts/boss-audit/render-boss-catalog.py` 產生逐項對照表。

## 可共用的機制

| 機制 | 新版已有 | 缺口與工量 | 首批對照 |
|---|---|---|---|
| 單招登記與全域調度 | `castLockSec` 召喚資料、通用攻擊冷卻、`bossBrainHaste` 欄位與確定性模擬 | 大。補每招冷卻、全域冷卻、目標距離與視線、施放／位移鎖、死亡取消、塔模式過濾與種子。 | `$p`、`nA`。先接 Eclipse、Toad。 |
| 圓形落點 | `BattleAttackTelegraph`、通用遠程圓圈、`renderTelegraphs()`、逾時流星的獨立落地流程 | 中。可先沿用圓圈與位置判定。圓圈尺寸、預警、傷害與有聲段可資料化。 | Eclipse `Salto lunar`、Toad `Croar`。 |
| 扇形及直線／矩形 | 頭目側只有圓形與箭矢模型，玩家攻擊有方向及射線相關數學 | 大。加入半角、朝向、寬度與線段命中，接到預警、位移與音效。留出矩形和多線並行。 | Dragon Fly `Aguijonazo`、Eclipse `Embestida`。 |
| 內外環、分段環形波 | 圓形半徑與畫圈、排程概念 | 大。加入內半徑安全區、分波時序、每波命中和特效。 | Mastering `Ondas de gelatina`，再用 Drake `Remolino` 核對。 |
| 落點追蹤、跳躍、閃現與撤銷 | 可走區校驗、位置及玩家衝刺；怪物可被擊退 | 大。加入頭目落點鎖定與實際移動、空中或隱身狀態、招式結束清理。 | Eclipse `Salto lunar`、Toad `Salto del sapo`、Osiris `Teletransporte`。 |
| 召喚 | 共用怪物表、23 個同名召喚參數、環形生成 | 中。將現有資料掛到招式排程，補施放鎖和報招。一王多種召喚須分開冷卻。塔版改用塔自己的加怪與計分規則（大）。 | Toad `¡Ranas!`、Mastering `¡Me parto en Porings!`、Skeleton General 的雙召喚。 |
| Boss 專用進場／招式音訊與震動 | 標準 BGM、戰鬥 `sfx` 與 `shake` 事件、`screenShake` 設定 | 小。既有音訊與震動系統可共用，確立招式觸發後只需補音效鍵與參數。通用精靈報招音效與 HUD 通告需接線（中）。 | Eclipse `Salto lunar` 的 `hammerfall` 與動態震幅。 |
| 受擊、毒霧、熔岩、旋渦等持續戰況 | 怪物與玩家狀態、週期傷害、現有玩家地面陣 | 大。補頭目側持續區、拉動、停留週期與權重，以及來源死亡或結束時清理。 | Tarou `Peste de cloaca`、Kraken `Vórtice del abismo`。 |
| 階段技及安全區 | 頭目 HP、同組狂暴、塔層階段 | 大。加入依順序的 HP 閘門、一次性狀態、神殿／鐘罩／決鬥安全區及其終止條件。 | Kraken 50% 召喚階段、Moonlight 鐘罩、Kobold Leader 來援。 |
| 曲線墨跡、棋盤、交叉水浪、場外支援 | 地面物件與定時效果概念 | 大。各自需要曲線／格子／多段幾何，或場外攻擊控制器。 | Evil Snake Lord、Golden Thief Bug、Kraken、Goblin King 王座。 |
| 塔的通用首領規則 | 六主題的頭目 ID、樓層門檻、樓層通關和掉落結算 | 大。缺塔首領招式繼承、變化和週期召喚。數值差異可另校正。 | 第 10 層 Mastering 與第 60 層 Moonlight。 |

## 模式與專屬戰鬥流程

| 項目 | 原作行為及證據 | 新版對照 |
|---|---|---|
| 沉船與城堡劇情 | 沉船用 Ghostring、Drake。城堡可戰鬥頭目是 High Orc。Orc Hero 有劇情過場，仍有 `Ec` 登記供盤點。 （`soul @2691970`、`soul @2694905`、`main I8.wedding @514714`） | 劇情生成已有。Ghostring 和 Drake 共享專屬招式缺口。High Orc 使用通用接觸攻擊。劇情動畫的震動見 [shake-calls.md](shake-calls.md)。 |
| 無盡之塔編成 | `Ps/pA/ju` 以六主題為區段。每十層的第 3 層出 1 隻 Mini，第 5、7 層出 2 隻，第 8 層最多 3 隻，第 10 層出主題 MVP。變更區段時沿用該區的原作 Mini 名單。 （`main @409887`、`main @410041`、`main @410198`） | 已移植。現有 `towerFloorSpec()` 使用同樣頭目目錄，`tickEndless()` 生成並處理通關。 |
| 塔版 MVP 招式繼承 | `Co.endlessBoss()` 把區段所有 Mini 的 `Ec` 加在 MVP 自身招式之後，全域冷卻倍率 0.7，排除 `ph` 通用召喚和 `UT` 長離場招式。Mini 的頭目腦仍走塔模式的過濾路徑，Moonlight 以 `ZF` 的 50% 鐘罩取代地圖版階段。 （`main @550807`、`main @643143`、`main @397926`） | 未移植 · 大。現有塔戰鬥只生成怪物，仍走通用攻擊和現有召喚路徑。沒有區段招式繼承，也沒有塔專屬階段表執行。 |
| 塔版 MVP 週期召喚 | 樓層開打後第 8 秒起，每 15 秒召喚 30 隻。用 MVP 常規召喚的首個怪種，找不到時從樓層怪物池選。半徑 170，音效 `mc_loud`，未見此流程呼叫震動。 （`main @409470`、`main @420461`、`main @422369`） | 未移植 · 大。塔的 `tickEndless()` 無此排程。通用召喚雖可運作，沒有此數量、計分歸屬與種子一致性。 |
| MVP 競技場 | `Ub` 由 `u1` 的頭目與稀有頭目組成，排除王座專用 King。40 個 ID 統一排在 60 秒。HP 由原始 HP 的對數在 `MO` 範圍換算後再除以 0.95。 （`soul @2695808`、`soul CO`） | 部分移植 · 中。目錄的 40 個 ID 與原作相同。現有 `tickWaveSpawner()` 每步只消耗一筆頭目排程，40 個頭目仍會在同一批短時間內依序出現。未見套用競技場專用對數 HP 覆寫。專屬招式缺口與一般模式相同。 |
| 洛陽稀有頭目儀式 | Evil Snake Lord 稀有資料的初始時間 846 秒與機率 0.2。原作 `Co.summonRare()` 啟動 6 秒儀式並推遲期限。墨圈與符文逐段出現。於 15%、50%、85% 時各震 0.4 秒，幅度 (3+4c)，分別為 3.6、5、6.4。結尾震 0.6 秒、幅度 9，音效 `ef_poisonattack`、`ef_thunderstorm`。 （`soul @2693609`、`main @599564`、`main @342534`） | 未移植 · 大。新版有 Evil Snake Lord 資料與競技場條目。原作洛陽主戰的稀有登場、限時計時器與儀式尚未接到波次模型。 |
| 王座升降階段與外圈箭雨 | `YF()` 先關閉可用招式。期程 `Tl` 在 180、360、540 秒開放前 6、7、9 招。前兩次於 60 秒或 HP 降到 75%、50% 時退出。首次外圈火力約在 6 秒，之後每 7 秒輪替直線陣與圓形落點。常見頭目傷害 ×1.4，線預警 1700 ms、圓形落點 1500 ms。壓場跳躍的 `k1` 播放 `hammerfall` 並震 0.22 秒、幅度 5。 （`main @375372`、`main @378022`、`main @378878`、`main @384023`） | 未移植 · 大。何時現身、離場、封鎖招式槽、場外射手與區域戰鬥需獨立控制器。一般 Goblin King 和王座專用版本已分開定義。 |
| Kobold 三角連線 | `Uy.kobold_axe` 啟動 `rF(.9,.6)`。三隻同組存活時按位置連成 3 條矩形線，碰線每 0.6 秒承受頭目傷害 ×0.9 並緩速 45% 0.8 秒。無專屬音效與震動。 （`main @347210`、`main @396743`） | 未移植 · 大。新版有同組死亡狂暴。沒有三隻活著時的連線攻擊。 |
| White Lady 腳下水域 | `Uy.bacsojin` 建立跟隨頭目的半徑 120 視覺水域。無傷害、冷卻、專用音效或震動。 （`main @396743`） | 未移植 · 中。施法表中的水攻另外盤點。 |
| 共用逾時流星 | `Co.timeUp` 到期後觸發 `meteorRain`，依逾時量增加密度與真傷。預警、特效與落地分開。落地震 0.15 秒、幅度 4。這是關卡懲罰。 （`main Co.timeUp`、`main Co.meteorRain @580688`） | 已移植。包含 `onMeteorImpact` 震動。此機制不填補個別頭目招式。 |

## 與 Boss 驗收條件的差距

| [Boss 計畫](PLAN.md) 的條件 | 現況及差距 |
|---|---|
| MVP 登場顯示通告與限時倒數 | **部分達成 · 中。** `tickWaveSpawner()` 送出 `boss_announce`，最終 MVP 開啟 120 秒倒數。HUD 有 `Tiempo para vencer al MVP`。戰鬥頁目前沒有把一般關卡的 `boss_announce` 轉為可見的登場通告。塔內有自己的通告。 （`wave-spawner.ts`、`battle.page.ts`、`battle-hud.component.ts`） |
| Boss 血條依段顯示，受擊正確扣減 | **依原作 HUD 達成。** `buildHudBosses()` 傳出每隻頭目的剩餘比例，HUD 依頭目顯示一個 `boss-segs` 填色條。原作同一 HUD 也是每隻一個填色條，另有隱藏頭目計數。若「依段」指一隻頭目依血量階段在血條上畫刻度，現有 PLAN 與原作畫面沒有定義這個行為。 （`main @163971`、`battle-view-builders.ts`、`battle-hud.component.ts`） |
| 時間到未擊敗則狂暴 | **計畫字面未達，現行 bundle 行為已對齊。** 原作及新版均在此期限觸發流星雨。原作與新版同樣在同組頭目死亡時套用移速 ×1.2、傷害 ×1.25。節慶組原作另把頭目腦 haste 降至不高於 0.55。新版有倍率與欄位，但缺頭目招式全域冷卻，無法驗證實際施放頻率。若補原作差距，應驗收同組狂暴與節慶施放加速。 （`main Co.timeUp`、`main @637190`、`main $p.enrage`、`wave-spawner.ts`） |
| 擊敗後寫入 MVP 統計並掉落專屬卡片 | **一般戰鬥已達成。** `killMonster()` 收集 MVP ID，`battleRewards()` 與 `RunProgress.settle()` 寫回角色。卡片用對應 ID 擲落。原作是機率掉落，故事、競技場與同組尚存活時排除。稀有 Evil Snake Lord 未有正常登場流程，不能在洛陽走完該頭目的登場至結算驗收。 （`battle-simulator.ts`、`battle-entry.ts`、`loot-system.ts`、`run-progress.ts`） |

## 頭目與招式逐項對照

表依首次可遇到的主線關卡排序。同關依原作排程秒數排序。節慶及未找到可玩排程的頭目列在後面。

### 普隆德拉原野

#### Eclipse（`eclipse`，Mini）

出現位置。普隆德拉原野 150 s（`soul @2684460`）。MVP 競技場 60 s。塔第 1–10 層 Mini 依小頭目順位。怪物定義 `soul @2669477`。新版 monsters.data.ts L24。

| 名稱鍵 | 招式函式與定義 | 條件、冷卻、距離 | 預警形狀 | 傷害或效果 | 招式音效／震動 | 新版差距與工量 |
|---|---|---|---|---|---|---|
| `Salto lunar` | `Na(95,1300,2.2)`<br>`Ec` `main @385732` | 常規。CD 7 s，距離 ≤ 460 | circle r=95、預警 1300 ms | 頭目傷害 × 2.2 | hammerfall<br>震動 .2, Math.min(7, (2 + (95 / 40))) | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Embestida` | `Qa(420,80,1100,2)`<br>`Ec` `main @385771` | 常規。CD 8 s，距離 ≤ 420 | line len=420、w=80、預警 1100 ms | 頭目傷害 × 2 | hammerfall（有聲段）<br>震動 .2, Math.min(7, (2 + ((80 * .5) / 40)))（有聲段） | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Luna llena` | `Za(5,62,1050,.35,140,1.6,"holy")`<br>`Ec` `main @385810` | 常規。CD 11 s，距離 ≤ 650 | circle r=62、預警 1050 ms | 頭目傷害 × 1.6 | magnus<br>震動 無 | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |

#### Toad（`toad`，Mini）

出現位置。普隆德拉原野 300 s（`soul @2684481`）。MVP 競技場 60 s。塔第 1–10 層 Mini 依小頭目順位。怪物定義 `soul @2669586`。新版 monsters.data.ts L25。

| 名稱鍵 | 招式函式與定義 | 條件、冷卻、距離 | 預警形狀 | 傷害或效果 | 招式音效／震動 | 新版差距與工量 |
|---|---|---|---|---|---|---|
| `Chorro de burbujas` | `es(2,1.35,uO(420,.32,900,1.6))`<br>`Ec` `main @386038` | 常規。CD 8 s，距離 ≤ 420 | cone r=420、half=.32、預警 900 ms | 頭目傷害 × 1.6 | water_spray<br>震動 無 | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Salto del sapo` | `es(2,1.15,Na(90,950,1.9,"water"))`<br>`Ec` `main @386099` | 常規。CD 10 s，距離 ≤ 480 | circle r=90、預警 950 ms | 頭目傷害 × 1.9 | water_spray<br>震動 無 | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Croar` | `ba(185,1400,2.2,"sound")`<br>`Ec` `main @386160` | 常規。CD 11 s，距離 ≤ 210 | circle r=185、預警 1400 ms | 頭目傷害 × 2.2 | mc_loud<br>震動 無 | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `¡Ranas!` | `Vt("roda_frog",4)`<br>`Ec` `main @386203` | 常規。CD 18 s，距離 ≤ 700 | 無傷害預警。出怪以煙霧提示 | 召喚 roda_frog × 4 | 無<br>震動 無 | 部分移植 · 中。召喚資料同值。施放競爭、報招與鎖定未接（monster-behaviors L66） |

#### Dragon Fly（`dragon_fly`，Mini）

出現位置。普隆德拉原野 450 s（`soul @2684499`）。MVP 競技場 60 s。塔第 1–10 層 Mini 依小頭目順位。怪物定義 `soul @2669689`。新版 monsters.data.ts L26。

| 名稱鍵 | 招式函式與定義 | 條件、冷卻、距離 | 預警形狀 | 傷害或效果 | 招式音效／震動 | 新版差距與工量 |
|---|---|---|---|---|---|---|
| `Picado` | `es(3,.85,Qa(400,70,750,1.6))`<br>`Ec` `main @386255` | 常規。CD 9 s，距離 ≤ 480 | line len=400、w=70、預警 750 ms | 頭目傷害 × 1.6 | hammerfall（有聲段）<br>震動 .2, Math.min(7, (2 + ((70 * .5) / 40)))（有聲段） | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Zumbido` | `ba(175,1300,2.1,"sound")`<br>`Ec` `main @386302` | 常規。CD 10 s，距離 ≤ 200 | circle r=175、預警 1300 ms | 頭目傷害 × 2.1 | mc_loud<br>震動 無 | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Aguijonazo` | `aa(260,.45,850,1.9)`<br>`Ec` `main @386347` | 常規。CD 7 s，距離 ≤ 280 | cone r=260、half=.45、預警 850 ms | 頭目傷害 × 1.9 | 無<br>震動 無 | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Enjambre` | `Vt("chonchon",6)`<br>`Ec` `main @386389` | 常規。CD 16 s，距離 ≤ 700 | 無傷害預警。出怪以煙霧提示 | 召喚 chonchon × 6 | 無<br>震動 無 | 部分移植 · 中。召喚資料同值。施放競爭、報招與鎖定未接（monster-behaviors L67） |

#### Vocal（`vocal`，Mini）

出現位置。普隆德拉原野 600 s（`soul @2684523`）。MVP 競技場 60 s。塔第 1–10 層 Mini 依小頭目順位。怪物定義 `soul @2669805`。新版 monsters.data.ts L27。

| 名稱鍵 | 招式函式與定義 | 條件、冷卻、距離 | 預警形狀 | 傷害或效果 | 招式音效／震動 | 新版差距與工量 |
|---|---|---|---|---|---|---|
| `Canto ensordecedor` | `ba(175,1500,2.2,"sound")`<br>`Ec` `main @385874` | 常規。CD 9 s，距離 ≤ 210 | circle r=175、預警 1500 ms | 頭目傷害 × 2.2 | mc_loud<br>震動 無 | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Saltos de grillo` | `es(3,1.05,Na(78,900,1.6))`<br>`Ec` `main @385929` | 常規。CD 10 s，距離 ≤ 460 | circle r=78、預警 900 ms | 頭目傷害 × 1.6 | hammerfall<br>震動 .2, Math.min(7, (2 + (78 / 40))) | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Chirrido` | `aa(320,.42,1100,2,"sound")`<br>`Ec` `main @385984` | 常規。CD 7 s，距離 ≤ 330 | cone r=320、half=.42、預警 1100 ms | 頭目傷害 × 2 | mc_loud<br>震動 無 | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |

#### Mastering（`mastering`，MVP）

出現位置。普隆德拉原野 720 s（`soul @2684542`）。MVP 競技場 60 s。塔第 1–10 層 MVP 第 10 層。怪物定義 `soul @2669910`。新版 monsters.data.ts L28。

| 名稱鍵 | 招式函式與定義 | 條件、冷卻、距離 | 預警形狀 | 傷害或效果 | 招式音效／震動 | 新版差距與工量 |
|---|---|---|---|---|---|---|
| `Rebote gelatinoso` | `es(3,1.1,Na(92,1e3,1.9))`<br>`Ec` `main @386439` | 常規。CD 8 s，距離 ≤ 480 | circle r=92、預警 1e3 ms | 頭目傷害 × 1.9 | hammerfall<br>震動 .2, Math.min(7, (2 + (92 / 40))) | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Lluvia de Porings` | `Za(8,60,1100,.2,180,1.6,"jelly")`<br>`Ec` `main @386493` | 常規。CD 10 s，距離 ≤ 650 | circle r=60、預警 1100 ms | 頭目傷害 × 1.6 | water_spray<br>震動 無 | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Aplastamiento` | `ba(160,1400,2.4)`<br>`Ec` `main @386556` | 常規。CD 7 s，距離 ≤ 200 | circle r=160、預警 1400 ms | 頭目傷害 × 2.4 | hammerfall<br>震動 .2, Math.min(7, (2 + (160 / 40))) | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Gran salto` | `Na(140,1500,2.8)`<br>`Ec` `main @386598` | 常規。CD 11 s，距離 ≤ 650 | circle r=140、預警 1500 ms | 頭目傷害 × 2.8 | hammerfall<br>震動 .2, Math.min(7, (2 + (140 / 40))) | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Ondas de gelatina` | `Fy([160,320,480],1.3,2400,2.2)`<br>`Ec` `main @386638` | 常規。CD 14 s，距離 ≤ 600 | ring r=l、r0=0 或 a[c-1]、預警 2400 ms | 頭目傷害 × 2.2 | waves<br>震動 .25, 4 | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `¡Me parto en Porings!` | `Vt("poring",8)`<br>`Ec` `main @386699` | 常規。CD 20 s，距離 ≤ 700 | 無傷害預警。出怪以煙霧提示 | 召喚 poring × 8 | 無<br>震動 無 | 部分移植 · 中。召喚資料同值。施放競爭、報招與鎖定未接（monster-behaviors L65） |

### 普隆德拉下水道

#### Biting Tarou（`tarou_bite`，Mini）

出現位置。普隆德拉下水道 180 s（`soul @2691516`）。MVP 競技場 60 s。塔第 11–20 層 Mini 依小頭目順位。怪物定義 `soul @2670753`。新版 monsters.data.ts L37。

| 名稱鍵 | 招式函式與定義 | 條件、冷卻、距離 | 預警形狀 | 傷害或效果 | 招式音效／震動 | 新版差距與工量 |
|---|---|---|---|---|---|---|
| `Mordisco` | `aa(200,.5,700,1.5,"slash")`<br>`Ec` `main @386762` | 常規。CD 5 s，距離 ≤ 220 | cone r=200、half=.5、預警 700 ms | 頭目傷害 × 1.5 | 無<br>震動 無 | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Carrera rabiosa` | `es(3,.9,Qa(420,80,800,1.7))`<br>`Ec` `main @386809` | 常規。CD 9 s，距離 ≤ 480 | line len=420、w=80、預警 800 ms | 頭目傷害 × 1.7 | hammerfall（有聲段）<br>震動 .2, Math.min(7, (2 + ((80 * .5) / 40)))（有聲段） | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |

#### Plague Tarou（`tarou_plague`，Mini）

出現位置。普隆德拉下水道 180 s（`soul @2691540`）。MVP 競技場 60 s。塔第 11–20 層 Mini 依小頭目順位。怪物定義 `soul @2670899`。新版 monsters.data.ts L38。

| 名稱鍵 | 招式函式與定義 | 條件、冷卻、距離 | 預警形狀 | 傷害或效果 | 招式音效／震動 | 新版差距與工量 |
|---|---|---|---|---|---|---|
| `Mordisco` | `aa(200,.5,700,1.5,"slash")`<br>`Ec` `main @386879` | 常規。CD 5 s，距離 ≤ 220 | cone r=200、half=.5、預警 700 ms | 頭目傷害 × 1.5 | 無<br>震動 無 | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Peste de cloaca` | `O2(4,75,1e3,.35,160,1.4,6,.3)`<br>`Ec` `main @386926` | 常規。CD 9 s，距離 ≤ 650 | circle r=75、預警 1e3 ms | 頭目傷害 × 1.4、頭目傷害 × .3 | water_spray（有聲段）<br>震動 無 | 未移植 · 大。缺專屬階段、複合區域或持續物件 |

#### Burrowing Tarou（`tarou_burrow`，Mini）

出現位置。普隆德拉下水道 180 s（`soul @2691566`）。MVP 競技場 60 s。塔第 11–20 層 Mini 依小頭目順位。怪物定義 `soul @2671045`。新版 monsters.data.ts L39。

| 名稱鍵 | 招式函式與定義 | 條件、冷卻、距離 | 預警形狀 | 傷害或效果 | 招式音效／震動 | 新版差距與工量 |
|---|---|---|---|---|---|---|
| `Mordisco` | `aa(200,.5,700,1.5,"slash")`<br>`Ec` `main @386998` | 常規。CD 5 s，距離 ≤ 220 | cone r=200、half=.5、預警 700 ms | 頭目傷害 × 1.5 | 無<br>震動 無 | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Madriguera` | `hr(xp(2,85,950,1.8,!1))`<br>`Ec` `main @387045` | 常規。CD 11 s，距離 ≤ 650 | circle r=85、預警 950 ms | 頭目傷害 × 1.8 | hammerfall<br>震動 .2, Math.min(7, (2 + ((85 * .8) / 40))) | 未移植 · 中。缺這個招式及其損益、預警或音效接線 |
| `¡Ratas!` | `Vt("tarou",3)`<br>`Ec` `main @387092` | 常規。CD 16 s，距離 ≤ 700 | 無傷害預警。出怪以煙霧提示 | 召喚 tarou × 3 | 無<br>震動 無 | 部分移植 · 中。召喚資料同值。施放競爭、報招與鎖定未接（monster-behaviors L68） |

#### Golden Thief Bug（`golden_thief_bug`，MVP）

出現位置。普隆德拉下水道 480 s（`soul @2691592`）。MVP 競技場 60 s。塔第 11–20 層 MVP 第 20 層。怪物定義 `soul @2671196`。新版 monsters.data.ts L40。

| 名稱鍵 | 招式函式與定義 | 條件、冷卻、距離 | 預警形狀 | 傷害或效果 | 招式音效／震動 | 新版差距與工量 |
|---|---|---|---|---|---|---|
| `Excavación dorada` | `hr(xp(3,95,1100,2.2))`<br>`Ec` `main @387146` | 常規。CD 14 s，距離 ≤ 650 | circle r=95、預警 1100 ms | 頭目傷害 × 2.2 | hammerfall、ef_coin<br>震動 .2, Math.min(6, (2 + (95 / 50))) | 未移植 · 中。缺這個招式及其損益、預警或音效接線 |
| `Caparazón de oro` | `hr(bO(4.5,230,2.6))`<br>`Ec` `main @387199` | 常規。CD 18 s，距離 ≤ 700 | circle r=230、預警 (4.5 * 1e3) ms | 頭目傷害 × 2.6、`guard=.75`、`guardUntil=(n.time + 4.5)`、`onGuardHit=回呼`、`guardUntil=0`、`onGuardHit=null` | ef_coin2、ef_coin<br>震動 .2, Math.min(6, (2 + (230 / 50)))、.35, 7 | 未移植 · 大。缺專屬階段、複合區域或持續物件 |
| `Codicia` | `vO(5,95,1e3,1.05,1.6)`<br>`Ec` `main @387249` | 常規。CD 13 s，距離 ≤ 650 | line len=95、w=95、預警 1e3 ms | 頭目傷害 × 1.6 | ef_coin<br>震動 .15, 3 | 未移植 · 大。缺專屬階段、複合區域或持續物件 |
| `Embestida dorada` | `es(3,1.25,Qa(480,100,900,2,"gold",{streak:!0}))`<br>`Ec` `main @387291` | 常規。CD 10 s，距離 ≤ 520 | line len=480、w=100、預警 900 ms | 頭目傷害 × 2 | ef_coin（有聲段）<br>震動 .2, Math.min(6, (2 + ((100 * .5) / 50)))（有聲段） | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Mandíbulas de oro` | `aa(235,.65,900,2.4,"gold")`<br>`Ec` `main @387368` | 常規。CD 6 s，距離 ≤ 250 | cone r=235、half=.65、預警 900 ms | 頭目傷害 × 2.4 | ef_coin<br>震動 .2, Math.min(6, (2 + (Math.max((235 * .2), Math.min((a * .4), (m * Q(e)))) / 50))) | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Enjambre` | `Vt("thief_bug",4)`<br>`Ec` `main @387425` | 常規。CD 22 s，距離 ≤ 700 | 無傷害預警。出怪以煙霧提示 | 召喚 thief_bug × 4 | 無<br>震動 無 | 部分移植 · 中。召喚資料同值。施放競爭、報招與鎖定未接（monster-behaviors L69） |

### 沉船

#### Ghostring（`ghostring`，Mini）

出現位置。沉船 180 s（`soul @2691744`）。沉船劇情 劇情（`soul @2691978`）。MVP 競技場 60 s。塔第 21–30 層 Mini 依小頭目順位。怪物定義 `soul @2671591`。新版 monsters.data.ts L44。

| 名稱鍵 | 招式函式與定義 | 條件、冷卻、距離 | 預警形狀 | 傷害或效果 | 招式音效／震動 | 新版差距與工量 |
|---|---|---|---|---|---|---|
| `Lamento` | `ba(185,1500,2.3,"dark")`<br>`Ec` `main @387812` | 常規。CD 9 s，距離 ≤ 220 | circle r=185、預警 1500 ms | 頭目傷害 × 2.3 | ef_soulstrike<br>震動 無 | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Toque fantasma` | `Za(5,66,1e3,.3,150,1.7,"dark")`<br>`Ec` `main @387855` | 常規。CD 9 s，距離 ≤ 650 | circle r=66、預警 1e3 ms | 頭目傷害 × 1.7 | ef_soulstrike<br>震動 無 | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Desvanecerse` | `wp(150,1100,2.2,"dark")`<br>`Ec` `main @387912` | 常規。CD 8 s，距離 ≤ 650 | circle r=150、預警 1100 ms | 頭目傷害 × 2.2 | ef_soulstrike<br>震動 無 | 未移植 · 中。缺這個招式及其損益、預警或音效接線 |

#### Penomena（`penomena`，Mini）

出現位置。沉船 360 s（`soul @2691767`）。MVP 競技場 60 s。塔第 21–30 層 Mini 依小頭目順位。怪物定義 `soul @2672458`。新版 monsters.data.ts L51。

| 名稱鍵 | 招式函式與定義 | 條件、冷卻、距離 | 預警形狀 | 傷害或效果 | 招式音效／震動 | 新版差距與工量 |
|---|---|---|---|---|---|---|
| `Tentáculos` | `Za(5,70,1e3,.3,160,1.7,"water")`<br>`Ec` `main @387971` | 常規。CD 7 s，距離 ≤ 650 | circle r=70、預警 1e3 ms | 頭目傷害 × 1.7 | water_spray<br>震動 無 | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Raíces del fondo` | `hr(xp(3,95,1e3,2))`<br>`Ec` `main @388026` | 常規。CD 11 s，距離 ≤ 650 | circle r=95、預警 1e3 ms | 頭目傷害 × 2 | hammerfall、ef_coin<br>震動 .2, Math.min(6, (2 + (95 / 50))) | 未移植 · 中。缺這個招式及其損益、預警或音效接線 |
| `Marea venenosa` | `Fy([180,360,540],1.4,2600,2)`<br>`Ec` `main @388075` | 常規。CD 10 s，距離 ≤ 600 | ring r=l、r0=0 或 a[c-1]、預警 2600 ms | 頭目傷害 × 2 | waves<br>震動 .25, 4 | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Brotes de Hydra` | `Vt("hydra",4)`<br>`Ec` `main @388131` | 常規。CD 18 s，距離 ≤ 700 | 無傷害預警。出怪以煙霧提示 | 召喚 hydra × 4 | 無<br>震動 無 | 部分移植 · 中。召喚資料同值。施放競爭、報招與鎖定未接（monster-behaviors L70） |
| 無名稱鍵（通用遠程攻擊） | `{range:360,cd:2.4,warn:1.3,windup:.12,radius:54,fx:"fx_hydra_atk"}`<br>`soul @2672458`、`main @607950` | CD 2.4 s × 0.85–1.15，距離 < 360，需通視 | 圓形 r=54，預警 1300 ms，特效後另有 120 ms windup | 頭目基礎傷害 | 精靈 attack 的第一個聲音。無震動 | 部分移植 · 中。ranged 參數相符。缺通視、額外 windup 與攻擊音效 |

#### Drake（`drake`，MVP）

出現位置。沉船 600 s（`soul @2691789`）。沉船劇情 劇情（`soul @2692001`）。MVP 競技場 60 s。塔第 21–30 層 MVP 第 30 層。怪物定義 `soul @2672841`。新版 monsters.data.ts L54。

| 名稱鍵 | 招式函式與定義 | 條件、冷卻、距離 | 預警形狀 | 傷害或效果 | 招式音效／震動 | 新版差距與工量 |
|---|---|---|---|---|---|---|
| `Sablazo` | `aa(480,.5,750,2.4)`<br>`Ec` `main @388181` | 常規。CD 6 s，距離 ≤ 500 | cone r=480、half=.5、預警 750 ms | 頭目傷害 × 2.4 | 無<br>震動 無 | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Remolino` | `Fy([170,340,510,680],1.6,3300,2.6)`<br>`Ec` `main @388219` | 常規。CD 16 s，距離 ≤ 680 | ring r=l、r0=0 或 a[c-1]、預警 3300 ms | 頭目傷害 × 2.6 | waves<br>震動 .25, 4 | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Oleaje` | `D2(4,700,3,1500,2.2)`<br>`Ec` `main @388275` | 常規。CD 13 s，距離 ≤ 720 | cone r=700、half=(((Math.PI * 2) / 4) / 4)、預警 1500 ms | 頭目傷害 × 2.2 | waves<br>震動 .2, 3 | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `¡A mí la tripulación!` | `Vt("pirate_skel",4)`<br>`Ec` `main @388315` | 常規。CD 18 s，距離 ≤ 700 | 無傷害預警。出怪以煙霧提示 | 召喚 pirate_skel × 4 | 無<br>震動 無 | 部分移植 · 中。召喚資料同值。施放競爭、報招與鎖定未接（monster-behaviors L71） |

### 柏伊亞嵐島

#### Deviace（`deviace`，Mini）

出現位置。柏伊亞嵐島 180 s（`soul @2692525`）。MVP 競技場 60 s。塔第 31–40 層 Mini 依小頭目順位。怪物定義 `soul @2673737`。新版 monsters.data.ts L63。

| 名稱鍵 | 招式函式與定義 | 條件、冷卻、距離 | 預警形狀 | 傷害或效果 | 招式音效／震動 | 新版差距與工量 |
|---|---|---|---|---|---|---|
| `Mordisco voraz` | `aa(210,.5,750,1.6,"water")`<br>`Ec` `main @388382` | 常規。CD 5 s，距離 ≤ 230 | cone r=210、half=.5、預警 750 ms | 頭目傷害 × 1.6 | water_spray<br>震動 無 | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Embestida abisal` | `es(3,.9,Qa(420,80,800,1.7,"water"))`<br>`Ec` `main @388435` | 常規。CD 9 s，距離 ≤ 480 | line len=420、w=80、預警 800 ms | 頭目傷害 × 1.7 | water_spray（有聲段）<br>震動 無 | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Remolino` | `ba(190,1400,2.2,"water")`<br>`Ec` `main @388499` | 常規。CD 11 s，距離 ≤ 220 | circle r=190、預警 1400 ms | 頭目傷害 × 2.2 | water_spray<br>震動 無 | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |

#### Strouf（`strouf`，Mini）

出現位置。柏伊亞嵐島 360 s（`soul @2692546`）。MVP 競技場 60 s。塔第 31–40 層 Mini 依小頭目順位。怪物定義 `soul @2673847`。新版 monsters.data.ts L64。

| 名稱鍵 | 招式函式與定義 | 條件、冷卻、距離 | 預警形狀 | 傷害或效果 | 招式音效／震動 | 新版差距與工量 |
|---|---|---|---|---|---|---|
| `Coletazo` | `aa(240,.65,900,2,"water")`<br>`Ec` `main @388554` | 常規。CD 6 s，距離 ≤ 260 | cone r=240、half=.65、預警 900 ms | 頭目傷害 × 2 | water_spray<br>震動 無 | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Thunderstorm` | `Za(3,105,1100,.35,230,2,"thunder")`<br>`Ec` `main @388600` | 常規。CD 9 s，距離 ≤ 650 | circle r=105、預警 1100 ms | 頭目傷害 × 2 | ef_thunderstorm<br>震動 無 | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Marejada` | `D2(3,620,3,1500,2)`<br>`Ec` `main @388659` | 常規。CD 13 s，距離 ≤ 650 | cone r=620、half=(((Math.PI * 2) / 3) / 4)、預警 1500 ms | 頭目傷害 × 2 | waves<br>震動 .2, 3 | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `¡Banco de peces!` | `Vt("phen",4)`<br>`Ec` `main @388699` | 常規。CD 18 s，距離 ≤ 700 | 無傷害預警。出怪以煙霧提示 | 召喚 phen × 4 | 無<br>震動 無 | 部分移植 · 中。召喚資料同值。施放競爭、報招與鎖定未接（monster-behaviors L72） |

#### King Dramoh（`king_dramoh`，Mini）

出現位置。柏伊亞嵐島 540 s（`soul @2692566`）。MVP 競技場 60 s。塔第 31–40 層 Mini 依小頭目順位。怪物定義 `soul @2673954`。新版 monsters.data.ts L65。

| 名稱鍵 | 招式函式與定義 | 條件、冷卻、距離 | 預警形狀 | 傷害或效果 | 招式音效／震動 | 新版差距與工量 |
|---|---|---|---|---|---|---|
| `Pinzazo` | `aa(250,.6,950,2.2,"water")`<br>`Ec` `main @388756` | 常規。CD 6 s，距離 ≤ 260 | cone r=250、half=.6、預警 950 ms | 頭目傷害 × 2.2 | water_spray<br>震動 無 | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Carga del rey` | `Qa(500,100,1e3,2.2,"water")`<br>`Ec` `main @388802` | 常規。CD 9 s，距離 ≤ 520 | line len=500、w=100、預警 1e3 ms | 頭目傷害 × 2.2 | water_spray（有聲段）<br>震動 無 | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Burbujas` | `Za(6,64,1050,.3,160,1.7,"water")`<br>`Ec` `main @388855` | 常規。CD 10 s，距離 ≤ 650 | circle r=64、預警 1050 ms | 頭目傷害 × 1.7 | water_spray<br>震動 無 | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Pinzas de hierro` | `ba(215,1500,2.4,"water")`<br>`Ec` `main @388909` | 常規。CD 12 s，距離 ≤ 240 | circle r=215、預警 1500 ms | 頭目傷害 × 2.4 | water_spray<br>震動 無 | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `¡Mis súbditos!` | `Vt("vadon",4)`<br>`Ec` `main @388963` | 常規。CD 18 s，距離 ≤ 700 | 無傷害預警。出怪以煙霧提示 | 召喚 vadon × 4 | 無<br>震動 無 | 部分移植 · 中。召喚資料同值。施放競爭、報招與鎖定未接（monster-behaviors L73） |

#### Kraken（`kraken`，MVP）

出現位置。柏伊亞嵐島 720 s（`soul @2692591`）。MVP 競技場 60 s。塔第 31–40 層 MVP 第 40 層。怪物定義 `soul @2674071`。新版 新版怪物目錄缺少此 ID。

| 名稱鍵 | 招式函式與定義 | 條件、冷卻、距離 | 預警形狀 | 傷害或效果 | 招式音效／震動 | 新版差距與工量 |
|---|---|---|---|---|---|---|
| `Hileras de tentáculos` | `pO(3,.4,6,95,52,.18,900,1.8)`<br>`Ec` `main @389015` | 常規。CD 8 s，距離 ≤ 700 | circle r=52、預警 900 ms | 頭目傷害 × 1.8 | water_spray<br>震動 無 | 未移植 · 中。缺這個招式及其損益、預警或音效接線 |
| `Latigazo cruzado` | `mO(760,90,1100,.7,2.2)`<br>`Ec` `main @389078` | 常規。CD 7 s，距離 ≤ 650 | line len=760、w=90、預警 1100 ms | 頭目傷害 × 2.2 | waves<br>震動 .25, 4 | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Nube de tinta` | `O2(4,80,1e3,.35,170,1.4,6,.3,!0)`<br>`Ec` `main @389129` | 常規。CD 12 s，距離 ≤ 650 | circle r=80、預警 1e3 ms | 頭目傷害 × 1.4、頭目傷害 × .3 | water_spray（有聲段）<br>震動 無 | 未移植 · 大。缺專屬階段、複合區域或持續物件 |
| `Abrazo del Kraken` | `yO(95,230,1300,900,2)`<br>`Ec` `main @389188` | 常規。CD 13 s，距離 ≤ 650 | ring r=230、r0=95、預警 1300 ms、circle r=95、預警 900 ms | 頭目傷害 × 2、頭目傷害 × (2 * 1.25) | water_spray<br>震動 .3, 5 | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Vórtice del abismo` | `WT(3.2,650,110,230,3)`<br>`Ec` `main @389240` | 常規。CD 17 s，距離 ≤ 600 | circle r=230、預警 (3.2 * 1e3) ms | 頭目傷害 × 3 | waves<br>震動 .35, 5 | 未移植 · 大。缺專屬階段、複合區域或持續物件 |
| `¡Tentáculos del Kraken!` | `Vt("kraken_leg",3)`<br>`Ec` `main @389294` | 常規。CD 22 s，距離 ≤ 700 | 無傷害預警。出怪以煙霧提示 | 召喚 kraken_leg × 3 | 無<br>震動 無 | 部分移植 · 中。召喚資料同值。施放競爭、報招與鎖定未接（monster-behaviors L74） |
| `Furia del abismo` | `Vt("kraken_leg",5)`<br>`QF` `main @397374` | 血量 HP ≤ 50%。依序一次，無獨立 CD。塔版沒有明示移除 QF 此項，召喚仍受全域限制 | 無傷害預警。出怪以煙霧提示 | 召喚 kraken_leg × 5 | 無<br>震動 無 | 未移植 · 中。已有常規召喚。缺 HP 50% 觸發與 5 隻分支 |

### 斐揚森林

#### Angeling（`angeling`，Mini）

出現位置。斐揚森林 180 s（`soul @2692794`）。MVP 競技場 60 s。塔第 41–50 層 Mini 依小頭目順位。怪物定義 `soul @2675480`。新版 monsters.data.ts L80。

| 名稱鍵 | 招式函式與定義 | 條件、冷卻、距離 | 預警形狀 | 傷害或效果 | 招式音效／震動 | 新版差距與工量 |
|---|---|---|---|---|---|---|
| `Luz sagrada` | `Za(4,72,1e3,.6,0,1.8,"holy")`<br>`Ec` `main @387475` | 常規。CD 8 s，距離 ≤ 650 | circle r=72、預警 1e3 ms | 頭目傷害 × 1.8 | magnus<br>震動 無 | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Salto angelical` | `Na(95,1200,2.2,"holy")`<br>`Ec` `main @387527` | 常規。CD 8 s，距離 ≤ 460 | circle r=95、預警 1200 ms | 頭目傷害 × 2.2 | magnus<br>震動 無 | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Juicio del cielo` | `ba(170,1500,2.4,"holy")`<br>`Ec` `main @387577` | 常規。CD 11 s，距離 ≤ 210 | circle r=170、預警 1500 ms | 頭目傷害 × 2.4 | magnus<br>震動 無 | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |

#### Deviling（`deviling`，Mini）

出現位置。斐揚森林 360 s（`soul @2692816`）。MVP 競技場 60 s。塔第 41–50 層 Mini 依小頭目順位。怪物定義 `soul @2675593`。新版 monsters.data.ts L81。

| 名稱鍵 | 招式函式與定義 | 條件、冷卻、距離 | 預警形狀 | 傷害或效果 | 招式音效／震動 | 新版差距與工量 |
|---|---|---|---|---|---|---|
| `Bola oscura` | `Za(6,64,1050,.25,160,1.7,"dark")`<br>`Ec` `main @387641` | 常規。CD 8 s，距離 ≤ 650 | circle r=64、預警 1050 ms | 頭目傷害 × 1.7 | ef_soulstrike<br>震動 無 | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Salto diabólico` | `Na(95,1150,2.2,"dark")`<br>`Ec` `main @387697` | 常規。CD 8 s，距離 ≤ 460 | circle r=95、預警 1150 ms | 頭目傷害 × 2.2 | ef_soulstrike<br>震動 無 | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Carga infernal` | `Qa(460,90,1e3,2.2,"dark")`<br>`Ec` `main @387748` | 常規。CD 9 s，距離 ≤ 460 | line len=460、w=90、預警 1e3 ms | 頭目傷害 × 2.2 | ef_soulstrike（有聲段）<br>震動 無 | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |

#### Vagabond Wolf（`vagabond_wolf`，Mini）

出現位置。斐揚森林 600 s（`soul @2692838`）。MVP 競技場 60 s。塔第 41–50 層 Mini 依小頭目順位。怪物定義 `soul @2675706`。新版 monsters.data.ts L82。

| 名稱鍵 | 招式函式與定義 | 條件、冷卻、距離 | 預警形狀 | 傷害或效果 | 招式音效／震動 | 新版差距與工量 |
|---|---|---|---|---|---|---|
| `Dentelladas` | `es(3,.5,aa(210,.5,650,1.3))`<br>`Ec` `main @389367` | 常規。CD 6 s，距離 ≤ 230 | cone r=210、half=.5、預警 650 ms | 頭目傷害 × 1.3 | 無<br>震動 無 | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Salto del lobo` | `es(2,1.1,Na(90,1e3,2.2))`<br>`Ec` `main @389418` | 常規。CD 9 s，距離 ≤ 480 | circle r=90、預警 1e3 ms | 頭目傷害 × 2.2 | hammerfall<br>震動 .2, Math.min(7, (2 + (90 / 40))) | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Carrera salvaje` | `Qa(520,90,900,2.2)`<br>`Ec` `main @389469` | 常規。CD 9 s，距離 ≤ 520 | line len=520、w=90、預警 900 ms | 頭目傷害 × 2.2 | hammerfall（有聲段）<br>震動 .2, Math.min(7, (2 + ((90 * .5) / 40)))（有聲段） | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Golpe de tierra` | `ba(210,1400,2.4)`<br>`Ec` `main @389515` | 常規。CD 11 s，距離 ≤ 230 | circle r=210、預警 1400 ms | 頭目傷害 × 2.4 | hammerfall<br>震動 .2, Math.min(7, (2 + (210 / 40))) | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Aullido de la manada` | `Vt("wolf",4)`<br>`Ec` `main @389560` | 常規。CD 18 s，距離 ≤ 700 | 無傷害預警。出怪以煙霧提示 | 召喚 wolf × 4 | 無<br>震動 無 | 部分移植 · 中。召喚資料同值。施放競爭、報招與鎖定未接（monster-behaviors L75） |

#### Eddga（`eddga`，MVP）

出現位置。斐揚森林 840 s（`soul @2692865`）。MVP 競技場 60 s。塔第 41–50 層 MVP 第 50 層。怪物定義 `soul @2675830`。新版 monsters.data.ts L83。

| 名稱鍵 | 招式函式與定義 | 條件、冷卻、距離 | 預警形狀 | 傷害或效果 | 招式音效／震動 | 新版差距與工量 |
|---|---|---|---|---|---|---|
| `Zarpazo ígneo` | `aa(240,.7,900,2.4,"blaze")`<br>`Ec` `main @392986` | 常規。CD 6 s，距離 ≤ 260 | cone r=240、half=.7、預警 900 ms | 頭目傷害 × 2.4 | ef_firehit<br>震動 .2, 3 | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Embestida ardiente` | `Qa(560,100,1e3,2.4,"fire",{trailFire:{secs:3.5,mult:.35}})`<br>`Ec` `main @393039` | 常規。CD 9 s，距離 ≤ 560 | line len=560、w=100、預警 1e3 ms | 頭目傷害 × 2.4、頭目傷害 × .35 | ef_firehit（有聲段）<br>震動 無 | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Salto del tigre` | `Na(115,1200,2.6,"blaze")`<br>`Ec` `main @393128` | 常規。CD 9 s，距離 ≤ 480 | circle r=115、預警 1200 ms | 頭目傷害 × 2.6 | ef_firehit<br>震動 .25, Math.min(6, (2 + (115 / 50))) | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Rugido infernal` | `ba(245,1600,2.6,"blaze")`<br>`Ec` `main @393180` | 常規。CD 12 s，距離 ≤ 250 | circle r=245、預警 1600 ms | 頭目傷害 × 2.6 | ef_firehit<br>震動 .25, Math.min(6, (2 + (245 / 50))) | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Lluvia de brasas` | `kp(8,72,1300,.22,220,1.8,3)`<br>`Ec` `main @393233` | 常規。CD 13 s，距離 ≤ 700 | circle r=72、預警 1300 ms | 頭目傷害 × 1.8、頭目傷害 × (1.8 * .2) | ef_firehit（有聲段）<br>震動 .25, Math.min(6, (2 + (72 / 50)))（有聲段） | 未移植 · 中。缺這個招式及其損益、預警或音效接線 |
| `¡A mí, Bigfoot!` | `Vt("bigfoot",3)`<br>`Ec` `main @393290` | 常規。CD 20 s，距離 ≤ 700 | 無傷害預警。出怪以煙霧提示 | 召喚 bigfoot × 3 | 無<br>震動 無 | 部分移植 · 中。召喚資料同值。施放競爭、報招與鎖定未接（monster-behaviors L83） |

### 斐揚洞穴

#### Skeleton General（`skeleton_general`，Mini）

出現位置。斐揚洞穴 180 s（`soul @2693071`）。MVP 競技場 60 s。塔第 51–60 層 Mini 依小頭目順位。怪物定義 `soul @2676779`。新版 monsters.data.ts L92。

| 名稱鍵 | 招式函式與定義 | 條件、冷卻、距離 | 預警形狀 | 傷害或效果 | 招式音效／震動 | 新版差距與工量 |
|---|---|---|---|---|---|---|
| `Tajo del general` | `aa(240,.6,900,2.2)`<br>`Ec` `main @389625` | 常規。CD 6 s，距離 ≤ 250 | cone r=240、half=.6、預警 900 ms | 頭目傷害 × 2.2 | 無<br>震動 無 | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `¡A la carga!` | `Qa(500,90,1e3,2.2)`<br>`Ec` `main @389672` | 常規。CD 9 s，距離 ≤ 500 | line len=500、w=90、預警 1e3 ms | 頭目傷害 × 2.2 | hammerfall（有聲段）<br>震動 .2, Math.min(7, (2 + ((90 * .5) / 40)))（有聲段） | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `¡Arqueros, disparad!` | `Za(7,60,1100,.2,170,1.5,"dust")`<br>`Ec` `main @389716` | 常規。CD 11 s，距離 ≤ 650 | circle r=60、預警 1100 ms | 頭目傷害 × 1.5 | hammerfall<br>震動 .2, Math.min(7, (2 + (60 / 40))) | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `¡A formar!` | `Vt("skel_soldier",3)`<br>`Ec` `main @389782` | 常規。CD 18 s，距離 ≤ 700 | 無傷害預警。出怪以煙霧提示 | 召喚 skel_soldier × 3 | 無<br>震動 無 | 部分移植 · 中。召喚資料同值。施放競爭、報招與鎖定未接（monster-behaviors L76）。同頭目多個召喚共用第一招冷卻 |
| `¡Arqueros, a mí!` | `Vt("skel_archer",2)`<br>`Ec` `main @389827` | 常規。CD 22 s，距離 ≤ 700 | 無傷害預警。出怪以煙霧提示 | 召喚 skel_archer × 2 | 無<br>震動 無 | 部分移植 · 中。召喚資料同值。施放競爭、報招與鎖定未接（monster-behaviors L77）。同頭目多個召喚共用第一招冷卻 |

#### Cat O' Nine Tails（`cat_o_nine_tail`，Mini）

出現位置。斐揚洞穴 360 s（`soul @2693101`）。MVP 競技場 60 s。塔第 51–60 層 Mini 依小頭目順位。怪物定義 `soul @2676919`。新版 monsters.data.ts L93。

| 名稱鍵 | 招式函式與定義 | 條件、冷卻、距離 | 預警形狀 | 傷害或效果 | 招式音效／震動 | 新版差距與工量 |
|---|---|---|---|---|---|---|
| `Zarpazos` | `es(2,.55,aa(220,.55,700,1.5,"blaze"))`<br>`Ec` `main @389896` | 常規。CD 6 s，距離 ≤ 240 | cone r=220、half=.55、預警 700 ms | 頭目傷害 × 1.5 | ef_firehit<br>震動 .2, 3 | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Fuego de zorro` | `kp(6,60,1050,.25,170,1.5,2,520)`<br>`Ec` `main @389954` | 常規。CD 10 s，距離 ≤ 650 | circle r=60、預警 1050 ms | 頭目傷害 × 1.5、頭目傷害 × (1.5 * .2) | ef_firehit（有聲段）<br>震動 .25, Math.min(6, (2 + (60 / 50)))（有聲段） | 未移植 · 中。缺這個招式及其損益、預警或音效接線 |
| `Paso de zorro` | `wp(150,1e3,2.2,"blaze")`<br>`Ec` `main @390013` | 常規。CD 9 s，距離 ≤ 650 | circle r=150、預警 1e3 ms | 頭目傷害 × 2.2 | ef_firehit<br>震動 .25, Math.min(6, (2 + (150 / 50))) | 未移植 · 中。缺這個招式及其損益、預警或音效接線 |
| `Nueve colas` | `ba(220,1400,2.4,"blaze")`<br>`Ec` `main @390062` | 常規。CD 12 s，距離 ≤ 240 | circle r=220、預警 1400 ms | 頭目傷害 × 2.4 | ef_firehit<br>震動 .25, Math.min(6, (2 + (220 / 50))) | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `¡Hermanas!` | `Vt("nine_tail",3)`<br>`Ec` `main @390111` | 常規。CD 20 s，距離 ≤ 700 | 無傷害預警。出怪以煙霧提示 | 召喚 nine_tail × 3 | 無<br>震動 無 | 部分移植 · 中。召喚資料同值。施放競爭、報招與鎖定未接（monster-behaviors L78） |

#### Hyegun（`hyegun`，Mini）

出現位置。斐揚洞穴 600 s（`soul @2693130`）。MVP 競技場 60 s。塔第 51–60 層 Mini 依小頭目順位。怪物定義 `soul @2677050`。新版 monsters.data.ts L94。

| 名稱鍵 | 招式函式與定義 | 條件、冷卻、距離 | 預警形狀 | 傷害或效果 | 招式音效／震動 | 新版差距與工量 |
|---|---|---|---|---|---|---|
| `Saltos del vampiro` | `es(4,.9,Na(80,850,1.7,"dark"))`<br>`Ec` `main @390162` | 常規。CD 9 s，距離 ≤ 520 | circle r=80、預警 850 ms | 頭目傷害 × 1.7 | ef_soulstrike<br>震動 無 | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Talismanes` | `Za(5,66,1e3,.35,150,1.6,"dark")`<br>`Ec` `main @390223` | 常規。CD 10 s，距離 ≤ 650 | circle r=66、預警 1e3 ms | 頭目傷害 × 1.6 | ef_soulstrike<br>震動 無 | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Abrazo de la muerte` | `ba(190,1300,2.4,"dark")`<br>`Ec` `main @390278` | 常規。CD 10 s，距離 ≤ 220 | circle r=190、預警 1300 ms | 頭目傷害 × 2.4 | ef_soulstrike<br>震動 無 | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Gran salto` | `Na(110,1200,2.4,"dark")`<br>`Ec` `main @390334` | 常規。CD 8 s，距離 ≤ 480 | circle r=110、預警 1200 ms | 頭目傷害 × 2.4 | ef_soulstrike<br>震動 無 | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `¡Despertad!` | `Vt("bon_gun",4)`<br>`Ec` `main @390380` | 常規。CD 18 s，距離 ≤ 700 | 無傷害預警。出怪以煙霧提示 | 召喚 bon_gun × 4 | 無<br>震動 無 | 部分移植 · 中。召喚資料同值。施放競爭、報招與鎖定未接（monster-behaviors L79） |

#### Moonlight Flower（`moonlight`，MVP）

出現位置。斐揚洞穴 840 s（`soul @2693150`）。MVP 競技場 60 s。塔第 51–60 層 MVP 第 60 層。怪物定義 `soul @2677169`。新版 monsters.data.ts L95。

| 名稱鍵 | 招式函式與定義 | 條件、冷卻、距離 | 預警形狀 | 傷害或效果 | 招式音效／震動 | 新版差距與工量 |
|---|---|---|---|---|---|---|
| `Fuego fatuo` | `kp(7,66,1100,.24,190,1.7,2.5,600)`<br>`Ec` `main @390433` | 常規。CD 10 s，距離 ≤ 650 | circle r=66、預警 1100 ms | 頭目傷害 × 1.7、頭目傷害 × (1.7 * .2) | ef_firehit（有聲段）<br>震動 .25, Math.min(6, (2 + (66 / 50)))（有聲段） | 未移植 · 中。缺這個招式及其損益、預警或音效接線 |
| `Paso de la luna` | `wp(160,1050,2.4,"blaze")`<br>`Ec` `main @390491` | 常規。CD 9 s，距離 ≤ 650 | circle r=160、預警 1050 ms | 頭目傷害 × 2.4 | ef_firehit<br>震動 .25, Math.min(6, (2 + (160 / 50))) | 未移植 · 中。缺這個招式及其損益、預警或音效接線 |
| `Danza lunar` | `es(3,1.1,wp(130,900,1.8,"blaze"))`<br>`Ec` `main @390543` | 常規。CD 13 s，距離 ≤ 650 | circle r=130、預警 900 ms | 頭目傷害 × 1.8 | ef_firehit<br>震動 .25, Math.min(6, (2 + (130 / 50))) | 未移植 · 中。缺這個招式及其損益、預警或音效接線 |
| `Abanico de llamas` | `aa(280,.6,1e3,2.4,"blaze")`<br>`Ec` `main @390601` | 常規。CD 7 s，距離 ≤ 280 | cone r=280、half=.6、預警 1e3 ms | 頭目傷害 × 2.4 | ef_firehit<br>震動 .2, 3 | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Luna de fuego` | `ba(250,1600,2.7,"blaze")`<br>`Ec` `main @390657` | 常規。CD 12 s，距離 ≤ 260 | circle r=250、預警 1600 ms | 頭目傷害 × 2.7 | ef_firehit<br>震動 .25, Math.min(6, (2 + (250 / 50))) | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Las nueve colas` | `Vt("nine_tail",3)`<br>`Ec` `main @390708` | 常規。CD 20 s，距離 ≤ 700 | 無傷害預警。出怪以煙霧提示 | 召喚 nine_tail × 3 | 無<br>震動 無 | 部分移植 · 中。召喚資料同值。施放競爭、報招與鎖定未接（monster-behaviors L80） |
| `Campana de la luna` | `hv(9)`<br>`QF` `main @397774` | 血量 HP ≤ 66%。依序一次，無獨立 CD。塔版以 ZF 取代 | 半徑 150 的鐘罩安全圈及倒數 | 999 真傷、普通鐘外 999 真傷。封印鐘須先殺 Cat o’ Nine Tail（20 秒、175000 HP），封印超時時鐘內也不安全 | bell_ding、bell_toll<br>震動 .7, 10 | 未移植 · 大。缺專屬階段、複合區域或持續物件 |
| `Campana sellada` | `_g(hv(23,{id:"cat_o_nine_tail",secs:20,hp:175e3}),"cat_o_nine_tail")`<br>`QF` `main @397819` | 血量 HP ≤ 33%。依序一次，無獨立 CD。塔版以 ZF 取代 | 半徑 150 的鐘罩安全圈及倒數 | 999 真傷、普通鐘外 999 真傷。封印鐘須先殺 Cat o’ Nine Tail（20 秒、175000 HP），封印超時時鐘內也不安全 | bell_ding、bell_toll<br>震動 .7, 10 | 未移植 · 大。缺專屬階段、複合區域或持續物件 |
| `Campana de la luna` | `hv(10)`<br>`ZF` `main @397941` | 塔版 HP ≤ 50%。依序一次，無獨立 CD | 半徑 150 的鐘罩安全圈及倒數 | 999 真傷、普通鐘外 999 真傷。封印鐘須先殺 Cat o’ Nine Tail（20 秒、175000 HP），封印超時時鐘內也不安全 | bell_ding、bell_toll<br>震動 .7, 10 | 未移植 · 大。缺專屬階段、複合區域或持續物件 |

### 普隆德拉城堡劇情

#### High Orc（`high_orc`，Mini）

出現位置。普隆德拉城堡劇情 90 s（`soul @2695350`）。MVP 競技場 60 s。怪物定義 `soul @2679432`。新版 monsters.data.ts L114。

| 名稱鍵 | 招式函式與定義 | 條件、冷卻、距離 | 預警形狀 | 傷害或效果 | 招式音效／震動 | 新版差距與工量 |
|---|---|---|---|---|---|---|
| 無名稱鍵（接觸攻擊） | Co.updateEnemies `main @607689` | 接觸。CD 1.4 s，距離小於怪物半徑 + 16 | 無 | 頭目基礎傷害 | 精靈 attack 的第一個聲音。無震動 | 部分移植 · 中。命中距離與冷卻已移植，缺攻擊音效 |

### 吉芬原野

#### Argiope（`gef_argiope`，Mini）

出現位置。吉芬原野 180 s（`soul @2694032`）。MVP 競技場 60 s。怪物定義 `soul @2680587`。新版 monsters.data.ts L125。

| 名稱鍵 | 招式函式與定義 | 條件、冷卻、距離 | 預警形狀 | 傷害或效果 | 招式音效／震動 | 新版差距與工量 |
|---|---|---|---|---|---|---|
| `Mordisco tóxico` | `kF(2,260,.55,750,400,2.2,.15,3)`<br>`Ec` `main @393652` | 常規。CD 6 s，距離 ≤ 280 | cone r=260、half=.55、預警 750 ms | 頭目傷害 × 2.2、頭目傷害 × .15 | ef_poisonattack（有聲段）<br>震動 無 | 未移植 · 中。缺這個招式及其損益、預警或音效接線 |
| `Escupitajo venenoso` | `xF(3,95,75,1e3,5,2,.25)`<br>`Ec` `main @393712` | 常規。CD 9 s，距離 ≤ 600 | circle r=75、預警 (1e3 + (f * 120)) ms、circle 地面區域 | 頭目傷害 × 2、頭目傷害 × .25 | ef_poisonattack<br>震動 無 | 未移植 · 中。缺這個招式及其損益、預警或音效接線 |
| `Telaraña` | `SF(3,.35,80,1300,4,.35)`<br>`Ec` `main @393767` | 常規。CD 11 s，距離 ≤ 600 | circle r=80、預警 1300 ms | `addBuff("slow", .35, .4)` | 無<br>震動 無 | 未移植 · 中。缺這個招式及其損益、預警或音效接線 |
| `Saco de huevos` | `MF(3,.012,8,2,130,1.8)`<br>`Ec` `main @393813` | 常規。CD 18 s，距離 ≤ 700 | circle 地面區域 | 頭目傷害 × 1.8、`spawnMinion("argiope_egg", (l.x + (ee(g) * 120)), (l.y + (Q(g) * 120)))`、`summon("argiope_spawn", b.x, b.y, 2)` | ef_poisonattack<br>震動 無 | 未移植 · 中。缺這個招式及其損益、預警或音效接線 |
| `Lluvia de arañitas` | `sz(5,95,1100,.3,240,Ql)`<br>`S1` `main @398257` | Tier 3 頭目。CD 15 s，距離 ≤ 650 | circle r=95、預警 1100 ms | 玩家最大 HP × 0.30（真傷） | ef_soulstrike（有聲段）<br>震動 .2, Math.min(6, (2 + (95 / 50)))（有聲段） | 未移植 · 中。缺 Tier 3 專屬招與真傷結算 |

#### Axe Kobold（`kobold_axe`，Mini）

出現位置。吉芬原野 360 s（`soul @2694057`）。MVP 競技場 60 s。怪物定義 `soul @2681121`。新版 monsters.data.ts L129。

| 名稱鍵 | 招式函式與定義 | 條件、冷卻、距離 | 預警形狀 | 傷害或效果 | 招式音效／震動 | 新版差距與工量 |
|---|---|---|---|---|---|---|
| `Hachazo` | `aa(230,.55,750,1.8)`<br>`Ec` `main @393876` | 常規。CD 5 s，距離 ≤ 240 | cone r=230、half=.55、預警 750 ms | 頭目傷害 × 1.8 | 無<br>震動 無 | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Grieta` | `$F(9,70,64,260,.35,450,1.9)`<br>`Ec` `main @393915` | 常規。CD 9 s，距離 ≤ 600 | line len=70、w=64、預警 450 ms | 頭目傷害 × 1.9 | hammerfall（有聲段）<br>震動 .2, Math.min(7, (2 + ((64 * .8) / 40)))（有聲段） | 未移植 · 中。缺這個招式及其損益、預警或音效接線 |
| `Carga en formación` | `EF(600,90,75,950,2)`<br>`Ec` `main @393961` | 常規。CD 14 s，距離 ≤ 600 | line len=600、w=90、預警 950 ms | 頭目傷害 × 2 | hammerfall<br>震動 無 | 未移植 · 中。缺這個招式及其損益、預警或音效接線 |
| `Asalto combinado` | `iz(170,64,150,1500,900,Ql)`<br>`S1` `main @398326` → `main @398145` | Tier 3 頭目，還需同組技閘門 sA 就緒。CD 16 s，距離 ≤ 650 | line len=(M - k)、w=64、預警 1500 ms、circle r=170、預警 (1500 + 900) ms | 玩家最大 HP × 0.30（真傷） | ef_bash、ef_soulstrike<br>震動 .15, 3、.2, Math.min(6, (2 + (170 / 50))) | 未移植 · 中。缺 Tier 3 專屬招與真傷結算 |

#### Hammer Kobold（`kobold_hammer`，Mini）

出現位置。吉芬原野 360 s（`soul @2694081`）。MVP 競技場 60 s。怪物定義 `soul @2681281`。新版 monsters.data.ts L130。

| 名稱鍵 | 招式函式與定義 | 條件、冷卻、距離 | 預警形狀 | 傷害或效果 | 招式音效／震動 | 新版差距與工量 |
|---|---|---|---|---|---|---|
| `Martillazo` | `aa(220,.5,850,2)`<br>`Ec` `main @394029` | 常規。CD 6 s，距離 ≤ 230 | cone r=220、half=.5、預警 850 ms | 頭目傷害 × 2 | 無<br>震動 無 | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Ondas sísmicas` | `CF(3,105,70,.55,900,.6,2)`<br>`Ec` `main @394068` | 常規。CD 10 s，距離 ≤ 400 | cone 地面區域、ring r=(70 + (105 * (f+1)))、r0=((70 + (105 * (f+1))) - 70)、預警 900 ms | 頭目傷害 × 2 | hammerfall<br>震動 .2, Math.min(7, (2 + (60 / 40))) | 未移植 · 中。缺這個招式及其損益、預警或音效接線 |
| `Asalto combinado` | `iz(170,64,150,1500,900,Ql)`<br>`S1` `main @398345` → `main @398145` | Tier 3 頭目，還需同組技閘門 sA 就緒。CD 16 s，距離 ≤ 650 | line len=(M - k)、w=64、預警 1500 ms、circle r=170、預警 (1500 + 900) ms | 玩家最大 HP × 0.30（真傷） | ef_bash、ef_soulstrike<br>震動 .15, 3、.2, Math.min(6, (2 + (170 / 50))) | 未移植 · 中。缺 Tier 3 專屬招與真傷結算 |

#### Mace Kobold（`kobold_mace`，Mini）

出現位置。吉芬原野 360 s（`soul @2694108`）。MVP 競技場 60 s。怪物定義 `soul @2681448`。新版 monsters.data.ts L131。

| 名稱鍵 | 招式函式與定義 | 條件、冷卻、距離 | 預警形狀 | 傷害或效果 | 招式音效／震動 | 新版差距與工量 |
|---|---|---|---|---|---|---|
| `Mazazo` | `aa(230,.55,750,1.8)`<br>`Ec` `main @394136` | 常規。CD 5 s，距離 ≤ 240 | cone r=230、half=.55、預警 750 ms | 頭目傷害 × 1.8 | 無<br>震動 無 | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Guardia` | `TF(3,200,650,2.6)`<br>`Ec` `main @394174` | 常規。CD 11 s，距離 ≤ 300 | ring 地面區域、circle r=200、預警 650 ms | 頭目傷害 × 2.6 | hammerfall<br>震動 .2, Math.min(7, (2 + (200 / 40))) | 未移植 · 中。缺這個招式及其損益、預警或音效接線 |
| `¡Arqueros!` | `Vt("kobold_archer",3)`<br>`Ec` `main @394212` | 常規。CD 16 s，距離 ≤ 700 | 無傷害預警。出怪以煙霧提示 | 召喚 kobold_archer × 3 | 無<br>震動 無 | 部分移植 · 中。召喚資料同值。施放競爭、報招與鎖定未接（monster-behaviors L84） |
| `Asalto combinado` | `iz(170,64,150,1500,900,Ql)`<br>`S1` `main @398362` → `main @398145` | Tier 3 頭目，還需同組技閘門 sA 就緒。CD 16 s，距離 ≤ 650 | line len=(M - k)、w=64、預警 1500 ms、circle r=170、預警 (1500 + 900) ms | 玩家最大 HP × 0.30（真傷） | ef_bash、ef_soulstrike<br>震動 .15, 3、.2, Math.min(6, (2 + (170 / 50))) | 未移植 · 中。缺 Tier 3 專屬招與真傷結算 |

#### Kobold Leader（`kobold_leader`，MVP）

出現位置。吉芬原野 540 s（`soul @2694133`）。MVP 競技場 60 s。怪物定義 `soul @2681611`。新版 monsters.data.ts L132。

| 名稱鍵 | 招式函式與定義 | 條件、冷卻、距離 | 預警形狀 | 傷害或效果 | 招式音效／震動 | 新版差距與工量 |
|---|---|---|---|---|---|---|
| `Gran tajo` | `AF(3,470,.32,750,.55,2.2)`<br>`Ec` `main @394274` | 常規。CD 7 s，距離 ≤ 480 | cone r=470、half=.32、預警 750 ms | 頭目傷害 × 2.2 | hammerfall<br>震動 無 | 未移植 · 中。缺這個招式及其損益、預警或音效接線 |
| `Torbellino de acero` | `PF(3,95,120,700,.5,1.4)`<br>`Ec` `main @394321` | 常規。CD 12 s，距離 ≤ 420 | circle 地面區域 | 頭目傷害 × 1.4 | 無<br>震動 無 | 未移植 · 中。缺這個招式及其損益、預警或音效接線 |
| `Triple corte` | `qF(3,520,60,.38,850,2.2)`<br>`Ec` `main @394377` | 常規。CD 9 s，距離 ≤ 520 | line len=520、w=60、預警 850 ms | 頭目傷害 × 2.2 | hammerfall<br>震動 無 | 未移植 · 中。缺這個招式及其損益、預警或音效接線 |
| `Espada giratoria` | `cF(520,56,900,480,650,8,300,700,450,2)`<br>`Ec` `main @394426` | 常規。CD 11 s，距離 ≤ 620 | line len=520、w=56、line len=ye(x-f.x,k-f.y)、w=(56 + 20)、預警 650 ms | 頭目傷害 × 2 | hammerfall<br>震動 無 | 未移植 · 中。缺這個招式及其損益、預警或音效接線 |
| `Estandarte de la tribu` | `uF(.03,650,.3,.004)`<br>`Ec` `main @394494` | 常規。CD 25 s，距離 ≤ 900 | circle 地面區域 | `spawnMinion("kobold_banner", (i.x + (ee(c) * 150)), (i.y + (Q(c) * 150)))`、`damage=Math.max(1, Math.round((v.damage / (1+t))))`、`damage=Math.round((k.damage * (1+t)))` | 無<br>震動 無 | 未移植 · 中。缺這個招式及其損益、預警或音效接線 |
| `¡A mí, kobolds!` | `Vt("kobold",4)`<br>`Ec` `main @394549` | 常規。CD 20 s，距離 ≤ 700 | 無傷害預警。出怪以煙霧提示 | 召喚 kobold × 4 | 無<br>震動 無 | 部分移植 · 中。召喚資料同值。施放競爭、報招與鎖定未接（monster-behaviors L85） |
| `Llamada a las armas` | `hF(4,3,720,165,.4,.05,6)`<br>`QF` `main @396920` | 血量 HP ≤ 60%。依序一次，無獨立 CD | 四向來援，沒有地面傷害圈 | 四方向各 3 隻跑者，跑者 40% HP。每隻到達給頭目 5% 常駐防禦，最多 6 層。12 秒結束、`guard=(Math.min(6, ((z2.get(c)??0) + 1)) * .05)`、`guardUntil=1e9` | 無<br>震動 .4, 5 | 未移植 · 大。缺專屬階段、複合區域或持續物件 |
| `Duelo del líder` | `pF(20,340,1)`<br>`QF` `main @396984` | 血量 HP ≤ 30%，後續全域冷卻 ×0.6。依序一次，無獨立 CD | ring 地面區域、決鬥柵欄與區域邊界 | 頭目傷害 × 1、封鎖玩家直到頭目死亡 | 無<br>震動 無 | 未移植 · 大。缺專屬階段、複合區域或持續物件 |
| `Tajo del caudillo` | `rz(720,26,1500,Ql)`<br>`S1` `main @398381` | Tier 3 頭目。CD 14 s，距離 ≤ 700 | cone r=720、half=((g-f) / 2)、預警 1500 ms | 玩家最大 HP × 0.30（真傷） | ef_soulstrike（有聲段）<br>震動 .2, Math.min(6, (2 + ((720 * .22) / 50)))（有聲段） | 未移植 · 中。缺 Tier 3 專屬招與真傷結算 |

#### Dragon Fly（`gef_dragon_fly`，Mini）

出現位置。吉芬變體有怪物與 Ec 登記，未找到 u1 頭目排程。怪物定義 `soul @2680981`。新版 monsters.data.ts L128。

| 名稱鍵 | 招式函式與定義 | 條件、冷卻、距離 | 預警形狀 | 傷害或效果 | 招式音效／震動 | 新版差距與工量 |
|---|---|---|---|---|---|---|
| `Picado` | `es(3,.8,Qa(420,75,700,1.7))`<br>`Ec` `main @393353` | 常規。CD 8 s，距離 ≤ 480 | line len=420、w=75、預警 700 ms | 頭目傷害 × 1.7 | hammerfall（有聲段）<br>震動 .2, Math.min(7, (2 + ((75 * .5) / 40)))（有聲段） | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Zumbido` | `ba(185,1250,2.2,"sound")`<br>`Ec` `main @393399` | 常規。CD 9 s，距離 ≤ 210 | circle r=185、預警 1250 ms | 頭目傷害 × 2.2 | mc_loud<br>震動 無 | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Aguijonazo` | `aa(270,.45,800,2)`<br>`Ec` `main @393443` | 常規。CD 6 s，距離 ≤ 280 | cone r=270、half=.45、預警 800 ms | 頭目傷害 × 2 | 無<br>震動 無 | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Vuelo rasante` | `Qa(620,90,950,2.2,"dust",{streak:!0})`<br>`Ec` `main @393483` | 常規。CD 12 s，距離 ≤ 620 | line len=620、w=90、預警 950 ms | 頭目傷害 × 2.2 | hammerfall（有聲段）<br>震動 .2, Math.min(7, (2 + ((90 * .5) / 40)))（有聲段） | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Sombra en picado` | `oF(1900,700,110,2.6)`<br>`Ec` `main @393547` | 常規。CD 11 s，距離 ≤ 650 | circle 地面區域、circle r=110 | 頭目傷害 × 2.6 | hammerfall<br>震動 .2, Math.min(7, (2 + (110 / 40)))、.3, 5 | 未移植 · 大。缺專屬階段、複合區域或持續物件 |
| `Aleteo` | `iF(320,.62,750,300,.6)`<br>`Ec` `main @393597` | 常規。CD 9 s，距離 ≤ 320 | cone r=320、half=.62、預警 750 ms | 頭目傷害 × .6 | mc_loud<br>震動 無 | 未移植 · 中。缺這個招式及其損益、預警或音效接線 |

### 哥布林營地

#### Goblin Leader（`goblin_leader`，Mini）

出現位置。哥布林營地 180 s（`soul @2694496`）。MVP 競技場 60 s。怪物定義 `soul @2683085`。新版 monsters.data.ts L144。

| 名稱鍵 | 招式函式與定義 | 條件、冷卻、距離 | 預警形狀 | 傷害或效果 | 招式音效／震動 | 新版差距與工量 |
|---|---|---|---|---|---|---|
| `Lanza giratoria` | `IF(250,40,800,1300,2.4)`<br>`Ec` `main @395050` | 常規。CD 8 s，距離 ≤ 260 | ring 地面區域、rect 地面區域、cone 地面區域 | 頭目傷害 × 2.4 | hammerfall<br>震動 .2, 4 | 未移植 · 大。缺專屬階段、複合區域或持續物件 |
| `Garfio` | `gF(520,46,750,450,150,750,.8,2.6)`<br>`Ec` `main @395101` | 常規。CD 9 s，距離 ≤ 520 | line len=520、w=46、預警 750 ms、circle r=150、預警 750 ms | 頭目傷害 × .8、頭目傷害 × 2.6 | hammerfall<br>震動 .15, 3、.22, 5 | 未移植 · 大。缺專屬階段、複合區域或持續物件 |
| `Red de captura` | `yF(95,950,1.3,115,.6,2.6)`<br>`Ec` `main @395153` | 常規。CD 12 s，距離 ≤ 600 | circle 地面區域、circle r=95、預警 950 ms、circle r=115、預警 ((1.3 * 1e3) + 250) ms | 頭目傷害 × .6、頭目傷害 × 2.6、`addBuff("slow", .85, 1.3)` | hammerfall<br>震動 .1, 2、.22, 5 | 未移植 · 大。缺專屬階段、複合區域或持續物件 |
| `Lanzas arrojadizas` | `BF(3,75,750,.45,2)`<br>`Ec` `main @395206` | 常規。CD 10 s，距離 ≤ 650 | circle r=75、預警 750 ms、circle 地面區域 | 頭目傷害 × 2 | hammerfall<br>震動 .12, 3 | 未移植 · 大。缺專屬階段、複合區域或持續物件 |
| `¡A mí, goblins!` | `Vt("goblin_1",4)`<br>`Ec` `main @395256` | 常規。CD 18 s，距離 ≤ 700 | 無傷害預警。出怪以煙霧提示 | 召喚 goblin_1 × 4 | 無<br>震動 無 | 部分移植 · 中。召喚資料同值。施放競爭、報招與鎖定未接（monster-behaviors L86） |
| `Carga goblin` | `lz(5,120,1500,1300,.12,1100,Ql)`<br>`S1` `main @398446` | Tier 3 頭目。CD 15 s，距離 ≤ 700 | line len=1500、w=120、預警 (1300 + ((y * .12) * 1e3)) ms | 玩家最大 HP × 0.30（真傷） | ef_bash<br>震動 .15, 3 | 未移植 · 中。缺 Tier 3 專屬招與真傷結算 |

#### Goblin King（`goblin_king`，MVP）

出現位置。哥布林營地 390 s（`soul @2694523`）。MVP 競技場 60 s。怪物定義 `soul @2683208`。新版 monsters.data.ts L145。

| 名稱鍵 | 招式函式與定義 | 條件、冷卻、距離 | 預警形狀 | 傷害或效果 | 招式音效／震動 | 新版差距與工量 |
|---|---|---|---|---|---|---|
| `Tridente relámpago` | `V2(500,54,850,3,150,80,600,.45,2.2,1.8)`<br>`Ec` `main @395317` | 常規。CD 8 s，距離 ≤ 560 | line len=500、w=54、預警 850 ms、circle r=80、預警 600 ms | 頭目傷害 × 2.2、頭目傷害 × 1.8 | ef_thunderstorm、ef_thunderstorm（有聲段）<br>震動 無 | 未移植 · 中。缺這個招式及其損益、預警或音效接線 |
| `Tridente giratorio` | `G2(3,330,48,1e3,3.2,1.15,.5,1.6)`<br>`Ec` `main @395388` | 常規。CD 13 s，距離 ≤ 650 | rect 地面區域、circle 地面區域、line len=330、w=48 | 頭目傷害 × 1.6 | hammerfall、ef_thunderstorm<br>震動 .2, 5 | 未移植 · 大。缺專屬階段、複合區域或持續物件 |
| `Tesoro del rey` | `U2(16,1.75,30,260,62,1e3,.13,2.2)`<br>`Ec` `main @395452` | 常規。CD 12 s，距離 ≤ 700 | circle r=62、預警 (1e3 + ((g * .13) * 1e3)) ms | 頭目傷害 × 2.2 | ef_coin、ef_coin（有聲段）<br>震動 .2, Math.min(6, (2 + (62 / 50)))（有聲段） | 未移植 · 中。缺這個招式及其損益、預警或音效接線 |
| `Cerco real` | `W2(260,44,130,900,2500,2.4)`<br>`Ec` `main @395513` | 常規。CD 14 s，距離 ≤ 700 | rect 地面區域 | 頭目傷害 × 2.4 | mc_loud、hammerfall<br>震動 .2, 4、.15, 3 | 未移植 · 大。缺專屬階段、複合區域或持續物件 |
| `¡A mí, arqueros!` | `Vt("goblin_archer",4)`<br>`Ec` `main @395564` | 常規。CD 20 s，距離 ≤ 700 | 無傷害預警。出怪以煙霧提示 | 召喚 goblin_archer × 4 | 無<br>震動 無 | 部分移植 · 中。召喚資料同值。施放競爭、報招與鎖定未接（monster-behaviors L87） |
| `Barrido del tridente` | `J2(250,.6,750,1.5)`<br>`Ec` `main @395617` | 常規。CD 3.5 s，距離 ≤ 270 | cone r=250、half=.6、預警 750 ms | 頭目傷害 × 1.5 | ef_thunderstorm<br>震動 無 | 未移植 · 中。缺這個招式及其損益、預警或音效接線 |
| `Rayos en cadena` | `dz(4,260,95,54,1200,.35,Ql)`<br>`S1` `main @398517` | Tier 3 頭目。CD 13 s，距離 ≤ 700 | circle r=95、預警 1200 ms、line len=260、w=54、預警 1200 ms | 玩家最大 HP × 0.30（真傷） | ef_soulstrike（有聲段）<br>震動 .2, Math.min(6, (2 + (95 / 50)))（有聲段） | 未移植 · 中。缺 Tier 3 專屬招與真傷結算 |

#### Goblin Steamrider（`goblin_steamrider`，Mini）

出現位置。有怪物與 Ec 登記，未找到 u1 頭目排程。怪物定義 `soul @2682933`。新版 monsters.data.ts L143。

| 名稱鍵 | 招式函式與定義 | 條件、冷卻、距離 | 預警形狀 | 傷害或效果 | 招式音效／震動 | 新版差距與工量 |
|---|---|---|---|---|---|---|
| `Embestida de vapor` | `es(2,1,Qa(560,100,900,2.3,"fire",{trailFire:{secs:3,mult:.3}}))`<br>`Ec` `main @394840` | 常規。CD 7 s，距離 ≤ 560 | line len=560、w=100、預警 900 ms | 頭目傷害 × 2.3、頭目傷害 × .3 | ef_firehit（有聲段）<br>震動 無 | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Derrape` | `mF(230,14,80,1100,110,3.5,2)`<br>`Ec` `main @394934` | 常規。CD 12 s，距離 ≤ 650 | line len=ye(y[1]-y[0],p[1]-p[0])、w=80、預警 ((1100 + (($+1) * 110)) - (($ * ((1100 / 1e3) / 14)) * 1e3)) ms | 頭目傷害 × 2、頭目傷害 × (2 * .15) | ef_firehit（有聲段）<br>震動 無 | 未移植 · 中。缺這個招式及其損益、預警或音效接線 |
| `Tablero de vapor` | `fF(130,1e3,.85,4,2.1)`<br>`Ec` `main @394983` | 常規。CD 11 s，距離 ≤ 650 | line len=(130 - 8)、w=(130 - 8)、預警 1e3 ms | 頭目傷害 × 2.1 | water_spray（有聲段）<br>震動 無 | 未移植 · 中。缺這個招式及其損益、預警或音效接線 |

### 哥布林王座

#### Goblin King（`goblin_king_t`，MVP）

出現位置。哥布林王座 1 s（`soul @2694913`）。怪物定義 `soul @2683596`。新版 新版怪物目錄缺少此 ID。

| 名稱鍵 | 招式函式與定義 | 條件、冷卻、距離 | 預警形狀 | 傷害或效果 | 招式音效／震動 | 新版差距與工量 |
|---|---|---|---|---|---|---|
| `Barrido del tridente` | `J2(250,.6,750,1.5)`<br>`Ec` `main @395686` | 王座開放槽 1。CD 3.5 s，距離 ≤ 270 | cone r=250、half=.6、預警 750 ms | 頭目傷害 × 1.5 | ef_thunderstorm<br>震動 無 | 未移植 · 大。缺專屬階段、複合區域或持續物件 |
| `Tridente relámpago` | `V2(500,54,850,3,150,80,600,.45,2.2,1.8)`<br>`Ec` `main @395739` | 王座開放槽 2。CD 8 s，距離 ≤ 560 | line len=500、w=54、預警 850 ms、circle r=80、預警 600 ms | 頭目傷害 × 2.2、頭目傷害 × 1.8 | ef_thunderstorm、ef_thunderstorm（有聲段）<br>震動 無 | 未移植 · 大。缺專屬階段、複合區域或持續物件 |
| `Tridente giratorio` | `G2(3,330,48,1e3,3.2,1.15,.5,1.6)`<br>`Ec` `main @395810` | 王座開放槽 3。CD 13 s，距離 ≤ 650 | rect 地面區域、circle 地面區域、line len=330、w=48 | 頭目傷害 × 1.6 | hammerfall、ef_thunderstorm<br>震動 .2, 5 | 未移植 · 大。缺專屬階段、複合區域或持續物件 |
| `Tesoro del rey` | `U2(16,1.75,30,260,62,1e3,.13,2.2)`<br>`Ec` `main @395874` | 王座開放槽 4。CD 12 s，距離 ≤ 700 | circle r=62、預警 (1e3 + ((g * .13) * 1e3)) ms | 頭目傷害 × 2.2 | ef_coin、ef_coin（有聲段）<br>震動 .2, Math.min(6, (2 + (62 / 50)))（有聲段） | 未移植 · 大。缺專屬階段、複合區域或持續物件 |
| `Cerco real` | `W2(260,44,130,900,2500,2.4)`<br>`Ec` `main @395935` | 王座開放槽 5。CD 14 s，距離 ≤ 700 | rect 地面區域 | 頭目傷害 × 2.4 | mc_loud、hammerfall<br>震動 .2, 4、.15, 3 | 未移植 · 大。缺專屬階段、複合區域或持續物件 |
| `Estocadas del rey` | `GF(3,340,70,650,.15,2.3)`<br>`Ec` `main @395986` | 王座開放槽 6。CD 9 s，距離 ≤ 520 | line len=Math.max(60, ye(b.x-y,b.y-p))、w=70、預警 650 ms、rect 地面區域 | 頭目傷害 × 2.3 | ef_thunderstorm<br>震動 無 | 未移植 · 大。缺專屬階段、複合區域或持續物件 |
| `Foso electrificado` | `UF(4,1100,1.4,2.4)`<br>`Ec` `main @396040` | 王座開放槽 7。CD 16 s，距離 ≤ 2000 | circle r=140、預警 1e3 ms、line len=$e.r、w=$e.r、預警 1100 ms | 頭目傷害 × 2.4 | hammerfall、ef_thunderstorm（有聲段）、ef_thunderstorm<br>震動 .22, 5、.15, 3 | 未移植 · 大。缺專屬階段、複合區域或持續物件 |
| `Tormenta real` | `KF(7,.55,75,900,2)`<br>`Ec` `main @396090` | 王座開放槽 8。CD 15 s，距離 ≤ 2000 | circle r=75、預警 900 ms | 頭目傷害 × 2 | ef_thunderstorm、ef_thunderstorm（有聲段）<br>震動 無 | 未移植 · 大。缺專屬階段、複合區域或持續物件 |
| `Furia del rey` | `XF(5,2.8,196,56,.9,2.6)`<br>`Ec` `main @396135` | 王座開放槽 9。CD 18 s，距離 ≤ 2000 | circle r=140、預警 1e3 ms、rect 地面區域 | 頭目傷害 × 2.6 | hammerfall、ef_thunderstorm（有聲段）<br>震動 .22, 5、.2, 4、.15, 3 | 未移植 · 大。缺專屬階段、複合區域或持續物件 |
| `Guardia real` | `uz(110,1500,.7,Ql)`<br>`S1` `main @398589` | Tier 3 頭目。CD 16 s，距離 ≤ 2000 | line len=((Q2(r.x,r.y,h+Math.PI) + Tu) + (Q2(r.x,r.y,h) + Tu))、w=110、floor=n.world3d.heightAt($e.x,$e.y)、預警 (1500 + (u?t*1e3:0)) ms | 玩家最大 HP × 0.30（真傷） | ef_bash<br>震動 .15, 3 | 未移植 · 大。缺專屬階段、複合區域或持續物件 |

### 洛陽節慶

#### Dancing Dragon（`dancing_dragon`，Mini）

出現位置。洛陽節慶 150 s（`soul @2693422`）。MVP 競技場 60 s。怪物定義 `soul @2677906`。新版 monsters.data.ts L102。

| 名稱鍵 | 招式函式與定義 | 條件、冷卻、距離 | 預警形狀 | 傷害或效果 | 招式音效／震動 | 新版差距與工量 |
|---|---|---|---|---|---|---|
| `Danza del dragón` | `dO(4,230,.75,80,1400,220,1.8)`<br>`Ec` `main @390771` | 常規。CD 9 s，距離 ≤ 520 | line len=230、w=80、預警 ((1400 + ((k+1) * 220)) - ((k * ((1400 / 1e3) / 4)) * 1e3)) ms | 頭目傷害 × 1.8 | ef_firehit（有聲段）<br>震動 無 | 未移植 · 中。缺這個招式及其損益、預警或音效接線 |
| `Petardos` | `Za(8,60,1e3,.18,210,1.5,"fire")`<br>`Ec` `main @390830` | 常規。CD 10 s，距離 ≤ 650 | circle r=60、預警 1e3 ms | 頭目傷害 × 1.5 | ef_firehit<br>震動 無 | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Aliento de fuego` | `aa(260,.5,900,2,"blaze")`<br>`Ec` `main @390883` | 常規。CD 6 s，距離 ≤ 270 | cone r=260、half=.5、預警 900 ms | 頭目傷害 × 2 | ef_firehit<br>震動 .2, 3 | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Coletazo` | `ba(240,1200,2,"blaze")`<br>`Ec` `main @390936` | 常規。CD 11 s，距離 ≤ 260 | circle r=240、預警 1200 ms | 頭目傷害 × 2 | ef_firehit<br>震動 .25, Math.min(6, (2 + (240 / 50))) | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Red de petardos` | `wO([{dir:"v",shift:0},{dir:"h",shift:0},{dir:"v",shift:.5}],240,90,1e3,1100,1.1,1.8)`<br>`Ec` `main @390980` | 常規。CD 15 s，距離 ≤ 750 | line len=(1e3 * 2)、w=90、預警 1100 ms | 頭目傷害 × 1.8 | ef_firehit<br>震動 .2, 4 | 未移植 · 大。缺專屬階段、複合區域或持續物件 |

#### Live Peach Tree（`live_peach_tree`，Mini）

出現位置。洛陽節慶 300 s（`soul @2693450`）。MVP 競技場 60 s。怪物定義 `soul @2678030`。新版 monsters.data.ts L103。

| 名稱鍵 | 招式函式與定義 | 條件、冷卻、距離 | 預警形狀 | 傷害或效果 | 招式音效／震動 | 新版差距與工量 |
|---|---|---|---|---|---|---|
| `Raíces en estrella` | `YT(6,560,70,900,[{rot:0,at:0},{rot:Math.PI/6,at:1.3}],.09,1.8)`<br>`Ec` `main @391111` | 常規。CD 9 s，距離 ≤ 650 | line len=560、w=70、預警 900 ms | 頭目傷害 × 1.8 | ef_poisonattack<br>震動 無 | 未移植 · 中。缺這個招式及其損益、預警或音效接線 |
| `Espiral de melocotones` | `kO(2,12,58,900,.16,38,.5,1.6)`<br>`Ec` `main @391205` | 常規。CD 11 s，距離 ≤ 650 | circle r=58、預警 900 ms | 頭目傷害 × 1.6 | water_spray（有聲段）<br>震動 無 | 未移植 · 中。缺這個招式及其損益、預警或音效接線 |
| `Sombra del melocotonero` | `MO(4,85,560,2600,2.35)`<br>`Ec` `main @391270` | 常規。CD 16 s，距離 ≤ 600 | circle r=560、預警 2600 ms、circle r=85 | 頭目傷害 × 2.35 | hammerfall<br>震動 .3, 5 | 未移植 · 大。缺專屬階段、複合區域或持續物件 |
| `Bombardeo de melocotones` | `SO(6,8,100,50,2e3,1.9)`<br>`Ec` `main @391329` | 常規。CD 12 s，距離 ≤ 700 | circle r=100、預警 2e3 ms | 頭目傷害 × 1.9 | water_spray（有聲段）<br>震動 無 | 未移植 · 中。缺這個招式及其損益、預警或音效接線 |
| `¡Brotad!` | `Vt("leaf_cat",4)`<br>`Ec` `main @391389` | 常規。CD 18 s，距離 ≤ 700 | 無傷害預警。出怪以煙霧提示 | 召喚 leaf_cat × 4 | 無<br>震動 無 | 部分移植 · 中。召喚資料同值。施放競爭、報招與鎖定未接（monster-behaviors L81） |
| `Floración` | `YT(4,600,80,800,Array.from({length:8},(a,e)=>({rot:e*.32,at:e*.45})),0,1.8)`<br>`QF` `main @397250` | 血量 HP ≤ 50%，後續全域冷卻 ×0.6。依序一次，無獨立 CD | line len=600、w=80、預警 800 ms | 頭目傷害 × 1.8 | ef_poisonattack<br>震動 無 | 未移植 · 大。缺專屬階段、複合區域或持續物件 |

#### Wanderer（`wanderer`，Mini）

出現位置。洛陽節慶 450 s（`soul @2693479`）。MVP 競技場 60 s。怪物定義 `soul @2678155`。新版 monsters.data.ts L104。

| 名稱鍵 | 招式函式與定義 | 條件、冷卻、距離 | 預警形狀 | 傷害或效果 | 招式音效／震動 | 新版差距與工量 |
|---|---|---|---|---|---|---|
| `Mil cortes` | `$O(5,760,60,900,.12,.28,1.6)`<br>`Ec` `main @391439` | 常規。CD 9 s，距離 ≤ 650 | line len=760、w=60、預警 (900 + ((f * (o-n)) * 1e3)) ms | 頭目傷害 × 1.6 | ef_bash<br>震動 .15, 3 | 未移植 · 中。缺這個招式及其損益、預警或音效接線 |
| `Sombras errantes` | `hr(CO(3,190,260,.45,900,.5,1.8))`<br>`Ec` `main @391490` | 常規。CD 11 s，距離 ≤ 650 | cone r=260、half=.45、預警 (900 + ((k * .5) * 650)) ms | 頭目傷害 × 1.8 | ef_bash<br>震動 無 | 未移植 · 中。缺這個招式及其損益、預警或音效接線 |
| `Desenvaine` | `TO(110,430,1500,1.9)`<br>`Ec` `main @391552` | 常規。CD 13 s，距離 ≤ 300 | ring r=430、r0=110、預警 1500 ms、circle r=110 | 頭目傷害 × 1.9 | ef_bash<br>震動 .25, 5 | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Cruz giratoria` | `AO(900,70,900,.75,1.8)`<br>`Ec` `main @391596` | 常規。CD 8 s，距離 ≤ 650 | line len=900、w=70、預警 900 ms | 頭目傷害 × 1.8 | ef_bash<br>震動 .15, 3 | 未移植 · 中。缺這個招式及其損益、預警或音效接線 |
| `Espíritu errante` | `JT([Math.PI/4,-Math.PI/4],230,70,950,1100,1.3,2)`<br>`QF` `main @397137` | 血量 HP ≤ 50%，後續全域冷卻 ×0.6。依序一次，無獨立 CD | line len=(950 * 2)、w=70、預警 1100 ms | 頭目傷害 × 2 | ef_bash<br>震動 .15, 3 | 未移植 · 大。缺專屬階段、複合區域或持續物件 |

#### Wooden Golem（`wooden_golem`，Mini）

出現位置。洛陽節慶 600 s（`soul @2693501`）。MVP 競技場 60 s。怪物定義 `soul @2678276`。新版 monsters.data.ts L105。

| 名稱鍵 | 招式函式與定義 | 條件、冷卻、距離 | 預警形狀 | 傷害或效果 | 招式音效／震動 | 新版差距與工量 |
|---|---|---|---|---|---|---|
| `Salto del tronco` | `Na(130,1100,2.4,"wood")`<br>`Ec` `main @391660` | 常規。CD 8 s，距離 ≤ 900 | circle r=130、預警 1100 ms | 頭目傷害 × 2.4 | hammerfall<br>震動 .2, Math.min(6, (2 + (130 / 45))) | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Raíces que te siguen` | `LO(9,70,800,.32,1.6)`<br>`Ec` `main @391712` | 常規。CD 10 s，距離 ≤ 900 | circle r=70、預警 800 ms | 頭目傷害 × 1.6 | hammerfall（有聲段）<br>震動 .2, Math.min(6, (2 + (70 / 45)))（有聲段） | 未移植 · 中。缺這個招式及其損益、預警或音效接線 |
| `Terremoto por cuadrantes` | `jO(2,480,1e3,.45,2.2)`<br>`Ec` `main @391767` | 常規。CD 13 s，距離 ≤ 500 | cone r=480、half=(Math.PI / 4)、預警 (1e3 + ((p++ * (s-.15)) * 1e3)) ms | 頭目傷害 × 2.2 | hammerfall（有聲段）<br>震動 .2, Math.min(6, (2 + ((480 * .35) / 45)))（有聲段）、.2, 4 | 未移植 · 中。缺這個招式及其損益、預警或音效接線 |
| `Tronco rodante` | `PO(820,120,1e3,420,.55,2.2)`<br>`Ec` `main @391826` | 常規。CD 9 s，距離 ≤ 850 | line len=820、w=120、預警 ((1e3 + (k * 420)) - (k * 250)) ms | 頭目傷害 × 2.2 | hammerfall（有聲段）、hammerfall<br>震動 .2, Math.min(6, (2 + ((120 * .7) / 45)))（有聲段） | 未移植 · 中。缺這個招式及其損益、預警或音效接線 |
| `Corteza espinosa` | `hr(qO(5,1.2,230,700,1.6))`<br>`Ec` `main @391880` | 常規。CD 18 s，距離 ≤ 600 | ring r=230、r0=(r.def.radius * .8)、預警 700 ms | 頭目傷害 × 1.6、`guard=.6`、`guardUntil=(i.time + 5)` | hammerfall<br>震動 .2, Math.min(6, (2 + ((r.def.radius * 1.6) / 45))) | 未移植 · 中。缺這個招式及其損益、預警或音效接線 |
| `Bosque caído` | `_O(5,820,110,1200,.45,2.2)`<br>`QF` `main @397057` | 血量 HP ≤ 50%，後續全域冷卻 ×0.6。依序一次，無獨立 CD | line len=820、w=110、預警 (1200 + ((h * (n-.15)) * 1e3)) ms | 頭目傷害 × 2.2 | hammerfall（有聲段）<br>震動 .2, Math.min(6, (2 + (110 / 45)))（有聲段）、.3, 6 | 未移植 · 大。缺專屬階段、複合區域或持續物件 |

#### Rice Cake Boy（`rice_cake_boy`，Mini）

出現位置。洛陽節慶 720 s（`soul @2693527`）。MVP 競技場 60 s。怪物定義 `soul @2678396`。新版 monsters.data.ts L106。

| 名稱鍵 | 招式函式與定義 | 條件、冷卻、距離 | 預警形狀 | 傷害或效果 | 招式音效／震動 | 新版差距與工量 |
|---|---|---|---|---|---|---|
| `Mochitsuki` | `IO(4,170,390,750,.8,2)`<br>`Ec` `main @391951` | 常規。CD 10 s，距離 ≤ 320 | circle r=170、預警 750 ms、ring r=390、r0=170、預警 750 ms | 頭目傷害 × 2 | hammerfall（有聲段）<br>震動 .2, 4 | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Mochi pegajoso` | `BO(5,85,1100,.18,230,5,.45,1.6)`<br>`Ec` `main @391997` | 常規。CD 11 s，距離 ≤ 700 | circle r=85、預警 1100 ms | 頭目傷害 × 1.6、`addBuff("slow", .45, .4)` | hammerfall（有聲段）<br>震動 無 | 未移植 · 中。缺這個招式及其損益、預警或音效接線 |
| `Lluvia de pasteles` | `Za(7,62,1e3,.2,200,1.6,"flour")`<br>`Ec` `main @392056` | 常規。CD 9 s，距離 ≤ 650 | circle r=62、預警 1e3 ms | 頭目傷害 × 1.6 | hammerfall<br>震動 無 | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Pase de mochi` | `NO(3,110,1e3,.9,2)`<br>`Ec` `main @392118` | 常規。CD 12 s，距離 ≤ 900 | line len=Math.max(60, ye(v-p,x-b))、w=110、預警 1e3 ms | 頭目傷害 × 2 | hammerfall（有聲段）<br>震動 無 | 未移植 · 中。缺這個招式及其損益、預警或音效接線 |

#### Spring Rabbit（`spring_rabbit`，Mini）

出現位置。洛陽節慶 720 s（`soul @2693554`）。MVP 競技場 60 s。怪物定義 `soul @2678548`。新版 monsters.data.ts L107。

| 名稱鍵 | 招式函式與定義 | 條件、冷卻、距離 | 預警形狀 | 傷害或效果 | 招式音效／震動 | 新版差距與工量 |
|---|---|---|---|---|---|---|
| `Saltos de primavera` | `DO(5,95,900,.32,1.8)`<br>`Ec` `main @392179` | 常規。CD 9 s，距離 ≤ 650 | circle r=95、預警 ((900 + ((b * .32) * 1e3)) - (b * 120)) ms | 頭目傷害 × 1.8 | hammerfall（有聲段）<br>震動 .2, Math.min(7, (2 + (95 / 40)))（有聲段） | 未移植 · 中。缺這個招式及其損益、預警或音效接線 |
| `Madriguera` | `hr(xp(3,90,900,1.9,!1))`<br>`Ec` `main @392231` | 常規。CD 12 s，距離 ≤ 700 | circle r=90、預警 900 ms | 頭目傷害 × 1.9 | hammerfall<br>震動 .2, Math.min(7, (2 + ((90 * .8) / 40))) | 未移植 · 中。缺這個招式及其損益、預警或音效接線 |
| `Patada giratoria` | `ba(220,900,1.8)`<br>`Ec` `main @392278` | 常規。CD 7 s，距離 ≤ 260 | circle r=220、預警 900 ms | 頭目傷害 × 1.8 | hammerfall<br>震動 .2, Math.min(7, (2 + (220 / 40))) | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |

#### White Lady（`bacsojin`，MVP）

出現位置。洛陽節慶 840 s（`soul @2693581`）。MVP 競技場 60 s。怪物定義 `soul @2678700`。新版 monsters.data.ts L108。

| 名稱鍵 | 招式函式與定義 | 條件、冷卻、距離 | 預警形狀 | 傷害或效果 | 招式音效／震動 | 新版差距與工量 |
|---|---|---|---|---|---|---|
| `Abanico de jade` | `FO(3,360,.45,800,.4,2.2)`<br>`Ec` `main @392333` | 常規。CD 7 s，距離 ≤ 420 | cone r=360、half=.45、預警 (800 + ((g * (n-.15)) * 1e3)) ms | 頭目傷害 × 2.2 | magnus<br>震動 無 | 未移植 · 中。缺這個招式及其損益、預警或音效接線 |
| `Grullas de papel` | `zO([0,Math.PI/4,Math.PI/2],230,85,900,1e3,1.25,2)`<br>`Ec` `main @392385` | 常規。CD 12 s，距離 ≤ 800 | line len=(900 * 2)、w=85、預警 1e3 ms | 頭目傷害 × 2 | magnus（有聲段）<br>震動 無 | 未移植 · 中。缺這個招式及其損益、預警或音效接線 |
| `Reflejo del lago` | `HO(430,900,.65,2.4)`<br>`Ec` `main @392464` | 常規。CD 10 s，距離 ≤ 420 | cone r=430、half=(Math.PI / 2)、預警 (900 + ((h * (t-.3)) * 1e3)) ms | 頭目傷害 × 2.4 | magnus<br>震動 .2, 4 | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Flor de loto` | `GO(3,55,900,.5,2)`<br>`Ec` `main @392513` | 常規。CD 13 s，距離 ≤ 650 | circle r=55、預警 900 ms | 頭目傷害 × 2 | magnus（有聲段）、water_spray<br>震動 無 | 未移植 · 中。缺這個招式及其損益、預警或音效接線 |
| `¡Guardias!` | `Vt("chung_e",4)`<br>`Ec` `main @392556` | 常規。CD 20 s，距離 ≤ 700 | 無傷害預警。出怪以煙霧提示 | 召喚 chung_e × 4 | 無<br>震動 無 | 部分移植 · 中。召喚資料同值。施放競爭、報招與鎖定未接（monster-behaviors L82） |
| `Remolino del lago` | `WT(3.2,620,100,220,2.6,"rose")`<br>`QF` `main @397440` | 血量 HP ≤ 66%。依序一次，無獨立 CD | circle r=220、預警 (3.2 * 1e3) ms | 頭目傷害 × 2.6 | magnus<br>震動 .35, 5 | 未移植 · 大。缺專屬階段、複合區域或持續物件 |
| `Crecida del lago` | `UO([760,600,450,300],1e3,.7,2.6)`<br>`QF` `main @397509` | 血量 HP ≤ 33%，後續全域冷卻 ×0.6。依序一次，無獨立 CD | ring r=c、r0=u、預警 1e3 ms | 頭目傷害 × 2.6 | waves、magnus<br>震動 .25, 4 | 未移植 · 大。缺專屬階段、複合區域或持續物件 |

#### Evil Snake Lord（`dark_snake_lord`，MVP）

出現位置。洛陽節慶 稀有排程 {id:"dark_snake_lord",t:846,chance:.2}（`soul @2693609`）。MVP 競技場 60 s。怪物定義 `soul @2679123`。新版 monsters.data.ts L111。

| 名稱鍵 | 招式函式與定義 | 條件、冷卻、距離 | 預警形狀 | 傷害或效果 | 招式音效／震動 | 新版差距與工量 |
|---|---|---|---|---|---|---|
| `Trazos venenosos` | `KO(3,430,230,85,900,450,6e3,.7,2,.25)`<br>`Ec` `main @392614` | 常規。CD 10 s，距離 ≤ 800 | 曲線／墨帶，多筆獨立預畫 | 頭目傷害 × 2、頭目傷害 × .25、主筆傷害與殘墨傷害分開結算 | ef_poisonattack<br>震動 無 | 未移植 · 大。缺專屬階段、複合區域或持續物件 |
| `Caligrafía de la serpiente` | `VO(300,70,1100,260,.33,900,2.2)`<br>`Ec` `main @392681` | 常規。CD 14 s，距離 ≤ 800 | 多段字形筆畫、分批預畫 | 頭目傷害 × 2.2、不直接傷害、多段字形按筆順落墨 | ef_poisonattack<br>震動 無 | 未移植 · 大。缺專屬階段、複合區域或持續物件 |
| `Pinceladas serpenteantes` | `WO(3,4,230,10,100,70,75,900,700,3e3,2.2,.2)`<br>`Ec` `main @392753` | 常規。CD 10 s，距離 ≤ 800 | 多條波浪曲線、預畫 900 ms | 頭目傷害 × 2.2、頭目傷害 × .2、3–4 條筆畫落地並留下 3 秒殘墨 | ef_poisonattack<br>震動 無 | 未移植 · 大。缺專屬階段、複合區域或持續物件 |
| `Pintura viviente` | `XO(3,220)`<br>`Ec` `main @392834` | 常規。CD 16 s，距離 ≤ 800 | 3 條曲線各預畫 500 ms、描畫 450 ms | 不直接傷害、每條末端召喚 1 隻 ink_snake | ef_poisonattack<br>震動 無 | 未移植 · 大。缺專屬階段、複合區域或持續物件 |
| `Sellos de tinta` | `YO(4,230,70,8,1.5,.025,1.8)`<br>`Ec` `main @392873` | 常規。CD 22 s，距離 ≤ 800 | circle r=70 | 無 | ef_poisonattack<br>震動 無 | 未移植 · 中。缺這個招式及其損益、預警或音效接線 |
| `Tinta en los ojos` | `JO(150,900,10,.12)`<br>`Ec` `main @392929` | 常規。CD 15 s，距離 ≤ 700 | circle r=150、預警 900 ms、circle r=80 | 頭目傷害 × .8、頭目傷害 × .12 | water_spray、ef_poisonattack<br>震動 無 | 未移植 · 中。缺這個招式及其損益、預警或音效接線 |
| `Marco de tinta` | `QO(15,760,380,.35)`<br>`QF` `main @397606` | 血量 HP ≤ 66%。依序一次，無獨立 CD | 圓形安全區由 r=760 縮至 380 | 頭目傷害 × .35、持續 15 秒。圈外每 500 ms 受傷，首次檢查延遲 1 秒 | ef_poisonattack<br>震動 無 | 未移植 · 大。缺專屬階段、複合區域或持續物件 |
| `Obra maestra` | `ZO(2)`<br>`QF` `main @397660` | 血量 HP ≤ 33%，後續全域冷卻 ×0.6。依序一次，無獨立 CD | 2 條曲線各預畫 600 ms、描畫 700 ms | 不直接傷害、每條末端召喚 1 隻 ink_serpent | ef_poisonattack<br>震動 無 | 未移植 · 大。缺專屬階段、複合區域或持續物件 |
| `Último trazo` | `eF(7,150,165,420,.5)`<br>`QF` `main @397708` | 血量 HP ≤ 10%。依序一次，無獨立 CD | 曲線走廊，預畫 1300 ms | 頭目傷害 × .5、跟隨移動淨區 7 秒。淨區外每 500 ms 受傷 | ef_poisonattack<br>震動 無 | 未移植 · 大。缺專屬階段、複合區域或持續物件 |

### 莫洛克金字塔

#### Osiris（`osiris`，MVP）

出現位置。金字塔選關條目列為 MVP，該關封閉。未找到 u1 排程（main We）。怪物定義 `soul @2671825`。新版 monsters.data.ts L46。

| 名稱鍵 | 招式函式與定義 | 條件、冷卻、距離 | 預警形狀 | 傷害或效果 | 招式音效／震動 | 新版差距與工量 |
|---|---|---|---|---|---|---|
| `Maldición de la momia` | `Za(8,66,1100,.22,200,1.7,"dark")`<br>`Ec` `main @396383` | 常規。CD 9 s，距離 ≤ 650 | circle r=66、預警 1100 ms | 頭目傷害 × 1.7 | ef_soulstrike<br>震動 無 | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Arenas del desierto` | `ba(225,1600,2.4)`<br>`Ec` `main @396450` | 常規。CD 11 s，距離 ≤ 260 | circle r=225、預警 1600 ms | 頭目傷害 × 2.4 | hammerfall<br>震動 .2, Math.min(7, (2 + (225 / 40))) | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Teletransporte` | `Na(100,1100,2.4,"dark")`<br>`Ec` `main @396499` | 常規。CD 8 s，距離 ≤ 480 | circle r=100、預警 1100 ms | 頭目傷害 × 2.4 | ef_soulstrike<br>震動 無 | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |

### 未找到常規戰鬥排程的頭目與 Tier 3 支援單位

#### Orc Hero（`orc_hero`，MVP）

出現位置。城堡過場角色。實戰排程為 High Orc（main I8.wedding、soul u1.prt_castle）。怪物定義 `soul @2671715`。新版 monsters.data.ts L45。

| 名稱鍵 | 招式函式與定義 | 條件、冷卻、距離 | 預警形狀 | 傷害或效果 | 招式音效／震動 | 新版差距與工量 |
|---|---|---|---|---|---|---|
| `Hachazo` | `aa(260,.6,1e3,2.6)`<br>`Ec` `main @396196` | 常規。CD 6 s，距離 ≤ 270 | cone r=260、half=.6、預警 1e3 ms | 頭目傷害 × 2.6 | 無<br>震動 無 | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Grito de guerra` | `ba(230,1600,2.4,"sound")`<br>`Ec` `main @396234` | 常規。CD 11 s，距離 ≤ 260 | circle r=230、預警 1600 ms | 頭目傷害 × 2.4 | mc_loud<br>震動 無 | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Carga orca` | `Qa(520,110,1e3,2.4)`<br>`Ec` `main @396287` | 常規。CD 8 s，距離 ≤ 520 | line len=520、w=110、預警 1e3 ms | 頭目傷害 × 2.4 | hammerfall（有聲段）<br>震動 .2, Math.min(7, (2 + ((110 * .5) / 40)))（有聲段） | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Salto del héroe` | `Na(110,1300,2.6)`<br>`Ec` `main @396329` | 常規。CD 9 s，距離 ≤ 480 | circle r=110、預警 1300 ms | 頭目傷害 × 2.6 | hammerfall<br>震動 .2, Math.min(7, (2 + (110 / 40))) | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |

#### Baphomet（`baphomet`，MVP）

出現位置。有怪物與 Ec 登記，未找到 u1 排程。怪物定義 `soul @2671940`。新版 新版怪物目錄缺少此 ID。

| 名稱鍵 | 招式函式與定義 | 條件、冷卻、距離 | 預警形狀 | 傷害或效果 | 招式音效／震動 | 新版差距與工量 |
|---|---|---|---|---|---|---|
| `Tormenta oscura` | `Za(12,76,1200,.15,250,1.8,"thunder")`<br>`Ec` `main @396560` | 常規。CD 10 s，距離 ≤ 700 | circle r=76、預警 1200 ms | 頭目傷害 × 1.8 | ef_thunderstorm<br>震動 無 | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Guadaña` | `aa(280,.75,950,2.8)`<br>`Ec` `main @396625` | 常規。CD 6 s，距離 ≤ 290 | cone r=280、half=.75、預警 950 ms | 頭目傷害 × 2.8 | 無<br>震動 無 | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Embestida` | `Qa(560,110,1e3,2.6)`<br>`Ec` `main @396665` | 常規。CD 8 s，距離 ≤ 560 | line len=560、w=110、預警 1e3 ms | 頭目傷害 × 2.6 | hammerfall（有聲段）<br>震動 .2, Math.min(7, (2 + ((110 * .5) / 40)))（有聲段） | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |
| `Terremoto` | `ba(260,1700,2.8)`<br>`Ec` `main @396706` | 常規。CD 12 s，距離 ≤ 290 | circle r=260、預警 1700 ms | 頭目傷害 × 2.8 | hammerfall<br>震動 .2, Math.min(7, (2 + (260 / 40))) | 未移植 · 中。缺這個招式。可共用下列幾何與排程 |

#### Shamanistic Caster（`t3_caster`，Tier 3 支援）

出現位置。Tier 3 薩滿由 Sz 管理（main Sz @405391）。怪物定義 `soul @2681962`。新版 monsters.data.ts L135。

| 名稱鍵 | 招式函式與定義 | 條件、冷卻、距離 | 預警形狀 | 傷害或效果 | 招式音效／震動 | 新版差距與工量 |
|---|---|---|---|---|---|---|
| `Tormenta chamánica` | `kp(9,115,1400,.25,600,.25,0,800,!0)`<br>`Ec` `main @394606` | 常規。CD 9 s，距離 ≤ 4000 | circle r=115、預警 1400 ms | 玩家最大 HP × .25（真傷） | ef_soulstrike（有聲段）<br>震動 .2, Math.min(6, (2 + (115 / 50)))（有聲段） | 未移植 · 中。已有薩滿生成。缺這個施法 |
| `Racimo chamánico` | `Za(10,95,1250,.1,340,.15,"shaman")`<br>`Ec` `main @394673` | 常規。CD 7 s，距離 ≤ 4000 | circle r=95、預警 1250 ms | 玩家最大 HP × .15（真傷） | ef_soulstrike<br>震動 .2, Math.min(6, (2 + (95 / 50))) | 未移植 · 中。已有薩滿生成。缺這個施法 |
| `Rejilla chamánica` | `JT([Math.PI/4,-Math.PI/4],220,80,1e3,1200,.9,.35,!0)`<br>`Ec` `main @394737` | 常規。CD 8 s，距離 ≤ 4000 | line len=(1e3 * 2)、w=80、預警 1200 ms | 玩家最大 HP × .35（真傷） | ef_bash<br>震動 .15, 3 | 未移植 · 中。已有薩滿生成。缺這個施法 |

資料表覆蓋 46 個 Mini／MVP 的 217 筆登記，另有 Tier 3 薩滿 3 筆。
220 筆中，23 筆部分移植，197 筆未移植，完整移植 0 筆。
High Orc 接觸攻擊、Penomena 通用遠程攻擊及上方模式特例另計。
