import { describe, expect, it } from 'vitest';

import { normalizeAccountStash } from '../inventory/account-stash';
import { DEFAULT_CHARACTER_LOOK, createCharacter } from '../characters/character.rules';
import { initialStats } from '../characters/character-growth.rules';
import { DEFAULT_DIFFICULTY } from '../difficulty/difficulty.catalog';

import { createBattleSimulator } from '../runtime/battle-simulator';
import {
  PET_DEATH_LINES,
  PET_GREETING_LINES,
  PET_HURT_LINES,
  PET_SPEECH,
  PET_STREAK_LINES,
  createPetSpeechState,
  petSpeechDeath,
  petSpeechGreeting,
  petSpeechHurt,
  petSpeechKill,
} from './pet-speech';

const halfRng = (): number => 0.5;

describe('寵物發言（原作 class JH）', () => {
  it('開局問候：從 VH 取句並設定冷卻起點', () => {
    const state = createPetSpeechState();
    const speech = petSpeechGreeting(state, 1000, false, halfRng, 'poring_move');
    expect(speech).not.toBeNull();
    expect(PET_GREETING_LINES).toContain(speech!.textKey);
    expect(speech!.sound).toBe('poring_move');
    expect(speech!.emote).toBe(PET_SPEECH.greetingEmote);
    expect(state.lastAtMs).toBe(1000);
  });

  it('低血量：血從 ≥25% 掉到 <25% 才發言', () => {
    const state = createPetSpeechState();
    // 未跨越門檻：不發言
    expect(petSpeechHurt(state, 100, 80, 100, 1000, halfRng)).toBeNull();
    // 跨越門檻（100→20，門檻 25）
    const speech = petSpeechHurt(state, 100, 20, 100, 1000, halfRng);
    expect(speech).not.toBeNull();
    expect(PET_HURT_LINES).toContain(speech!.textKey);
    expect(speech!.emote).toBe(PET_SPEECH.hurtEmote);
  });

  it('連續擊殺：累積 200 擊且間隔已過才發言', () => {
    const state = createPetSpeechState();
    for (let i = 0; i < PET_SPEECH.killStreakThreshold - 1; i++) {
      expect(petSpeechKill(state, 0, halfRng)).toBeNull();
    }
    const speech = petSpeechKill(state, PET_SPEECH.cooldownMs, halfRng);
    expect(speech).not.toBeNull();
    expect(PET_STREAK_LINES).toContain(speech!.textKey);
    expect(speech!.emote).toBe(PET_SPEECH.streakEmote);
  });

  it('倒下：從 XH 取句（無冷卻限制）', () => {
    const state = createPetSpeechState();
    const speech = petSpeechDeath(state, 5000, halfRng);
    expect(PET_DEATH_LINES).toContain(speech.textKey);
    expect(speech.emote).toBe(PET_SPEECH.deathEmote);
  });

  it('冷卻內不重複發言（原作 ready 的 BH=28 秒）', () => {
    const state = createPetSpeechState();
    petSpeechGreeting(state, 1000, false, halfRng);
    // 1 秒後低血跨越門檻，但冷卻未過 → 不發言
    expect(petSpeechHurt(state, 100, 20, 100, 2000, halfRng)).toBeNull();
    // 28 秒後才可再發言
    const speech = petSpeechHurt(state, 100, 20, 100, 1000 + PET_SPEECH.cooldownMs, halfRng);
    expect(speech).not.toBeNull();
  });
});

describe('寵物發言模擬器接線', () => {
  function makeChar(pet?: string) {
    return createCharacter(
      { name: 'PetTester', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
      { id: 'pet-speech', createdAt: 1, characters: [] },
    );
  }

  it('沒有出戰寵物時不發言', () => {
    const sim = createBattleSimulator();
    sim.init({
      character: makeChar(),
      stash: normalizeAccountStash({}),
      stageId: 'prontera',
      difficulty: DEFAULT_DIFFICULTY,
    });
    for (let i = 0; i < 60; i++) sim.step(50, { moveX: 0, moveY: 0 });
    const events = sim.drainEvents();
    expect(events.filter((e) => e.type === 'speech')).toHaveLength(0);
  });

  it('出戰寵物在開局 1.2 秒後發出問候泡泡', () => {
    const sim = createBattleSimulator();
    sim.init({
      character: { ...makeChar('poring'), pet: 'poring' },
      stash: normalizeAccountStash({}),
      stageId: 'prontera',
      difficulty: DEFAULT_DIFFICULTY,
    });
    for (let i = 0; i < 40; i++) sim.step(50, { moveX: 0, moveY: 0 });
    const speech = sim.drainEvents().filter((e) => e.type === 'speech');
    expect(speech.length).toBe(1);
    expect(speech[0]).toMatchObject({ sound: 'poring_move' });
  });
});
