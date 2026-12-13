import { describe, expect, it } from 'vitest';
import type { BattleEvent } from '../../events/battle-event';
import { CastleEliteFight } from './castle-elite-fight';

describe('城堡精銳戰演出', () => {
  it('以 10 ms 時間步重現箭擊、落雷、反擊和合擊的時序', () => {
    const events: { at: number; event: BattleEvent }[] = [];
    const dialogues: number[] = [];
    const defeatedGuards = new Map<number, number>();
    let at = 0;
    const scene = new CastleEliteFight({ x: 2256, y: 1296 }, (point) => point, (event) => events.push({ at, event }));
    expect(scene.frame.actors).toHaveLength(11);
    let handoff = false;
    while (at <= 9960) {
      if (at > 0) handoff = scene.tick(10);
      if (scene.dialogue) {
        dialogues.push(at);
        const before = scene.frame;
        const eventCount = events.length;
        for (let wait = 0; wait < 20; wait++) expect(scene.tick(10)).toBe(false);
        expect(scene.frame).toEqual(before);
        expect(events).toHaveLength(eventCount);
        scene.advanceDialogue();
      }
      if (at === 720 || at === 730 || at === 4160 || at === 4170) {
        defeatedGuards.set(at, scene.frame.actors.filter(({ action }) => action === 'die').length);
      }
      expect(scene.frame.actors.find(({ id }) => id === 'high_orc')?.action).not.toBe('die');
      expect(handoff).toBe(at === 9960);
      at += 10;
    }

    expect(dialogues).toEqual([0, 5070, 7360]);
    expect([...defeatedGuards.values()]).toEqual([0, 3, 3, 6]);
    const soundTimes = (sound: string) =>
      events.filter(({ event }) => event.type === 'sfx' && event.sound === sound).map(({ at }) => at);
    const strTimes = (key: string) =>
      events.filter(({ event }) => event.type === 'castle_str' && event.strKey.startsWith(key)).map(({ at }) => at);
    expect(soundTimes('hit_arrow')).toEqual([0, 160, 320, 480, 7360]);
    expect(events.filter(({ event }) => event.type === 'castle_arrow')).toEqual([
      { at: 480, event: expect.objectContaining({ durationMs: 450 }) },
      { at: 7360, event: expect.objectContaining({ durationMs: 300 }) },
    ]);
    expect(soundTimes('ef_beginspell')).toEqual([1230]);
    expect(strTimes('str_lightning')).toEqual(Array.from({ length: 14 }, (_, i) => 1930 + i * 160));
    expect(soundTimes('heal')).toEqual([4570]);
    expect(strTimes('str_angelus')).toEqual([5070]);
    expect(strTimes('str_guardstance')).toEqual([5070]);
    expect(soundTimes('ef_shieldpress')).toEqual([5670, 6960]);
    expect(soundTimes('hit_sword')).toEqual([6170, 6290]);
    expect(strTimes('str_meteor')).toEqual([7660, 7860, 8060, 8260, 8460]);
    expect(strTimes('str_cross')).toEqual([6170, 6290, 8660, 8960, 9260, 9560]);
    expect(soundTimes('magnus')).toEqual([8660]);
    expect(soundTimes('ef_signum')).toEqual([9560]);
    expect(events.filter(({ event }) => event.type === 'shake')).toEqual([
      { at: 6960, event: { type: 'shake', durationMs: 250, magnitude: 4 } },
      { at: 9560, event: { type: 'shake', durationMs: 500, magnitude: 8 } },
    ]);
    expect(events.every(({ event }) => event.type !== 'heal' && event.type !== 'monster_die')).toBe(true);
    expect(soundTimes('ork_warrior_die1')).toEqual([]);
  });
});
