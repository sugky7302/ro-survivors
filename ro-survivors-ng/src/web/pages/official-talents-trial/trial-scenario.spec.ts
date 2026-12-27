import { describe, expect, it } from 'vitest';
import { encodeRunSnapshot, inspectRunSnapshot } from '@game';
import { OFFICIAL_TRIAL_JOBS, createOfficialTrialScenario, type OfficialTrialJob } from './trial-scenario';

describe('正式天賦試玩快照', () => {
  for (const job of Object.keys(OFFICIAL_TRIAL_JOBS) as OfficialTrialJob[]) {
    const ids = OFFICIAL_TRIAL_JOBS[job].cards.map(card => card.id);
    for (const selection of [...ids, 'all']) {
      it(`${job} 的 ${selection} 可續玩並選取指定正式卡`, () => {
        const { snapshot } = createOfficialTrialScenario(job, selection);
        expect(inspectRunSnapshot(encodeRunSnapshot(snapshot)).state).toBe('ok');
        expect(snapshot.expeditionPlan?.officialTalents).toBe(true);
        const angular = snapshot.hand?.['angular'] as { choices: { targetId: string; kind: string }[] } | undefined;
        expect(angular?.choices).toHaveLength(3);
        expect(angular?.choices).toContainEqual(expect.objectContaining({
          targetId: selection === 'all' ? ids[2] : selection, kind: 'talent',
        }));
        expect(Object.keys(snapshot.expeditionPlan?.pickedTalents ?? {})).toEqual(selection === 'all' ? ids.slice(0, 2) : []);
      });
    }
  }
});
