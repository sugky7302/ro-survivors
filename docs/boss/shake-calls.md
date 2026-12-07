# 原作的畫面震動呼叫

這份清單來自第 105 批的 bundle 擷取。每列列出原作的 `shake(秒數, 幅度)` 呼叫、所在函式、觸發點，以及新版的處理狀態。

位元組偏移從 `ro-survivors-frontend-2026-12-02/build/` 中各檔案的開頭起算。

### `main-B5fPZH1M.js`

| 位元組偏移 | 所在函式與呼叫 | 原作觸發點 | 處理 |
|---:|---|---|---|
| 307106 | `Fe`，`a.shake(.2,Math.min(7,2+n/40))` | 頭目塵土落點，限有聲段。幅度依半徑 n 計算。 | 已接上 Eclipse 的 Salto lunar、Embestida（第 112 批），Dragon Fly 的 Picado、Vocal 的 Saltos de grillo、Mastering 的 Rebote gelatinoso、Aplastamiento、Gran salto（第 116 批），以及 Biting Tarou 的 Carrera rabiosa、Burrowing Tarou 的 Madriguera（第 117 批）。第 124 批加入 Vagabond Wolf 的 Salto del lobo、Carrera salvaje、Golpe de tierra。第 126 批加入 Skeleton General 的 ¡A la carga!、¡Arqueros, disparad!。第 129 批加入吉芬 Dragon Fly 的 Picado、Vuelo rasante、Sombra en picado，及 Kobold 的 Grieta、Ondas sísmicas、Guardia。其他招式依 `attack-gap.md` 追蹤。 第 139 批加入 Spring Rabbit 的 Saltos de primavera、Madriguera 及 Patada giratoria。 第 143 批加入 Osiris 的 Arenas del desierto。 第 145 批接上 Orc Hero 的 Carga orca 與 Salto del héroe。 |
| 307219 | `Fe`，`a.shake(.2,Math.min(6,2+n/45))` | 頭目木屑落點，限有聲段。幅度依半徑 n 計算。 | 第 139 批接上 Salto del tronco、Raíces que te siguen、Terremoto por cuadrantes、Tronco rodante、Corteza espinosa 和 Bosque caído 的有聲木屑落點。 |
| 307968 | `Fe`，`a.shake(.25,Math.min(6,2+n/50))` | 頭目環形火浪，限有聲段。幅度依半徑 n 計算。 | 已接上 Eddga 的 Salto del tigre、Rugido infernal、Lluvia de brasas（第 124 批）。Lluvia de brasas 只在首個落點觸發。 第 126 批加入 Cat O’ Nine Tails 的 Fuego de zorro、Paso de zorro、Nueve colas，以及 Moonlight Flower 的 Fuego fatuo、Paso de la luna、Danza lunar、Luna de fuego。兩招狐火只在首個落點觸發。 第 139 批加入 Dancing Dragon 的 Coletazo。 |
| 308104 | `Fe`，`a.shake(.2,Math.min(6,2+n/50))` | 頭目金幣落點，限有聲段。幅度依半徑 n 計算。 | 已接上 Golden Thief Bug 的 Excavación dorada、Caparazón de oro、Embestida dorada、Mandíbulas de oro（第 117 批），以及 Penomena 的 Raíces del fondo（第 120 批）。第 134 批加入營地及王座的 Tesoro del rey。其他招式依 `attack-gap.md` 追蹤。 |
| 308686 | `Fe`，`a.shake(.2,Math.min(6,2+n/50))` | 頭目薩滿煙霧落點，限有聲段。幅度依半徑 n 計算。 | 已接上第 129 批的 Lluvia de arañitas 首落點、Asalto combinado 中央落點與 Tajo del caudillo 各扇形的首段。 第 134 批加入營地版 Rayos en cadena 的首個圓形落點。 第 145 批接上薩滿 Tormenta chamánica 的首落點和 Racimo chamánico 的每個落點。 |
| 313591 | `Fy`，`n.shake(.25,4)` | Mastering、海王及 Drake 的分段環形波。 | 已接上 Mastering 的 Ondas de gelatina（第 116 批），以及 Penomena 的 Marea venenosa、Drake 的 Remolino（第 120 批）。每波觸發 250 ms、幅度 4。 |
| 314059 | `D2 > g`，`o.shake(.2,3)` | Drake Oleaje 與海洞 Marejada 的扇形波。每組第一道觸發。 | 已接上 Drake 的 Oleaje（第 120 批）與 Strouf 的 Marejada（第 122 批）。每組第一道觸發 200 ms、幅度 3。 |
| 314817 | `aa`，`o.shake(.2,3)` | 頭目扇形斬的 blaze 火浪分支。 | 已接上 Eddga 的 Zarpazo ígneo（第 124 批）。結算時震動 200 ms、幅度 3。 第 126 批加入 Cat O’ Nine Tails 的 Zarpazos 和 Moonlight Flower 的 Abanico de llamas。 第 139 批加入 Dancing Dragon 的 Aliento de fuego。 |
| 319273 | `mO`，`o.shake(.25,4)` | Kraken Latigazo cruzado 十字水浪。 | 已接上（第 122 批）。兩條水浪各在結算時震動 250 ms、幅度 4。 |
| 319576 | `WT`，`l.shake(.35,5)` | 渦流 venom 分支的附加震動。 | 新版沒有對應觸發點。現有頭目流程缺少這個招式分段。 |
| 319698 | `WT`，`l.shake(.35,5)` | Kraken／Bacsojin 等渦流完成時的共用震動。 | 已接上 Kraken 的 Vórtice del abismo（第 122 批）。蓄力結束時震動 350 ms、幅度 5。其他渦流依個別招式追蹤。 第 143 批加入 White Lady 的 Remolino del lago，結算時同樣震動 350 ms、幅度 5。 |
| 321048 | `yO`，`o.shake(.3,5)` | Kraken Abrazo del Kraken 的內圈水浪。 | 已接上（第 122 批）。內圈水浪結算時震動 300 ms、幅度 5。 |
| 321518 | `bO`，`n.shake(.35,7)` | Golden Thief Bug 金殼解除蓄力爆發。 | 已接上（第 117 批）。金殼解除時另觸發 350 ms、幅度 7 的爆發震動。 |
| 321995 | `vO > m`，`r.shake(.15,3)` | Golden Thief Bug Codicia 金幣棋盤。每波第一條觸發。 | 已接上（第 117 批）。每波的第一格觸發 150 ms、幅度 3 的震動。 |
| 322560 | `wO`，`r.shake(.2,4)` | Red de petardos 火線網。每波第一條火線觸發。 | 第 139 批接上 Red de petardos。三波各在首條火線結算時震動。 |
| 324861 | `MO`，`o.shake(.3,5)` | Sombra del melocotonero 有安全區的落地衝擊。 | 第 139 批接上 Sombra del melocotonero。大圓結算時震動一次，安全區只排除傷害。 |
| 325340 | `b1`，`a.shake(.15,3)` | 幽靈直線斬。只在帶聲旗標時觸發。 | 第 139 批接上 Mil cortes、Cruz giratoria 和 Espíritu errante 的有聲斬線。 |
| 327296 | `TO`，`n.shake(.25,5)` | Desenvaine 環形斬擊。 | 第 139 批接上 Desenvaine。外環結算時震動一次。 |
| 329160 | `jO`，`o.shake(.2,4)` | Wooden Golem 四分區地震。 | 第 139 批接上 Terremoto por cuadrantes。六個危險扇形各震動一次，每波首區另有木屑震動。 |
| 330627 | `_O`，`i.shake(.3,6)` | Wooden Golem Bosque caído 倒木攻擊。 | 第 139 批接上 Bosque caído。五條倒木各震動一次，首條另有木屑震動。 |
| 330947 | `IO`，`i.shake(.2,4)` | Rice Cake Boy Mochitsuki 交替圓形與環形衝擊。 | 第 139 批接上 Mochitsuki。四次搗擊各震動一次。 |
| 334755 | `HO`，`n.shake(.2,4)` | Bacsojin Reflejo del lago 的兩次扇形攻擊。 | 第 143 批接上 Reflejo del lago。正反兩個半圓各震動 200 ms、幅度 4。 |
| 335546 | `UO`，`n.shake(.25,4)` | Bacsojin Crecida del lago 階段環形波。 | 第 143 批接上 Crecida del lago。三道環形水位各震動 250 ms、幅度 4。 |
| 343025 | `tF`，`a.shake(.4,3+c*4)` | Evil Snake Lord 召喚儀式的三段計時。c 為 0.15、0.5、0.85。 | 第 145 批接上。儀式開始後 0.9、3.0、5.1 秒依序震動 400 ms。 |
| 343102 | `tF`，`a.shake(.6,9)` | Evil Snake Lord 召喚儀式結束。 | 第 145 批接上。頭目登場前 50 ms 爆發，震動 600 ms、幅度 9。 |
| 345313 | `hv > update`，`t.shake(.7,10)` | Moonlight 的鐘響時震動。解除封印有獨立提示音。 | 已接上場地版月之鐘、封印之鐘與塔版月之鐘（第 126 批）。各在倒數結束時震動 700 ms、幅度 10。 |
| 346785 | `oF > update`，`n.shake(.3,5)` | Sombra en picado 隱身俯衝落地。 | 已接上吉芬 Dragon Fly 的 Sombra en picado（第 129 批）。落地觸發 300 ms、幅度 5，另有塵土震動。 |
| 351903 | `hF`，`l.shake(.4,5)` | Kobold Leader 階段技 Llamada a las armas。 | 已接上 Kobold Leader 的 Llamada a las armas（第 129 批）。施放時震動 400 ms、幅度 5。 |
| 356226 | `gF`，`c.shake(.15,3)` | Goblin Leader Garfio 首次落點。 | 已接上 Garfio（第 134 批）。直線命中後 110 ms 觸發 150 ms、幅度 3 的震動。 |
| 356852 | `gF > update`，`c.shake(.22,5)` | Goblin Leader Garfio 拉回效果結尾。 | 已接上 Garfio（第 134 批）。拉動結束並完成圓形預警後震動 220 ms、幅度 5。 |
| 358260 | `yF`，`u.shake(.1,2)` | Goblin Leader Red de captura 捕網落地。 | 已接上 Red de captura（第 134 批）。捕網落地時震動 100 ms、幅度 2。 |
| 358886 | `yF`，`u.shake(.22,5)` | Goblin Leader Red de captura 捕網收束。 | 已接上 Red de captura（第 134 批）。跳躍落地時震動 220 ms、幅度 5。 |
| 360159 | `G2 > _ > update`，`h.shake(.2,5)` | Goblin King 旋轉三叉戟落點。 | 已接上營地及王座的 Tridente giratorio（第 134 批）。三叉戟落地時震動 200 ms、幅度 5。 |
| 370393 | `IF > update`，`o.shake(.2,4)` | Goblin Leader Lanza giratoria 落點。 | 已接上 Lanza giratoria（第 134 批）。每次施放只有首次命中震動 200 ms、幅度 4。 |
| 373497 | `W2 > update`，`c.shake(.2,4)` | Goblin King Cerco real 包圍攻擊第一段。 | 已接上營地及王座的 Cerco real（第 134 批）。隊列收到中心時震動 200 ms、幅度 4。 |
| 373808 | `W2 > update`，`c.shake(.15,3)` | Goblin King Cerco real 包圍攻擊第二段。 | 已接上營地及王座的 Cerco real（第 134 批）。移動隊列首次命中時震動 150 ms、幅度 3。 |
| 375026 | `BF > update`，`l.shake(.12,3)` | Goblin Leader Lanzas arrojadizas 投槍落地。 | 已接上 Lanzas arrojadizas（第 134 批）。三支槍各在落地時震動 120 ms、幅度 3。 |
| 379055 | `k1`，`a.shake(.22,5)` | Goblin King 招式共用的中心衝擊。 | 已接上王座現身、退場、Foso electrificado 與 Furia del rey（第 134 批）。中心衝擊震動 220 ms、幅度 5。 |
| 381807 | `UF`，`o.shake(.15,3)` | Goblin King Foso electrificado 交錯電擊。 | 已接上 Foso electrificado（第 134 批）。每輪對角電擊的第一區震動 150 ms、幅度 3。 |
| 383544 | `WF > update`，`a.shake(.15,3)` | Goblin King Furia del rey 的收縮電圈命中玩家。 | 已接上 Furia del rey（第 134 批）。每道收縮電圈首次命中時震動 150 ms、幅度 3。 |
| 383916 | `XF`，`c.shake(.2,4)` | Goblin King Furia del rey。只在第一段觸發。 | 已接上 Furia del rey（第 134 批）。首道電圈生成時震動 200 ms、幅度 4。 |
| 398844 | `Bg`，`a.shake(.15,3)` | 薩滿直線攻擊。只在帶聲旗標時觸發。 | 已接上三種 Kobold 共用的 Asalto combinado（第 129 批）。只在第一邊的第一條斬線結算時觸發 150 ms、幅度 3。 第 134 批加入 Carga goblin 有聲路徑與 Guardia real 每組第一條路徑。 第 145 批接上薩滿 Rejilla chamánica 每組首條斬線的震動。 |
| 515413 | `I8 > wedding`，`t.shake(.3,5)` | 婚禮過場的國王受擊。 | 第 145 批接上單次婚禮打擊。震動 300 ms、幅度 5。 |
| 518854 | `I8 > highOrc`，`t.shake(.35,6)` | High Orc 對決過場的受擊。 | 劇情過場（不在範圍）。 |
| 525147 | `I8 > eliteFight`，`n.shake(.25,4)` | 精銳戰過場的第一段衝擊。 | 劇情過場（不在範圍）。 |
| 525902 | `I8 > eliteFight`，`n.shake(.5,8)` | 精銳戰過場的隕石和末段攻擊。 | 劇情過場（不在範圍）。 |
| 580688 | `Co > meteorRain`，`this.shake(.15,4)` | 逾時流星實際落地。命中檢查前觸發。 | 本批補上。使用 `onMeteorImpact`。 |
| 620705 | `Co > chainProvoked`，`this.shake(.12,2)` | 神祇 Provoke 開始拉近非頭目目標。 | 本批補上。使用 `chainProvoked` 的非頭目拉近。 |
| 625615 | `Co > updateBastion`，`this.shake(.2,5)` | Endure 的 Bastion 到期或吸收耗盡後爆發。 | 本批補上。使用 `burstBastion`。 |
| 650315 | `Co > dragCarried`，`this.shake(.16,3+Math.min(r,6))` | 拖曳投射物結束，依被拖曳敵人數 r 計算幅度。 | 新版沒有對應觸發點。現有投射物沒有拖曳乘載清單及拖曳結算。 |
| 651180 | `Co > vortexCarry`，`this.shake(.2,5)` | Arrow Repel 渦旋投射物結束時爆發。 | 新版沒有對應觸發點。現有投射物沒有渦旋乘載及終段爆發。 |

### `soul_linker-JI7_ZzFw.js`

| 位元組偏移 | 所在函式與呼叫 | 原作觸發點 | 處理 |
|---:|---|---|---|
| 2589296 | `ZE`，`t.shake(.18,3)` | Demoralizing Shout 與神祇 Crazy Uproar 的喊聲震波。 | 本批補上。使用成功施放事件。 |
| 2602471 | `QG > update`，`t.shake(.12,3)` | Vending 機器落地，開始引誘。 | 本批補上神祇 Vending。新版基礎 Vending 只有週期地面傷害。 |
| 2836217 | `g8`，`t.shake(.3,6)` | Magnum Break 命中波段。 | 本批補上。使用 `fx_magnum`。 |
| 2848754 | `V8`，`t.shake(.3,5)` | Bash 的 slam。原作 `mod.cone > 0` 分支呼叫。 | 新版沒有對應觸發點。一般 Bash 濺射涵蓋更廣的條件，缺少原作獨立的 slam 分支。 |
| 2879468 | `vQ`，`t.shake(.15,3)` | 冰爆天賦的碎冰。原作依特效容量與 120 ms 間隔節流。 | 本批補上。使用 `fx_ice_burst` 並保留 120 ms 間隔。 |
| 2879510 | `R7`，`t.shake(.3,5)` | 神祇 Thunderstorm 結束後的 Lord of Vermilion。 | 本批補上。使用 `fx_lord_of_vermilion`。 |
| 2910904 | `pT`，`e.shake(.08,2)` | 線型箭束生成。原作由神祇 Double Strafe 與 Retreat 送入。 | 本批補上兩個現有的神祇線型射擊。新版基礎 Retreat 缺少獨立的落地射擊觸發點。 |
| 2949416 | `IW`，`t.shake(.15,4)` | Holy Smite 命中。 | 本批補上。使用 `fx_holy_smite`。 |
| 2972051 | `Ye("shield_bash") > model > launch`，`e.shake(.18,6)` | Shield Bash 第 0 發盾牌發射。 | 本批補上。每次成功施放只震動一次。 |
| 2972135 | `Ye("shield_bash") > model > end`，`e.shake(.12,4)` | Shield Bash 第 0 發盾牌銷毀。 | 本批補上。首發盾牌到期或因碰撞消耗時震動。 |
| 2984659 | `p9`，`t.shake(.18,5)` | Arcane Shot 天賦 Convergencia elemental。原作只在拉動結束且存活目標燃燒時爆發。 | 新版沒有對應觸發點。現有拉動尾段有暈眩與易傷，缺少此天賦爆發。 |
| 3011066 | `Ye("cart_revolution") > e > fx`，`a.shake(.14,4)` | Cart Revolution 首次落地。 | 本批補上。使用 `fx_cart_revolution`。 |
| 3013134 | `Ye("enlarge_weight") > e`，`a.shake(.2,6)` | Enlarge Weight Limit 的低血量防守施放。 | 本批補上。使用成功施放事件。 |
| 3016667 | `U9`，`t.shake(.16,5)` | 神祇 Cart Rush 的 Estampida 落地。 | 本批補上。使用 `fx_stampede`。 |
| 3019356 | `Ye("vending")`，`e.shake(.18,5)` | Vending 結束爆炸。 | 本批補上神祇 Vending。新版基礎 Vending 缺少終段爆炸。 |
| 3197660 | `Ae("combo_finish") > fx`，`e.shake(.15,4)` | Combo Finish 命中。 | 本批補上。使用 `fx_combo_finish`。 |
| 3198530 | `Ae("asura_strike") > fx`，`e.shake(.3,8)` | Asura Strike 命中。 | 本批補上。使用 `fx_asura_strike`。 |
| 3227803 | `Ae("rush_quake") > fx`，`e.shake(.25,6)` | Rush Quake 命中。 | 本批補上。使用 `fx_rush_quake`。 |

