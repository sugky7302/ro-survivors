/** 試玩局的最長時間。場景與波次維持正式關卡。 */
export const ASSASSIN_TRIAL_MS = 240_000;

/** 刺客試玩的卡片識別碼，與局內快照共用。 */
export type AssassinTrialId = keyof typeof ASSASSIN_TRIALS;

const trialGrimtooth = { id: 'grimtooth', level: 3 } as const;

/** 試玩局以指定招式開場，升級後仍使用正式技能池。 */
export const ASSASSIN_TRIALS = {
  cross_sonic: { key: 'crossSonic', starting: ['sonic_blow', trialGrimtooth], skills: ['sonic_blow'], labels: ['skill.sonicBlow.name'] },
  venom_fangs: { key: 'venomFangs', starting: ['venom_knife', trialGrimtooth], skills: ['venom_knife', 'grimtooth'], labels: ['skill.venomKnife.name', 'skill.grimtooth.name'] },
  red_shadow: { key: 'redShadow', starting: [trialGrimtooth], skills: ['atk_katar'], labels: ['skill.atkKatar.battleName'] },
} as const;

/** 驗證路由提供的試玩識別碼。 */
export function isAssassinTrialId(value: unknown): value is AssassinTrialId {
  return typeof value === 'string' && Object.hasOwn(ASSASSIN_TRIALS, value);
}
