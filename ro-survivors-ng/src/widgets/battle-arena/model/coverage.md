# 戰鬥模擬核心對照覆蓋清單（coverage.md）

本文件逐列對照原作 `build/soul_linker-JI7_ZzFw.js`（Build `7e733d390`）與本專案 `src/game/` 的實作與測試覆蓋。表內檔名保留盤點時的名稱。現行位置見 [T33 逐檔對照](../../../../../docs/battle-fsd-split/T33-FILES.md)。

## 1. 技能對照表（Ae / Ye / Ct / YT 共 179 招＋武器普攻 20 招＝199 招）

| # | 技能 ID | 註冊函式 | Bundle 位置 | 實作函式 | 對應測試 |
| --- | --- | --- | --- | --- | --- |
| 1 | `atk_bow` | `basic` | `soul_linker@2497859` | `skill-executor.ts:executeActiveSkill (Gt)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 2 | `atk_gun` | `basic` | `soul_linker@2497869` | `skill-executor.ts:executeActiveSkill (Gt)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 3 | `atk_shuriken` | `basic` | `soul_linker@2497879` | `skill-executor.ts:executeActiveSkill (Gt)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 4 | `atk_rod` | `basic` | `soul_linker@2497894` | `skill-executor.ts:executeActiveSkill (Gt)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 5 | `atk_instrument` | `basic` | `soul_linker@2497904` | `skill-executor.ts:executeActiveSkill (Gt)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 6 | `atk_infused` | `basic` | `soul_linker@2497999` | `skill-executor.ts:executeActiveSkill (eK)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 7 | `bash` | `Ye` | `soul_linker@2682244` | `skill-executor.ts:executeActiveSkill (Kt)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 8 | `magnum` | `Ye` | `soul_linker@2684674` | `skill-executor.ts:executeActiveSkill (Ao)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 9 | `sword_dance` | `Ye` | `soul_linker@2685137` | `skill-executor.ts:executeActiveSkill (Ao)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 10 | `provoke` | `Ye` | `soul_linker@2685871` | `skill-executor.ts:executeActiveSkill (Ao)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 11 | `demoralizing_shout` | `Ye` | `soul_linker@2686367` | `skill-executor.ts:executeActiveSkill (Ao)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 12 | `shield_bash` | `Ye` | `soul_linker@2686935` | `skill-executor.ts:executeActiveSkill (Gt)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 13 | `sword_mastery` | `Ct` | `soul_linker@2687892` | `player-init.ts:computeBattleStats (PASSIVE_SKILL_SPECS)` | skill-executor.spec.ts > 註冊了全部 168 主動技能與 31 被動技能 |
| 14 | `two_hand` | `Ct` | `soul_linker@2687987` | `player-init.ts:computeBattleStats (PASSIVE_SKILL_SPECS)` | skill-executor.spec.ts > 註冊了全部 168 主動技能與 31 被動技能 |
| 15 | `endure` | `Ye` | `soul_linker@2688090` | `skill-executor.ts:executeDedicatedSkill (endure)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 + 特化技能與全部技能內 ie() 天賦效果 |
| 16 | `hp_recovery` | `Ye` | `soul_linker@2688664` | `skill-executor.ts:executeDedicatedSkill (hp_recovery)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 + 特化技能與全部技能內 ie() 天賦效果 |
| 17 | `auto_berserk` | `Ct` | `soul_linker@2689198` | `player-init.ts:computeBattleStats (PASSIVE_SKILL_SPECS)` | skill-executor.spec.ts > 註冊了全部 168 主動技能與 31 被動技能 |
| 18 | `firebolt` | `Ye` | `soul_linker@2689629` | `skill-executor.ts:executeActiveSkill (kt)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 19 | `coldbolt` | `Ye` | `soul_linker@2690110` | `skill-executor.ts:executeActiveSkill (kt)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 20 | `lightning` | `Ye` | `soul_linker@2690654` | `skill-executor.ts:executeActiveSkill (kt)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 21 | `soul_strike` | `Ye` | `soul_linker@2691106` | `skill-executor.ts:executeActiveSkill (kt)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 22 | `napalm` | `Ye` | `soul_linker@2691806` | `skill-executor.ts:executeActiveSkill (kt)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 23 | `fire_wall` | `Ye` | `soul_linker@2692268` | `skill-executor.ts:executeActiveSkill (jf)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 24 | `frost_diver` | `Ye` | `soul_linker@2692848` | `skill-executor.ts:executeActiveSkill (kt)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 25 | `sight` | `Ye` | `soul_linker@2693494` | `skill-executor.ts:executeActiveSkill (M1)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 26 | `thunderstorm` | `Ye` | `soul_linker@2694488` | `skill-executor.ts:executeActiveSkill (Cn)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 27 | `sp_recovery` | `Ct` | `soul_linker@2695318` | `player-init.ts:computeBattleStats (PASSIVE_SKILL_SPECS)` | skill-executor.spec.ts > 註冊了全部 168 主動技能與 31 被動技能 |
| 28 | `energy_coat` | `Ct` | `soul_linker@2695421` | `player-init.ts:computeBattleStats (PASSIVE_SKILL_SPECS)` | skill-executor.spec.ts > 註冊了全部 168 主動技能與 31 被動技能 |
| 29 | `stone_curse` | `Ct` | `soul_linker@2695531` | `player-init.ts:computeBattleStats (PASSIVE_SKILL_SPECS)` | skill-executor.spec.ts > 註冊了全部 168 主動技能與 31 被動技能 |
| 30 | `double_strafe` | `Ye` | `soul_linker@2695890` | `skill-executor.ts:executeActiveSkill (c8)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 31 | `arrow_shower` | `Ye` | `soul_linker@2696460` | `skill-executor.ts:executeActiveSkill (d8)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 32 | `arrow_rain` | `Ye` | `soul_linker@2697218` | `skill-executor.ts:executeActiveSkill (Cn)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 33 | `retreat` | `Ye` | `soul_linker@2698001` | `skill-executor.ts:executeActiveSkill (u8)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 34 | `arcane_shot` | `Ye` | `soul_linker@2698745` | `skill-executor.ts:executeActiveSkill (kt)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 35 | `fire_arrow` | `Ye` | `soul_linker@2700448` | `skill-executor.ts:executeActiveSkill (kt)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 36 | `arrow_repel` | `Ye` | `soul_linker@2701421` | `skill-executor.ts:executeActiveSkill (Gt)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 37 | `owls_eye` | `Ct` | `soul_linker@2701964` | `player-init.ts:computeBattleStats (PASSIVE_SKILL_SPECS)` | skill-executor.spec.ts > 註冊了全部 168 主動技能與 31 被動技能 |
| 38 | `vultures_eye` | `Ct` | `soul_linker@2702067` | `player-init.ts:computeBattleStats (PASSIVE_SKILL_SPECS)` | skill-executor.spec.ts > 註冊了全部 168 主動技能與 31 被動技能 |
| 39 | `concentration` | `Ye` | `soul_linker@2702217` | `skill-executor.ts:executeDedicatedSkill (concentration)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 + 特化技能與全部技能內 ie() 天賦效果 |
| 40 | `making_arrow` | `Ct` | `soul_linker@2702864` | `player-init.ts:computeBattleStats (PASSIVE_SKILL_SPECS)` | skill-executor.spec.ts > 註冊了全部 168 主動技能與 31 被動技能 |
| 41 | `heal` | `Ye` | `soul_linker@2704238` | `skill-executor.ts:executeDedicatedSkill (heal)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 + 特化技能與全部技能內 ie() 天賦效果 |
| 42 | `holy_light` | `Ye` | `soul_linker@2706204` | `skill-executor.ts:executeActiveSkill (kt)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 43 | `ruwach` | `Ye` | `soul_linker@2707813` | `skill-executor.ts:executeActiveSkill (S9)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 44 | `decrease_agi` | `Ye` | `soul_linker@2708566` | `skill-executor.ts:executeActiveSkill (Ao)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 45 | `signum_crucis` | `Ye` | `soul_linker@2709961` | `skill-executor.ts:executeDedicatedSkill (signum_crucis)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 + 特化技能與全部技能內 ie() 天賦效果 |
| 46 | `aqua_benedicta` | `Ye` | `soul_linker@2711279` | `skill-executor.ts:executeDedicatedSkill (aqua_benedicta)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 + 特化技能與全部技能內 ie() 天賦效果 |
| 47 | `blessing` | `Ye` | `soul_linker@2713734` | `skill-executor.ts:executeDedicatedSkill (blessing)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 + 特化技能與全部技能內 ie() 天賦效果 |
| 48 | `holy_smite` | `Ye` | `soul_linker@2714091` | `skill-executor.ts:executeActiveSkill (kt)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 49 | `increase_agi` | `Ct` | `soul_linker@2715244` | `player-init.ts:computeBattleStats (PASSIVE_SKILL_SPECS)` | skill-executor.spec.ts > 註冊了全部 168 主動技能與 31 被動技能 |
| 50 | `angelus` | `Ct` | `soul_linker@2715374` | `player-init.ts:computeBattleStats (PASSIVE_SKILL_SPECS)` | skill-executor.spec.ts > 註冊了全部 168 主動技能與 31 被動技能 |
| 51 | `divine_protection` | `Ct` | `soul_linker@2715455` | `player-init.ts:computeBattleStats (PASSIVE_SKILL_SPECS)` | skill-executor.spec.ts > 註冊了全部 168 主動技能與 31 被動技能 |
| 52 | `demon_bane` | `Ct` | `soul_linker@2715604` | `player-init.ts:computeBattleStats (PASSIVE_SKILL_SPECS)` | skill-executor.spec.ts > 註冊了全部 168 主動技能與 31 被動技能 |
| 53 | `envenom` | `Ye` | `soul_linker@2715723` | `skill-executor.ts:executeActiveSkill (Kt)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 54 | `sand_attack` | `Ye` | `soul_linker@2716307` | `skill-executor.ts:executeActiveSkill (Kt)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 55 | `throw_stone` | `Ye` | `soul_linker@2716806` | `skill-executor.ts:executeActiveSkill (Gt)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 56 | `hiding` | `Ye` | `soul_linker@2718380` | `skill-executor.ts:executeDedicatedSkill (hiding)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 + 特化技能與全部技能內 ie() 天賦效果 |
| 57 | `poison_bomb` | `Ye` | `soul_linker@2719427` | `skill-executor.ts:executeActiveSkill (kt)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 58 | `shadowstep` | `Ye` | `soul_linker@2720569` | `skill-executor.ts:executeDedicatedSkill (shadowstep)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 + 特化技能與全部技能內 ie() 天賦效果 |
| 59 | `atk_dagger` | `basic` | `soul_linker@2722331` | `skill-executor.ts:executeActiveSkill (Kt)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 60 | `fan_of_knives` | `Ye` | `soul_linker@2722926` | `skill-executor.ts:executeActiveSkill (Ao)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 61 | `caltrops` | `Ye` | `soul_linker@2724235` | `skill-executor.ts:executeActiveSkill (jf)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 62 | `double_attack` | `Ct` | `soul_linker@2724648` | `player-init.ts:computeBattleStats (PASSIVE_SKILL_SPECS)` | skill-executor.spec.ts > 註冊了全部 168 主動技能與 31 被動技能 |
| 63 | `improve_dodge` | `Ct` | `soul_linker@2724754` | `player-init.ts:computeBattleStats (PASSIVE_SKILL_SPECS)` | skill-executor.spec.ts > 註冊了全部 168 主動技能與 31 被動技能 |
| 64 | `steal` | `Ct` | `soul_linker@2724882` | `player-init.ts:computeBattleStats (PASSIVE_SKILL_SPECS)` | skill-executor.spec.ts > 註冊了全部 168 主動技能與 31 被動技能 |
| 65 | `mammonite` | `Ye` | `soul_linker@2725395` | `skill-executor.ts:executeActiveSkill (kt)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 66 | `cart_revolution` | `Ye` | `soul_linker@2725981` | `skill-executor.ts:executeActiveSkill (kt)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 67 | `crazy_uproar` | `Ye` | `soul_linker@2727334` | `skill-executor.ts:executeDedicatedSkill (crazy_uproar)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 + 特化技能與全部技能內 ie() 天賦效果 |
| 68 | `overcharge` | `Ct` | `soul_linker@2727894` | `player-init.ts:computeBattleStats (PASSIVE_SKILL_SPECS)` | skill-executor.spec.ts > 註冊了全部 168 主動技能與 31 被動技能 |
| 69 | `discount` | `Ct` | `soul_linker@2727984` | `player-init.ts:computeBattleStats (PASSIVE_SKILL_SPECS)` | skill-executor.spec.ts > 註冊了全部 168 主動技能與 31 被動技能 |
| 70 | `enlarge_weight` | `Ye` | `soul_linker@2728212` | `skill-executor.ts:executeDedicatedSkill (enlarge_weight)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 + 特化技能與全部技能內 ie() 天賦效果 |
| 71 | `zeny_rain` | `Ye` | `soul_linker@2729164` | `skill-executor.ts:executeActiveSkill (Cn)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 72 | `cart_rush` | `Ye` | `soul_linker@2730329` | `skill-executor.ts:executeDedicatedSkill (cart_rush)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 + 特化技能與全部技能內 ie() 天賦效果 |
| 73 | `vending` | `Ye` | `soul_linker@2732472` | `skill-executor.ts:executeDedicatedSkill (vending)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 + 特化技能與全部技能內 ie() 天賦效果 |
| 74 | `pushcart` | `Ct` | `soul_linker@2735000` | `player-init.ts:computeBattleStats (PASSIVE_SKILL_SPECS)` | skill-executor.spec.ts > 註冊了全部 168 主動技能與 31 被動技能 |
| 75 | `tornado_kick` | `Ye` | `soul_linker@2735123` | `skill-executor.ts:executeActiveSkill (Ao)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 76 | `heel_drop` | `Ye` | `soul_linker@2735393` | `skill-executor.ts:executeActiveSkill (kt)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 77 | `roundhouse` | `Ye` | `soul_linker@2735677` | `skill-executor.ts:executeActiveSkill (Ao)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 78 | `counter_kick` | `Ye` | `soul_linker@2735922` | `skill-executor.ts:executeActiveSkill (nk)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 79 | `sprint` | `Ye` | `soul_linker@2736280` | `skill-executor.ts:executeDedicatedSkill (sprint)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 + 特化技能與全部技能內 ie() 天賦效果 |
| 80 | `peaceful_break` | `Ct` | `soul_linker@2736571` | `player-init.ts:computeBattleStats (PASSIVE_SKILL_SPECS)` | skill-executor.spec.ts > 註冊了全部 168 主動技能與 31 被動技能 |
| 81 | `kihop` | `Ct` | `soul_linker@2736695` | `player-init.ts:computeBattleStats (PASSIVE_SKILL_SPECS)` | skill-executor.spec.ts > 註冊了全部 168 主動技能與 31 被動技能 |
| 82 | `mild_wind` | `Ct` | `soul_linker@2736774` | `player-init.ts:computeBattleStats (PASSIVE_SKILL_SPECS)` | skill-executor.spec.ts > 註冊了全部 168 主動技能與 31 被動技能 |
| 83 | `shuriken` | `Ye` | `soul_linker@2736902` | `skill-executor.ts:executeActiveSkill (Gt)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 84 | `kunai` | `Ye` | `soul_linker@2737250` | `skill-executor.ts:executeActiveSkill (Gt)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 85 | `huuma` | `Ye` | `soul_linker@2737596` | `skill-executor.ts:executeActiveSkill (Gt)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 86 | `flaming_petals` | `Ye` | `soul_linker@2737920` | `skill-executor.ts:executeActiveSkill (Cn)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 87 | `lightning_strike` | `Ye` | `soul_linker@2738245` | `skill-executor.ts:executeActiveSkill (Ao)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 88 | `dagger_throwing` | `Ct` | `soul_linker@2738512` | `player-init.ts:computeBattleStats (PASSIVE_SKILL_SPECS)` | skill-executor.spec.ts > 註冊了全部 168 主動技能與 31 被動技能 |
| 89 | `cicada` | `Ct` | `soul_linker@2738680` | `player-init.ts:computeBattleStats (PASSIVE_SKILL_SPECS)` | skill-executor.spec.ts > 註冊了全部 168 主動技能與 31 被動技能 |
| 90 | `ninja_soul` | `Ct` | `soul_linker@2738768` | `player-init.ts:computeBattleStats (PASSIVE_SKILL_SPECS)` | skill-executor.spec.ts > 註冊了全部 168 主動技能與 31 被動技能 |
| 91 | `triple_action` | `Ye` | `soul_linker@2738878` | `skill-executor.ts:executeActiveSkill (Gt)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 92 | `rapid_shower` | `Ye` | `soul_linker@2739203` | `skill-executor.ts:executeActiveSkill (Gt)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 93 | `spread_attack` | `Ye` | `soul_linker@2739528` | `skill-executor.ts:executeActiveSkill (Ao)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 94 | `desperado` | `Ye` | `soul_linker@2739806` | `skill-executor.ts:executeActiveSkill (Ao)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 95 | `ground_drift` | `Ye` | `soul_linker@2740098` | `skill-executor.ts:executeActiveSkill (Cn)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 96 | `tracking` | `Ye` | `soul_linker@2740455` | `skill-executor.ts:executeActiveSkill (kt)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 97 | `single_action` | `Ct` | `soul_linker@2740776` | `player-init.ts:computeBattleStats (PASSIVE_SKILL_SPECS)` | skill-executor.spec.ts > 註冊了全部 168 主動技能與 31 被動技能 |
| 98 | `snake_eye` | `Ct` | `soul_linker@2740917` | `player-init.ts:computeBattleStats (PASSIVE_SKILL_SPECS)` | skill-executor.spec.ts > 註冊了全部 168 主動技能與 31 被動技能 |
| 99 | `chain_action` | `Ct` | `soul_linker@2741061` | `player-init.ts:computeBattleStats (PASSIVE_SKILL_SPECS)` | skill-executor.spec.ts > 註冊了全部 168 主動技能與 31 被動技能 |
| 100 | `madness_canceller` | `Ct` | `soul_linker@2741170` | `player-init.ts:computeBattleStats (PASSIVE_SKILL_SPECS)` | skill-executor.spec.ts > 註冊了全部 168 主動技能與 31 被動技能 |
| 101 | `atk_infused_melee` | `basic` | `soul_linker@2744030` | `skill-executor.ts:executeActiveSkill ($T)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 102 | `atk_sword` | `basic` | `soul_linker@2745294` | `skill-executor.ts:executeActiveSkill (Kt)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 103 | `atk_twohand` | `basic` | `soul_linker@2745436` | `skill-executor.ts:executeActiveSkill (Kt)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 104 | `atk_axe` | `basic` | `soul_linker@2745590` | `skill-executor.ts:executeActiveSkill (Kt)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 105 | `atk_axe2` | `basic` | `soul_linker@2745752` | `skill-executor.ts:executeActiveSkill (Kt)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 106 | `atk_spear` | `basic` | `soul_linker@2745939` | `skill-executor.ts:executeActiveSkill (Kt)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 107 | `atk_lance` | `basic` | `soul_linker@2746092` | `skill-executor.ts:executeActiveSkill (Kt)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 108 | `atk_blunt` | `basic` | `soul_linker@2746407` | `skill-executor.ts:executeActiveSkill (Kt)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 109 | `atk_fist` | `basic` | `soul_linker@2746560` | `skill-executor.ts:executeActiveSkill (Kt)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 110 | `atk_katar` | `basic` | `soul_linker@2746695` | `skill-executor.ts:executeActiveSkill (Kt)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 111 | `atk_knuckle` | `basic` | `soul_linker@2746874` | `skill-executor.ts:executeActiveSkill (Kt)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 112 | `atk_book` | `basic` | `soul_linker@2747018` | `skill-executor.ts:executeActiveSkill (Kt)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 113 | `atk_whip` | `basic` | `soul_linker@2747439` | `skill-executor.ts:executeActiveSkill (Kt)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 114 | `peco` | `YT` | `soul_linker@2818469` | `talent-hooks.ts:runTickHooks / skill-executor.ts:executeDedicatedSkill` | talent-hooks.spec.ts > 5 個 ha.tick... / skill-executor.spec.ts > 註冊了全部 168 主動技能與 31 被動技能 |
| 115 | `brandish_spear` | `Ae` | `soul_linker@2825827` | `skill-executor.ts:executeActiveSkill (Kt)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 116 | `charge_attack` | `Ae` | `soul_linker@2826284` | `skill-executor.ts:executeDedicatedSkill (charge_attack)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 + 特化技能與全部技能內 ie() 天賦效果 |
| 117 | `pierce` | `Ae` | `soul_linker@2827521` | `skill-executor.ts:executeActiveSkill (kt)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 118 | `spear_boomerang` | `Ae` | `soul_linker@2827876` | `skill-executor.ts:executeActiveSkill (Gt)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 119 | `auto_counter` | `Ae` | `soul_linker@2828340` | `skill-executor.ts:executeActiveSkill (nk)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 120 | `bowling_bash` | `Ae` | `soul_linker@2828709` | `skill-executor.ts:executeDedicatedSkill (bowling_bash)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 + 特化技能與全部技能內 ie() 天賦效果 |
| 121 | `spear_quicken` | `Ae` | `soul_linker@2837349` | `skill-executor.ts:executeDedicatedSkill (spear_quicken)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 + 特化技能與全部技能內 ie() 天賦效果 |
| 122 | `shield_charge` | `Ae` | `soul_linker@2837878` | `skill-executor.ts:executeDedicatedSkill (shield_charge)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 + 特化技能與全部技能內 ie() 天賦效果 |
| 123 | `holy_cross` | `Ae` | `soul_linker@2839030` | `skill-executor.ts:executeActiveSkill (kt)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 124 | `grand_cross` | `Ae` | `soul_linker@2839473` | `skill-executor.ts:executeDedicatedSkill (grand_cross)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 + 特化技能與全部技能內 ie() 天賦效果 |
| 125 | `shield_boomerang` | `Ae` | `soul_linker@2840103` | `skill-executor.ts:executeActiveSkill (Gt)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 126 | `auto_guard` | `Ae` | `soul_linker@2840699` | `skill-executor.ts:executeDedicatedSkill (auto_guard)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 + 特化技能與全部技能內 ie() 天賦效果 |
| 127 | `meteor_storm` | `Ae` | `soul_linker@2849231` | `skill-executor.ts:executeActiveSkill (Cn)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 128 | `fire_pillar` | `Ae` | `soul_linker@2849875` | `skill-executor.ts:executeActiveSkill (Cn)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 129 | `frost_nova` | `Ae` | `soul_linker@2850392` | `skill-executor.ts:executeActiveSkill (Ao)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 130 | `storm_gust` | `Ae` | `soul_linker@2850969` | `skill-executor.ts:executeActiveSkill (Cn)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 131 | `jupitel_thunder` | `Ae` | `soul_linker@2851613` | `skill-executor.ts:executeActiveSkill (Gt)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 132 | `lord_of_vermilion` | `Ae` | `soul_linker@2852145` | `skill-executor.ts:executeActiveSkill (Cn)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 133 | `volcano` | `Ae` | `soul_linker@2859642` | `skill-executor.ts:executeDedicatedSkill (volcano)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 + 特化技能與全部技能內 ie() 天賦效果 |
| 134 | `deluge` | `Ae` | `soul_linker@2860310` | `skill-executor.ts:executeDedicatedSkill (deluge)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 + 特化技能與全部技能內 ie() 天賦效果 |
| 135 | `earth_spike` | `Ae` | `soul_linker@2861042` | `skill-executor.ts:executeActiveSkill (kt)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 136 | `heavens_drive` | `Ae` | `soul_linker@2861544` | `skill-executor.ts:executeActiveSkill (Cn)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 137 | `hindsight` | `Ae` | `soul_linker@2862023` | `skill-executor.ts:executeDedicatedSkill (hindsight)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 + 特化技能與全部技能內 ie() 天賦效果 |
| 138 | `abracadabra` | `Ae` | `soul_linker@2863306` | `skill-executor.ts:executeDedicatedSkill (abracadabra)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 + 特化技能與全部技能內 ie() 天賦效果 |
| 139 | `blitz_beat` | `Ae` | `soul_linker@2872092` | `skill-executor.ts:executeDedicatedSkill (blitz_beat)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 + 特化技能與全部技能內 ie() 天賦效果 |
| 140 | `detecting` | `Ae` | `soul_linker@2872820` | `skill-executor.ts:executeDedicatedSkill (detecting)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 + 特化技能與全部技能內 ie() 天賦效果 |
| 141 | `claymore_trap` | `Ae` | `soul_linker@2873598` | `skill-executor.ts:executeDedicatedSkill (claymore_trap)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 + 特化技能與全部技能內 ie() 天賦效果 |
| 142 | `sandman` | `Ae` | `soul_linker@2874704` | `skill-executor.ts:executeDedicatedSkill (sandman)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 + 特化技能與全部技能內 ie() 天賦效果 |
| 143 | `beast_strafing` | `Ae` | `soul_linker@2875676` | `skill-executor.ts:executeActiveSkill (Gt)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 144 | `phantasmic_arrow` | `Ae` | `soul_linker@2876121` | `skill-executor.ts:executeActiveSkill (Gt)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 145 | `arrow_vulcan` | `Ae` | `soul_linker@2888951` | `skill-executor.ts:executeActiveSkill (Gt)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 146 | `dissonance` | `Ae` | `soul_linker@2889357` | `skill-executor.ts:executeActiveSkill (Ao)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 147 | `lullaby` | `Ae` | `soul_linker@2889792` | `skill-executor.ts:executeDedicatedSkill (lullaby)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 + 特化技能與全部技能內 ie() 天賦效果 |
| 148 | `lokis_veil` | `Ae` | `soul_linker@2890321` | `skill-executor.ts:executeDedicatedSkill (lokis_veil)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 + 特化技能與全部技能內 ie() 天賦效果 |
| 149 | `drum_battlefield` | `Ae` | `soul_linker@2891003` | `skill-executor.ts:executeDedicatedSkill (drum_battlefield)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 + 特化技能與全部技能內 ie() 天賦效果 |
| 150 | `siegfried` | `Ae` | `soul_linker@2891477` | `skill-executor.ts:executeDedicatedSkill (siegfried)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 + 特化技能與全部技能內 ie() 天賦效果 |
| 151 | `sanctuary` | `Ae` | `soul_linker@2899513` | `skill-executor.ts:executeDedicatedSkill (sanctuary)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 + 特化技能與全部技能內 ie() 天賦效果 |
| 152 | `safety_wall` | `Ae` | `soul_linker@2900332` | `skill-executor.ts:executeDedicatedSkill (safety_wall)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 + 特化技能與全部技能內 ie() 天賦效果 |
| 153 | `benedictio` | `Ae` | `soul_linker@2900749` | `skill-executor.ts:executeActiveSkill (Ao)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 154 | `magnus_exorcismus` | `Ae` | `soul_linker@2901219` | `skill-executor.ts:executeActiveSkill (Cn)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 155 | `impositio` | `Ae` | `soul_linker@2901712` | `skill-executor.ts:executeDedicatedSkill (impositio)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 + 特化技能與全部技能內 ie() 天賦效果 |
| 156 | `magnificat` | `Ae` | `soul_linker@2902079` | `skill-executor.ts:executeDedicatedSkill (magnificat)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 + 特化技能與全部技能內 ie() 天賦效果 |
| 157 | `call_spirits` | `Ae` | `soul_linker@2910169` | `skill-executor.ts:executeActiveSkill (M1)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 158 | `finger_offensive` | `Ae` | `soul_linker@2910594` | `skill-executor.ts:executeActiveSkill (Gt)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 159 | `chain_combo` | `Ae` | `soul_linker@2911055` | `skill-executor.ts:executeActiveSkill (kt)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 160 | `combo_finish` | `Ae` | `soul_linker@2911405` | `skill-executor.ts:executeActiveSkill (kt)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 161 | `fury` | `Ae` | `soul_linker@2911844` | `skill-executor.ts:executeDedicatedSkill (fury)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 + 特化技能與全部技能內 ie() 天賦效果 |
| 162 | `asura_strike` | `Ae` | `soul_linker@2912254` | `skill-executor.ts:executeActiveSkill (kt)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 163 | `sonic_blow` | `Ae` | `soul_linker@2919822` | `skill-executor.ts:executeActiveSkill (kt)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 164 | `grimtooth` | `Ae` | `soul_linker@2920229` | `skill-executor.ts:executeActiveSkill (Kt)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 165 | `enchant_poison` | `Ae` | `soul_linker@2920666` | `skill-executor.ts:executeDedicatedSkill (enchant_poison)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 + 特化技能與全部技能內 ie() 天賦效果 |
| 166 | `venom_dust` | `Ae` | `soul_linker@2921077` | `skill-executor.ts:executeDedicatedSkill (venom_dust)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 + 特化技能與全部技能內 ie() 天賦效果 |
| 167 | `cloaking` | `Ae` | `soul_linker@2921800` | `skill-executor.ts:executeDedicatedSkill (cloaking)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 + 特化技能與全部技能內 ie() 天賦效果 |
| 168 | `venom_knife` | `Ae` | `soul_linker@2922307` | `skill-executor.ts:executeActiveSkill (Gt)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 169 | `back_stab` | `Ae` | `soul_linker@2929790` | `skill-executor.ts:executeDedicatedSkill (back_stab)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 + 特化技能與全部技能內 ie() 天賦效果 |
| 170 | `raid` | `Ae` | `soul_linker@2930414` | `skill-executor.ts:executeActiveSkill (Ao)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 171 | `divest_weapon` | `Ae` | `soul_linker@2930862` | `skill-executor.ts:executeDedicatedSkill (divest_weapon)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 + 特化技能與全部技能內 ie() 天賦效果 |
| 172 | `intimidate` | `Ae` | `soul_linker@2931454` | `skill-executor.ts:executeActiveSkill (kt)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 173 | `steal_coin` | `Ae` | `soul_linker@2931848` | `skill-executor.ts:executeDedicatedSkill (steal_coin)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 + 特化技能與全部技能內 ie() 天賦效果 |
| 174 | `graffiti` | `Ae` | `soul_linker@2932302` | `skill-executor.ts:executeDedicatedSkill (graffiti)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 + 特化技能與全部技能內 ie() 天賦效果 |
| 175 | `axe_tornado` | `Ae` | `soul_linker@2939827` | `skill-executor.ts:executeActiveSkill (Ao)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 176 | `axe_boomerang` | `Ae` | `soul_linker@2940258` | `skill-executor.ts:executeActiveSkill (Gt)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 177 | `weapon_perfection` | `Ae` | `soul_linker@2940707` | `skill-executor.ts:executeDedicatedSkill (weapon_perfection)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 + 特化技能與全部技能內 ie() 天賦效果 |
| 178 | `rush_quake` | `Ae` | `soul_linker@2941173` | `skill-executor.ts:executeActiveSkill (Ao)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 179 | `greed` | `Ae` | `soul_linker@2941747` | `skill-executor.ts:executeDedicatedSkill (greed)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 + 特化技能與全部技能內 ie() 天賦效果 |
| 180 | `ore_discovery` | `Ae` | `soul_linker@2942316` | `skill-executor.ts:executeActiveSkill (Cn)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 181 | `acid_terror` | `Ae` | `soul_linker@2949522` | `skill-executor.ts:executeActiveSkill (Gt)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 182 | `demonstration` | `Ae` | `soul_linker@2950043` | `skill-executor.ts:executeDedicatedSkill (demonstration)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 + 特化技能與全部技能內 ie() 天賦效果 |
| 183 | `homunculus` | `YT` | `soul_linker@2950771` | `talent-hooks.ts:runTickHooks / skill-executor.ts:executeDedicatedSkill` | talent-hooks.spec.ts > 5 個 ha.tick... / skill-executor.spec.ts > 註冊了全部 168 主動技能與 31 被動技能 |
| 184 | `call_homunculus` | `Ae` | `soul_linker@2950816` | `skill-executor.ts:executeDedicatedSkill (call_homunculus)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 + 特化技能與全部技能內 ie() 天賦效果 |
| 185 | `summon_flora` | `Ae` | `soul_linker@2951567` | `skill-executor.ts:executeDedicatedSkill (summon_flora)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 + 特化技能與全部技能內 ie() 天賦效果 |
| 186 | `potion_pitcher` | `Ae` | `soul_linker@2952307` | `skill-executor.ts:executeDedicatedSkill (potion_pitcher)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 + 特化技能與全部技能內 ie() 天賦效果 |
| 187 | `chemical_protection` | `Ae` | `soul_linker@2953001` | `skill-executor.ts:executeDedicatedSkill (chemical_protection)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 + 特化技能與全部技能內 ie() 天賦效果 |
| 188 | `warmth_sun` | `Ae` | `soul_linker@2961018` | `skill-executor.ts:executeDedicatedSkill (warmth_sun)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 + 特化技能與全部技能內 ie() 天賦效果 |
| 189 | `solar_burst` | `Ae` | `soul_linker@2961721` | `skill-executor.ts:executeActiveSkill (Kt)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 190 | `full_moon_kick` | `Ae` | `soul_linker@2962138` | `skill-executor.ts:executeActiveSkill (Ao)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 191 | `new_moon_kick` | `Ae` | `soul_linker@2962570` | `skill-executor.ts:executeDedicatedSkill (new_moon_kick)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 + 特化技能與全部技能內 ie() 天賦效果 |
| 192 | `falling_star` | `Ae` | `soul_linker@2963328` | `skill-executor.ts:executeActiveSkill (kt)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 193 | `union` | `Ae` | `soul_linker@2963753` | `skill-executor.ts:executeDedicatedSkill (union)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 + 特化技能與全部技能內 ie() 天賦效果 |
| 194 | `esma` | `Ae` | `soul_linker@2971066` | `skill-executor.ts:executeActiveSkill (kt)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 195 | `estin` | `Ae` | `soul_linker@2971500` | `skill-executor.ts:executeActiveSkill (kt)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 196 | `estun` | `Ae` | `soul_linker@2971955` | `skill-executor.ts:executeActiveSkill (kt)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 |
| 197 | `kaizel` | `Ae` | `soul_linker@2972414` | `skill-executor.ts:executeDedicatedSkill (kaizel)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 + 特化技能與全部技能內 ie() 天賦效果 |
| 198 | `kaahi` | `Ae` | `soul_linker@2972787` | `skill-executor.ts:executeDedicatedSkill (kaahi)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 + 特化技能與全部技能內 ie() 天賦效果 |
| 199 | `kaupe` | `Ae` | `soul_linker@2973179` | `skill-executor.ts:executeDedicatedSkill (kaupe)` | skill-executor.spec.ts > 全部 168 個主動與普攻技能皆可無例外成功施放 + 特化技能與全部技能內 ie() 天賦效果 |
| **總計** | **199 技能**（Ae: 84 / Ye: 64 / Ct: 29 / YT: 2 / basic: 20） | **179 + 20** | 全部對齊 | **199 / 199 (100%)** | **199 / 199 (100%)** |

## 2. 原作天賦鉤子對照表（全部 52 個 `ha.*` 鉤子）

| # | 鉤子類別 | Bundle 位置 | 實作函式 | 對應測試 |
| --- | --- | --- | --- | --- |
| 1 | `ha.damageMult` | `soul_linker@2668932` | `talent-hooks.ts:evaluateDamageMultHooks (#1)` | talent-hooks.spec.ts > 19 個 ha.damageMult 鉤子全數生效 |
| 2 | `ha.hit` | `soul_linker@2669429` | `talent-hooks.ts:runHitHooks (#2)` | talent-hooks.spec.ts > 10 個 ha.hit 鉤子 |
| 3 | `ha.kill` | `soul_linker@2669956` | `talent-hooks.ts:runKillHooks (#3)` | talent-hooks.spec.ts > 5 個 ha.tick、4 個 ha.cast、4 個 ha.start 與 2 個 ha.kill 鉤子 |
| 4 | `ha.hit` | `soul_linker@2682606` | `talent-hooks.ts:runHitHooks (#4)` | talent-hooks.spec.ts > 10 個 ha.hit 鉤子 |
| 5 | `ha.hurt` | `soul_linker@2682849` | `talent-hooks.ts:runHurtHooks (#5)` | talent-hooks.spec.ts > 8 個 ha.hurt 鉤子 |
| 6 | `ha.hurt` | `soul_linker@2683509` | `talent-hooks.ts:runHurtHooks (#6)` | talent-hooks.spec.ts > 8 個 ha.hurt 鉤子 |
| 7 | `ha.hurt` | `soul_linker@2683722` | `talent-hooks.ts:runHurtHooks (#7)` | talent-hooks.spec.ts > 8 個 ha.hurt 鉤子 |
| 8 | `ha.damageMult` | `soul_linker@2684186` | `talent-hooks.ts:evaluateDamageMultHooks (#8)` | talent-hooks.spec.ts > 19 個 ha.damageMult 鉤子全數生效 |
| 9 | `ha.damageMult` | `soul_linker@2684267` | `talent-hooks.ts:evaluateDamageMultHooks (#9)` | talent-hooks.spec.ts > 19 個 ha.damageMult 鉤子全數生效 |
| 10 | `ha.damageMult` | `soul_linker@2684461` | `talent-hooks.ts:evaluateDamageMultHooks (#10)` | talent-hooks.spec.ts > 19 個 ha.damageMult 鉤子全數生效 |
| 11 | `ha.hit` | `soul_linker@2684541` | `talent-hooks.ts:runHitHooks (#11)` | talent-hooks.spec.ts > 10 個 ha.hit 鉤子 |
| 12 | `ha.cast` | `soul_linker@2689448` | `talent-hooks.ts:runCastHooks (#12)` | talent-hooks.spec.ts > 5 個 ha.tick、4 個 ha.cast、4 個 ha.start 與 2 個 ha.kill 鉤子 |
| 13 | `ha.damageMult` | `soul_linker@2694412` | `talent-hooks.ts:evaluateDamageMultHooks (#13)` | talent-hooks.spec.ts > 19 個 ha.damageMult 鉤子全數生效 |
| 14 | `ha.hit` | `soul_linker@2695689` | `talent-hooks.ts:runHitHooks (#14)` | talent-hooks.spec.ts > 10 個 ha.hit 鉤子 |
| 15 | `ha.damageMult` | `soul_linker@2695796` | `talent-hooks.ts:evaluateDamageMultHooks (#15)` | talent-hooks.spec.ts > 19 個 ha.damageMult 鉤子全數生效 |
| 16 | `ha.start` | `soul_linker@2704055` | `talent-hooks.ts:runStartHooks (#16)` | talent-hooks.spec.ts > 5 個 ha.tick、4 個 ha.cast、4 個 ha.start 與 2 個 ha.kill 鉤子 |
| 17 | `ha.start` | `soul_linker@2710862` | `talent-hooks.ts:runStartHooks (#17)` | talent-hooks.spec.ts > 5 個 ha.tick、4 個 ha.cast、4 個 ha.start 與 2 個 ha.kill 鉤子 |
| 18 | `ha.tick` | `soul_linker@2710949` | `talent-hooks.ts:runTickHooks (#18)` | talent-hooks.spec.ts > 5 個 ha.tick、4 個 ha.cast、4 個 ha.start 與 2 個 ha.kill 鉤子 |
| 19 | `ha.hit` | `soul_linker@2713898` | `talent-hooks.ts:runHitHooks (#19)` | talent-hooks.spec.ts > 10 個 ha.hit 鉤子 |
| 20 | `ha.tick` | `soul_linker@2715062` | `talent-hooks.ts:runTickHooks (#20)` | talent-hooks.spec.ts > 5 個 ha.tick、4 個 ha.cast、4 個 ha.start 與 2 個 ha.kill 鉤子 |
| 21 | `ha.start` | `soul_linker@2715153` | `talent-hooks.ts:runStartHooks (#21)` | talent-hooks.spec.ts > 5 個 ha.tick、4 個 ha.cast、4 個 ha.start 與 2 個 ha.kill 鉤子 |
| 22 | `ha.damageMult` | `soul_linker@2718157` | `talent-hooks.ts:evaluateDamageMultHooks (#22)` | talent-hooks.spec.ts > 19 個 ha.damageMult 鉤子全數生效 |
| 23 | `ha.damageMult` | `soul_linker@2718202` | `talent-hooks.ts:evaluateDamageMultHooks (#23)` | talent-hooks.spec.ts > 19 個 ha.damageMult 鉤子全數生效 |
| 24 | `ha.damageMult` | `soul_linker@2718304` | `talent-hooks.ts:evaluateDamageMultHooks (#24)` | talent-hooks.spec.ts > 19 個 ha.damageMult 鉤子全數生效 |
| 25 | `ha.start` | `soul_linker@2720363` | `talent-hooks.ts:runStartHooks (#25)` | talent-hooks.spec.ts > 5 個 ha.tick、4 個 ha.cast、4 個 ha.start 與 2 個 ha.kill 鉤子 |
| 26 | `ha.tick` | `soul_linker@2720458` | `talent-hooks.ts:runTickHooks (#26)` | talent-hooks.spec.ts > 5 個 ha.tick、4 個 ha.cast、4 個 ha.start 與 2 個 ha.kill 鉤子 |
| 27 | `ha.damageMult` | `soul_linker@2725061` | `talent-hooks.ts:evaluateDamageMultHooks (#27)` | talent-hooks.spec.ts > 19 個 ha.damageMult 鉤子全數生效 |
| 28 | `ha.hit` | `soul_linker@2725227` | `talent-hooks.ts:runHitHooks (#28)` | talent-hooks.spec.ts > 10 個 ha.hit 鉤子 |
| 29 | `ha.tick` | `soul_linker@2818933` | `talent-hooks.ts:runTickHooks (#29)` | talent-hooks.spec.ts > 5 個 ha.tick、4 個 ha.cast、4 個 ha.start 與 2 個 ha.kill 鉤子 |
| 30 | `ha.damageMult` | `soul_linker@2819459` | `talent-hooks.ts:evaluateDamageMultHooks (#30)` | talent-hooks.spec.ts > 19 個 ha.damageMult 鉤子全數生效 |
| 31 | `ha.hurt` | `soul_linker@2819667` | `talent-hooks.ts:runHurtHooks (#31)` | talent-hooks.spec.ts > 8 個 ha.hurt 鉤子 |
| 32 | `ha.hit` | `soul_linker@2820364` | `talent-hooks.ts:runHitHooks (#32)` | talent-hooks.spec.ts > 10 個 ha.hit 鉤子 |
| 33 | `ha.cast` | `soul_linker@2821336` | `talent-hooks.ts:runCastHooks (#33)` | talent-hooks.spec.ts > 5 個 ha.tick、4 個 ha.cast、4 個 ha.start 與 2 個 ha.kill 鉤子 |
| 34 | `ha.cast` | `soul_linker@2824266` | `talent-hooks.ts:runCastHooks (#34)` | talent-hooks.spec.ts > 5 個 ha.tick、4 個 ha.cast、4 個 ha.start 與 2 個 ha.kill 鉤子 |
| 35 | `ha.hurt` | `soul_linker@2841284` | `talent-hooks.ts:runHurtHooks (#35)` | talent-hooks.spec.ts > 8 個 ha.hurt 鉤子 |
| 36 | `ha.damageMult` | `soul_linker@2841847` | `talent-hooks.ts:evaluateDamageMultHooks (#36)` | talent-hooks.spec.ts > 19 個 ha.damageMult 鉤子全數生效 |
| 37 | `ha.damageMult` | `soul_linker@2852777` | `talent-hooks.ts:evaluateDamageMultHooks (#37)` | talent-hooks.spec.ts > 19 個 ha.damageMult 鉤子全數生效 |
| 38 | `ha.hit` | `soul_linker@2862843` | `talent-hooks.ts:runHitHooks (#38)` | talent-hooks.spec.ts > 10 個 ha.hit 鉤子 |
| 39 | `ha.damageMult` | `soul_linker@2876648` | `talent-hooks.ts:evaluateDamageMultHooks (#39)` | talent-hooks.spec.ts > 19 個 ha.damageMult 鉤子全數生效 |
| 40 | `ha.hit` | `soul_linker@2876894` | `talent-hooks.ts:runHitHooks (#40)` | talent-hooks.spec.ts > 10 個 ha.hit 鉤子 |
| 41 | `ha.kill` | `soul_linker@2877411` | `talent-hooks.ts:runKillHooks (#41)` | talent-hooks.spec.ts > 5 個 ha.tick、4 個 ha.cast、4 個 ha.start 與 2 個 ha.kill 鉤子 |
| 42 | `ha.tick` | `soul_linker@2891951` | `talent-hooks.ts:runTickHooks (#42)` | talent-hooks.spec.ts > 5 個 ha.tick、4 個 ha.cast、4 個 ha.start 與 2 個 ha.kill 鉤子 |
| 43 | `ha.damageMult` | `soul_linker@2892155` | `talent-hooks.ts:evaluateDamageMultHooks (#43)` | talent-hooks.spec.ts > 19 個 ha.damageMult 鉤子全數生效 |
| 44 | `ha.hurt` | `soul_linker@2902598` | `talent-hooks.ts:runHurtHooks (#44)` | talent-hooks.spec.ts > 8 個 ha.hurt 鉤子 |
| 45 | `ha.damageMult` | `soul_linker@2902834` | `talent-hooks.ts:evaluateDamageMultHooks (#45)` | talent-hooks.spec.ts > 19 個 ha.damageMult 鉤子全數生效 |
| 46 | `ha.cast` | `soul_linker@2912735` | `talent-hooks.ts:runCastHooks (#46)` | talent-hooks.spec.ts > 5 個 ha.tick、4 個 ha.cast、4 個 ha.start 與 2 個 ha.kill 鉤子 |
| 47 | `ha.hit` | `soul_linker@2922780` | `talent-hooks.ts:runHitHooks (#47)` | talent-hooks.spec.ts > 10 個 ha.hit 鉤子 |
| 48 | `ha.damageMult` | `soul_linker@2932960` | `talent-hooks.ts:evaluateDamageMultHooks (#48)` | talent-hooks.spec.ts > 19 個 ha.damageMult 鉤子全數生效 |
| 49 | `ha.damageMult` | `soul_linker@2942767` | `talent-hooks.ts:evaluateDamageMultHooks (#49)` | talent-hooks.spec.ts > 19 個 ha.damageMult 鉤子全數生效 |
| 50 | `ha.hurt` | `soul_linker@2953468` | `talent-hooks.ts:runHurtHooks (#50)` | talent-hooks.spec.ts > 8 個 ha.hurt 鉤子 |
| 51 | `ha.hurt` | `soul_linker@2973573` | `talent-hooks.ts:runHurtHooks (#51)` | talent-hooks.spec.ts > 8 個 ha.hurt 鉤子 |
| 52 | `ha.damageMult` | `soul_linker@2974271` | `talent-hooks.ts:evaluateDamageMultHooks (#52)` | talent-hooks.spec.ts > 19 個 ha.damageMult 鉤子全數生效 |
| **總計** | **52 鉤子**（damageMult: 19 / hit: 10 / hurt: 8 / tick: 5 / cast: 4 / start: 4 / kill: 2） | 全部對齊 | **52 / 52 (100%)** | **52 / 52 (100%)** |

## 3. 天賦擴充效果鍵對照表（全部 221 個 `ie()`／`stats.ext` 鍵）

| # | 天賦效果鍵 | Bundle 位置 | 實作函式 | 對應測試 |
| --- | --- | --- | --- | --- |
| 1 | `abraLuck` | `soul_linker@2863783` | `skill-executor.ts:executeDedicatedSkill / executeActiveSkill` | skill-executor.spec.ts > 特化技能與全部技能內 ie() 天賦效果 + talent-hooks.spec.ts > 防漏斷言 |
| 2 | `aquaHeal` | `soul_linker@2712011` | `skill-executor.ts:executeDedicatedSkill / executeActiveSkill` | skill-executor.spec.ts > 特化技能與全部技能內 ie() 天賦效果 + talent-hooks.spec.ts > 防漏斷言 |
| 3 | `areaSkillDmg` | `soul_linker@2684312` | `talent-hooks.ts (evaluateDamageMultHooks / runHitHooks / runHurtHooks / runTickHooks / runCastHooks / runKillHooks)` | talent-hooks.spec.ts > 全部 52 個 ha.* 天賦鉤子驗證 + @entities/talent 完整覆蓋防漏斷言 |
| 4 | `autoBlitz` | `soul_linker@2876921` | `talent-hooks.ts (evaluateDamageMultHooks / runHitHooks / runHurtHooks / runTickHooks / runCastHooks / runKillHooks)` | talent-hooks.spec.ts > 全部 52 個 ha.* 天賦鉤子驗證 + @entities/talent 完整覆蓋防漏斷言 |
| 5 | `basilicaHp` | `soul_linker@2703075` | `player-init.ts:computeBattleStats` | talent-hooks.spec.ts > @entities/talent 完整覆蓋防漏斷言 |
| 6 | `bigCharge` | `soul_linker@2873981` | `skill-executor.ts:executeDedicatedSkill / executeActiveSkill` | skill-executor.spec.ts > 特化技能與全部技能內 ie() 天賦效果 + talent-hooks.spec.ts > 防漏斷言 |
| 7 | `blessCrit` | `soul_linker@2786417` | `damage-pipeline.ts:computeSkillDamage` | talent-hooks.spec.ts > @entities/talent 完整覆蓋防漏斷言 |
| 8 | `blessHaste` | `soul_linker@2713162` | `skill-executor.ts:executeDedicatedSkill / executeActiveSkill` | skill-executor.spec.ts > 特化技能與全部技能內 ie() 天賦效果 + talent-hooks.spec.ts > 防漏斷言 |
| 9 | `blessProc` | `soul_linker@2713965` | `talent-hooks.ts (evaluateDamageMultHooks / runHitHooks / runHurtHooks / runTickHooks / runCastHooks / runKillHooks)` | talent-hooks.spec.ts > 全部 52 個 ha.* 天賦鉤子驗證 + @entities/talent 完整覆蓋防漏斷言 |
| 10 | `chargePath` | `soul_linker@2826936` | `skill-executor.ts:executeDedicatedSkill / executeActiveSkill` | skill-executor.spec.ts > 特化技能與全部技能內 ie() 天賦效果 + talent-hooks.spec.ts > 防漏斷言 |
| 11 | `cloakCrit` | `soul_linker@2922228` | `skill-executor.ts:executeDedicatedSkill / executeActiveSkill` | skill-executor.spec.ts > 特化技能與全部技能內 ie() 天賦效果 + talent-hooks.spec.ts > 防漏斷言 |
| 12 | `cloakDmg` | `soul_linker@2922195` | `skill-executor.ts:executeDedicatedSkill / executeActiveSkill` | skill-executor.spec.ts > 特化技能與全部技能內 ie() 天賦效果 + talent-hooks.spec.ts > 防漏斷言 |
| 13 | `coinZeny` | `soul_linker@2932214` | `skill-executor.ts:executeDedicatedSkill / executeActiveSkill` | skill-executor.spec.ts > 特化技能與全部技能內 ie() 天賦效果 + talent-hooks.spec.ts > 防漏斷言 |
| 14 | `comboLink` | `soul_linker@2912764` | `talent-hooks.ts (evaluateDamageMultHooks / runHitHooks / runHurtHooks / runTickHooks / runCastHooks / runKillHooks)` | talent-hooks.spec.ts > 全部 52 個 ha.* 天賦鉤子驗證 + @entities/talent 完整覆蓋防漏斷言 |
| 15 | `coupDeGrace` | `soul_linker@2877271` | `talent-hooks.ts (evaluateDamageMultHooks / runHitHooks / runHurtHooks / runTickHooks / runCastHooks / runKillHooks)` | talent-hooks.spec.ts > 全部 52 個 ha.* 天賦鉤子驗證 + @entities/talent 完整覆蓋防漏斷言 |
| 16 | `cpPower` | `soul_linker@2953387` | `skill-executor.ts:executeDedicatedSkill / executeActiveSkill` | skill-executor.spec.ts > 特化技能與全部技能內 ie() 天賦效果 + talent-hooks.spec.ts > 防漏斷言 |
| 17 | `cpThorns` | `soul_linker@2953499` | `talent-hooks.ts (evaluateDamageMultHooks / runHitHooks / runHurtHooks / runTickHooks / runCastHooks / runKillHooks)` | talent-hooks.spec.ts > 全部 52 個 ha.* 天賦鉤子驗證 + @entities/talent 完整覆蓋防漏斷言 |
| 18 | `critSplash` | `soul_linker@2788769` | `talent-hooks.ts (evaluateDamageMultHooks / runHitHooks / runHurtHooks / runTickHooks / runCastHooks / runKillHooks)` | talent-hooks.spec.ts > 全部 52 個 ha.* 天賦鉤子驗證 + @entities/talent 完整覆蓋防漏斷言 |
| 19 | `crusade` | `soul_linker@2841884` | `talent-hooks.ts (evaluateDamageMultHooks / runHitHooks / runHurtHooks / runTickHooks / runCastHooks / runKillHooks)` | talent-hooks.spec.ts > 全部 52 個 ha.* 天賦鉤子驗證 + @entities/talent 完整覆蓋防漏斷言 |
| 20 | `danceReach` | `soul_linker@2685589` | `skill-executor.ts:executeDedicatedSkill / executeActiveSkill` | skill-executor.spec.ts > 特化技能與全部技能內 ie() 天賦效果 + talent-hooks.spec.ts > 防漏斷言 |
| 21 | `deadlyDive` | `soul_linker@2872388` | `skill-executor.ts:executeDedicatedSkill / executeActiveSkill` | skill-executor.spec.ts > 特化技能與全部技能內 ie() 天賦效果 + talent-hooks.spec.ts > 防漏斷言 |
| 22 | `delugeHeal` | `soul_linker@2860971` | `skill-executor.ts:executeDedicatedSkill / executeActiveSkill` | skill-executor.spec.ts > 特化技能與全部技能內 ie() 天賦效果 + talent-hooks.spec.ts > 防漏斷言 |
| 23 | `detectCrit` | `soul_linker@2873439` | `skill-executor.ts:executeDedicatedSkill / executeActiveSkill` | skill-executor.spec.ts > 特化技能與全部技能內 ie() 天賦效果 + talent-hooks.spec.ts > 防漏斷言 |
| 24 | `detectDamage` | `soul_linker@2873413` | `skill-executor.ts:executeDedicatedSkill / executeActiveSkill` | skill-executor.spec.ts > 特化技能與全部技能內 ie() 天賦效果 + talent-hooks.spec.ts > 防漏斷言 |
| 25 | `detectMark` | `soul_linker@2873346` | `skill-executor.ts:executeDedicatedSkill / executeActiveSkill` | skill-executor.spec.ts > 特化技能與全部技能內 ie() 天賦效果 + talent-hooks.spec.ts > 防漏斷言 |
| 26 | `detectSpeed` | `soul_linker@2873461` | `skill-executor.ts:executeDedicatedSkill / executeActiveSkill` | skill-executor.spec.ts > 特化技能與全部技能內 ie() 天賦效果 + talent-hooks.spec.ts > 防漏斷言 |
| 27 | `divestTime` | `soul_linker@2931406` | `skill-executor.ts:executeDedicatedSkill / executeActiveSkill` | skill-executor.spec.ts > 特化技能與全部技能內 ie() 天賦效果 + talent-hooks.spec.ts > 防漏斷言 |
| 28 | `divestVuln` | `soul_linker@2932995` | `talent-hooks.ts (evaluateDamageMultHooks / runHitHooks / runHurtHooks / runTickHooks / runCastHooks / runKillHooks)` | talent-hooks.spec.ts > 全部 52 個 ha.* 天賦鉤子驗證 + @entities/talent 完整覆蓋防漏斷言 |
| 29 | `divestWeak` | `soul_linker@2931373` | `skill-executor.ts:executeDedicatedSkill / executeActiveSkill` | skill-executor.spec.ts > 特化技能與全部技能內 ie() 天賦效果 + talent-hooks.spec.ts > 防漏斷言 |
| 30 | `divineJudgement` | `soul_linker@2710777` | `skill-executor.ts:executeDedicatedSkill / executeActiveSkill` | skill-executor.spec.ts > 特化技能與全部技能內 ie() 天賦效果 + talent-hooks.spec.ts > 防漏斷言 |
| 31 | `dontForget` | `soul_linker@2891980` | `talent-hooks.ts (evaluateDamageMultHooks / runHitHooks / runHurtHooks / runTickHooks / runCastHooks / runKillHooks)` | talent-hooks.spec.ts > 全部 52 個 ha.* 天賦鉤子驗證 + @entities/talent 完整覆蓋防漏斷言 |
| 32 | `drumArmor` | `soul_linker@2891420` | `skill-executor.ts:executeDedicatedSkill / executeActiveSkill` | skill-executor.spec.ts > 特化技能與全部技能內 ie() 天賦效果 + talent-hooks.spec.ts > 防漏斷言 |
| 33 | `drumPower` | `soul_linker@2891374` | `skill-executor.ts:executeDedicatedSkill / executeActiveSkill` | skill-executor.spec.ts > 特化技能與全部技能內 ie() 天賦效果 + talent-hooks.spec.ts > 防漏斷言 |
| 34 | `encore` | `soul_linker@2892177` | `talent-hooks.ts (evaluateDamageMultHooks / runHitHooks / runHurtHooks / runTickHooks / runCastHooks / runKillHooks)` | talent-hooks.spec.ts > 全部 52 個 ha.* 天賦鉤子驗證 + @entities/talent 完整覆蓋防漏斷言 |
| 35 | `endureHeal` | `soul_linker@2688505` | `skill-executor.ts:executeDedicatedSkill / executeActiveSkill` | skill-executor.spec.ts > 特化技能與全部技能內 ie() 天賦效果 + talent-hooks.spec.ts > 防漏斷言 |
| 36 | `endureSecs` | `soul_linker@2688382` | `skill-executor.ts:executeDedicatedSkill / executeActiveSkill` | skill-executor.spec.ts > 特化技能與全部技能內 ie() 天賦效果 + talent-hooks.spec.ts > 防漏斷言 |
| 37 | `epPoison` | `soul_linker@2922986` | `talent-hooks.ts (evaluateDamageMultHooks / runHitHooks / runHurtHooks / runTickHooks / runCastHooks / runKillHooks)` | talent-hooks.spec.ts > 全部 52 個 ha.* 天賦鉤子驗證 + @entities/talent 完整覆蓋防漏斷言 |
| 38 | `executeLow` | `soul_linker@2876835` | `talent-hooks.ts (evaluateDamageMultHooks / runHitHooks / runHurtHooks / runTickHooks / runCastHooks / runKillHooks)` | talent-hooks.spec.ts > 全部 52 個 ha.* 天賦鉤子驗證 + @entities/talent 完整覆蓋防漏斷言 |
| 39 | `fervorCharges` | `soul_linker@2714669` | `skill-executor.ts:executeDedicatedSkill / executeActiveSkill` | skill-executor.spec.ts > 特化技能與全部技能內 ie() 天賦效果 + talent-hooks.spec.ts > 防漏斷言 |
| 40 | `fin.auto.abracadabra` | `soul_linker@2820364 (ha.hit/ha.cast le.*)` | `talent-hooks.ts:runHitHooks (#32 fin.*)` | talent-hooks.spec.ts > 10 個 ha.hit 鉤子 + @entities/talent 完整覆蓋防漏斷言 |
| 41 | `fin.auto.arrow_vulcan` | `soul_linker@2820364 (ha.hit/ha.cast le.*)` | `talent-hooks.ts:runHitHooks (#32 fin.*)` | talent-hooks.spec.ts > 10 個 ha.hit 鉤子 + @entities/talent 完整覆蓋防漏斷言 |
| 42 | `fin.auto.axe_tornado` | `soul_linker@2820364 (ha.hit/ha.cast le.*)` | `talent-hooks.ts:runHitHooks (#32 fin.*)` | talent-hooks.spec.ts > 10 個 ha.hit 鉤子 + @entities/talent 完整覆蓋防漏斷言 |
| 43 | `fin.auto.benedictio` | `soul_linker@2820364 (ha.hit/ha.cast le.*)` | `talent-hooks.ts:runHitHooks (#32 fin.*)` | talent-hooks.spec.ts > 10 個 ha.hit 鉤子 + @entities/talent 完整覆蓋防漏斷言 |
| 44 | `fin.auto.demonstration` | `soul_linker@2820364 (ha.hit/ha.cast le.*)` | `talent-hooks.ts:runHitHooks (#32 fin.*)` | talent-hooks.spec.ts > 10 個 ha.hit 鉤子 + @entities/talent 完整覆蓋防漏斷言 |
| 45 | `fin.auto.divest_weapon` | `soul_linker@2820364 (ha.hit/ha.cast le.*)` | `talent-hooks.ts:runHitHooks (#32 fin.*)` | talent-hooks.spec.ts > 10 個 ha.hit 鉤子 + @entities/talent 完整覆蓋防漏斷言 |
| 46 | `fin.auto.earth_spike` | `soul_linker@2820364 (ha.hit/ha.cast le.*)` | `talent-hooks.ts:runHitHooks (#32 fin.*)` | talent-hooks.spec.ts > 10 個 ha.hit 鉤子 + @entities/talent 完整覆蓋防漏斷言 |
| 47 | `fin.auto.esma` | `soul_linker@2820364 (ha.hit/ha.cast le.*)` | `talent-hooks.ts:runHitHooks (#32 fin.*)` | talent-hooks.spec.ts > 10 個 ha.hit 鉤子 + @entities/talent 完整覆蓋防漏斷言 |
| 48 | `fin.auto.finger_offensive` | `soul_linker@2820364 (ha.hit/ha.cast le.*)` | `talent-hooks.ts:runHitHooks (#32 fin.*)` | talent-hooks.spec.ts > 10 個 ha.hit 鉤子 + @entities/talent 完整覆蓋防漏斷言 |
| 49 | `fin.auto.fire_pillar` | `soul_linker@2820364 (ha.hit/ha.cast le.*)` | `talent-hooks.ts:runHitHooks (#32 fin.*)` | talent-hooks.spec.ts > 10 個 ha.hit 鉤子 + @entities/talent 完整覆蓋防漏斷言 |
| 50 | `fin.auto.frost_nova` | `soul_linker@2820364 (ha.hit/ha.cast le.*)` | `talent-hooks.ts:runHitHooks (#32 fin.*)` | talent-hooks.spec.ts > 10 個 ha.hit 鉤子 + @entities/talent 完整覆蓋防漏斷言 |
| 51 | `fin.auto.greed` | `soul_linker@2820364 (ha.hit/ha.cast le.*)` | `talent-hooks.ts:runHitHooks (#32 fin.*)` | talent-hooks.spec.ts > 10 個 ha.hit 鉤子 + @entities/talent 完整覆蓋防漏斷言 |
| 52 | `fin.auto.holy_cross` | `soul_linker@2820364 (ha.hit/ha.cast le.*)` | `talent-hooks.ts:runHitHooks (#32 fin.*)` | talent-hooks.spec.ts > 10 個 ha.hit 鉤子 + @entities/talent 完整覆蓋防漏斷言 |
| 53 | `fin.auto.solar_burst` | `soul_linker@2820364 (ha.hit/ha.cast le.*)` | `talent-hooks.ts:runHitHooks (#32 fin.*)` | talent-hooks.spec.ts > 10 個 ha.hit 鉤子 + @entities/talent 完整覆蓋防漏斷言 |
| 54 | `fin.auto.sonic_blow` | `soul_linker@2820364 (ha.hit/ha.cast le.*)` | `talent-hooks.ts:runHitHooks (#32 fin.*)` | talent-hooks.spec.ts > 10 個 ha.hit 鉤子 + @entities/talent 完整覆蓋防漏斷言 |
| 55 | `fin.auto.spear_boomerang` | `soul_linker@2820364 (ha.hit/ha.cast le.*)` | `talent-hooks.ts:runHitHooks (#32 fin.*)` | talent-hooks.spec.ts > 10 個 ha.hit 鉤子 + @entities/talent 完整覆蓋防漏斷言 |
| 56 | `fin.auto.steal_coin` | `soul_linker@2820364 (ha.hit/ha.cast le.*)` | `talent-hooks.ts:runHitHooks (#32 fin.*)` | talent-hooks.spec.ts > 10 個 ha.hit 鉤子 + @entities/talent 完整覆蓋防漏斷言 |
| 57 | `fin.auto.venom_knife` | `soul_linker@2820364 (ha.hit/ha.cast le.*)` | `talent-hooks.ts:runHitHooks (#32 fin.*)` | talent-hooks.spec.ts > 10 個 ha.hit 鉤子 + @entities/talent 完整覆蓋防漏斷言 |
| 58 | `fin.chain.acid_terror` | `soul_linker@2820364 (ha.hit/ha.cast le.*)` | `talent-hooks.ts:runHitHooks (#32 fin.*)` | talent-hooks.spec.ts > 10 個 ha.hit 鉤子 + @entities/talent 完整覆蓋防漏斷言 |
| 59 | `fin.chain.axe_boomerang` | `soul_linker@2820364 (ha.hit/ha.cast le.*)` | `talent-hooks.ts:runHitHooks (#32 fin.*)` | talent-hooks.spec.ts > 10 個 ha.hit 鉤子 + @entities/talent 完整覆蓋防漏斷言 |
| 60 | `fin.chain.bowling_bash` | `soul_linker@2820364 (ha.hit/ha.cast le.*)` | `talent-hooks.ts:runHitHooks (#32 fin.*)` | talent-hooks.spec.ts > 10 個 ha.hit 鉤子 + @entities/talent 完整覆蓋防漏斷言 |
| 61 | `fin.chain.chain_combo` | `soul_linker@2820364 (ha.hit/ha.cast le.*)` | `talent-hooks.ts:runHitHooks (#32 fin.*)` | talent-hooks.spec.ts > 10 個 ha.hit 鉤子 + @entities/talent 完整覆蓋防漏斷言 |
| 62 | `fin.chain.estin` | `soul_linker@2820364 (ha.hit/ha.cast le.*)` | `talent-hooks.ts:runHitHooks (#32 fin.*)` | talent-hooks.spec.ts > 10 個 ha.hit 鉤子 + @entities/talent 完整覆蓋防漏斷言 |
| 63 | `fin.chain.full_moon_kick` | `soul_linker@2820364 (ha.hit/ha.cast le.*)` | `talent-hooks.ts:runHitHooks (#32 fin.*)` | talent-hooks.spec.ts > 10 個 ha.hit 鉤子 + @entities/talent 完整覆蓋防漏斷言 |
| 64 | `fin.chain.grimtooth` | `soul_linker@2820364 (ha.hit/ha.cast le.*)` | `talent-hooks.ts:runHitHooks (#32 fin.*)` | talent-hooks.spec.ts > 10 個 ha.hit 鉤子 + @entities/talent 完整覆蓋防漏斷言 |
| 65 | `fin.chain.intimidate` | `soul_linker@2820364 (ha.hit/ha.cast le.*)` | `talent-hooks.ts:runHitHooks (#32 fin.*)` | talent-hooks.spec.ts > 10 個 ha.hit 鉤子 + @entities/talent 完整覆蓋防漏斷言 |
| 66 | `fin.chain.jupitel_thunder` | `soul_linker@2820364 (ha.hit/ha.cast le.*)` | `talent-hooks.ts:runHitHooks (#32 fin.*)` | talent-hooks.spec.ts > 10 個 ha.hit 鉤子 + @entities/talent 完整覆蓋防漏斷言 |
| 67 | `fin.chain.pierce` | `soul_linker@2820364 (ha.hit/ha.cast le.*)` | `talent-hooks.ts:runHitHooks (#32 fin.*)` | talent-hooks.spec.ts > 10 個 ha.hit 鉤子 + @entities/talent 完整覆蓋防漏斷言 |
| 68 | `fin.chain.shield_boomerang` | `soul_linker@2820364 (ha.hit/ha.cast le.*)` | `talent-hooks.ts:runHitHooks (#32 fin.*)` | talent-hooks.spec.ts > 10 個 ha.hit 鉤子 + @entities/talent 完整覆蓋防漏斷言 |
| 69 | `fin.empower.cloaking` | `soul_linker@2820364 (ha.hit/ha.cast le.*)` | `talent-hooks.ts:runCastHooks (#33 fin.empower.*)` | talent-hooks.spec.ts > 5 個 ha.tick... + @entities/talent 完整覆蓋防漏斷言 |
| 70 | `fin.empower.drum_battlefield` | `soul_linker@2820364 (ha.hit/ha.cast le.*)` | `talent-hooks.ts:runCastHooks (#33 fin.empower.*)` | talent-hooks.spec.ts > 5 個 ha.tick... + @entities/talent 完整覆蓋防漏斷言 |
| 71 | `fin.empower.kaupe` | `soul_linker@2820364 (ha.hit/ha.cast le.*)` | `talent-hooks.ts:runCastHooks (#33 fin.empower.*)` | talent-hooks.spec.ts > 5 個 ha.tick... + @entities/talent 完整覆蓋防漏斷言 |
| 72 | `fin.empower.lokis_veil` | `soul_linker@2820364 (ha.hit/ha.cast le.*)` | `talent-hooks.ts:runCastHooks (#33 fin.empower.*)` | talent-hooks.spec.ts > 5 個 ha.tick... + @entities/talent 完整覆蓋防漏斷言 |
| 73 | `fin.empower.potion_pitcher` | `soul_linker@2820364 (ha.hit/ha.cast le.*)` | `talent-hooks.ts:runCastHooks (#33 fin.empower.*)` | talent-hooks.spec.ts > 5 個 ha.tick... + @entities/talent 完整覆蓋防漏斷言 |
| 74 | `fin.empower.weapon_perfection` | `soul_linker@2820364 (ha.hit/ha.cast le.*)` | `talent-hooks.ts:runCastHooks (#33 fin.empower.*)` | talent-hooks.spec.ts > 5 個 ha.tick... + @entities/talent 完整覆蓋防漏斷言 |
| 75 | `fin.execute.bowling_bash` | `soul_linker@2820364 (ha.hit/ha.cast le.*)` | `talent-hooks.ts:runHitHooks (#32 fin.*)` | talent-hooks.spec.ts > 10 個 ha.hit 鉤子 + @entities/talent 完整覆蓋防漏斷言 |
| 76 | `fin.execute.combo_finish` | `soul_linker@2820364 (ha.hit/ha.cast le.*)` | `talent-hooks.ts:runHitHooks (#32 fin.*)` | talent-hooks.spec.ts > 10 個 ha.hit 鉤子 + @entities/talent 完整覆蓋防漏斷言 |
| 77 | `fin.execute.intimidate` | `soul_linker@2820364 (ha.hit/ha.cast le.*)` | `talent-hooks.ts:runHitHooks (#32 fin.*)` | talent-hooks.spec.ts > 10 個 ha.hit 鉤子 + @entities/talent 完整覆蓋防漏斷言 |
| 78 | `fin.execute.pierce` | `soul_linker@2820364 (ha.hit/ha.cast le.*)` | `talent-hooks.ts:runHitHooks (#32 fin.*)` | talent-hooks.spec.ts > 10 個 ha.hit 鉤子 + @entities/talent 完整覆蓋防漏斷言 |
| 79 | `fin.execute.sonic_blow` | `soul_linker@2820364 (ha.hit/ha.cast le.*)` | `talent-hooks.ts:runHitHooks (#32 fin.*)` | talent-hooks.spec.ts > 10 個 ha.hit 鉤子 + @entities/talent 完整覆蓋防漏斷言 |
| 80 | `fin.field.asura_strike` | `soul_linker@2820364 (ha.hit/ha.cast le.*)` | `talent-hooks.ts:runHitHooks (#32 fin.*)` | talent-hooks.spec.ts > 10 個 ha.hit 鉤子 + @entities/talent 完整覆蓋防漏斷言 |
| 81 | `fin.field.dissonance` | `soul_linker@2820364 (ha.hit/ha.cast le.*)` | `talent-hooks.ts:runHitHooks (#32 fin.*)` | talent-hooks.spec.ts > 10 個 ha.hit 鉤子 + @entities/talent 完整覆蓋防漏斷言 |
| 82 | `fin.field.estin` | `soul_linker@2820364 (ha.hit/ha.cast le.*)` | `talent-hooks.ts:runHitHooks (#32 fin.*)` | talent-hooks.spec.ts > 10 個 ha.hit 鉤子 + @entities/talent 完整覆蓋防漏斷言 |
| 83 | `fin.field.fire_pillar` | `soul_linker@2820364 (ha.hit/ha.cast le.*)` | `talent-hooks.ts:runHitHooks (#32 fin.*)` | talent-hooks.spec.ts > 10 個 ha.hit 鉤子 + @entities/talent 完整覆蓋防漏斷言 |
| 84 | `fin.field.grand_cross` | `soul_linker@2820364 (ha.hit/ha.cast le.*)` | `talent-hooks.ts:runHitHooks (#32 fin.*)` | talent-hooks.spec.ts > 10 個 ha.hit 鉤子 + @entities/talent 完整覆蓋防漏斷言 |
| 85 | `fin.field.heavens_drive` | `soul_linker@2820364 (ha.hit/ha.cast le.*)` | `talent-hooks.ts:runHitHooks (#32 fin.*)` | talent-hooks.spec.ts > 10 個 ha.hit 鉤子 + @entities/talent 完整覆蓋防漏斷言 |
| 86 | `fin.field.lord_of_vermilion` | `soul_linker@2820364 (ha.hit/ha.cast le.*)` | `talent-hooks.ts:runHitHooks (#32 fin.*)` | talent-hooks.spec.ts > 10 個 ha.hit 鉤子 + @entities/talent 完整覆蓋防漏斷言 |
| 87 | `fin.field.magnus_exorcismus` | `soul_linker@2820364 (ha.hit/ha.cast le.*)` | `talent-hooks.ts:runHitHooks (#32 fin.*)` | talent-hooks.spec.ts > 10 個 ha.hit 鉤子 + @entities/talent 完整覆蓋防漏斷言 |
| 88 | `fin.field.rush_quake` | `soul_linker@2820364 (ha.hit/ha.cast le.*)` | `talent-hooks.ts:runHitHooks (#32 fin.*)` | talent-hooks.spec.ts > 10 個 ha.hit 鉤子 + @entities/talent 完整覆蓋防漏斷言 |
| 89 | `fin.leech.auto_counter` | `soul_linker@2820364 (ha.hit/ha.cast le.*)` | `talent-hooks.ts:runHitHooks (#32 fin.*)` | talent-hooks.spec.ts > 10 個 ha.hit 鉤子 + @entities/talent 完整覆蓋防漏斷言 |
| 90 | `fin.leech.call_spirits` | `soul_linker@2820364 (ha.hit/ha.cast le.*)` | `talent-hooks.ts:runHitHooks (#32 fin.*)` | talent-hooks.spec.ts > 10 個 ha.hit 鉤子 + @entities/talent 完整覆蓋防漏斷言 |
| 91 | `fin.leech.greed` | `soul_linker@2820364 (ha.hit/ha.cast le.*)` | `talent-hooks.ts:runHitHooks (#32 fin.*)` | talent-hooks.spec.ts > 10 個 ha.hit 鉤子 + @entities/talent 完整覆蓋防漏斷言 |
| 92 | `fin.leech.raid` | `soul_linker@2820364 (ha.hit/ha.cast le.*)` | `talent-hooks.ts:runHitHooks (#32 fin.*)` | talent-hooks.spec.ts > 10 個 ha.hit 鉤子 + @entities/talent 完整覆蓋防漏斷言 |
| 93 | `fin.leech.summon_flora` | `soul_linker@2820364 (ha.hit/ha.cast le.*)` | `talent-hooks.ts:runHitHooks (#32 fin.*)` | talent-hooks.spec.ts > 10 個 ha.hit 鉤子 + @entities/talent 完整覆蓋防漏斷言 |
| 94 | `fin.refresh.back_stab` | `soul_linker@2820364 (ha.hit/ha.cast le.*)` | `talent-hooks.ts:runHitHooks (#32 fin.*)` | talent-hooks.spec.ts > 10 個 ha.hit 鉤子 + @entities/talent 完整覆蓋防漏斷言 |
| 95 | `fin.refresh.charge_attack` | `soul_linker@2820364 (ha.hit/ha.cast le.*)` | `talent-hooks.ts:runHitHooks (#32 fin.*)` | talent-hooks.spec.ts > 10 個 ha.hit 鉤子 + @entities/talent 完整覆蓋防漏斷言 |
| 96 | `fin.refresh.new_moon_kick` | `soul_linker@2820364 (ha.hit/ha.cast le.*)` | `talent-hooks.ts:runHitHooks (#32 fin.*)` | talent-hooks.spec.ts > 10 個 ha.hit 鉤子 + @entities/talent 完整覆蓋防漏斷言 |
| 97 | `fin.refresh.shield_charge` | `soul_linker@2820364 (ha.hit/ha.cast le.*)` | `talent-hooks.ts:runHitHooks (#32 fin.*)` | talent-hooks.spec.ts > 10 個 ha.hit 鉤子 + @entities/talent 完整覆蓋防漏斷言 |
| 98 | `fountain` | `soul_linker@2704089` | `skill-executor.ts:executeDedicatedSkill / executeActiveSkill` | skill-executor.spec.ts > 特化技能與全部技能內 ie() 天賦效果 + talent-hooks.spec.ts > 防漏斷言 |
| 99 | `furyCrit` | `soul_linker@2912176` | `skill-executor.ts:executeDedicatedSkill / executeActiveSkill` | skill-executor.spec.ts > 特化技能與全部技能內 ie() 天賦效果 + talent-hooks.spec.ts > 防漏斷言 |
| 100 | `furyHaste` | `soul_linker@2912222` | `skill-executor.ts:executeDedicatedSkill / executeActiveSkill` | skill-executor.spec.ts > 特化技能與全部技能內 ie() 天賦效果 + talent-hooks.spec.ts > 防漏斷言 |
| 101 | `gcCost` | `soul_linker@2840028` | `skill-executor.ts:executeDedicatedSkill / executeActiveSkill` | skill-executor.spec.ts > 特化技能與全部技能內 ie() 天賦效果 + talent-hooks.spec.ts > 防漏斷言 |
| 102 | `gcHeal` | `soul_linker@2840083` | `skill-executor.ts:executeDedicatedSkill / executeActiveSkill` | skill-executor.spec.ts > 特化技能與全部技能內 ie() 天賦效果 + talent-hooks.spec.ts > 防漏斷言 |
| 103 | `ghostTrail` | `soul_linker@2877118` | `talent-hooks.ts (evaluateDamageMultHooks / runHitHooks / runHurtHooks / runTickHooks / runCastHooks / runKillHooks)` | talent-hooks.spec.ts > 全部 52 個 ha.* 天賦鉤子驗證 + @entities/talent 完整覆蓋防漏斷言 |
| 104 | `graceDmg` | `soul_linker@2704933` | `skill-executor.ts:executeDedicatedSkill / executeActiveSkill` | skill-executor.spec.ts > 特化技能與全部技能內 ie() 天賦效果 + talent-hooks.spec.ts > 防漏斷言 |
| 105 | `greatMerchant` | `soul_linker@2734028` | `skill-executor.ts:executeDedicatedSkill / executeActiveSkill` | skill-executor.spec.ts > 特化技能與全部技能內 ie() 天賦效果 + talent-hooks.spec.ts > 防漏斷言 |
| 106 | `greedZeny` | `soul_linker@2942135` | `skill-executor.ts:executeDedicatedSkill / executeActiveSkill` | skill-executor.spec.ts > 特化技能與全部技能內 ie() 天賦效果 + talent-hooks.spec.ts > 防漏斷言 |
| 107 | `groundDur` | `soul_linker@2783310` | `skill-executor.ts:executeDedicatedSkill / executeActiveSkill` | skill-executor.spec.ts > 特化技能與全部技能內 ie() 天賦效果 + talent-hooks.spec.ts > 防漏斷言 |
| 108 | `guardBurst` | `soul_linker@2841431` | `talent-hooks.ts (evaluateDamageMultHooks / runHitHooks / runHurtHooks / runTickHooks / runCastHooks / runKillHooks)` | talent-hooks.spec.ts > 全部 52 個 ha.* 天賦鉤子驗證 + @entities/talent 完整覆蓋防漏斷言 |
| 109 | `guardCap` | `soul_linker@2841214` | `skill-executor.ts:executeDedicatedSkill / executeActiveSkill` | skill-executor.spec.ts > 特化技能與全部技能內 ie() 天賦效果 + talent-hooks.spec.ts > 防漏斷言 |
| 110 | `guardHeal` | `soul_linker@2841655` | `talent-hooks.ts (evaluateDamageMultHooks / runHitHooks / runHurtHooks / runTickHooks / runCastHooks / runKillHooks)` | talent-hooks.spec.ts > 全部 52 個 ha.* 天賦鉤子驗證 + @entities/talent 完整覆蓋防漏斷言 |
| 111 | `guardUp` | `soul_linker@2683555` | `talent-hooks.ts (evaluateDamageMultHooks / runHitHooks / runHurtHooks / runTickHooks / runCastHooks / runKillHooks)` | talent-hooks.spec.ts > 全部 52 個 ha.* 天賦鉤子驗證 + @entities/talent 完整覆蓋防漏斷言 |
| 112 | `heavyShot` | `soul_linker@2876744` | `talent-hooks.ts (evaluateDamageMultHooks / runHitHooks / runHurtHooks / runTickHooks / runCastHooks / runKillHooks)` | talent-hooks.spec.ts > 全部 52 個 ha.* 天賦鉤子驗證 + @entities/talent 完整覆蓋防漏斷言 |
| 113 | `hindAlways` | `soul_linker@2862928` | `talent-hooks.ts (evaluateDamageMultHooks / runHitHooks / runHurtHooks / runTickHooks / runCastHooks / runKillHooks)` | talent-hooks.spec.ts > 全部 52 個 ha.* 天賦鉤子驗證 + @entities/talent 完整覆蓋防漏斷言 |
| 114 | `hindChance` | `soul_linker@2862957` | `talent-hooks.ts (evaluateDamageMultHooks / runHitHooks / runHurtHooks / runTickHooks / runCastHooks / runKillHooks)` | talent-hooks.spec.ts > 全部 52 個 ha.* 天賦鉤子驗證 + @entities/talent 完整覆蓋防漏斷言 |
| 115 | `hindDmg` | `soul_linker@2863037` | `talent-hooks.ts (evaluateDamageMultHooks / runHitHooks / runHurtHooks / runTickHooks / runCastHooks / runKillHooks)` | talent-hooks.spec.ts > 全部 52 個 ha.* 天賦鉤子驗證 + @entities/talent 完整覆蓋防漏斷言 |
| 116 | `hindTwice` | `soul_linker@2863094` | `talent-hooks.ts (evaluateDamageMultHooks / runHitHooks / runHurtHooks / runTickHooks / runCastHooks / runKillHooks)` | talent-hooks.spec.ts > 全部 52 個 ha.* 天賦鉤子驗證 + @entities/talent 完整覆蓋防漏斷言 |
| 117 | `homunHaste` | `soul_linker@2951204` | `skill-executor.ts:executeDedicatedSkill / executeActiveSkill` | skill-executor.spec.ts > 特化技能與全部技能內 ie() 天賦效果 + talent-hooks.spec.ts > 防漏斷言 |
| 118 | `iceBurst` | `soul_linker@2770062` | `talent-hooks.ts (evaluateDamageMultHooks / runHitHooks / runHurtHooks / runTickHooks / runCastHooks / runKillHooks)` | talent-hooks.spec.ts > 全部 52 個 ha.* 天賦鉤子驗證 + @entities/talent 完整覆蓋防漏斷言 |
| 119 | `impoPower` | `soul_linker@2902022` | `skill-executor.ts:executeDedicatedSkill / executeActiveSkill` | skill-executor.spec.ts > 特化技能與全部技能內 ie() 天賦效果 + talent-hooks.spec.ts > 防漏斷言 |
| 120 | `kaFull` | `soul_linker@2974293` | `talent-hooks.ts (evaluateDamageMultHooks / runHitHooks / runHurtHooks / runTickHooks / runCastHooks / runKillHooks)` | talent-hooks.spec.ts > 全部 52 個 ha.* 天賦鉤子驗證 + @entities/talent 完整覆蓋防漏斷言 |
| 121 | `kaahiHeal` | `soul_linker@2973920` | `talent-hooks.ts (evaluateDamageMultHooks / runHitHooks / runHurtHooks / runTickHooks / runCastHooks / runKillHooks)` | talent-hooks.spec.ts > 全部 52 個 ha.* 天賦鉤子驗證 + @entities/talent 完整覆蓋防漏斷言 |
| 122 | `kaahiThorn` | `soul_linker@2973948` | `talent-hooks.ts (evaluateDamageMultHooks / runHitHooks / runHurtHooks / runTickHooks / runCastHooks / runKillHooks)` | talent-hooks.spec.ts > 全部 52 個 ha.* 天賦鉤子驗證 + @entities/talent 完整覆蓋防漏斷言 |
| 123 | `kaizelHeal` | `soul_linker@2974155` | `talent-hooks.ts (evaluateDamageMultHooks / runHitHooks / runHurtHooks / runTickHooks / runCastHooks / runKillHooks)` | talent-hooks.spec.ts > 全部 52 個 ha.* 天賦鉤子驗證 + @entities/talent 完整覆蓋防漏斷言 |
| 124 | `kaupeCharges` | `soul_linker@2973540` | `skill-executor.ts:executeDedicatedSkill / executeActiveSkill` | skill-executor.spec.ts > 特化技能與全部技能內 ie() 天賦效果 + talent-hooks.spec.ts > 防漏斷言 |
| 125 | `kaupeCounter` | `soul_linker@2973703` | `talent-hooks.ts (evaluateDamageMultHooks / runHitHooks / runHurtHooks / runTickHooks / runCastHooks / runKillHooks)` | talent-hooks.spec.ts > 全部 52 個 ha.* 天賦鉤子驗證 + @entities/talent 完整覆蓋防漏斷言 |
| 126 | `killOrder` | `soul_linker@2877743` | `talent-hooks.ts (evaluateDamageMultHooks / runHitHooks / runHurtHooks / runTickHooks / runCastHooks / runKillHooks)` | talent-hooks.spec.ts > 全部 52 個 ha.* 天賦鉤子驗證 + @entities/talent 完整覆蓋防漏斷言 |
| 127 | `lastBreath` | `soul_linker@2683774` | `talent-hooks.ts (evaluateDamageMultHooks / runHitHooks / runHurtHooks / runTickHooks / runCastHooks / runKillHooks)` | talent-hooks.spec.ts > 全部 52 個 ha.* 天賦鉤子驗證 + @entities/talent 完整覆蓋防漏斷言 |
| 128 | `lexAeterna` | `soul_linker@2669163` | `talent-hooks.ts (evaluateDamageMultHooks / runHitHooks / runHurtHooks / runTickHooks / runCastHooks / runKillHooks)` | talent-hooks.spec.ts > 全部 52 個 ha.* 天賦鉤子驗證 + @entities/talent 完整覆蓋防漏斷言 |
| 129 | `liturgy` | `soul_linker@2902856` | `talent-hooks.ts (evaluateDamageMultHooks / runHitHooks / runHurtHooks / runTickHooks / runCastHooks / runKillHooks)` | talent-hooks.spec.ts > 全部 52 個 ha.* 天賦鉤子驗證 + @entities/talent 完整覆蓋防漏斷言 |
| 130 | `lullabyTime` | `soul_linker@2890197` | `skill-executor.ts:executeDedicatedSkill / executeActiveSkill` | skill-executor.spec.ts > 特化技能與全部技能內 ie() 天賦效果 + talent-hooks.spec.ts > 防漏斷言 |
| 131 | `magniPower` | `soul_linker@2902460` | `skill-executor.ts:executeDedicatedSkill / executeActiveSkill` | skill-executor.spec.ts > 特化技能與全部技能內 ie() 天賦效果 + talent-hooks.spec.ts > 防漏斷言 |
| 132 | `magniRegen` | `soul_linker@2902495` | `skill-executor.ts:executeDedicatedSkill / executeActiveSkill` | skill-executor.spec.ts > 特化技能與全部技能內 ie() 天賦效果 + talent-hooks.spec.ts > 防漏斷言 |
| 133 | `magnumInferno` | `soul_linker@2684507` | `talent-hooks.ts (evaluateDamageMultHooks / runHitHooks / runHurtHooks / runTickHooks / runCastHooks / runKillHooks)` | talent-hooks.spec.ts > 全部 52 個 ha.* 天賦鉤子驗證 + @entities/talent 完整覆蓋防漏斷言 |
| 134 | `meltdown` | `soul_linker@2725098` | `talent-hooks.ts (evaluateDamageMultHooks / runHitHooks / runHurtHooks / runTickHooks / runCastHooks / runKillHooks)` | talent-hooks.spec.ts > 全部 52 個 ha.* 天賦鉤子驗證 + @entities/talent 完整覆蓋防漏斷言 |
| 135 | `pecoGallop` | `soul_linker@2818203` | `talent-hooks.ts (evaluateDamageMultHooks / runHitHooks / runHurtHooks / runTickHooks / runCastHooks / runKillHooks)` | talent-hooks.spec.ts > 全部 52 個 ha.* 天賦鉤子驗證 + @entities/talent 完整覆蓋防漏斷言 |
| 136 | `pecoRide` | `soul_linker@2818101` | `talent-hooks.ts (evaluateDamageMultHooks / runHitHooks / runHurtHooks / runTickHooks / runCastHooks / runKillHooks)` | talent-hooks.spec.ts > 全部 52 個 ha.* 天賦鉤子驗證 + @entities/talent 完整覆蓋防漏斷言 |
| 137 | `pecoTrample` | `soul_linker@2818120` | `talent-hooks.ts (evaluateDamageMultHooks / runHitHooks / runHurtHooks / runTickHooks / runCastHooks / runKillHooks)` | talent-hooks.spec.ts > 全部 52 個 ha.* 天賦鉤子驗證 + @entities/talent 完整覆蓋防漏斷言 |
| 138 | `pecoTrampleMark` | `soul_linker@2818178` | `talent-hooks.ts (evaluateDamageMultHooks / runHitHooks / runHurtHooks / runTickHooks / runCastHooks / runKillHooks)` | talent-hooks.spec.ts > 全部 52 個 ha.* 天賦鉤子驗證 + @entities/talent 完整覆蓋防漏斷言 |
| 139 | `pitcherBurst` | `soul_linker@2952785` | `skill-executor.ts:executeDedicatedSkill / executeActiveSkill` | skill-executor.spec.ts > 特化技能與全部技能內 ie() 天賦效果 + talent-hooks.spec.ts > 防漏斷言 |
| 140 | `pitcherHeal` | `soul_linker@2952650` | `skill-executor.ts:executeDedicatedSkill / executeActiveSkill` | skill-executor.spec.ts > 特化技能與全部技能內 ie() 天賦效果 + talent-hooks.spec.ts > 防漏斷言 |
| 141 | `pitcherRegen` | `soul_linker@2952699` | `skill-executor.ts:executeDedicatedSkill / executeActiveSkill` | skill-executor.spec.ts > 特化技能與全部技能內 ie() 天賦效果 + talent-hooks.spec.ts > 防漏斷言 |
| 142 | `preyChain` | `soul_linker@2877464` | `talent-hooks.ts (evaluateDamageMultHooks / runHitHooks / runHurtHooks / runTickHooks / runCastHooks / runKillHooks)` | talent-hooks.spec.ts > 全部 52 個 ha.* 天賦鉤子驗證 + @entities/talent 完整覆蓋防漏斷言 |
| 143 | `preyMark` | `soul_linker@2695745` | `talent-hooks.ts (evaluateDamageMultHooks / runHitHooks / runHurtHooks / runTickHooks / runCastHooks / runKillHooks)` | talent-hooks.spec.ts > 全部 52 個 ha.* 天賦鉤子驗證 + @entities/talent 完整覆蓋防漏斷言 |
| 144 | `purify` | `soul_linker@2669226` | `talent-hooks.ts (evaluateDamageMultHooks / runHitHooks / runHurtHooks / runTickHooks / runCastHooks / runKillHooks)` | talent-hooks.spec.ts > 全部 52 個 ha.* 天賦鉤子驗證 + @entities/talent 完整覆蓋防漏斷言 |
| 145 | `quickenCrit` | `soul_linker@2837797` | `skill-executor.ts:executeDedicatedSkill / executeActiveSkill` | skill-executor.spec.ts > 特化技能與全部技能內 ie() 天賦效果 + talent-hooks.spec.ts > 防漏斷言 |
| 146 | `reflect` | `soul_linker@2841723` | `talent-hooks.ts (evaluateDamageMultHooks / runHitHooks / runHurtHooks / runTickHooks / runCastHooks / runKillHooks)` | talent-hooks.spec.ts > 全部 52 個 ha.* 天賦鉤子驗證 + @entities/talent 完整覆蓋防漏斷言 |
| 147 | `riposte` | `soul_linker@2819584` | `talent-hooks.ts (evaluateDamageMultHooks / runHitHooks / runHurtHooks / runTickHooks / runCastHooks / runKillHooks)` | talent-hooks.spec.ts > 全部 52 個 ha.* 天賦鉤子驗證 + @entities/talent 完整覆蓋防漏斷言 |
| 148 | `rushCart` | `soul_linker@2731782` | `skill-executor.ts:executeDedicatedSkill / executeActiveSkill` | skill-executor.spec.ts > 特化技能與全部技能內 ie() 天賦效果 + talent-hooks.spec.ts > 防漏斷言 |
| 149 | `sanctHeal` | `soul_linker@2900266` | `skill-executor.ts:executeDedicatedSkill / executeActiveSkill` | skill-executor.spec.ts > 特化技能與全部技能內 ie() 天賦效果 + talent-hooks.spec.ts > 防漏斷言 |
| 150 | `sandField` | `soul_linker@2875501` | `skill-executor.ts:executeDedicatedSkill / executeActiveSkill` | skill-executor.spec.ts > 特化技能與全部技能內 ie() 天賦效果 + talent-hooks.spec.ts > 防漏斷言 |
| 151 | `sandSlow` | `soul_linker@2875149` | `skill-executor.ts:executeDedicatedSkill / executeActiveSkill` | skill-executor.spec.ts > 特化技能與全部技能內 ie() 天賦效果 + talent-hooks.spec.ts > 防漏斷言 |
| 152 | `sandWeaken` | `soul_linker@2875128` | `skill-executor.ts:executeDedicatedSkill / executeActiveSkill` | skill-executor.spec.ts > 特化技能與全部技能內 ie() 天賦效果 + talent-hooks.spec.ts > 防漏斷言 |
| 153 | `sentinel` | `soul_linker@2714935` | `talent-hooks.ts (evaluateDamageMultHooks / runHitHooks / runHurtHooks / runTickHooks / runCastHooks / runKillHooks)` | talent-hooks.spec.ts > 全部 52 個 ha.* 天賦鉤子驗證 + @entities/talent 完整覆蓋防漏斷言 |
| 154 | `shatter` | `soul_linker@2852812` | `talent-hooks.ts (evaluateDamageMultHooks / runHitHooks / runHurtHooks / runTickHooks / runCastHooks / runKillHooks)` | talent-hooks.spec.ts > 全部 52 個 ha.* 天賦鉤子驗證 + @entities/talent 完整覆蓋防漏斷言 |
| 155 | `siegHeal` | `soul_linker@2891863` | `skill-executor.ts:executeDedicatedSkill / executeActiveSkill` | skill-executor.spec.ts > 特化技能與全部技能內 ie() 天賦效果 + talent-hooks.spec.ts > 防漏斷言 |
| 156 | `siegPower` | `soul_linker@2891829` | `skill-executor.ts:executeDedicatedSkill / executeActiveSkill` | skill-executor.spec.ts > 特化技能與全部技能內 ie() 天賦效果 + talent-hooks.spec.ts > 防漏斷言 |
| 157 | `sleepExtra` | `soul_linker@2875107` | `skill-executor.ts:executeDedicatedSkill / executeActiveSkill` | skill-executor.spec.ts > 特化技能與全部技能內 ie() 天賦效果 + talent-hooks.spec.ts > 防漏斷言 |
| 158 | `sleepSpread` | `soul_linker@2877825` | `talent-hooks.ts (evaluateDamageMultHooks / runHitHooks / runHurtHooks / runTickHooks / runCastHooks / runKillHooks)` | talent-hooks.spec.ts > 全部 52 個 ha.* 天賦鉤子驗證 + @entities/talent 完整覆蓋防漏斷言 |
| 159 | `sleepVuln` | `soul_linker@2876777` | `talent-hooks.ts (evaluateDamageMultHooks / runHitHooks / runHurtHooks / runTickHooks / runCastHooks / runKillHooks)` | talent-hooks.spec.ts > 全部 52 個 ha.* 天賦鉤子驗證 + @entities/talent 完整覆蓋防漏斷言 |
| 160 | `step.crit.abracadabra` | `soul_linker@2824266 (ha.cast _5)` | `talent-hooks.ts:runCastHooks (#34 step.*)` | talent-hooks.spec.ts > 5 個 ha.tick... + @entities/talent 完整覆蓋防漏斷言 |
| 161 | `step.crit.cloaking` | `soul_linker@2824266 (ha.cast _5)` | `talent-hooks.ts:runCastHooks (#34 step.*)` | talent-hooks.spec.ts > 5 個 ha.tick... + @entities/talent 完整覆蓋防漏斷言 |
| 162 | `step.crit.drum_battlefield` | `soul_linker@2824266 (ha.cast _5)` | `talent-hooks.ts:runCastHooks (#34 step.*)` | talent-hooks.spec.ts > 5 個 ha.tick... + @entities/talent 完整覆蓋防漏斷言 |
| 163 | `step.crit.enchant_poison` | `soul_linker@2824266 (ha.cast _5)` | `talent-hooks.ts:runCastHooks (#34 step.*)` | talent-hooks.spec.ts > 5 個 ha.tick... + @entities/talent 完整覆蓋防漏斷言 |
| 164 | `step.crit.impositio` | `soul_linker@2824266 (ha.cast _5)` | `talent-hooks.ts:runCastHooks (#34 step.*)` | talent-hooks.spec.ts > 5 個 ha.tick... + @entities/talent 完整覆蓋防漏斷言 |
| 165 | `step.crit.kaizel` | `soul_linker@2824266 (ha.cast _5)` | `talent-hooks.ts:runCastHooks (#34 step.*)` | talent-hooks.spec.ts > 5 個 ha.tick... + @entities/talent 完整覆蓋防漏斷言 |
| 166 | `step.crit.kaupe` | `soul_linker@2824266 (ha.cast _5)` | `talent-hooks.ts:runCastHooks (#34 step.*)` | talent-hooks.spec.ts > 5 個 ha.tick... + @entities/talent 完整覆蓋防漏斷言 |
| 167 | `step.crit.lokis_veil` | `soul_linker@2824266 (ha.cast _5)` | `talent-hooks.ts:runCastHooks (#34 step.*)` | talent-hooks.spec.ts > 5 個 ha.tick... + @entities/talent 完整覆蓋防漏斷言 |
| 168 | `step.crit.magnificat` | `soul_linker@2824266 (ha.cast _5)` | `talent-hooks.ts:runCastHooks (#34 step.*)` | talent-hooks.spec.ts > 5 個 ha.tick... + @entities/talent 完整覆蓋防漏斷言 |
| 169 | `step.crit.safety_wall` | `soul_linker@2824266 (ha.cast _5)` | `talent-hooks.ts:runCastHooks (#34 step.*)` | talent-hooks.spec.ts > 5 個 ha.tick... + @entities/talent 完整覆蓋防漏斷言 |
| 170 | `step.crit.spear_quicken` | `soul_linker@2824266 (ha.cast _5)` | `talent-hooks.ts:runCastHooks (#34 step.*)` | talent-hooks.spec.ts > 5 個 ha.tick... + @entities/talent 完整覆蓋防漏斷言 |
| 171 | `step.crit.union` | `soul_linker@2824266 (ha.cast _5)` | `talent-hooks.ts:runCastHooks (#34 step.*)` | talent-hooks.spec.ts > 5 個 ha.tick... + @entities/talent 完整覆蓋防漏斷言 |
| 172 | `step.crit.weapon_perfection` | `soul_linker@2824266 (ha.cast _5)` | `talent-hooks.ts:runCastHooks (#34 step.*)` | talent-hooks.spec.ts > 5 個 ha.tick... + @entities/talent 完整覆蓋防漏斷言 |
| 173 | `step.damage.abracadabra` | `soul_linker@2824266 (ha.cast _5)` | `talent-hooks.ts:runCastHooks (#34 step.*)` | talent-hooks.spec.ts > 5 個 ha.tick... + @entities/talent 完整覆蓋防漏斷言 |
| 174 | `step.damage.auto_guard` | `soul_linker@2824266 (ha.cast _5)` | `talent-hooks.ts:runCastHooks (#34 step.*)` | talent-hooks.spec.ts > 5 個 ha.tick... + @entities/talent 完整覆蓋防漏斷言 |
| 175 | `step.damage.chemical_protection` | `soul_linker@2824266 (ha.cast _5)` | `talent-hooks.ts:runCastHooks (#34 step.*)` | talent-hooks.spec.ts > 5 個 ha.tick... + @entities/talent 完整覆蓋防漏斷言 |
| 176 | `step.damage.divest_weapon` | `soul_linker@2824266 (ha.cast _5)` | `talent-hooks.ts:runCastHooks (#34 step.*)` | talent-hooks.spec.ts > 5 個 ha.tick... + @entities/talent 完整覆蓋防漏斷言 |
| 177 | `step.damage.enchant_poison` | `soul_linker@2824266 (ha.cast _5)` | `talent-hooks.ts:runCastHooks (#34 step.*)` | talent-hooks.spec.ts > 5 個 ha.tick... + @entities/talent 完整覆蓋防漏斷言 |
| 178 | `step.damage.fury` | `soul_linker@2824266 (ha.cast _5)` | `talent-hooks.ts:runCastHooks (#34 step.*)` | talent-hooks.spec.ts > 5 個 ha.tick... + @entities/talent 完整覆蓋防漏斷言 |
| 179 | `step.damage.hindsight` | `soul_linker@2824266 (ha.cast _5)` | `talent-hooks.ts:runCastHooks (#34 step.*)` | talent-hooks.spec.ts > 5 個 ha.tick... + @entities/talent 完整覆蓋防漏斷言 |
| 180 | `step.damage.impositio` | `soul_linker@2824266 (ha.cast _5)` | `talent-hooks.ts:runCastHooks (#34 step.*)` | talent-hooks.spec.ts > 5 個 ha.tick... + @entities/talent 完整覆蓋防漏斷言 |
| 181 | `step.damage.kaahi` | `soul_linker@2824266 (ha.cast _5)` | `talent-hooks.ts:runCastHooks (#34 step.*)` | talent-hooks.spec.ts > 5 個 ha.tick... + @entities/talent 完整覆蓋防漏斷言 |
| 182 | `step.damage.kaizel` | `soul_linker@2824266 (ha.cast _5)` | `talent-hooks.ts:runCastHooks (#34 step.*)` | talent-hooks.spec.ts > 5 個 ha.tick... + @entities/talent 完整覆蓋防漏斷言 |
| 183 | `step.damage.kaupe` | `soul_linker@2824266 (ha.cast _5)` | `talent-hooks.ts:runCastHooks (#34 step.*)` | talent-hooks.spec.ts > 5 個 ha.tick... + @entities/talent 完整覆蓋防漏斷言 |
| 184 | `step.damage.lullaby` | `soul_linker@2824266 (ha.cast _5)` | `talent-hooks.ts:runCastHooks (#34 step.*)` | talent-hooks.spec.ts > 5 個 ha.tick... + @entities/talent 完整覆蓋防漏斷言 |
| 185 | `step.damage.magnificat` | `soul_linker@2824266 (ha.cast _5)` | `talent-hooks.ts:runCastHooks (#34 step.*)` | talent-hooks.spec.ts > 5 個 ha.tick... + @entities/talent 完整覆蓋防漏斷言 |
| 186 | `step.damage.potion_pitcher` | `soul_linker@2824266 (ha.cast _5)` | `talent-hooks.ts:runCastHooks (#34 step.*)` | talent-hooks.spec.ts > 5 個 ha.tick... + @entities/talent 完整覆蓋防漏斷言 |
| 187 | `step.damage.safety_wall` | `soul_linker@2824266 (ha.cast _5)` | `talent-hooks.ts:runCastHooks (#34 step.*)` | talent-hooks.spec.ts > 5 個 ha.tick... + @entities/talent 完整覆蓋防漏斷言 |
| 188 | `step.damage.siegfried` | `soul_linker@2824266 (ha.cast _5)` | `talent-hooks.ts:runCastHooks (#34 step.*)` | talent-hooks.spec.ts > 5 個 ha.tick... + @entities/talent 完整覆蓋防漏斷言 |
| 189 | `step.damage.spear_quicken` | `soul_linker@2824266 (ha.cast _5)` | `talent-hooks.ts:runCastHooks (#34 step.*)` | talent-hooks.spec.ts > 5 個 ha.tick... + @entities/talent 完整覆蓋防漏斷言 |
| 190 | `step.damage.union` | `soul_linker@2824266 (ha.cast _5)` | `talent-hooks.ts:runCastHooks (#34 step.*)` | talent-hooks.spec.ts > 5 個 ha.tick... + @entities/talent 完整覆蓋防漏斷言 |
| 191 | `step.damage.volcano` | `soul_linker@2824266 (ha.cast _5)` | `talent-hooks.ts:runCastHooks (#34 step.*)` | talent-hooks.spec.ts > 5 個 ha.tick... + @entities/talent 完整覆蓋防漏斷言 |
| 192 | `step.speed.abracadabra` | `soul_linker@2824266 (ha.cast _5)` | `talent-hooks.ts:runCastHooks (#34 step.*)` | talent-hooks.spec.ts > 5 個 ha.tick... + @entities/talent 完整覆蓋防漏斷言 |
| 193 | `step.speed.chemical_protection` | `soul_linker@2824266 (ha.cast _5)` | `talent-hooks.ts:runCastHooks (#34 step.*)` | talent-hooks.spec.ts > 5 個 ha.tick... + @entities/talent 完整覆蓋防漏斷言 |
| 194 | `step.speed.cloaking` | `soul_linker@2824266 (ha.cast _5)` | `talent-hooks.ts:runCastHooks (#34 step.*)` | talent-hooks.spec.ts > 5 個 ha.tick... + @entities/talent 完整覆蓋防漏斷言 |
| 195 | `step.speed.deluge` | `soul_linker@2824266 (ha.cast _5)` | `talent-hooks.ts:runCastHooks (#34 step.*)` | talent-hooks.spec.ts > 5 個 ha.tick... + @entities/talent 完整覆蓋防漏斷言 |
| 196 | `step.speed.drum_battlefield` | `soul_linker@2824266 (ha.cast _5)` | `talent-hooks.ts:runCastHooks (#34 step.*)` | talent-hooks.spec.ts > 5 個 ha.tick... + @entities/talent 完整覆蓋防漏斷言 |
| 197 | `step.speed.enchant_poison` | `soul_linker@2824266 (ha.cast _5)` | `talent-hooks.ts:runCastHooks (#34 step.*)` | talent-hooks.spec.ts > 5 個 ha.tick... + @entities/talent 完整覆蓋防漏斷言 |
| 198 | `step.speed.fury` | `soul_linker@2824266 (ha.cast _5)` | `talent-hooks.ts:runCastHooks (#34 step.*)` | talent-hooks.spec.ts > 5 個 ha.tick... + @entities/talent 完整覆蓋防漏斷言 |
| 199 | `step.speed.impositio` | `soul_linker@2824266 (ha.cast _5)` | `talent-hooks.ts:runCastHooks (#34 step.*)` | talent-hooks.spec.ts > 5 個 ha.tick... + @entities/talent 完整覆蓋防漏斷言 |
| 200 | `step.speed.kaahi` | `soul_linker@2824266 (ha.cast _5)` | `talent-hooks.ts:runCastHooks (#34 step.*)` | talent-hooks.spec.ts > 5 個 ha.tick... + @entities/talent 完整覆蓋防漏斷言 |
| 201 | `step.speed.kaizel` | `soul_linker@2824266 (ha.cast _5)` | `talent-hooks.ts:runCastHooks (#34 step.*)` | talent-hooks.spec.ts > 5 個 ha.tick... + @entities/talent 完整覆蓋防漏斷言 |
| 202 | `step.speed.kaupe` | `soul_linker@2824266 (ha.cast _5)` | `talent-hooks.ts:runCastHooks (#34 step.*)` | talent-hooks.spec.ts > 5 個 ha.tick... + @entities/talent 完整覆蓋防漏斷言 |
| 203 | `step.speed.lokis_veil` | `soul_linker@2824266 (ha.cast _5)` | `talent-hooks.ts:runCastHooks (#34 step.*)` | talent-hooks.spec.ts > 5 個 ha.tick... + @entities/talent 完整覆蓋防漏斷言 |
| 204 | `step.speed.potion_pitcher` | `soul_linker@2824266 (ha.cast _5)` | `talent-hooks.ts:runCastHooks (#34 step.*)` | talent-hooks.spec.ts > 5 個 ha.tick... + @entities/talent 完整覆蓋防漏斷言 |
| 205 | `step.speed.safety_wall` | `soul_linker@2824266 (ha.cast _5)` | `talent-hooks.ts:runCastHooks (#34 step.*)` | talent-hooks.spec.ts > 5 個 ha.tick... + @entities/talent 完整覆蓋防漏斷言 |
| 206 | `step.speed.siegfried` | `soul_linker@2824266 (ha.cast _5)` | `talent-hooks.ts:runCastHooks (#34 step.*)` | talent-hooks.spec.ts > 5 個 ha.tick... + @entities/talent 完整覆蓋防漏斷言 |
| 207 | `step.speed.spear_quicken` | `soul_linker@2824266 (ha.cast _5)` | `talent-hooks.ts:runCastHooks (#34 step.*)` | talent-hooks.spec.ts > 5 個 ha.tick... + @entities/talent 完整覆蓋防漏斷言 |
| 208 | `step.speed.union` | `soul_linker@2824266 (ha.cast _5)` | `talent-hooks.ts:runCastHooks (#34 step.*)` | talent-hooks.spec.ts > 5 個 ha.tick... + @entities/talent 完整覆蓋防漏斷言 |
| 209 | `step.speed.weapon_perfection` | `soul_linker@2824266 (ha.cast _5)` | `talent-hooks.ts:runCastHooks (#34 step.*)` | talent-hooks.spec.ts > 5 個 ha.tick... + @entities/talent 完整覆蓋防漏斷言 |
| 210 | `stepLifesteal` | `soul_linker@2721909` | `skill-executor.ts:executeDedicatedSkill / executeActiveSkill` | skill-executor.spec.ts > 特化技能與全部技能內 ie() 天賦效果 + talent-hooks.spec.ts > 防漏斷言 |
| 211 | `stoneShatter` | `soul_linker@2717388` | `talent-hooks.ts (evaluateDamageMultHooks / runHitHooks / runHurtHooks / runTickHooks / runCastHooks / runKillHooks)` | talent-hooks.spec.ts > 全部 52 個 ha.* 天賦鉤子驗證 + @entities/talent 完整覆蓋防漏斷言 |
| 212 | `trapRearm` | `soul_linker@2874085` | `skill-executor.ts:executeDedicatedSkill / executeActiveSkill` | skill-executor.spec.ts > 特化技能與全部技能內 ie() 天賦效果 + talent-hooks.spec.ts > 防漏斷言 |
| 213 | `unionPower` | `soul_linker@2964175` | `skill-executor.ts:executeDedicatedSkill / executeActiveSkill` | skill-executor.spec.ts > 特化技能與全部技能內 ie() 天賦效果 + talent-hooks.spec.ts > 防漏斷言 |
| 214 | `veilDmg` | `soul_linker@2890733` | `skill-executor.ts:executeDedicatedSkill / executeActiveSkill` | skill-executor.spec.ts > 特化技能與全部技能內 ie() 天賦效果 + talent-hooks.spec.ts > 防漏斷言 |
| 215 | `vendDouble` | `soul_linker@2733434` | `skill-executor.ts:executeDedicatedSkill / executeActiveSkill` | skill-executor.spec.ts > 特化技能與全部技能內 ie() 天賦效果 + talent-hooks.spec.ts > 防漏斷言 |
| 216 | `volcanoBuff` | `soul_linker@2860233` | `skill-executor.ts:executeDedicatedSkill / executeActiveSkill` | skill-executor.spec.ts > 特化技能與全部技能內 ie() 天賦效果 + talent-hooks.spec.ts > 防漏斷言 |
| 217 | `wallHeal` | `soul_linker@2902773` | `talent-hooks.ts (evaluateDamageMultHooks / runHitHooks / runHurtHooks / runTickHooks / runCastHooks / runKillHooks)` | talent-hooks.spec.ts > 全部 52 個 ha.* 天賦鉤子驗證 + @entities/talent 完整覆蓋防漏斷言 |
| 218 | `wallHits` | `soul_linker@2900720` | `skill-executor.ts:executeDedicatedSkill / executeActiveSkill` | skill-executor.spec.ts > 特化技能與全部技能內 ie() 天賦效果 + talent-hooks.spec.ts > 防漏斷言 |
| 219 | `wallRage` | `soul_linker@2684036` | `talent-hooks.ts (evaluateDamageMultHooks / runHitHooks / runHurtHooks / runTickHooks / runCastHooks / runKillHooks)` | talent-hooks.spec.ts > 全部 52 個 ha.* 天賦鉤子驗證 + @entities/talent 完整覆蓋防漏斷言 |
| 220 | `wpBoss` | `soul_linker@2942847` | `talent-hooks.ts (evaluateDamageMultHooks / runHitHooks / runHurtHooks / runTickHooks / runCastHooks / runKillHooks)` | talent-hooks.spec.ts > 全部 52 個 ha.* 天賦鉤子驗證 + @entities/talent 完整覆蓋防漏斷言 |
| 221 | `wpHaste` | `soul_linker@2941090` | `talent-hooks.ts (evaluateDamageMultHooks / runHitHooks / runHurtHooks / runTickHooks / runCastHooks / runKillHooks)` | talent-hooks.spec.ts > 全部 52 個 ha.* 天賦鉤子驗證 + @entities/talent 完整覆蓋防漏斷言 |
| **總計** | **221 天賦效果鍵**（98 字面 `ie()`＋10 直查 `stats.ext`＋5 `peco/riposte`＋58 `fin.*`＋50 `step.*`） | 全部對齊 | **221 / 221 (100%)** | **221 / 221 (100%)** |
