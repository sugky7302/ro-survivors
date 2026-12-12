import { describe, expect, it } from 'vitest';
import { SunkenStoryController } from './story-controller';
import type { StoryController, StoryCommand, StoryMap } from '../../model/story/story-runtime';
import { storyPoint } from '../../model/story/story-data';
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
    story.tick(prison, 3000, 33);
    expect(finishDialogue(story, prison)).toMatchObject({ type: 'boss', id: 'ghostring' });
    story.defeated('drake');
    expect(story.dialogue).toBeUndefined();
    expect(story.tick(stairs, 4000, 33)).toBeUndefined();

    story.defeated('ghostring');
    finishDialogue(story, stairs);
    expect(story.navigationWarps).toContainEqual({ from: stairs, to: storyPoint([302, 172]) });
    expect(story.tick(stairs, 5000, 33)).toMatchObject({ type: 'warp', point: storyPoint([302, 172]) });
    story.tick(barrier, 6000, 33);
    finishDialogue(story, barrier);
    expect(story.tick(barrier, 7000, 33)).toBeUndefined();

    const firstLock = storyPoint(LOCK_CELLS[0]);
    story.tick(firstLock, 7100, 1000);
    story.tick(barrier, 7200, 1000);
    story.tick(firstLock, 7300, 1000);
    expect(story.objective(firstLock).n).toBe(0);
    story.tick(firstLock, 7400, 500);
    story.tick(firstLock, 7500, 1500);
    expect(story.objective(firstLock).n).toBe(1);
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
