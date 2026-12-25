# 數值模型報告

在 `ro-survivors-ng/` 使用 Node.js 26。先執行 `pnpm install --frozen-lockfile`，再執行 `node scripts/balance-model/evaluate.mjs`。產生器只更新 `balance-model:start` 與 `balance-model:end` 標記之間的內容。請將手寫說明放在標記之外。

單位與限制見 [PLAN.md](PLAN.md)。本報告只列候選，不修改遊戲數值。

<!-- balance-model:start -->

## 摘要

| 類別 | 合格 | 檢查 | 修正候選 | 需模擬 |
| --- | ---: | ---: | ---: | ---: |
| 卡片 | 122 | 0 | 1 | 51 |
| 裝備 | 255 | 6 | 0 | 23 |

## 標準配裝

只計普攻與核心技能。單體以各關 MVP、清怪以各關一般怪平均。

| 職業 | 等級 | GS | 入場門檻 | 單體 | 清怪 | 有效生命 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| knight | 40 | 437 | 470 | 158 | 156 | 3011 |
| crusader | 40 | 437 | 470 | 94 | 93 | 3107 |
| wizard | 40 | 422 | 470 | 75 | 107 | 2241 |
| sage | 40 | 441 | 470 | 40 | 40 | 2407 |
| hunter | 40 | 436 | 470 | 122 | 120 | 2435 |
| bard | 40 | 432 | 470 | 119 | 117 | 2385 |
| priest | 40 | 422 | 470 | 57 | 57 | 2580 |
| monk | 40 | 419 | 470 | 69 | 68 | 2722 |
| assassin | 40 | 475 | 470 | 112 | 111 | 2456 |
| rogue | 40 | 419 | 470 | 30 | 30 | 2241 |
| blacksmith | 40 | 419 | 470 | 124 | 91 | 3060 |
| alchemist | 40 | 419 | 470 | 157 | 107 | 3060 |
| star_gladiator | 40 | 419 | 470 | 36 | 36 | 2407 |
| soul_linker | 40 | 422 | 470 | 121 | 81 | 2311 |
| knight | 70 | 738 | 580 | 244 | 242 | 7148 |
| crusader | 70 | 738 | 580 | 137 | 136 | 7333 |
| wizard | 70 | 711 | 580 | 128 | 192 | 5695 |
| sage | 70 | 750 | 580 | 45 | 44 | 6012 |
| hunter | 70 | 720 | 580 | 176 | 174 | 6176 |
| bard | 70 | 727 | 580 | 183 | 181 | 6081 |
| priest | 70 | 711 | 580 | 92 | 91 | 6326 |
| monk | 70 | 701 | 580 | 100 | 99 | 6600 |
| assassin | 70 | 799 | 580 | 172 | 170 | 6105 |
| rogue | 70 | 701 | 580 | 44 | 43 | 5695 |
| blacksmith | 70 | 701 | 580 | 181 | 134 | 7240 |
| alchemist | 70 | 701 | 580 | 243 | 160 | 7240 |
| star_gladiator | 70 | 701 | 580 | 52 | 52 | 6012 |
| soul_linker | 70 | 711 | 580 | 224 | 141 | 5831 |
| knight | 99 | 805 | 935 | 354 | 350 | 13632 |
| crusader | 99 | 805 | 935 | 198 | 196 | 13932 |
| wizard | 99 | 794 | 935 | 211 | 325 | 11298 |
| sage | 99 | 820 | 935 | 53 | 53 | 11811 |
| hunter | 99 | 804 | 935 | 262 | 259 | 12155 |
| bard | 99 | 786 | 935 | 269 | 267 | 12002 |
| priest | 99 | 794 | 935 | 146 | 144 | 12306 |
| monk | 99 | 781 | 935 | 151 | 149 | 12750 |
| assassin | 99 | 870 | 935 | 251 | 248 | 11961 |
| rogue | 99 | 781 | 935 | 65 | 64 | 11298 |
| blacksmith | 99 | 781 | 935 | 273 | 202 | 13782 |
| alchemist | 99 | 781 | 935 | 374 | 243 | 13782 |
| star_gladiator | 99 | 781 | 935 | 78 | 77 | 11811 |
| soul_linker | 99 | 794 | 935 | 373 | 231 | 11517 |

## 素質 +10 的價值

每格為「單體／清怪／生存」pt，取三個等級階段平均。

| 職業 | STR | AGI | VIT | INT | DEX | LUK |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| knight | +6.7／+6.7／0.0 | +3.5／+3.5／+2.6 | 0.0／0.0／+6.9 | 0.0／0.0／0.0 | 0.0／0.0／0.0 | +1.5／+1.5／+1.3 |
| crusader | +4.8／+4.8／0.0 | +5.6／+5.6／+2.6 | 0.0／0.0／+6.9 | 0.0／0.0／0.0 | 0.0／0.0／0.0 | +1.5／+1.5／+1.3 |
| wizard | 0.0／0.0／0.0 | +4.1／+2.7／+2.6 | 0.0／0.0／+6.9 | +8.1／+9.7／0.0 | +0.2／+0.4／0.0 | +1.5／+1.5／+1.3 |
| sage | +6.7／+6.7／0.0 | +5.6／+5.6／+2.6 | 0.0／0.0／+6.9 | 0.0／0.0／0.0 | 0.0／0.0／0.0 | +1.5／+1.5／+1.3 |
| hunter | 0.0／0.0／0.0 | +5.6／+5.6／+2.6 | 0.0／0.0／+6.7 | 0.0／0.0／0.0 | +5.3／+5.3／0.0 | +1.5／+1.5／+1.3 |
| bard | 0.0／0.0／0.0 | +3.3／+3.3／+2.6 | 0.0／0.0／+6.8 | 0.0／0.0／0.0 | +7.0／+7.0／0.0 | +1.5／+1.5／+1.3 |
| priest | 0.0／0.0／0.0 | +5.6／+5.6／+2.6 | 0.0／0.0／+6.9 | +6.2／+6.2／0.0 | 0.0／0.0／0.0 | +1.5／+1.5／+1.3 |
| monk | +5.8／+5.8／0.0 | +5.1／+5.1／+2.6 | 0.0／0.0／+6.9 | 0.0／0.0／0.0 | 0.0／0.0／0.0 | +1.5／+1.5／+1.3 |
| assassin | +6.2／+6.2／0.0 | +3.8／+3.8／+2.6 | 0.0／0.0／+6.8 | +0.3／+0.3／0.0 | +0.6／+0.6／0.0 | +1.9／+1.9／+1.3 |
| rogue | +5.3／+5.3／0.0 | +5.6／+5.6／+2.6 | 0.0／0.0／+6.9 | 0.0／0.0／0.0 | 0.0／0.0／0.0 | +1.5／+1.5／+1.3 |
| blacksmith | +5.8／+5.9／0.0 | +5.0／+5.0／+2.6 | 0.0／0.0／+6.9 | 0.0／0.0／0.0 | 0.0／0.0／0.0 | +1.5／+1.5／+1.3 |
| alchemist | +8.0／+6.6／0.0 | +2.8／+4.2／+2.6 | 0.0／0.0／+6.9 | 0.0／0.0／0.0 | 0.0／0.0／0.0 | +1.5／+1.5／+1.3 |
| star_gladiator | +5.3／+5.3／0.0 | +5.6／+5.6／+2.6 | 0.0／0.0／+6.9 | 0.0／0.0／0.0 | 0.0／0.0／0.0 | +1.5／+1.5／+1.3 |
| soul_linker | 0.0／0.0／0.0 | +2.4／+3.7／+2.6 | 0.0／0.0／+6.9 | +10.2／+8.6／0.0 | +0.6／+0.4／0.0 | +1.5／+1.5／+1.3 |

## 偏離的卡片

| 物品 | 組別 | 單體 | 清怪 | 生存 | 經濟 | 戰力 | 與中位數差 | 最受益職業 | 判定 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- |
| 幽靈波利卡片（4047） | armor T1 | 0.0 | 0.0 | +43.1 | 0.0 | +43.1 | +38.3 | soul_linker +43.1 | 修正候選 |

## 偏離的裝備

裝備數值為相對標準配裝同欄位底材的差異。

| 物品 | 組別 | 單體 | 清怪 | 生存 | 經濟 | 戰力 | 與中位數差 | 最受益職業 | 判定 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- |
| 貝利斯塔強弩（1722） | weapon bow | +71.0 | +103.1 | 0.0 | 0.0 | +87.0 | +29.1 | bard +97.5 | 檢查 |
| 妖劍 弒光（1138） | weapon sword | +20.7 | +12.5 | 0.0 | 0.0 | +16.6 | +19.2 | crusader +19.4 | 檢查 |
| 普隆德拉卷軸（22847） | acc | +4.8 | +4.8 | +18.0 | 0.0 | +22.8 | +19.1 | wizard +23.1 | 檢查 |
| 刺殺拳刃（1261） | weapon dagger | +5.4 | +5.4 | 0.0 | 0.0 | +5.4 | +15.8 | rogue +49.9 | 檢查 |
| 聖錘 十字星（1528） | weapon mace | +32.8 | +24.7 | 0.0 | 0.0 | +28.8 | +15.7 | monk +61.2 | 檢查 |
| 死神之鐮（1466） | weapon two_hand_spear | +88.1 | +89.4 | 0.0 | 0.0 | +88.8 | +15.2 | crusader +100.9 | 檢查 |

## 需要模擬的物品

這些物品含有模型無法換算的機制，不能只憑上面的數字判定偏弱。

- 卡片：小野豬卡片（stunChance）；吸血蝙蝠卡片（stunChance）；漂浮蟲卡片（stunChance、expandedStatusInflictors）；邪骸戰士卡片（stunChance）；庫克雷卡片（ext:slowSpecialist）；白鼠卡片（ext:stunSpecialist）；森靈卡片（ext:markedSpecialist）；毒魔菇卡片（ext:poisonSpecialist）；長老樹精卡片（ext:burnSpecialist）；水母卡片（stunChance）；螳螂卡片（ext:bleedSpecialist）；聖誕南瓜先生卡片（ext:xmasPumpkin）；傀儡娃娃卡片（ext:marionette）；獵蠅卡片（ext:hunterFlyChance）；小惡魔卡片（ext:silenceResist）；夢魘卡片（ext:nightmareSlowResist）；月夜貓卡片（speedMult、speedBase、regenMoving）；幽靈劍士 卡片（ext:neutralResist）；卡利斯格卡片（ext:demonResist）；深淵騎士卡片（ext:physicalBossDamage）；俄塞里斯卡片（revives）；夢魘領主卡片（ext:nightmareCurseChance）；迷幻之王 卡片（ext:darkIllusion）；幽靈弓箭手 卡片（ext:basicAttackSpeed）；幽靈卡片（dotDmg）；瑞比歐 卡片（ext:counterStunChance）；冰波利卡片（ext:xmasChillChance）；雄壯小惡魔卡片（ext:killExpBonus）；妖道卡片（ext:freezeSpecialist）；邪骸戰俘 卡片（ext:counterSleepChance）；灰森靈卡片（extraGemChance）；甜餅人卡片（potionMult、ext:xmasCookieHeal）；安東尼奧卡片（ext:xmasGiftHeal）；愛麗絲女僕 卡片（ext:aliceGuard）；獸人女戰士卡片（ext:orcDamage）；獸人弓箭手卡片（ext:orcArcherChance）；邪惡使者 卡片（ext:sonicBlowChance）；腐屍戰俘 卡片（ext:undeadExp）；艾斯恩魔女 卡片（skillMods、equipmentSkillMods、ext:performerDamage）；玩具士兵卡片（ext:xmasRangedPhysicalDamage）；殺手螳螂卡片（ext:killerMantisChance）；巨大白幽靈 卡片（ext:giantWhisper）；獸人戰士長卡片（ext:meleeReflect）；卡崙寶寶卡片（ext:xmasFrozenDamage）；阿修羅狂戰士 卡片（ext:humanDrain）；冰巨人卡片（potionMult、ext:xmasIceGuard）；大腳龍蝦卡片（ext:petrifySpecialist）；冰暴騎士卡片（ext:xmasStormGust）；卡崙卡片（speedMult、speedBase、ext:xmasHowl）；聖誕哥布靈卡片（ext:xmasSnowball）；聖誕獸人卡片（lowHpDamage、ext:xmasLowHpGuard）
- 裝備：火靈之劍（projSpeedMult、dotDmg）；火靈拳刃（dotDmg）；鋼斧（stunChance）；彎刃長矛（projSpeedMult、stunChance）；妖怪的槍（projSpeedMult、lowHpDamage）；木錘（projSpeedMult、stunChance）；鐵錘（stunChance）；鐵錘（projSpeedMult、stunChance）；粉碎錘（projSpeedMult、stunChance）；流星錘（stunChance）；鏈錘（stunChance）；風靈拳套（lowHpDamage）；停止標誌頭飾（stunChance）；整人面具（stunChance）；哥布靈面具（lowHpDamage）；骷髏戒指（potionMult、lowHpDamage）；體力項鏈（potionMult、dotDmg）；封印的紅色綢緞（potionMult、lowHpDamage）；中華手工藝品（potionMult、dotDmg）；骷髏戒指（potionMult、dotDmg）；憤怒之嘴（dotDmg）；殭屍帽（lowHpDamage）；刺針短劍（dotDmg）

## 關卡 GS 門檻

| 關卡 | 建議等級上緣 | GS 門檻 |
| --- | ---: | ---: |
| prontera | 8 | 0 |
| sewer | 12 | 20 |
| sunken | 15 | 55 |
| byalan | 20 | 110 |
| payon | 25 | 160 |
| payon_cave | 30 | 195 |
| louyang | 30 | 470 |
| geffen | 34 | 305 |
| goblin_camp | 37 | 400 |
| goblin_throne | 40 | 470 |
| pyramid | 44 | 530 |
| orc_village | 48 | 770 |
| maze | 52 | 685 |
| glast_heim | 56 | 460 |
| geffen_dungeon | 60 | 490 |
| clock_tower | 64 | 520 |
| biolab_b1 | 68 | 550 |
| gl_knt01 | 72 | 580 |
| snow_festival | 72 | 0 |
| gl_prison1 | 76 | 610 |
| toy_factory | 80 | 905 |
| deep_tide_rift | 90 | 935 |

<!-- balance-model:end -->
