import type { JobDef } from '../../jobs';
import type { BattleSkillModDelta } from './stats.types';
import {
  BASE_CRIT_CHANCE, BASE_LEVEL_UP_HEAL_PCT, BASE_PICKUP_RADIUS, createEmptySkillMod,
} from '../../combat/battle-constants';

/** 屬性結算期間的累計值。每次重算都建立新值，不與已發布的戰況共用。 */
interface MutableStats {
  str: number;
  agi: number;
  vit: number;
  int: number;
  dex: number;
  luk: number;
  atk: number;
  matk: number;
  atkRanged: number;
  def: number;
  armor: number;
  maxHp: number;
  maxHpPct: number;
  damageMult: number;
  damageReduction: number;
  critChance: number;
  critMult: number;
  doubleChance: number;
  pierceChance: number;
  flee: number;
  speedMult: number;
  speedBase: number;
  haste: number;
  castHaste: number;
  areaMult: number;
  areaBase: number;
  areaRun: number;
  reachMult: number;
  reachBase: number;
  projSpeedMult: number;
  extraProjectiles: number;
  pickupRadius: number;
  regen: number;
  regenStill: number;
  regenMoving: number;
  regen5: number;
  regenPct5: number;
  lifesteal: number;
  levelUpHeal: number;
  expMult: number;
  zenyMult: number;
  discovery: number;
  potionMult: number;
  potionDropMult: number;
  bossUndeadMult: number;
  bossEliteMult: number;
  lowHpDamage: number;
  lowHpBleed: number;
  poisonDmg: number;
  dotDmg: number;
  poisonStack: number;
  poisonTime: number;
  poisonSlow: number;
  poisonVuln: number;
  poisonSpread: number;
  stunChance: number;
  petrifyChance: number;
  revives: number;
  chestDiscount: number;
  freeChest: number;
  extraGemChance: number;
  // 內部延伸欄位
  intPoints: number;
  basicExpBonus: number;
  hybridDmg: number;
  berserk: number;
  stillDmg: number;
  critStun: number;
  burnCrit: number;
  bleedLifesteal: number;
  endureReflect: number;
  sonicBlow: number;
  firestorm: number;
}

/** 合併天賦、裝備及技能增量時使用的可寫欄位。 */
export type MutableSkillMod = { -readonly [K in keyof BattleSkillModDelta]: BattleSkillModDelta[K] };

/** 將指定 key/value 累加至 MutableStats（對齊 bundle 屬性鍵名） */
export function applyStatDelta(target: MutableStats, key: string, value: number): void {
  if (!Number.isFinite(value) || value === 0) return;
  switch (key) {
    case 'str':
      target.str += value;
      break;
    case 'agi':
      target.agi += value;
      break;
    case 'vit':
      target.vit += value;
      break;
    case 'int':
      target.int += value;
      break;
    case 'dex':
      target.dex += value;
      break;
    case 'luk':
      target.luk += value;
      break;
    case 'atk':
      target.atk += value;
      break;
    case 'matk':
      target.matk += value;
      break;
    case 'def':
      target.def += value;
      break;
    case 'armor':
      target.armor += value;
      break;
    case 'maxHp':
      target.maxHp += value;
      break;
    case 'maxHpPct':
      target.maxHpPct += value;
      break;
    case 'damageMult':
      target.damageMult += value;
      break;
    case 'damageReduction':
      target.damageReduction += value;
      break;
    case 'critChance':
      target.critChance += value;
      break;
    case 'critMult':
      target.critMult += value;
      break;
    case 'doubleChance':
      target.doubleChance += value;
      break;
    case 'pierceChance':
      target.pierceChance += value;
      break;
    case 'flee':
      target.flee += value;
      break;
    case 'speedMult':
      target.speedMult += value;
      break;
    case 'haste':
      target.haste += value;
      break;
    case 'castHaste':
      target.castHaste += value;
      break;
    case 'areaMult':
      target.areaMult += value;
      break;
    case 'reachMult':
      target.reachMult += value;
      break;
    case 'projSpeedMult':
      target.projSpeedMult += value;
      break;
    case 'extraProjectiles':
      target.extraProjectiles += value;
      break;
    case 'pickupRadius':
      target.pickupRadius += value;
      break;
    case 'regen':
      target.regen += value;
      break;
    case 'regenStill':
      target.regenStill += value;
      break;
    case 'regenMoving':
      target.regenMoving += value;
      break;
    case 'regen5':
      target.regen5 += value;
      break;
    case 'regenPct5':
      target.regenPct5 += value;
      break;
    case 'lifesteal':
      target.lifesteal += value;
      break;
    case 'levelUpHeal':
      target.levelUpHeal += value;
      break;
    case 'expMult':
      target.expMult += value;
      break;
    case 'zenyMult':
      target.zenyMult += value;
      break;
    case 'discovery':
      target.discovery += value;
      break;
    case 'potionMult':
      target.potionMult += value;
      break;
    case 'potionDropMult':
      target.potionDropMult += value;
      break;
    case 'bossUndeadMult':
      target.bossUndeadMult += value;
      break;
    case 'bossEliteMult':
      target.bossEliteMult += value;
      break;
    case 'lowHpDamage':
      target.lowHpDamage += value;
      break;
    case 'lowHpBleed':
      target.lowHpBleed += value;
      break;
    case 'poisonDmg':
      target.poisonDmg += value;
      break;
    case 'dotDmg':
      target.dotDmg += value;
      break;
    case 'poisonStack':
      target.poisonStack += value;
      break;
    case 'poisonTime':
      target.poisonTime += value;
      break;
    case 'poisonSlow':
      target.poisonSlow += value;
      break;
    case 'poisonVuln':
      target.poisonVuln += value;
      break;
    case 'poisonSpread':
      target.poisonSpread += value;
      break;
    case 'stunChance':
      target.stunChance += value;
      break;
    case 'petrifyChance':
      target.petrifyChance += value;
      break;
    case 'revives':
      target.revives += value;
      break;
    case 'chestDiscount':
      target.chestDiscount += value;
      break;
    case 'freeChest':
      target.freeChest += value;
      break;
    case 'extraGemChance':
      target.extraGemChance += value;
      break;
    case 'basicExpBonus':
      target.basicExpBonus += value;
      break;
    case 'hybridDmg':
      target.hybridDmg += value;
      break;
    case 'berserk':
      target.berserk += value;
      break;
    case 'stillDmg':
      target.stillDmg += value;
      break;
    case 'critStun':
      target.critStun += value;
      break;
    case 'burnCrit':
      target.burnCrit += value;
      break;
    case 'bleedLifesteal':
      target.bleedLifesteal += value;
      break;
    case 'endureReflect':
      target.endureReflect += value;
      break;
    case 'sonicBlow':
      target.sonicBlow += value;
      break;
    case 'firestorm':
      target.firestorm += value;
      break;
    default:
      break;
  }
}

/** 只在技能首次取得加成時建立獨立的累計項目。 */
export function getOrCreateSkillMod(
  map: Record<string, MutableSkillMod>,
  skillId: string,
): MutableSkillMod {
  let mod = map[skillId];
  if (!mod) {
    mod = { ...createEmptySkillMod() };
    map[skillId] = mod;
  }
  return mod;
}

/** 合併兩份技能增量（純函式） */
export function addSkillMod(
  a: BattleSkillModDelta,
  b: Partial<BattleSkillModDelta>,
): BattleSkillModDelta {
  return {
    dmg: a.dmg + (b.dmg ?? 0),
    cd: a.cd + (b.cd ?? 0),
    area: a.area + (b.area ?? 0),
    reach: a.reach + (b.reach ?? 0),
    count: a.count + (b.count ?? 0),
    targets: a.targets + (b.targets ?? 0),
    pierce: a.pierce + (b.pierce ?? 0),
    speed: a.speed + (b.speed ?? 0),
    duration: a.duration + (b.duration ?? 0),
    effect: a.effect + (b.effect ?? 0),
  };
}

/** 建立職業基礎數值物件（對齊 soul_linker `bJ(jobDef)`） */
export function createBaseStats(jobDef: JobDef | undefined, critMult: number): MutableStats {
  return {
    str: 1,
    agi: 1,
    vit: 1,
    int: 1,
    dex: 1,
    luk: 1,
    atk: 0,
    matk: 0,
    atkRanged: 0,
    def: 0,
    armor: jobDef?.armor ?? 0,
    maxHp: jobDef?.hp ?? 100,
    maxHpPct: 0,
    damageMult: 1,
    damageReduction: 0,
    critChance: BASE_CRIT_CHANCE,
    critMult,
    doubleChance: 0,
    pierceChance: 0,
    flee: 0,
    speedMult: 1,
    speedBase: 0,
    haste: 0,
    castHaste: 0,
    areaMult: 1,
    areaBase: 0,
    areaRun: 0,
    reachMult: 1,
    reachBase: 0,
    projSpeedMult: 1,
    extraProjectiles: 0,
    pickupRadius: BASE_PICKUP_RADIUS,
    regen: 0,
    regenStill: 0,
    regenMoving: 0,
    regen5: 0,
    regenPct5: 0,
    lifesteal: 0,
    levelUpHeal: BASE_LEVEL_UP_HEAL_PCT,
    expMult: 1,
    zenyMult: 1,
    discovery: 0,
    potionMult: 1,
    potionDropMult: 1,
    bossUndeadMult: 1,
    bossEliteMult: 1,
    lowHpDamage: 0,
    lowHpBleed: 0,
    poisonDmg: 0,
    dotDmg: 0,
    poisonStack: 0,
    poisonTime: 0,
    poisonSlow: 0,
    poisonVuln: 0,
    poisonSpread: 0,
    stunChance: 0,
    petrifyChance: 0,
    revives: 0,
    chestDiscount: 0,
    freeChest: 0,
    extraGemChance: 0,
    intPoints: 1,
    basicExpBonus: 0,
    hybridDmg: 0,
    berserk: 0,
    stillDmg: 0,
    critStun: 0,
    burnCrit: 0,
    bleedLifesteal: 0,
    endureReflect: 0,
    sonicBlow: 0,
    firestorm: 0,
  };
}
