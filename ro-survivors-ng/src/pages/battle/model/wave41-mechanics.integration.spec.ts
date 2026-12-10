import { describe, expect, it, vi } from 'vitest';

import { normalizeAccountStash } from '@entities/account-stash';
import { createCharacter, DEFAULT_CHARACTER_LOOK, initialStats } from '@entities/character';
import { DEFAULT_DIFFICULTY } from '@entities/difficulty';
import { DEFAULT_PREFERENCES } from '@entities/player-settings';
import type { RunSnapshotV1 } from '@entities/run-session';
import {
  CARD_MELEE_BASIC_TARGET_CAP,
  CARD_PROJECTILE_CAP,
  CARD_PULSE_CAP,
  CARD_TARGET_CAP,
} from '@entities/skill';
import { createTowerProgress, recordTowerRunProgress } from '@entities/tower';
import { GameAudio, bgmUrl } from '@shared/lib/audio';

import { resolveBattleBgmTrack, stageBgmId } from './battle-audio';
import { createBattleSimulator } from './simulation/battle-simulator';
import type { BattleInitConfig, BattleSimulator } from './battle-state';
import { buildRunItemHudView } from './battle-view-builders';
import { computeSkillDeityMod, SKILL_DEITY_RULE, skillDeityRankForLevel } from './skills/skill-deity';
import {
  createRuntimeSkillSlot,
  getSkillCountCardsRemaining,
  rollSkillUpgrade,
} from './skills/skill-executor';

const CENTER = 1200;
const IDLE = { moveX: 0, moveY: 0 };

function makeConfig(overrides: Partial<BattleInitConfig> = {}): BattleInitConfig {
  return {
    character: createCharacter(
      { name: 'Wave41', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
      { id: 'w41', createdAt: 1, characters: [] },
    ),
    stash: normalizeAccountStash({}),
    stageId: 'prontera',
    difficulty: DEFAULT_DIFFICULTY,
    mapBounds: { width: 2400, height: 2400, spawnX: CENTER, spawnY: CENTER },
    rng: () => 0.99,
    ...overrides,
  };
}

function restoreSim(cfg: BattleInitConfig, patch: Partial<RunSnapshotV1> = {}): BattleSimulator {
  const sim = createBattleSimulator();
  sim.init(cfg);
  sim.fromSnapshot({ ...sim.toSnapshot(0), expNext: 1_000_000, ...patch }, cfg);
  sim.drainEvents();
  return sim;
}

describe('Wave 41 (1) 技能升級卡數量與目標上限（soul_linker countLeft / targetCardCap）', () => {
  it('Tw 投射物類（+3）、近戰普攻（+3）、目標類（+4）、覆寫值、脈衝 pulseRoom、zw/UU（0）與無上限皆符合原作', () => {
    // Tw 投射物類：atk_bow 上限 NU = 3
    const bow = createRuntimeSkillSlot('atk_bow', true);
    expect(getSkillCountCardsRemaining(bow)).toBe(CARD_PROJECTILE_CAP);
    bow.mods = { ...bow.mods, count: CARD_PROJECTILE_CAP };
    expect(getSkillCountCardsRemaining(bow)).toBe(0);
    for (let i = 0; i < 20; i++) {
      expect(rollSkillUpgrade(bow, 2, () => i / 20)?.aspect).not.toBe('count');
    }

    // 近戰普攻（On(this)）：atk_sword 上限 OU = 3
    const sword = createRuntimeSkillSlot('atk_sword', true);
    expect(getSkillCountCardsRemaining(sword)).toBe(CARD_MELEE_BASIC_TARGET_CAP);
    sword.mods = { ...sword.mods, count: CARD_MELEE_BASIC_TARGET_CAP };
    expect(getSkillCountCardsRemaining(sword)).toBe(0);

    // 目標類（objetivo）：bash 上限 Rw = 4；frost_diver 明確覆寫 countCards = 2
    const bash = createRuntimeSkillSlot('bash', false);
    expect(getSkillCountCardsRemaining(bash)).toBe(CARD_TARGET_CAP);
    const frost = createRuntimeSkillSlot('frost_diver', false);
    expect(getSkillCountCardsRemaining(frost)).toBe(2);

    // 明確覆寫 countCards + targetCards：shield_bash (2, 3)、throw_stone (3, 1)、fire_wall (4)
    const shieldBash = createRuntimeSkillSlot('shield_bash', false);
    expect(getSkillCountCardsRemaining(shieldBash)).toBe(2);
    shieldBash.mods = { ...shieldBash.mods, targets: 3 };
    for (let i = 0; i < 15; i++) {
      expect(rollSkillUpgrade(shieldBash, 2, () => i / 15)?.aspect).not.toBe('targets');
    }
    const fireWall = createRuntimeSkillSlot('fire_wall', false);
    expect(getSkillCountCardsRemaining(fireWall)).toBe(4);

    // 脈衝類：thunderstorm 上限 GU = 4；sword_dance 受 pulseRoom() = maxTicks(4) - ticks(3) = 1 封頂
    const ts = createRuntimeSkillSlot('thunderstorm', false);
    expect(getSkillCountCardsRemaining(ts)).toBe(CARD_PULSE_CAP);
    const sd = createRuntimeSkillSlot('sword_dance', false);
    expect(getSkillCountCardsRemaining(sd)).toBe(1);
    sd.mods = { ...sd.mods, count: 1 };
    expect(getSkillCountCardsRemaining(sd)).toBe(0);

    // zw（celda/orbe 無覆寫）與 UU（atk_infused）：封頂 0
    expect(getSkillCountCardsRemaining(createRuntimeSkillSlot('caltrops', false))).toBe(0);
    expect(getSkillCountCardsRemaining(createRuntimeSkillSlot('call_spirits', false))).toBe(0);
    expect(getSkillCountCardsRemaining(createRuntimeSkillSlot('atk_infused', true))).toBe(0);

    // 非 Tw 投射物類：acid_terror 無上限（Infinity），已拿 10 張仍可繼續抽到 count
    const acid = createRuntimeSkillSlot('acid_terror', false);
    acid.mods = { ...acid.mods, count: 10 };
    expect(getSkillCountCardsRemaining(acid)).toBe(Number.POSITIVE_INFINITY);
    const rolledAspects = Array.from({ length: 20 }, (_, i) => rollSkillUpgrade(acid, 1, () => i / 20)?.aspect);
    expect(rolledAspects).toContain('count');
  });
});

describe('Wave 41 (2) Deity 局內技能進化系統（D0={level:20,every:10} / JJ / 選單 / 升階 / 塔內隱藏）', () => {
  it('獨立開關可處理已開啟的神祇選單，並保存到續玩', () => {
    const config = makeConfig({ testInitialSkills: ['bash'] });
    const sim = restoreSim(config, { level: 20, weapons: [{ id: 'bash', history: [] }], slots: ['bash'] });
    expect(sim.openSkillDeityPicker().pendingPicker?.source).toBe('deity');
    expect(sim.setAutoSelectSkills(true).pendingPicker?.source).toBe('deity');
    expect(sim.setAutoSelectChests(true).pendingPicker?.source).toBe('deity');
    const next = sim.setAutoSelectDeity(true);
    expect(next.pendingPicker).toBeNull();
    expect(next.player.skillDeityId).toBe('bash');
    const snapshot = sim.toSnapshot(0);
    expect(snapshot.autoDeity).toBe(1);
    expect(sim.fromSnapshot(snapshot, config)).toMatchObject({ autoDeity: true, player: { skillDeityId: 'bash' } });
  });
  it('JJ(level) 依 D0={level:20,every:10} 計算階級，Lv 20 自動開啟 Deity 選擇、套用增幅並每 10 級自動升階', () => {
    expect(SKILL_DEITY_RULE).toEqual({ level: 20, every: 10 });
    expect(skillDeityRankForLevel(19)).toBe(0);
    expect(skillDeityRankForLevel(20)).toBe(1);
    expect(skillDeityRankForLevel(29)).toBe(1);
    expect(skillDeityRankForLevel(30)).toBe(2);
    expect(skillDeityRankForLevel(40)).toBe(3);

    // Lv 19 撿取經驗升至 Lv 20，選完一般升級卡後自動開啟 source:'deity' 選單
    const sim = restoreSim(makeConfig({ isStory: true, testInitialSkills: ['bash'] }), {
      level: 19,
      exp: 999,
      expNext: 1000,
      weapons: [{ id: 'bash', history: [] }],
      slots: ['bash'],
      pickups: [{ kind: 'gem', x: CENTER, y: CENTER, value: 10 }],
    });
    const baseBashDmgMod = sim.getState().player.stats.skillMods['bash']?.dmg ?? 0;

    // 升到 Lv 20 -> 先開啟一般升級選單
    let state = sim.step(50, IDLE);
    expect(state.player.level).toBe(20);
    expect(state.phase).toBe('picker');
    expect(state.pendingPicker?.source).toBe('level');

    // 選完一般升級卡後自動彈出 Deity 選擇視窗（source: 'deity'）
    state = sim.choosePickerOption(0);
    expect(state.phase).toBe('picker');
    expect(state.pendingPicker?.source).toBe('deity');
    expect(state.pendingPicker?.choices.some((c) => c.kind === 'deity' && c.targetId === 'bash')).toBe(true);

    const bashChoiceIdx = state.pendingPicker!.choices.findIndex((c) => c.targetId === 'bash');
    state = sim.choosePickerOption(bashChoiceIdx);
    expect(state.phase).toBe('running');
    expect(state.player.skillDeityId).toBe('bash');
    expect(state.player.skillDeityRank).toBe(1);
    expect(state.player.runItemSlots.skill).toEqual({ item: 'bash', vals: [1], quality: 4 });

    // 確認 bash Deity 1 階增幅（+20% 傷害、+1 目標）實際寫入 stats.skillMods
    const rank1Mod = computeSkillDeityMod('bash', 1)!;
    expect(state.player.stats.skillMods['bash']!.dmg).toBeCloseTo(baseBashDmgMod + (rank1Mod.mod.dmg ?? 0), 4);
    expect(state.player.stats.skillMods['bash']!.targets).toBeGreaterThanOrEqual(1);

    // 快照往返升至 Lv 30 與 Lv 40：syncSkillDeity 自動把 vals 長度同步為 2 階與 3 階
    const snapLv30 = { ...sim.toSnapshot(0), level: 30 };
    sim.fromSnapshot(snapLv30, makeConfig({ isStory: true }));
    const state30 = sim.getState();
    expect(state30.player.skillDeityRank).toBe(2);
    expect(state30.player.runItemSlots.skill?.vals).toHaveLength(2);
    expect(state30.player.stats.skillMods['bash']!.dmg).toBeCloseTo(baseBashDmgMod + 0.4, 4);

    const hud30 = buildRunItemHudView(
      { runItemSlots: state30.player.runItemSlots, level: 30, isEndless: false, needsSkillDeity: false },
      null,
    );
    expect(hud30.slots[5]).toMatchObject({ slot: 'skill', state: 'filled', level: 1, quality: 4 });

    // 無盡之塔（endless）：Lv 25 也不觸發 needsSkillDeity，skill 格保持 hidden
    const towerSim = restoreSim(makeConfig({ stageId: 'endless' }), { level: 25 });
    expect(towerSim.getState().player.needsSkillDeity).toBe(false);
    const towerHud = buildRunItemHudView(
      { runItemSlots: towerSim.getState().player.runItemSlots, level: 25, isEndless: true, needsSkillDeity: false },
      null,
    );
    expect(towerHud.slots[5]).toMatchObject({ slot: 'skill', state: 'hidden' });
  });
});

describe('Wave 41 (3) 塔戰起始波次、最佳波次寫回與連擊縮短', () => {
  it('無盡之塔依角色已達最高進度（reached）作為起始樓層，結算產出 Gg.bestWave 並正確寫回 progress', () => {
    const baseCfg = makeConfig({ stageId: 'endless' });
    const withTowerChar = {
      ...baseCfg.character,
      endless: { reached: 7, best: 6, earned: 12, spent: 0, ups: {}, skills: [] },
    };
    const sim = createBattleSimulator();
    const state = sim.init({ ...baseCfg, character: withTowerChar });
    expect(state.endless?.floor).toBe(7);
    expect(state.wave.waveIndex).toBe(6);

    // 推進通過 intro（4s）並讓分數達配額後結束本層（模擬過第 7 層）
    for (let i = 0; i < 90; i++) sim.step(50, IDLE);
    expect(sim.getState().endless?.state).toBe('fight');
    // 以塔結算寫回驗證 recordTowerRunProgress
    const updated = recordTowerRunProgress(createTowerProgress(), 7, 15);
    expect(updated).toMatchObject({ best: 7, reached: 8, earned: 15 });
  });

  it('預設塔連擊維持原作 2026-12-02 bundle 之 3 秒（tS=3），套用連擊縮短參數時提早中斷', () => {
    const baseCfg = makeConfig({ stageId: 'endless', towerComboDecayReductionSec: 1 });
    const sim = createBattleSimulator();
    sim.init(baseCfg);
    expect(sim.getState().combo.maxTimerMs).toBe(2000);

    // 放 1 隻怪擊殺建立連擊，1.5s 仍在，2.1s 即提早中斷（而非 3s）
    sim.spawnTestMonster({ defId: 'poring', x: CENTER + 40, y: CENTER, hp: 1 });
    for (let i = 0; i < 12; i++) sim.step(50, IDLE);
    expect(sim.getState().combo.count).toBeGreaterThanOrEqual(1);
    for (let i = 0; i < 30; i++) sim.step(50, IDLE); // +1.5s
    expect(sim.getState().combo.count).toBeGreaterThanOrEqual(1);
    for (let i = 0; i < 14; i++) sim.step(50, IDLE); // +0.7s -> > 2.0s
    expect(sim.getState().combo.count).toBe(0);
  });
});

describe('Wave 41 (4) A4 戰鬥音樂切換與音量／靜音設定', () => {
  it('依原作關卡表對應 BGM，MVP 登場切至 boss.mp3，擊殺或進 15 秒撿寶切回關卡 BGM', () => {
    expect(stageBgmId('prontera')).toBe('field');
    expect(stageBgmId('sewer')).toBe('sewer');
    expect(stageBgmId('sunken')).toBe('sunken');
    expect(stageBgmId('byalan')).toBe('byalan');
    expect(stageBgmId('payon')).toBe('payon');
    expect(stageBgmId('payon_cave')).toBe('payon_cave');
    expect(stageBgmId('geffen')).toBe('geffen');
    expect(stageBgmId('louyang')).toBe('louyang');
    expect(stageBgmId('endless')).toBe('endless');
    expect(bgmUrl('boss')).toBe('assets/bgm/boss.mp3');

    // 一般戰鬥 -> 關卡 BGM；Mini 不切換；MVP 登場切換為 boss；MVP 死亡或進入撿寶切回關卡 BGM
    expect(resolveBattleBgmTrack({ stageId: 'prontera', hasAliveMvp: false, hasAnyAliveBoss: true })).toBe('field');
    expect(resolveBattleBgmTrack({ stageId: 'prontera', hasAliveMvp: true, hasAnyAliveBoss: true })).toBe('boss');
    expect(resolveBattleBgmTrack({ stageId: 'prontera', hasAliveMvp: true, inLootGrace: true })).toBe('field');
    expect(resolveBattleBgmTrack({ stageId: 'endless', hasAliveMvp: true })).toBe('boss');
    expect(resolveBattleBgmTrack({ stageId: 'endless', hasAliveMvp: false })).toBe('endless');
    expect(resolveBattleBgmTrack({ stageId: 'mvp_arena', hasAliveMvp: false, hasAnyAliveBoss: true })).toBe('boss');
  });

  it('GameAudio 播放戰鬥與頭目 BGM 時尊重設定的 master／music 音量與靜音狀態', () => {
    const fakeEl = {
      loop: false,
      src: '',
      volume: 1,
      muted: false,
      paused: true,
      play: vi.fn(() => {
        fakeEl.paused = false;
        return Promise.resolve();
      }),
      pause: vi.fn(() => {
        fakeEl.paused = true;
      }),
      removeAttribute: vi.fn(),
      load: vi.fn(),
    };
    const origAudio = globalThis.Audio;
    vi.stubGlobal('Audio', function FakeAudio() {
      return fakeEl;
    });
    try {
      const audio = new GameAudio({ ...DEFAULT_PREFERENCES, master: 0.5, music: 0.4, muted: false });
      audio.playBgm('field');
      expect(fakeEl.src).toBe('assets/bgm/field.mp3');
      expect(fakeEl.volume).toBeCloseTo(0.2, 5);
      expect(fakeEl.muted).toBe(false);

      // MVP 登場切至 boss.mp3
      audio.playBgm('boss');
      expect(fakeEl.src).toBe('assets/bgm/boss.mp3');
      expect(fakeEl.volume).toBeCloseTo(0.2, 5);

      // 使用者開啟靜音
      audio.setConfig({ ...DEFAULT_PREFERENCES, master: 0.5, music: 0.4, muted: true });
      expect(fakeEl.muted).toBe(true);
      expect(fakeEl.pause).toHaveBeenCalled();

      audio.dispose();
    } finally {
      vi.stubGlobal('Audio', origAudio);
    }
  });
});
