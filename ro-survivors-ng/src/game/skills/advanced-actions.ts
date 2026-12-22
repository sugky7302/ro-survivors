import type { SkillHitFlags } from './skill-specs.schema';
import type { SkillExecutionHost, SkillPoint, SkillTargetRef } from './skill-execution-host';

/** 每招只宣告效果。目標驗證、命中群組與模擬時序由執行器統一處理。 */
export interface AdvancedCastContext {
  readonly host: SkillExecutionHost;
  readonly enemy: SkillTargetRef;
  readonly point: SkillPoint;
  readonly random: () => number;
  readonly buff: (effects: Record<string, number>) => void;
  readonly charge: (key: string, count: number) => void;
  readonly heal: (ratio: number) => void;
  readonly show: (at: SkillPoint, size: number) => void;
  readonly hit: (target: SkillTargetRef, ratio: number, status?: SkillHitFlags) => void;
  readonly repeat: (count: number, step: number, pulse: (index: number) => void) => void;
  readonly area: (at: SkillPoint, ratio: (target: SkillTargetRef) => number,
    flags?: SkillHitFlags | ((target: SkillTargetRef) => SkillHitFlags)) => void;
  readonly line: (at: SkillPoint, flags: SkillHitFlags) => void;
  readonly field: (at: SkillPoint, count: number, step: number, ratio: number, flags?: SkillHitFlags, delay?: number) => void;
  readonly imitate: () => boolean;
}

/** 沿用單機版的秒數、相對傷害與狀態。所有延遲在主迴圈轉成毫秒。 */
export const ADVANCED_ACTIONS: Readonly<Record<string, (cast: AdvancedCastContext) => void>> = {
  advanced_concentration: ({ buff }) => { buff({ haste: 20, crit: 0.05 }); },
  advanced_tension_relax: ({ host, buff }) => {
    buff({ regen: host.playerMaxHp * 0.005 });
    host.healPlayer(host.playerMaxHp * 0.15);
  },
  advanced_spiral: ({ enemy, hit, repeat, show, point }) => {
    show(point, 36);
    repeat(5, 0.12, index => hit(enemy, 1, index === 0 ? { stun: 0.7 } : {}));
  },
  advanced_aura_blade: ({ buff }) => { buff({ damage: 0.2 }); },
  advanced_parrying: ({ buff }) => { buff({ autoguard: 0.25 }); },
  advanced_berserk: ({ buff }) => { buff({ damage: 0.35, haste: 20 }); },
  advanced_martyr: ({ host, enemy, point, area }) => {
    const spent = Math.max(0, Math.min(host.playerHp - 1, host.playerMaxHp * 0.05));
    host.consumeSelfHp?.(spent);
    // 舊局每 1 HP 追加 1 點基礎傷害，新規則追加 2 點。78 是本招的基礎傷害。
    const strength = 1 + spent * (host.combatBalanceRules ? 2 : 1) / 78;
    area(point, target => target.id === enemy.id ? strength : strength * 0.7);
  },
  advanced_defender: ({ buff }) => { buff({ reduction: 0.2 }); },
  advanced_pressure: ({ point, area }) => { area(point, enemy => enemy.isBoss ? 1.25 : 1); },
  advanced_gospel: ({ host, buff }) => {
    buff({ reduction: 0.12 });
    host.healPlayer(host.playerMaxHp * 0.1);
  },
  advanced_shield_chain: ({ enemy, point, hit, repeat, show }) => {
    show(point, 45);
    repeat(5, 0.1, () => hit(enemy, 1));
  },
  advanced_reflect_shield: ({ buff }) => { buff({ advancedReject: 0.3 }); },
  advanced_magic_power: ({ buff }) => { buff({ damage: 0.25 }); },
  advanced_ganbantein: ({ point, area }) => { area(point, () => 1, { mark: 0.12, markTime: 4, weak: 0.1, weakTime: 4 }); },
  advanced_gravity: ({ point, field }) => {
    field(point, 4, 0.55, 1, { slow: 0.8 });
  },
  advanced_napalm_vulcan: ({ point, area, repeat }) => { repeat(5, 0.14, () => area(point, () => 1)); },
  advanced_magic_crasher: ({ enemy, point, area }) => { area(point, target => target.id === enemy.id ? 1 : 0.5); },
  advanced_soul_drain: ({ area, point }) => { area(point, () => 1, { healOnKill: 0.03 }); },
  advanced_fog: ({ point, field }) => {
    field(point, 4, 0.65, 1, { blind: 0.75, slow: 0.95 });
  },
  advanced_spider_web: ({ point, area }) => { area(point, () => 1, { stun: 1, slow: 2 }); },
  advanced_soul_burn: ({ point, area }) => { area(point, () => 1, { weak: 0.15, weakTime: 4 }); },
  advanced_mind_breaker: ({ point, area }) => { area(point, () => 1, enemy => ({ mark: enemy.isBoss ? 0.08 : 0.14, markTime: 4 })); },
  advanced_double_casting: ({ charge }) => { charge('windWalk', 2); },
  advanced_memorize: ({ buff }) => { buff({ castHaste: 0.3, haste: 10 }); },
  advanced_falcon_assault: ({ enemy, point, hit, repeat, show }) => {
    show(point, 45);
    repeat(5, 0.12, () => hit(enemy, 1));
  },
  advanced_wind_walk: ({ buff }) => { buff({ speed: 0.15, flee: 0.1 }); },
  advanced_ankle_snare: ({ point, area }) => { area(point, () => 1, { stun: 1, slow: 1.8 }); },
  advanced_freezing_trap: ({ point, field }) => { field(point, 2, 0.6, 1, { freeze: 1, slow: 1.2 }); },
  advanced_sharpshot: ({ point, line }) => {
    line(point, { critBonus: 0.15 });
  },
  advanced_true_sight: ({ buff }) => { buff({ crit: 0.1, trueSight: 0.15 }); },
  advanced_marionette: ({ host, enemy, point, field }) => {
    host.applyHitStatus?.(enemy.id, 'advanced_marionette', { stun: 1.1 }, point.x, point.y);
    field(point, 2, 0.65, 1);
  },
  advanced_frost_joke: ({ point, area }) => { area(point, () => 1, { freeze: 1 }); },
  advanced_moonlit: ({ point, field }) => { field(point, 3, 0.7, 1, { knock: 110 }); },
  advanced_hermode: ({ buff }) => { buff({ advancedWard: 0.2 }); },
  advanced_tarot: ({ point, area, random }) => {
    const roll = random();
    if (roll < 1 / 3) area(point, () => 1.35);
    else if (roll < 2 / 3) area(point, () => 0.9, { slow: 2 });
    else area(point, () => 0.9, { knock: 170 });
  },
  advanced_special_singer: ({ buff }) => { buff({ damage: 0.15, haste: 10 }); },
  advanced_assumptio: ({ buff }) => { buff({ advancedWard: 0.3 }); },
  advanced_basilica: ({ point, field }) => { field(point, 3, 0.7, 1, { slow: 1 }); },
  advanced_meditatio: ({ host, buff }) => {
    buff({ regen: host.playerMaxHp * 0.005 });
    host.healPlayer(host.playerMaxHp * 0.1);
  },
  advanced_lex_aeterna: ({ point, area }) => { area(point, () => 1, enemy => ({ mark: enemy.isBoss ? 0.1 : 0.18, markTime: 4 })); },
  advanced_mana_recharge: ({ buff }) => { buff({ haste: 20 }); },
  advanced_gloria: ({ buff }) => { buff({ crit: 0.1, trueSight: 0.1 }); },
  advanced_zen: ({ charge }) => { charge('targets', 3); },
  advanced_investigate: ({ enemy, point, hit, show }) => { show(point, 50); hit(enemy, enemy.isBoss ? 1.25 : 1); },
  advanced_glacier_fist: ({ enemy, point, area }) => {
    area(point, target => target.id === enemy.id ? 1 : 0.65, { stun: 1.4 });
  },
  advanced_chain_crush: ({ enemy, point, hit, repeat, show }) => {
    show(point, 45);
    repeat(6, 0.1, index => hit(enemy, index === 5 ? 1.8 : 1));
  },
  advanced_palm_strike: ({ point, area }) => { area(point, () => 1, { knock: 160 }); },
  advanced_steel_body: ({ buff }) => { buff({ reduction: 0.25, armor: 6 }); },
  advanced_soul_rend: ({ enemy, point, area }) => {
    area(point, target => target.id === enemy.id ? 1 : 0.4);
  },
  advanced_katar_mastery: ({ buff }) => { buff({ damage: 0.12, crit: 0.08 }); },
  advanced_deadly_poison: ({ buff }) => { buff({ damage: 0.3 }); },
  advanced_create_poison: ({ point, field }) => { field(point, 3, 0.65, 1, { poisonDps: 4, poison: 1 }); },
  advanced_meteor_assault: ({ point, area }) => { area(point, () => 1, { stun: 0.8 }); },
  advanced_poison_react: ({ buff }) => { buff({ advancedReject: 0.25 }); },
  advanced_close_confine: ({ point, area }) => { area(point, () => 1, { stun: 1.2, slow: 1.8 }); },
  advanced_reject_sword: ({ buff }) => { buff({ advancedReject: 0.35, reduction: 0.12 }); },
  advanced_full_strip: ({ point, area }) => {
    area(point, () => 1, target => ({ mark: target.isBoss ? 0.08 : 0.15, markTime: 4 }));
  },
  advanced_preserve: ({ enemy, point, show, hit, imitate }) => {
    show(point, 50);
    if (!imitate()) hit(enemy, 1);
  },
  advanced_chase_walk: ({ buff }) => { buff({ speed: 0.2, advancedChase: 1 }); },
  advanced_strip_armor: ({ point, area }) => { area(point, () => 1, enemy => ({ mark: enemy.isBoss ? 0.06 : 0.1, markTime: 4 })); },
  advanced_cart_termination: ({ enemy, point, area }) => { area(point, target => target.id === enemy.id ? 1.5 : 1, { knock: 80 }); },
  advanced_cart_boost: ({ buff }) => { buff({ speed: 0.2, haste: 10 }); },
  advanced_shatter: ({ point, area }) => {
    area(point, () => 1, { weak: 0.2, weakTime: 4 });
  },
  advanced_hammer_fall: ({ point, area }) => { area(point, () => 1, { stun: 1.3 }); },
  advanced_weapon_refine: ({ buff }) => { buff({ crit: 0.08, trueSight: 0.2 }); },
  advanced_overthrust_max: ({ buff }) => { buff({ damage: 0.3 }); },
  advanced_acid_bomb: ({ point, area, field }) => {
    area(point, target => target.isElite || target.isBoss ? 1.5 : 1);
    field(point, 3, 0.6, 0.32, {}, 0.6);
  },
  advanced_sphere_mine: ({ point, field }) => { field(point, 1, 0, 1, { knock: 100 }, 0.7); },
  advanced_cultivation: ({ point, field }) => { field(point, 4, 0.6, 1, { poisonDps: 3, poison: 1 }); },
  advanced_berserk_pitcher: ({ buff }) => { buff({ haste: 20, damage: 0.1 }); },
  advanced_slim_pitcher: ({ heal }) => { heal(0.12); },
  advanced_full_protection: ({ buff }) => { buff({ reduction: 0.18, armor: 3 }); },
  advanced_scream: ({ point, area }) => { area(point, () => 1, { stun: 1 }); },
};
