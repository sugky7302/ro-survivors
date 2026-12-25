import { expect, it } from 'vitest';
import {
  PAPERDOLL_CAST_CYCLE_MS, PAPERDOLL_WALK_CYCLE_MS, PaperdollAnimationClock, meleePaperdollFrame, paperdollAnimationFrame,
  paperdollDirection,
} from './paperdoll-animation';
import type { SpriteData } from '../resources/sprite.types';

const atlas: SpriteData = {
  frames: [],
  actions: {
    idle: { delay: 100, dirs: [[0], [0]] },
    ready: { delay: 100, dirs: [[0, 1, 2], [0]] },
    walk: { delay: 75, dirs: [[0, 1, 2, 3, 4, 5, 6, 7], [0, 1]] },
    cast: { delay: 100, dirs: [[0, 1, 2, 3], [0, 1]] },
  },
};

it('步行從第一格開始，按方向的影格數完成整個步行循環', () => {
  const clock = new PaperdollAnimationClock();
  clock.elapsed('ready', 900);
  const tickAt = (now: number) =>
    paperdollAnimationFrame(atlas, 'walk', 0, clock.elapsed('walk', now), PAPERDOLL_WALK_CYCLE_MS);
  expect([tickAt(1103), tickAt(1163), tickAt(1223), tickAt(1563)]).toEqual([0, 1, 2, 0]);
  expect(paperdollAnimationFrame(atlas, 'walk', 1, 231, PAPERDOLL_WALK_CYCLE_MS)).toBe(1);
});

it('持武器待機會循環，施放從第一格開始並停在最後一格', () => {
  const clock = new PaperdollAnimationClock();
  expect(paperdollAnimationFrame(atlas, 'ready', 0, 200)).toBe(2);
  const tickAt = (now: number, restart = false) =>
    paperdollAnimationFrame(atlas, 'cast', 0, clock.elapsed('cast', now, restart), PAPERDOLL_CAST_CYCLE_MS, false);
  expect([tickAt(501), tickAt(601), tickAt(900), tickAt(1201, true)]).toEqual([0, 1, 3, 0]);
});

it('鏡頭旋轉時用畫面方向索引，維持身體與頭部用同一方向', () => {
  expect(paperdollDirection(1, 0)).toBe(6);
  expect(paperdollDirection(1, 0, Math.PI / 2)).toBe(0);
  expect(paperdollDirection(0, -1, Math.PI / 2)).toBe(6);
});


it('還在預備時保留前一格，接觸當幀選取不同圖集的伸矛影格', () => {
  const spear = { ...atlas, actions: { attack3: { delay: 40, dirs: [[0, 1, 2, 3, 4, 5, 6, 7]] } } };
  const pose = { dirX: 1, dirY: 0, contact: false, windup: 0.99, recovery: 0 };
  expect(meleePaperdollFrame(spear, 'attack3', 0, 'knight_peco', pose)).toBe(3);
  expect(meleePaperdollFrame(spear, 'attack3', 0, 'knight_peco', { ...pose, contact: true })).toBe(4);
  expect(meleePaperdollFrame(spear, 'attack3', 0, 'knight', { ...pose, contact: true })).toBe(5);
});
