import { describe, expect, it } from 'vitest';

import { normalizeAccountStash } from '@entities/account-stash';
import { createCharacter, DEFAULT_CHARACTER_LOOK, initialStats } from '@entities/character';
import { DEFAULT_DIFFICULTY } from '@entities/difficulty';
import type { BattleEvent, BattleState } from '../model/battle-state';
import { createBattleSimulator } from '../model/simulation/battle-simulator';
import type { StoryCommand, StoryMap } from '../model/story/story-runtime';
import { resolveStageStory } from '../stages/registry';
import { storyPoint } from '../model/story/story-data';
import { LOCK_CELLS, SUNKEN_CELLS } from '../stages/sunken/story-data';
import { BattleArenaSession } from './battle-arena-session';

const map: StoryMap = {
  width: 270, height: 100, start: [69, 173],
  warps: Array.from({ length: 32 }, (_, index) => index === 14
    ? { from: [68.5, 22], to: [302, 172] }
    : index === 30 ? { from: [301.5, 96], to: [302, 79] }
    : { from: [0, 0], to: [1, 1] }),
};

describe('沉船故事的頭目出場與對話', () => {
  it('Ghostring 與 Drake 在最後一行對話後生成，等戰鬥時間到才出招', () => {
    const story = resolveStageStory('sunken_story')!.create(map, () => true);
    const simulator = createBattleSimulator();
    const character = createCharacter(
      { name: 'Story test', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
      { id: 'sunken-story-bosses', createdAt: 1, characters: [] },
    );
    const initialState = simulator.init({
      character: { ...character, stats: { ...character.stats, vit: 180, str: 350 } },
      stash: normalizeAccountStash({}), stageId: 'sunken_story', isStory: true, difficulty: DEFAULT_DIFFICULTY,
      mapBounds: { width: story.width, height: story.height, spawnX: story.spawn.x, spawnY: story.spawn.y },
      seed: 2, rng: () => 0.99,
      testInitialSkills: [{ id: 'bash', level: 12 }, { id: 'magnum', level: 10 }],
    });
    const events: BattleEvent[] = [];
    let confirm = false;

    // 使用畫布宿主實際的每幀流程、確認鍵及故事指令。省略 DOM 和鏡頭。
    const page = BattleArenaSession.prototype as unknown as {
      step(): void;
      advanceStory(): void;
      applyStoryCommand(command: StoryCommand | undefined): void;
    };
    const frame = {
      simulator, story, state: initialState as BattleState, stageId: 'sunken_story', lastCheckpoint: 0,
      input: { readIntent: () => ({ confirm, pause: false, move: { x: 0, y: 0 } }) },
      scene: null,
      zone: { run: (fn: () => void) => fn() },
      activeReplay: () => null,
      refreshStory: () => undefined,
      hooks: {
        readOverlays: () => ({ reward: false, dropReveal: false, compactDrops: false }),
        onCheckpoint: () => undefined,
        onState: () => {
          for (const event of simulator.drainEvents()) {
            events.push(event);
            if (event.type === 'monster_die') story.defeated(event.defId);
          }
        },
      },
      step: page.step,
      advanceStory: page.advanceStory,
      applyStoryCommand: page.applyStoryCommand,
    };

    function play(frames: number) {
      for (let i = 0; i < frames; i++) frame.step();
    }

    function playFor(seconds: number) {
      play(Math.round(seconds * 60));
    }

    function finishDialogue() {
      confirm = true;
      for (let i = 0; i < 12 && story.dialogue; i++) frame.step();
      confirm = false;
      expect(story.dialogue).toBeUndefined();
    }

    function move(point: { x: number; y: number }) {
      frame.state = simulator.moveStoryPlayer(point.x, point.y);
    }

    function checkEntrance(defId: string) {
      const before = frame.state.wave.elapsedMs;
      const eventCount = events.length;
      expect(story.dialogue).toBeDefined();
      expect(frame.state.monsters.some((monster) => monster.defId === defId)).toBe(false);
      playFor(4);
      expect(frame.state.wave.elapsedMs).toBe(before);
      expect(events.slice(eventCount)).toEqual([]);

      finishDialogue();
      const boss = frame.state.monsters.find((monster) => monster.defId === defId);
      expect(boss).toBeDefined();
      move({ x: boss!.x - 540, y: boss!.y });
      playFor(74 / 30);
      expect(events.some((event) => event.type === 'boss_cast' && event.monsterId === boss?.id)).toBe(false);
      playFor(17 / 30);
      expect(events).toContainEqual(expect.objectContaining({ type: 'boss_cast', monsterId: boss!.id }));
    }

    finishDialogue();
    const stairs = storyPoint([68.5, 22]);
    move(stairs);
    play(1);
    finishDialogue();
    move(storyPoint(SUNKEN_CELLS.prison));
    play(1);
    checkEntrance('ghostring');

    for (let i = 0; i < 100 && !story.dialogue; i++) {
      const boss = frame.state.monsters.find((monster) => monster.defId === 'ghostring');
      if (!boss) break;
      move({ x: boss.x + 4, y: boss.y });
      playFor(0.5);
    }
    expect(events.some((event) => event.type === 'monster_die' && event.defId === 'ghostring')).toBe(true);
    finishDialogue();
    move(stairs);
    play(1);
    move(storyPoint(SUNKEN_CELLS.barrier));
    play(1);
    finishDialogue();
    for (const cell of LOCK_CELLS) {
      move(storyPoint(cell));
      playFor(46 / 30);
    }
    finishDialogue();
    move(storyPoint(SUNKEN_CELLS.drake));
    play(1);
    checkEntrance('drake');
  });
});
