import { festivalActivity, type FestivalActivity } from '../../modes/festival';
import { resolveFestivalActivity, stageRegistry } from '../../stages/gameplay-registry';
import type { BossAtomHandlers } from './handlers';

/** 塔樓優先使用塔內活動。缺少場地設定時仍可施放跨關卡的節慶招式。 */
const startFestival: FestivalActivity['startBossAtom'] = (atom, host) => {
  const activity = resolveFestivalActivity(host.endless ? 'endless' : host.fieldStageId) ?? festivalActivity;
  activity.startBossAtom(atom, host);
};

export const encounterAtoms = {
  SpringHops: startFestival,

  /** 深潮限定場地。缺少支援時拒絕登記，讓動作樹決定是否繼續。 */
  DeepTide(atom, host) {
    if (!host.fieldStageId) return false;
    const encounter = stageRegistry.resolve(host.fieldStageId)?.encounter;
    return encounter?.startBossAtom?.(atom, host) ?? false;
  },
} satisfies Partial<BossAtomHandlers>;
