import { describe, expect, it } from 'vitest';
import { StoryController, type StoryCommand, type StoryMap } from './story-controller';
import { LOCK_CELLS, storyPoint, SUNKEN_CELLS } from './story-data';

const map: StoryMap = {
  width: 270, height: 100, start: [69, 173],
  warps: Array.from({ length: 32 }, (_, index) => index === 14
    ? { from: [68.5, 22], to: [302, 172] }
    : index === 30 ? { from: [301.5, 96], to: [302, 79] }
    : { from: [0, 0], to: [1, 1] }),
};

function finishDialogue(story: StoryController, point = story.spawn): StoryCommand | undefined {
  let command: StoryCommand | undefined;
  for (let step = 0; step < 12 && story.dialogue; step++) command = story.advance(point);
  expect(story.dialogue).toBeUndefined();
  return command;
}

describe('StoryController', () => {
  it('完成船上劇情的狙擊、三個獨立機關、雙頭目及離場對話', () => {
    const story = new StoryController('sunken_story', map, () => true);
    const stairs = storyPoint([68.5, 22]);
    const prison = storyPoint(SUNKEN_CELLS.prison);
    const barrier = storyPoint([301.5, 96]);
    const drake = storyPoint(SUNKEN_CELLS.drake);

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

  it('城堡防守滿 90 秒才出現 High Orc，結束對話後才完成', () => {
    const story = new StoryController('prt_castle', { ...map, warps: [] }, () => true);
    expect(finishDialogue(story)).toMatchObject({ type: 'warp', point: storyPoint(map.start) });
    story.tick(story.spawn, 89999, 33);
    expect(story.dialogue).toBeUndefined();
    story.tick(story.spawn, 90000, 33);
    expect(story.advance(story.spawn)).toMatchObject({ type: 'high-orc-cue', phase: 'windup' });
    expect(story.dialogue).toBeUndefined();
    expect(story.tick(story.spawn, 90000, 299)).toBeUndefined();
    expect(story.tick(story.spawn, 90000, 1)).toMatchObject({ type: 'high-orc-cue', phase: 'impact' });
    expect(story.tick(story.spawn, 90000, 499)).toBeUndefined();
    expect(story.dialogue).toBeUndefined();
    expect(story.tick(story.spawn, 90000, 1)).toBeUndefined();
    expect(story.dialogue).toBeDefined();
    expect(finishDialogue(story)).toBeUndefined();
    const step = 1000 / 30;
    let command: StoryCommand | undefined;
    for (let frame = 0; frame < 310 && !command; frame++) {
      command = story.tick(story.spawn, 90000, step);
      if (story.dialogue) finishDialogue(story);
    }
    expect(command).toMatchObject({ type: 'boss', id: 'high_orc' });
    expect(story.frame).toBeUndefined();
    const point = { x: 300, y: 400 };
    story.defeated('high_orc', point);
    expect(story.frame?.actors).toEqual([
      expect.objectContaining({ kind: 'high_orc', action: 'die', actionMs: 0, ...point }),
    ]);
    for (let frame = 0; frame < 129; frame++) story.tick(story.spawn, 90000, 10);
    expect(story.dialogue).toBeUndefined();
    expect(story.frame?.actors[0]?.actionMs).toBe(1290);
    story.tick(story.spawn, 90000, 10);
    expect(story.frame).toBeUndefined();
    expect(finishDialogue(story)).toEqual({ type: 'complete' });
  });
});
