import { expect, expectTypeOf, it } from 'vitest';
import { BattleHitFeedback } from './effects/battle-hit-feedback';
import { BattleInterpolation } from './scene/battle-interpolation';
import type { PresentationFrame } from '@game/presentation';

it('渲染只讀取世界座標、過場與本幀事件', () => {
  const frame: PresentationFrame = {
    scene: {
      player: { x: 16, y: 32, dead: false },
      monsters: [{ id: 7, defId: 'poring', x: 64, y: 32 }],
      wave: { elapsedMs: 32 },
      combo: { count: 2, tier: 1 },
    },
    story: { actors: [], portals: [{ x: 96, y: 32 }] },
    events: [{ type: 'combo_tier', count: 2, tier: 1 }, { type: 'shake', durationMs: 80, magnitude: 2 }],
    alpha: 0.25,
    renderDeltaMs: 36,
  };
  expectTypeOf(frame.scene.monsters).toEqualTypeOf<readonly {
    readonly id: number; readonly defId: string; readonly x: number; readonly y: number;
  }[]>();
  expect(frame.events.map(event => event.type)).toEqual(['combo_tier', 'shake']);
  expect(frame.story?.portals?.[0]?.x).toBe(96);
});

it('插值與受擊停幀只改變畫面，保留原本的事件、怪物座標與模擬時間', () => {
  const monster = Object.freeze({
    id: 7, defId: 'poring', x: 64, y: 32, facingX: 1, maxHp: 100, hitFlashMs: 120,
  });
  const scene = Object.freeze({
    player: Object.freeze({ x: 16, y: 32, dead: false }),
    monsters: Object.freeze([monster]), wave: Object.freeze({ elapsedMs: 32 }),
    combo: Object.freeze({ count: 2, tier: 1 }),
  });
  const frame: PresentationFrame = {
    scene, alpha: 0.25, renderDeltaMs: 36,
    events: Object.freeze([Object.freeze({
      type: 'damage' as const, amount: 15, x: 64, y: 32, crit: false, skillId: 'atk', isPlayerTarget: false,
    })]),
  };
  const previous = { ...scene, monsters: [{ ...monster, x: 48 }], wave: { elapsedMs: 16 } };
  const interpolation = new BattleInterpolation();
  const feedback = new BattleHitFeedback();
  const view = interpolation.sample(previous, scene, frame.alpha);
  expect(view.monsters[0].x).toBe(52);
  feedback.consume(view, frame.events, 100, false);
  expect(feedback.pose(7, 149, false)?.stopped).toBe(true);
  expect(feedback.pose(7, 150, false)?.stopped).toBe(false);
  expect(interpolation.sample(previous, scene, 0.75).monsters[0].x).toBe(60);
  expect(scene.monsters[0].x).toBe(64);
  expect(view.wave).toBe(scene.wave);
  expect(scene.wave.elapsedMs).toBe(32);
  expect(frame.events).toHaveLength(1);
});
