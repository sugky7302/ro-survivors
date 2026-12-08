// 原作 main-B5fPZH1M.js 的 P9、q9、R9。
  /** 原作 stats 章節（Estadísticas）的六項素質卡（icon + 縮寫 + 說明）。 */
export const statCards = [
    { id: 'str', icon: '💪', name: 'STR', desc: 'wiki.guide.strength3AtkPerPointOnMeleeJobs1AtkOnRangedJo' },
    { id: 'agi', icon: '💨', name: 'AGI', desc: 'wiki.guide.agility067HastePerPoint40LowerCooldownOnAllSk' },
    { id: 'vit', icon: '❤️', name: 'VIT', desc: 'wiki.guide.vitality2MaxHp01HpSRegenerationAnd2PotionHeal' },
    { id: 'int', icon: '🔮', name: 'INT', desc: 'wiki.guide.intelligence3MatkPerPointDamageAndHealingOfMa' },
    { id: 'dex', icon: '🎯', name: 'DEX', desc: 'wiki.guide.dexterityShorterCastsInstantAt100DexForSingle' },
    { id: 'luk', icon: '🍀', name: 'LUK', desc: 'wiki.guide.luck03Crit01FleeAnd005DoubleCastPerPoint' },
  ] as const;

  /** 原作 damage 章節（Daño: ATK y MATK）的傷害鏈與來源。 */
export const damageChain = [
    { icon: '⚔️', label: 'wiki.guide.baseDamage', desc: 'wiki.guide.theSkillSOwnValueItNeverChangesDuringTheRun' },
    { icon: '📈', label: 'wiki.guide.label1Mejoras', desc: 'wiki.guide.damageUpgradesFromCardsAndTheSkillSTalentsAdd' },
    { icon: '💪', label: 'wiki.guide.powerX1267a4b1', desc: 'wiki.guide.meleeAtkRangedAtkOrMatkDependingOnTheSkill' },
    { icon: '🔥', label: 'wiki.guide.damageX6423c5f7', desc: 'wiki.guide.damageBonusesFromGearChestsAndTalentsRunLevel' },
    { icon: '🎲', label: 'wiki.guide.label90110', desc: 'wiki.guide.randomVarianceOfEveryHit' },
    { icon: '💥', label: 'wiki.guide.criticalXec4bce5a', desc: 'wiki.guide.siEsCritico16DeBaseMasElDanoCriticoQueSumes' },
    { icon: '🎯', label: 'wiki.guide.target', desc: 'wiki.guide.bossesElitesUndeadMarkedPoisonedPetrifiedTarg' },
    { icon: '✨', label: 'wiki.guide.element', desc: 'wiki.guide.label15SiElElementoDeLaSkillLeGanaAlDel' },
  ] as const;

export const damageSources = [
    { kind: 'melee', icon: '⚔️', label: 'wiki.guide.melee', formula: 'wiki.guide.gearAtk3Str', desc: 'wiki.guide.bashMammoniteEnvenomWeaponStrikes' },
    { kind: 'ranged', icon: '🏹', label: 'wiki.guide.ranged', formula: 'wiki.guide.gearAtkStr3Dex', desc: 'wiki.guide.doubleStrafeArrowsShurikenBullets' },
    { kind: 'magic', icon: '🔮', label: 'wiki.guide.magic', formula: 'wiki.guide.gearMatk3Int', desc: 'wiki.guide.boltsSoulStrikeHealHolyLight' },
  ] as const;

  /** 原作 survival 章節（Defensa y estados）的九種異常狀態。 */
export const survivalStates = [
    { icon: '💫', name: 'wiki.guide.stun', desc: 'wiki.guide.theMonsterStandsStillWithoutAttackingBossesCa' },
    { icon: '❄️', name: 'wiki.guide.freeze', desc: 'wiki.guide.frozenSolidInPlaceBossesCanTBeFrozenSomeSkill' },
    { icon: '🐢', name: 'wiki.guide.slow', desc: 'wiki.guide.movesSlowerWorksOnBossesToo' },
    { icon: '🌫️', name: 'wiki.guide.blind', desc: 'wiki.guide.getsDisorientedAndCanTChaseYouProperly' },
    { icon: '☠️', name: 'wiki.guide.poison', desc: 'wiki.guide.damageOverTimePoisonsFromDifferentSkillsDonTS' },
    { icon: '🔥', name: 'wiki.guide.burn', desc: 'wiki.guide.fireDamageOver10S' },
    { icon: '🩸', name: 'wiki.guide.bleed', desc: 'wiki.guide.spreadsPartOfTheHitSDamageOver3S' },
    { icon: '🗿', name: 'wiki.guide.petrify', desc: 'wiki.guide.turnsItToStoneWithTalentsPetrifiedTargetsTake' },
    { icon: '↔️', name: 'wiki.guide.knockback', desc: 'wiki.guide.pushesItAwayBossesCanTBePushed' },
  ] as const;

