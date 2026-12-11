import { expect, it } from 'vitest';
import { blitzFlight, type FalconFlightEvent } from '../../model/player/falcon-timing';
import { falconFlightPose } from './battle-falcon-flights';

it('沿上游曲線起飛，三次到達俯衝點，並返回角色的目前位置', () => {
  const target = { x: 300, y: 100 };
  const home = { x: 120, y: 220 };
  const flight: FalconFlightEvent = {
    ...blitzFlight(0), type: 'falcon_flight', elapsedMs: 0, targetId: 3,
    from: { x: 100, y: 100 }, target,
  };
  expect(falconFlightPose(0, flight, target, home)).toMatchObject({ phase: 'out', x: 100, y: 100, lift: 82 });
  expect(falconFlightPose(75, flight, target, home)).toMatchObject({ phase: 'out', x: 200, y: 100 });
  for (const time of [150, 290, 430]) {
    expect(falconFlightPose(time, flight, target, home)).toMatchObject({ phase: 'dive', ...target, lift: 18 });
  }
  expect(falconFlightPose(760, flight, target, home)).toMatchObject({ phase: 'back', x: 210, y: 160 });
  expect(falconFlightPose(950, flight, target, home)).toBeNull();
});
