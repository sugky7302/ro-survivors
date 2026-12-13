import { type CastHandler, standardCast } from '../shared/handler';

/** 忍者的投射物與忍術優先使用當局的技能原子，舊版回退至標準原型。 */
export const ninjaCastHandlers = {
  shuriken: { cast: standardCast },
  kunai: { cast: standardCast },
  huuma: { cast: standardCast },
  flaming_petals: { cast: standardCast },
  lightning_strike: { cast: standardCast },
} satisfies Record<string, CastHandler>;
