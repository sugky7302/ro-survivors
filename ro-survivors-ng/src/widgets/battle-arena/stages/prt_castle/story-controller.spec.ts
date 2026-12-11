import { describe, expect, it } from 'vitest';
import { CastleStoryController } from './story-controller';
import type { StoryCommand, StoryMap } from '../../model/story/story-runtime';
import { storyPoint } from '../../model/story/story-data';

const map: StoryMap = { width: 270, height: 100, start: [69, 173] };

/** 逐句確認目前段落的台詞，回傳最後一個指令。 */
function finishDialogue(story: CastleStoryController, point = story.spawn): StoryCommand | undefined {
  let command: StoryCommand | undefined;
  for (let step = 0; step < 12 && story.dialogue; step++) command = story.advance(point);
  expect(story.dialogue).toBeUndefined();
  return command;
}

describe('CastleStoryController', () => {
  it('城堡防守滿 90 秒才出現 High Orc，結束對話後才完成', () => {
    const story = new CastleStoryController(map, () => true);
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
