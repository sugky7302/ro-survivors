// 技能與天賦價值模型。所有權重集中在 PARAMS，公式說明見 docs/skill-value/PLAN.md。

/** 模型假設。每一項都是可調的設計旋鈕，不是從程式碼讀出的事實。 */
export const PARAMS = {
  /** 每 100 單位半徑圓內平均額外敵人數。決定範圍涵蓋係數。 */
  density: 0.8,
  /** 命中次數×涵蓋的指數。模擬校準顯示實測傷害幾乎不隨命中數與範圍增加，取 0.5 折中（見 PLAN 校準章節）。 */
  hcExponent: 0.5,
  /** 進階技能的傷害係數，讓進階技能分數高於二轉。 */
  advancedCoef: 1.5,
  /** 機制天賦約值 2 點屬性（借自桌遊的天賦定價思路，只借數值結構）。 */
  mechanicStats: 2,
  /** 1 點屬性約等於單一技能的傷害百分比。 */
  statPct: 4,
  /** 精通係數：每 step 個 Job 等級加 perStep，最多 cap，統一放大已解鎖的技能與天賦卡。 */
  mastery: { step: 4, perStep: 0.03, cap: 0.3 },
  /** 涵蓋係數上限，避免大範圍技能無限放大。 */
  coverageCap: 8,
  /** 只有射程沒有半徑的範圍技，有效半徑 = 射程 × 此值。 */
  rangeToRadius: 0.4,
  /** 持續區域的敵人實際停留比例。 */
  zoneUptime: 0.6,
  /** 環繞物與敵人實際接觸的比例。 */
  orbitUptime: 0.35,
  /** 穿透投射物每多穿一隻的涵蓋增量，最多算兩隻。 */
  pierceStep: 0.6,
  /** 一般詠唱減免（DEX/INT 換算）。以 Lv.40 一般配置估計。 */
  castReduction: 0.3,
  /** 固定動作時間（毫秒），對應 expeditionTiming 的 actionMs。 */
  actionMs: 300,
  /** 兩段式線性傷害強化卡的稀有度階梯，同局內卡片 +20/25/30/40/60%。 */
  cardLadder: [20, 25, 30, 40, 60],
  /** 一個「參考技能」之外，整套配置的欄位數。全域加成以此放大成配置價值。 */
  buildSlots: 4,
  /** 標籤或元素天賦預期會同時作用的技能數。 */
  tagScope: 1.5,
  /** 暴擊傷害倍率參考值，用於把暴擊率換成傷害。 */
  critMult: 1.5,
  /** 冷卻占整個施放週期的比例，用於把全域加速換成傷害。 */
  cooldownShare: 0.85,
  /** 減傷／生存相對傷害的價值倍率。模擬顯示減傷比傷害有效，初值取 1.5。 */
  survivalRate: 1.5,
  /** 魔物首領與菁英占總輸出的比例，用於對首領加成。 */
  bossShare: 0.35,
  /** 額外目標或額外發數實際命中不同敵人的比例。 */
  extraEff: 0.8,
  /** 控場時間換成傷害當量的比例（最多）。 */
  controlRate: 0.5,
};

/** 0.3 秒動作加上詠唱與冷卻時間的特例，對應 skill-modifiers 的 phaseOverrides。 */
const PHASE_OVERRIDES = {
  firebolt: [800, 300, 1700],
  coldbolt: [1000, 300, 2200],
  lightning: [1200, 300, 3000],
  double_strafe: [600, 1000, 0],
  meteor_storm: [1200, 300, 6000],
  sonic_blow: [1200, 300, 6000],
};

/** 詠唱秒數特例，對應 skillBaseCastTime。 */
const CAST_OVERRIDES = { fire_wall: 2, thunderstorm: 1, soul_strike: 1, aqua_benedicta: 1, decrease_agi: 1.5 };

/** 進階（三階）技能的實際命中次數與主目標倍率，來源 advanced-actions.ts。 */
const ADVANCED_HITS = {
  advanced_spiral: { hits: 5 }, advanced_shield_chain: { hits: 5 }, advanced_falcon_assault: { hits: 5 },
  advanced_chain_crush: { hits: 7.8 }, advanced_napalm_vulcan: { hits: 5 },
  advanced_martyr: { main: 1.8, other: 1.26 }, advanced_pressure: { main: 1.05 },
  advanced_magic_crasher: { main: 1, other: 0.5 }, advanced_soul_rend: { main: 1, other: 0.4 },
  advanced_glacier_fist: { main: 1, other: 0.65 }, advanced_cart_termination: { main: 1.5, other: 1 },
  advanced_investigate: { main: 1.05 }, advanced_tarot: { main: 1.05, other: 1.05 },
  advanced_gravity: { field: 4 }, advanced_fog: { field: 4 }, advanced_freezing_trap: { field: 2 },
  advanced_marionette: { field: 2 }, advanced_moonlit: { field: 3 }, advanced_basilica: { field: 3 },
  advanced_create_poison: { field: 3 }, advanced_cultivation: { field: 4 },
  advanced_sphere_mine: { field: 1 }, advanced_acid_bomb: { field: 3, fieldRatio: 0.32, extra: 1 },
  advanced_sharpshot: { line: true },
};

/** 取得中位數。 */
export function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** 技能來源分類：基礎普攻、一轉、二轉、進階、二轉擴充。 */
export function sourceOf(id, advanced) {
  if (id.startsWith('atk_')) return 'basic';
  if (advanced.has(id)) return 'advanced';
  return 'base';
}

/** 半徑換成同時命中的敵人數（含自己）。 */
export function coverage(radius, p = PARAMS) {
  if (!radius || radius <= 0) return 1;
  return Math.min(p.coverageCap, 1 + p.density * (radius / 100) ** 2);
}

/** 穿透的涵蓋係數。99 代表貫穿整條線。 */
function pierceCoverage(pierce, p = PARAMS) {
  return 1 + p.pierceStep * Math.min(pierce ?? 0, 2);
}

/** 週期（秒）= 詠唱 + 固定動作 + 冷卻。 */
export function cycleSeconds(spec, cdScale = 1, p = PARAMS) {
  const [cast, action, cd] = PHASE_OVERRIDES[spec.id]
    ?? [1000 * (CAST_OVERRIDES[spec.id] ?? spec.castTime), p.actionMs, 1000 * spec.cdBase];
  return (cast * (1 - (cast > 0 ? p.castReduction : 0)) + action + cd * cdScale) / 1000;
}

/**
 * 計算單一技能的原始分：每次施放的總威力 ÷ 週期。
 * 回傳 kind：damage（可打傷害）、utility（無傷害的輔助／控場／治療）。
 * mods 供天賦估值使用：dmg、cd、area、count、targets、duration。
 */
export function skillScore(spec, env, mods = {}, p = PARAMS) {
  const lv = (key) => env.skillLevelValue(spec.id, key, 1);
  const advanced = env.ADVANCED_SKILLS.get(spec.id);
  const note = [];
  const noDamageType = spec.type === 'buff' || spec.tags.includes('healing');
  const isZero = env.ZERO_DAMAGE_SKILL_IDS.has(spec.id);
  let dmgBase = lv('dmg') ?? spec.dmgBase;
  if (noDamageType || isZero || (spec.type === 'control' && dmgBase <= 0)) {
    return { kind: 'utility', type: spec.type, cycle: cycleSeconds(spec, 1 - (mods.cd ?? 0), p) };
  }
  if (!(dmgBase > 0)) { dmgBase = 14; note.push('資料無傷害，沿用預設 14'); }
  const scale = env.standaloneSkillDamageScale(spec.id, spec.dmgScale);
  // 二轉與進階技能在 0 張升級卡時已有基礎增傷。
  const potency = dmgBase * scale * (1 + (mods.dmg ?? 0)) * (1 + env.skillCardDamageBonus(spec.id, 0));
  const area = 1 + (mods.area ?? 0);
  const count = (key, fallback) => (lv(key) ?? spec[key] ?? fallback);
  const splash = lv('splash') ?? spec.splash;
  const splashCov = splash ? 1 + (spec.splashPct ?? 0.6) * (coverage(splash * area, p) - 1) : 1;
  const bonusCount = (mods.count ?? 0) * (['single', 'multi', 'projectile', 'zone'].includes(spec.type) ? p.extraEff : 1);
  const extraTargets = (mods.targets ?? 0) * p.extraEff;
  let hits = 1;
  let cov = 1;
  const adv = ADVANCED_HITS[spec.id];
  if (advanced) {
    const radius = (spec.radius ?? 0) * area;
    cov = adv?.line ? 1 + p.density * 1.5 : coverage(radius, p);
    const main = adv?.main ?? 1;
    const other = adv?.other ?? 1;
    const fieldHits = adv?.field ? adv.field * (adv.fieldRatio ?? 1) * p.zoneUptime * (1 + (mods.duration ?? 0)) : 0;
    const base = adv?.field ? fieldHits + (adv.extra ?? 0) : adv?.hits ?? 1;
    hits = (base * (main + (cov - 1) * other)) / cov;
    if (spec.type === 'single') hits *= 1 + extraTargets + bonusCount;
  } else if (spec.type === 'single') {
    const targets = count('count', 1) + bonusCount + extraTargets;
    hits = Math.max(1, targets) * (spec.burst ?? 1);
    cov = splashCov;
  } else if (spec.type === 'multi') {
    const targets = count('count', 1) + bonusCount * spec.countStep + extraTargets;
    hits = Math.max(1, targets) * (lv('burst') ?? spec.burst ?? 1);
    cov = splashCov;
  } else if (spec.type === 'projectile') {
    hits = Math.max(1, count('count', 1) + bonusCount) * (1 + 0);
    cov = pierceCoverage(lv('pierce') ?? spec.pierce, p);
  } else if (spec.type === 'orbit') {
    const orbs = Math.max(1, count('count', 2) + bonusCount);
    const duration = (lv('duration') ?? spec.duration ?? 8) * (1 + (mods.duration ?? 0));
    hits = orbs * (duration / Math.max(0.2, spec.tick ?? 0.45)) * p.orbitUptime;
  } else if (spec.type === 'zone') {
    const cells = lv('cells') ?? Math.min(4, count('count', 1));
    const duration = (lv('duration') ?? spec.duration ?? 4) * (1 + (mods.duration ?? 0));
    hits = (cells + bonusCount) * Math.max(1, duration / Math.max(0.2, spec.tick ?? 0.5)) * p.zoneUptime;
    cov = coverage((lv('radius') ?? spec.radius) * area, p);
  } else {
    // aoe 與有傷害的 control
    const ticks = (lv('volleys') ?? lv('ticks') ?? spec.ticks ?? 1) + bonusCount;
    hits = ticks > 1 && spec.repeatHit ? 1 + (ticks - 1) * spec.repeatHit : ticks;
    const radius = lv('radius') ?? lv('area') ?? spec.radius;
    if (radius) cov = coverage(radius * area, p);
    else if (splash) cov = splashCov;
    else cov = coverage((lv('range') ?? spec.range ?? 0) * p.rangeToRadius * area, p);
    cov += extraTargets * 0.5;
  }
  const cycle = cycleSeconds(spec, 1 - (mods.cd ?? 0), p);
  const advCoef = advanced ? p.advancedCoef : 1;
  const detail = { potency, hits, cov, cycle };
  return {
    kind: 'damage', type: spec.type, ...detail, raw: (potency * advCoef * Math.pow(hits * cov, p.hcExponent)) / cycle,
    note: note.join('；') || undefined,
  };
}

/** 無法逐項自動估值的機制，依稀有度給的樣板價值（%，以單一技能為準）。 */
function templateValue(rarity, p = PARAMS) {
  return p.mechanicStats * p.statPct * (p.cardLadder[Math.min(4, rarity)] / p.cardLadder[0]);
}

/** 精通係數：Job 等級越高，已解鎖技能與天賦卡的整體倍率越大。 */
export function masteryMultiplier(jobLevel, p = PARAMS) {
  const m = p.mastery;
  return 1 + Math.min(m.cap, m.perStep * (1 + Math.floor((jobLevel - 1) / m.step)));
}

/**
 * 估算一張天賦卡（效果等級 1）的價值。回傳 gain（相對提升，%）與估值方法：
 * auto＝逐項換算；template＝含無法換算的機制，補樣板價值；none＝沒有戰鬥效果。
 */
export function talentValue(node, detail, env, p = PARAMS) {
  const parts = [];
  const per = node.mod?.per ?? {};
  const stat = node.statByRank?.[0] ?? node.statPerRank ?? {};
  const target = node.mod?.skill;
  const spec = target && env.ACTIVE_SKILL_SPECS[target];
  const addRel = (label, gain) => parts.push({ label, gain: gain * 100 });
  let unknown = 0;

  // 技能修飾：重算目標技能分數取相對提升。
  if (Object.keys(per).length) {
    const mods = { dmg: per.dmg, cd: per.cd, area: per.area, count: per.count, targets: per.targets, duration: per.duration };
    const skills = spec ? [spec] : target?.startsWith('elem:')
      ? Object.values(env.ACTIVE_SKILL_SPECS).filter(s => s.element === target.slice(5) && env.scoreOf[s.id]?.raw)
      : target === 'basic' ? [] : [];
    const gains = [];
    for (const s of skills) {
      const before = skillScore(s, env, {}, p);
      const after = skillScore(s, env, mods, p);
      if (before.kind === 'damage') gains.push(after.raw / before.raw - 1);
      else if (per.duration && s.type === 'buff') gains.push(per.duration * 0.5);
    }
    if (target === 'basic') {
      gains.push((per.dmg ?? 0) + (per.cd ?? 0));
    }
    if (gains.length) {
      const mean = gains.reduce((a, b) => a + b, 0) / gains.length;
      addRel('技能修飾', mean * (spec || target === 'basic' ? 1 : p.tagScope));
    } else if (Object.keys(per).some(k => ['dmg', 'cd', 'area', 'count', 'targets', 'duration'].includes(k))) {
      unknown++;
    }
    for (const k of Object.keys(per)) {
      if (['speed', 'reach', 'cone', 'pierce', 'splash', 'splashR', 'bolts'].includes(k)) {
        const small = { speed: 0.02, reach: 0.03, cone: 0.1, pierce: 0.2, splash: 0.15, splashR: 0.05, bolts: 0.12 };
        addRel('其他修飾 ' + k, small[k] * (k === 'pierce' || k === 'splash' ? Math.min(1, per[k] * 5) : 1));
      }
    }
  }

  // 屬性增量：換成「配置整體的傷害當量」。
  const rate = {
    damageMult: (v) => v, powerMelee: (v) => v, critChance: (v) => v * (p.critMult - 1), haste: (v) => v * p.cooldownShare,
    damageReduction: (v) => (v / (1 - v)) * p.survivalRate, maxHp: (v) => (v > 1 ? v / 100 : v) * 0.5,
    regen: (v) => v * 0.01 * p.survivalRate, regenMoving: (v) => v * 0.005 * p.survivalRate,
    regenStill: (v) => v * 0.005 * p.survivalRate, speedMult: (v) => v * 0.15, flee: (v) => v * 0.8 * p.survivalRate,
    bossEliteMult: (v) => v * p.bossShare, bossUndeadMult: (v) => v * p.bossShare * 0.5,
    lowHpDamage: (v) => v * 0.3, projSpeedMult: (v) => v * 0.05, reachMult: (v) => v * 0.1,
    areaMult: (v) => v * 0.6, stunChance: (v) => v * p.controlRate, expMult: () => 0, zenyMult: () => 0, potionMult: () => 0,
    chestDiscount: () => 0, freeChest: () => 0, pickupRadius: () => 0, revives: () => 0.2, int: (v) => v * 0.01,
  };
  let economy = false;
  for (const [k, v] of Object.entries(stat)) {
    if (typeof v !== 'number') continue;
    if (k in rate) {
      const gain = rate[k](v);
      if (gain > 0) addRel('屬性 ' + k, gain);
      else if (['expMult', 'zenyMult', 'potionMult', 'chestDiscount', 'freeChest', 'pickupRadius'].includes(k)) economy = true;
    } else unknown++;
  }

  // 命中附帶效果：控場／易傷等，換成傷害當量。
  const hit = detail?.modHitByRank?.[0] ?? {};
  const cycle = spec ? cycleSeconds(spec, 1, p) : 8;
  const uptime = (t) => Math.min(1, (t ?? 4) / cycle);
  if (hit.mark) addRel('易傷', hit.mark * uptime(hit.markTime) * 0.8);
  if (hit.weaken) addRel('削弱', hit.weaken * uptime(hit.weakenTime) * 0.5 * p.survivalRate);
  if (hit.stun) addRel('暈眩', Math.min(1, (hit.stunChance ?? 1) * hit.stun / cycle) * p.controlRate * 0.5);
  if (hit.freeze || hit.freezeChance) addRel('冰凍', Math.min(1, (hit.freezeChance ?? 1) * (hit.freeze ?? 1) / cycle) * p.controlRate * 0.5);
  if (hit.slow) addRel('緩速', Math.min(1, hit.slow / cycle) * p.controlRate * 0.3);
  if (hit.blind) addRel('致盲', Math.min(1, hit.blind / cycle) * p.controlRate * 0.3);
  if (hit.bleed) addRel('流血', hit.bleed * 0.5);
  if (hit.poison) addRel('中毒', Math.min(0.3, hit.poison * 0.04));
  if (hit.knock) addRel('擊退', 0.03);
  if (hit.burn) addRel('燃燒', hit.burn * 0.5);
  const knownHit = new Set(['mark', 'markTime', 'weaken', 'weakenTime', 'stun', 'stunChance', 'freeze', 'freezeChance', 'slow', 'blind', 'bleed', 'poison', 'knock', 'burn']);
  for (const k of Object.keys(hit)) if (!knownHit.has(k)) unknown++;

  // 機制（ext）、旗標與起始技能：無法換算，補樣板價值。
  const mechanic = !!(detail?.extByRank?.length || node.mod?.flags?.length || node.start || unknown);
  const hasValue = parts.length > 0;
  const gain = parts.reduce((s, x) => s + x.gain, 0);
  const template = mechanic ? templateValue(env.rarity ?? 0, p) : 0;
  const pureLearn = !!node.learn && !hasValue && !mechanic;
  return {
    gain: gain + template,
    autoGain: gain,
    template,
    method: pureLearn ? 'learn' : mechanic ? (hasValue ? 'auto+template' : 'template') : hasValue ? 'auto' : economy ? 'economy' : 'none',
    scope: spec ? 'skill' : target?.startsWith('elem:') ? 'element' : target === 'basic' ? 'basic' : 'global',
    parts: parts.map(x => `${x.label} ${x.gain.toFixed(1)}%`).join('、'),
  };
}
