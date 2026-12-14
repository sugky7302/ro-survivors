import { skillLevelMultiplier } from '../../skill-level-curve.rules';
import { getEffectVal } from '../../skill-modifiers';
import { type CastHandler, standardCast } from '../shared/handler';

/** 忍者的投射物與忍術優先使用當局的技能原子，舊版回退至標準原型。 */
export const ninjaCastHandlers = {
  mirror_image: {
    cast: ({ host, spec, rank, eff, durMs }) => {
      if (host.playerHp <= 0 || !host.findNearestEnemy(400)) return false;
      const fraction = getEffectVal(spec, 'hp', eff.effectRank, 1) * skillLevelMultiplier(rank);
      const hp = Math.max(1, Math.round(host.playerMaxHp * fraction));
      return host.summonMirror?.(hp, durMs(4)) ?? false;
    },
  },
  shuriken: { cast: standardCast },
  kunai: { cast: standardCast },
  huuma: { cast: standardCast },
  flaming_petals: { cast: standardCast },
  lightning_strike: { cast: standardCast },
} satisfies Record<string, CastHandler>;
