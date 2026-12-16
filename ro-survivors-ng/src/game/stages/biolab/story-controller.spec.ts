import { describe, expect, it } from 'vitest';
import { BiolabStoryController } from './story-controller';
import { BIOLAB_FIRST_BOSS_MS, BIOLAB_GATE, BIOLAB_GATE_RADIUS, BIOLAB_NEXT_BOSS_MS } from './story-data';
import type { StoryCommand, StoryMap } from '../../story/story-runtime';
import { storyPoint } from '../../story/story-data';

const map: StoryMap = { width: 200, height: 200, start: [92, 147] };

/** 逐句確認目前段落，回傳最後一個指令。 */
function finishDialogue(story: BiolabStoryController, point = story.spawn): StoryCommand | undefined {
  let command: StoryCommand | undefined;
  for (let step = 0; step < 30 && story.dialogue; step++) command = story.advance(point);
  expect(story.dialogue).toBeUndefined();
  return command;
}

describe('BiolabStoryController', () => {
  it('開場後依序單挑三位首領，兩場後開閘門，所長對話後才放出最後一位', () => {
    const story = new BiolabStoryController(map, () => true);
    const player = story.spawn;
    expect(finishDialogue(story)).toBeUndefined();
    expect(story.tick(player, 0, 33)).toBeUndefined();
    expect(story.tick(player, BIOLAB_FIRST_BOSS_MS - 1, 33)).toBeUndefined();
    expect(story.tick(player, BIOLAB_FIRST_BOSS_MS, 33)).toMatchObject({ type: 'boss', id: 'lab_assassin' });
    // 前一位還在場上，不會再放出下一位。
    expect(story.tick(player, BIOLAB_FIRST_BOSS_MS + 60_000, 33)).toBeUndefined();
    // 不是目前這位的擊殺不計入。
    story.defeated('lab_hunter');
    expect(story.objective(player).n).toBe(0);
    const killedAt = BIOLAB_FIRST_BOSS_MS + 70_000;
    story.tick(player, killedAt, 33);
    story.defeated('lab_assassin');
    expect(story.objective(player).n).toBe(1);
    expect(story.tick(player, killedAt + BIOLAB_NEXT_BOSS_MS - 1, 33)).toBeUndefined();
    expect(story.tick(player, killedAt + BIOLAB_NEXT_BOSS_MS, 33)).toMatchObject({ type: 'boss', id: 'lab_hunter' });
    expect(story.targets()).toEqual([]);

    story.defeated('lab_hunter');
    expect(story.targets()).toEqual([storyPoint(BIOLAB_GATE)]);
    expect(story.objective(player).target).toEqual(storyPoint(BIOLAB_GATE));
    expect(story.tick(player, killedAt + 90_000, 33)).toBeUndefined();
    expect(story.dialogue).toBeUndefined();

    const gate = storyPoint(BIOLAB_GATE);
    story.tick({ x: gate.x + BIOLAB_GATE_RADIUS + 1, y: gate.y }, killedAt + 91_000, 33);
    expect(story.dialogue).toBeUndefined();
    story.tick({ x: gate.x + BIOLAB_GATE_RADIUS, y: gate.y }, killedAt + 92_000, 33);
    expect(story.dialogue).toBeDefined();
    expect(story.targets()).toEqual([]);
    expect(finishDialogue(story, player)).toMatchObject({ type: 'boss', id: 'lab_blacksmith' });

    expect(story.finished).toBe(false);
    story.defeated('lab_blacksmith');
    expect(story.dialogue).toBeDefined();
    expect(finishDialogue(story)).toEqual({ type: 'complete' });
    expect(story.finished).toBe(true);
  });

  it('所有對話鍵都使用研究所劇情的語系區段或既有角色名', () => {
    const story = new BiolabStoryController(map, () => true);
    const keys: string[] = [];
    for (let step = 0; step < 15 && story.dialogue; step++) {
      keys.push(...story.dialogue);
      story.advance(story.spawn);
    }
    expect(keys.filter((key, index) => index % 2 === 1).every((key) => key.startsWith('battle.biolabStory.line'))).toBe(true);
  });
});
