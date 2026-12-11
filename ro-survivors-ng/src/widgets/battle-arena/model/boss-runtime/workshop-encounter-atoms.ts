import type { BossAtom } from '@entities/monster';

import type { BossAtomHost, BossAtomTask } from './boss-atom-queue';
import { toyFactoryStage } from '../../stages/toy_factory';
import { goblinDirection, offset } from './goblin-attacks';
import type { WorkshopJob } from './workshop-encounter-queue';

const fireSprites = ['str_firehit1', 'str_firehit2', 'str_firehit3'] as const;
const turn = Math.PI * 2;

/** 依招式歸屬建立可保存工作。玩具工廠模組處理可跨局型使用的寒冰招式。 */
export function startWorkshopAtom(atom: Extract<BossAtom, { type: 'WorkshopEncounter' }>, host: BossAtomHost): void {
  if (toyFactoryStage.encounter.startBossAtom(atom, host)) return;
  const { now, handle, source, target, rng } = host;
  const origin = { x: source.x, y: source.y };

  /** 登記場地工作，交由首領排程器保存及推進。 */
  const queue = (delay: number, job: WorkshopJob) => host.enqueue({ type: 'workshop', at: now + delay, handle, job });
  /** 用預警順序決定同一時刻的命中與效果。 */
  const warn = (delay: number, data: Omit<Extract<BossAtomTask, { type: 'warn' }>, 'type' | 'at' | 'handle'>) =>
    host.enqueue({ ...data, type: 'warn', at: now + delay, handle });

  switch (atom.script) {
    case 'tombRings':
      host.pose(now);
      for (let index = 0; index < 3; index++) {
        warn(index * 1200, { area: { kind: 'ring', ...origin, innerRadius: index * 140, radius: (index + 1) * 140 },
          windupMs: 1500, multiplier: 0, trueDamage: 0.3, fx: 'pyramidRings', pose: false });
      }
      break;
    case 'steamDrift': {
      const base = goblinDirection(target, origin);
      const sign = rng() < 0.5 ? -1 : 1;
      const points = Array.from({ length: 15 }, (_, index) => offset(target, base + sign * index * turn / 14, 230));
      host.move(points[0]!, 0, 1100, 'dash');
      for (let index = 0; index < 14; index++) {
        const showAt = index * 1100 / 14;
        const landAt = 1100 + (index + 1) * 110;
        const to = points[index + 1]!;
        queue(showAt, { kind: 'driftWarning', from: points[index]!, to, windupMs: landAt - showAt,
          fx: fireSprites[Math.floor(rng() * fireSprites.length)]!, first: index === 0 });
        queue(1100 + index * 110, { kind: 'driftDash', to });
      }
      break;
    }
    case 'steamBoard':
      host.pose(now);
      for (let wave = 0; wave < 4; wave++) queue(wave * 850, { kind: 'steamBoard', center: target, wave });
      break;
  }
}
