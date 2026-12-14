import { describe, expect, it } from 'vitest';
import { SunkenStoryController } from './story-controller';
import type { StoryController, StoryCommand, StoryMap } from '../../story/story-runtime';
import { storyPoint } from '../../story/story-data';
import { LOCK_CELLS, SUNKEN_CELLS } from './story-data';

const map: StoryMap = {
  width: 270, height: 100, start: [69, 173],
  warps: Array.from({ length: 32 }, (_, index) => index === 14
    ? { from: [68.5, 22], to: [302, 172] }
    : index === 30 ? { from: [301.5, 96], to: [302, 79] }
    : { from: [0, 0], to: [1, 1] }),
};

/** 逐句確認目前段落的台詞，回傳最後一個指令。 */
function finishDialogue(story: StoryController, point = story.spawn): StoryCommand | undefined {
  let command: StoryCommand | undefined;
  for (let step = 0; step < 12 && story.dialogue; step++) command = story.advance(point);
  expect(story.dialogue).toBeUndefined();
  return command;
}

describe('StoryController', () => {
  it('沿艙內通道朝門口帶路，領先時停下並回頭等候，不會瞬移到玩家旁邊', () => {
    const grid = { width: 180, height: 190, cellSize: 32, mask: new Uint8Array(180 * 190).fill(1) };
    grid.mask.fill(0, 110 * grid.width, 111 * grid.width);
    const from = [69, 124] as const;
    const story = new SunkenStoryController({ ...map, warps: [{ from, to: [69, 93] }] }, () => true, grid);
    finishDialogue(story);
    const player = storyPoint(SUNKEN_CELLS.entrance);
    const start = story.frame.actors[0]!;
    story.tick(player, 33, 33);
    const moving = story.frame.actors[0]!;
    expect(moving.action).toBe('walk');
    expect(moving.y).toBeLessThan(start.y);
    expect(start.y - moving.y).toBeLessThan(7);
    expect(story.frame.guidance?.at(-1)).toEqual(storyPoint(from));
    expect(story.objective(player).target).toEqual(storyPoint(from));
    for (let i = 2; i <= 50; i++) story.tick(player, i * 33, 33);
    expect(story.frame.actors[0]).toMatchObject({ action: 'idle', facingY: expect.any(Number) });
    expect(story.frame.actors[0]!.facingY).toBeGreaterThan(0);
    expect(story.tick(storyPoint(from), 2000, 33)).toEqual({ type: 'warp', point: storyPoint([69, 93]) });
    story.tick(storyPoint([69, 93]), 2033, 33);
    expect(story.frame.guidance?.at(-1)).toEqual(storyPoint(SUNKEN_CELLS.stairs));
  });

  it('完成船上劇情的狙擊、三個獨立機關、雙頭目及離場對話', () => {
    const story = new SunkenStoryController(map, () => true);
    const stairs = storyPoint([68.5, 22]);
    const prison = storyPoint(SUNKEN_CELLS.prison);
    const barrier = storyPoint([301.5, 96]);
    const drake = storyPoint(SUNKEN_CELLS.drake);

    expect(story.frame.actors[0]?.id).toBe('lain');
    expect(story.navigationWarps.some(({ from }) => from.x === stairs.x && from.y === stairs.y)).toBe(false);
    expect(finishDialogue(story)).toMatchObject({ type: 'warp', point: storyPoint(SUNKEN_CELLS.entrance) });
    expect(story.tick(stairs, 2000, 33)).toBeUndefined();
    expect(finishDialogue(story, stairs)).toBeUndefined();
    story.tick(stairs, 2500, 33);
    expect(story.frame.actors[0]).toMatchObject({ ...prison, action: 'idle' });
    expect(story.frame.portals).not.toContainEqual(stairs);
    story.tick(prison, 3000, 33);
    expect(finishDialogue(story, prison)).toMatchObject({ type: 'boss', id: 'ghostring' });
    story.defeated('drake');
    expect(story.dialogue).toBeUndefined();
    expect(story.tick(stairs, 4000, 33)).toBeUndefined();

    story.defeated('ghostring');
    finishDialogue(story, stairs);
    expect(story.frame.portals).toContainEqual(stairs);
    expect(story.targets()).toEqual([stairs]);
    expect(story.navigationWarps).toContainEqual({ from: stairs, to: storyPoint([302, 172]) });
    expect(story.tick(stairs, 5000, 33)).toMatchObject({ type: 'warp', point: storyPoint([302, 172]) });
    story.tick(barrier, 6000, 33);
    finishDialogue(story, barrier);
    expect(story.tick(barrier, 7000, 33)).toBeUndefined();

    const firstLock = storyPoint(LOCK_CELLS[0]);
    story.tick(firstLock, 7100, 1000);
    expect(story.frame.mechanism).toEqual({ ...firstLock, progress: 2 / 3 });
    story.tick(barrier, 7200, 1000);
    expect(story.frame.mechanism).toBeUndefined();
    expect(story.frame.unlockedMechanism).toBeUndefined();
    story.tick(firstLock, 7300, 1000);
    expect(story.objective(firstLock).n).toBe(0);
    expect(story.frame.mechanism?.progress).toBeCloseTo(2 / 3);
    story.tick(firstLock, 7400, 500);
    expect(story.frame.mechanism).toBeUndefined();
    expect(story.frame.unlockedMechanism).toEqual(firstLock);
    story.tick(firstLock, 7500, 1500);
    expect(story.objective(firstLock).n).toBe(1);
    expect(story.markerRevision).toBe(1);
    expect(story.targets()).not.toContainEqual(firstLock);
    for (const cell of LOCK_CELLS.slice(1)) story.tick(storyPoint(cell), 9000, 1500);

    expect(story.objective(barrier).n).toBe(3);
    finishDialogue(story, barrier);
    expect(story.tick(barrier, 10000, 33)).toMatchObject({ type: 'warp', point: storyPoint([302, 79]) });
    story.tick(drake, 12000, 33);
    expect(finishDialogue(story, drake)).toMatchObject({ type: 'boss', id: 'drake' });
    story.defeated('drake');
    expect(story.finished).toBe(false);
    expect(finishDialogue(story, drake)).toEqual({ type: 'complete' });
    expect(story.finished).toBe(true);
  });
});
