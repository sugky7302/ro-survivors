import type { StageModule } from '../stage-module';
import { startToyFactoryAtom } from './atoms';

/** 登錄玩具工廠的寒冰招式。共用首領排程器會在所有可用局型重用它們。 */
export const toyFactoryStage = {
  id: 'toy_factory',
  encounter: {
    startBossAtom: (atom, host) => atom.type === 'WorkshopEncounter' && startToyFactoryAtom(atom, host),
  },
} satisfies StageModule;
