import { SECOND_JOB_SKILLS } from '../second-job-skills.catalog';
import { acolyteCastHandlers } from './acolyte';
import { archerCastHandlers } from './archer';
import { gunslingerCastHandlers } from './gunslinger';
import { mageCastHandlers } from './mage';
import { merchantCastHandlers } from './merchant';
import { ninjaCastHandlers } from './ninja';
import type { CastHandler } from './shared/handler';
import { swordsmanCastHandlers } from './swordsman';
import { taekwonCastHandlers } from './taekwon';
import { thiefCastHandlers } from './thief';

/** 只登記已完成分組的職業。未登記的技能仍由原本的機制表處理。 */
const castHandlers: Readonly<Partial<Record<string, CastHandler>>> = {
  ...acolyteCastHandlers,
  ...taekwonCastHandlers,
  ...ninjaCastHandlers,
  ...gunslingerCastHandlers,
  ...archerCastHandlers,
  ...mageCastHandlers,
  ...merchantCastHandlers,
  ...thiefCastHandlers,
  ...swordsmanCastHandlers,
};

/** 依技能 ID 取出施放處理器，排除物件原型上的同名屬性。 */
export function lookupCast(id: string): CastHandler | undefined {
  return Object.hasOwn(castHandlers, id) ? castHandlers[id] : undefined;
}

/** S2 專用派發先於技能原子。只登記這個版本的技能，避免把所有轉職技都導向 S2。 */
const secondJobRoutes = {
  [SECOND_JOB_SKILLS.endowQuake.skill.id]: 'endowQuake',
  [SECOND_JOB_SKILLS.sightrasher.skill.id]: 'sightrasher',
  [SECOND_JOB_SKILLS.psiMantle.skill.id]: 'psiMantle',
} as const;

/** 只辨識 S2 入口。未登記的技能由呼叫端保留原有回退。 */
export function lookupSecondJobCast(id: string) {
  return Object.hasOwn(secondJobRoutes, id) ? secondJobRoutes[id] : undefined;
}
