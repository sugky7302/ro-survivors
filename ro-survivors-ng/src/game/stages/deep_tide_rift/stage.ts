import type { StageModule } from '../stage-module';
import { startDeepTideAtom } from '../../bosses/deep_tide_rift/deep-tide-atoms';

/** 深潮裂口限制出生地形，並依關卡註冊專屬招式。 */
export const deepTideRiftStage: StageModule = {
  id: 'deep_tide_rift',
  spawning: { connectedToStart: true },
  encounter: {
    startBossAtom: (atom, host) => {
      if (atom.type !== 'DeepTide') return false;
      startDeepTideAtom(atom, host);
      return true;
    },
  },
};
