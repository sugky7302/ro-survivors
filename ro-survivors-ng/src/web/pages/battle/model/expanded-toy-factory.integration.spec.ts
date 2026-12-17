import { type BattleEvent } from '@game';
import {
  type BattleInitConfig, type BattleSimulator, BossAttackController, CARD_DROP_RATE_BOSS,
  computeBattleStats, createBattleSimulator, createRuntimeMonster, resolveStageScript,
  rollMonsterDeathDrops, withBossHp, DEFAULT_DIFFICULTY, evaluateStageUnlockById, getStageById, listStages,
  STAGES, battleRewards,
} from '@game/stages';
import { createMulberry32 } from '@engine';
import { stageBgmId } from '@web/adapters/audio/battle';
import { useLocaleFixtures, localeFixtureTranslator } from '@web/adapters/locale/testing';
import { ACCOUNT_STASH_STORAGE_KEY, normalizeAccountStash } from '@game/inventory';
import { CHARACTER_STORAGE_KEY, createCharacter, DEFAULT_CHARACTER_LOOK, initialStats } from '@game/characters';
import { getMonster, getMonsterAttributes, getOriginalMonsterAttributes } from '@game/monsters';
import { SETTINGS_KEY } from '@web/adapters/player-settings';
import { decodeRunSnapshot, encodeRunSnapshot } from '@game';
import { RunProgress } from '@web/adapters/run-progress';
import { resolveManifestMapUrl, resolveManifestSpritePath, resolveStageBannerUrl } from '@web/adapters/assets';
import { TranslateService } from '@web/adapters/locale';
import { LOCAL_STORAGE_PORT, type StoragePort } from '@web/adapters/storage';
import { battleConfig } from './battle-entry';
import { buildDropRevealItemView } from './loot/drop-reveal';
import { buildSummaryLootItems } from './loot/summary-loot';

import { TestBed } from '@angular/core/testing';

import { describe, expect, it } from 'vitest';

/** 新局 mixPool 下可能出現的怪物聯集；沒有 mixPool 時退回所有波次池。 */
function scriptMixPool(stageId: string): ReadonlySet<string> {
  const script = resolveStageScript(stageId, true);
  return new Set(script.mixPool ?? script.waves.flatMap((wave) => wave.pool));
}

useLocaleFixtures();

const stageId = 'toy_factory';
const idle = { moveX: 0, moveY: 0 };

/** 建立玩具工廠測試場次。 */
function setup() {
  const hero = createCharacter(
    { name: 'Toy Factory test', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
    { id: 'toy-factory-test', createdAt: 1, characters: [] },
  );
  const equipment = {
    head_top: 2256, head_mid: 2296, head_low: 2265, armor: 2311, weapon: 1104,
    shield: 2115, garment: 2507, shoes: 2418, acc1: 22847, acc2: 22847,
  };
  const inventory = Object.entries(equipment).map(([slot, itemId]) => ({
    uid: 'test-' + slot, itemId, quality: 5, tier: 3, refine: 20, cards: [4001],
    jewels: ['g.str.4', 'g.str.4', 'g.str.4'],
    affixes: [{ stat: 'armor', value: 30 }],
  }));
  const character = {
    ...hero, level: 80,
    equipped: Object.fromEntries(Object.keys(equipment).map((slot) => [slot, 'test-' + slot])),
    mvpsDefeated: ['goblin_king_t', 'osiris', 'baphomet', 'orc_hero'],
    stats: { ...hero.stats, vit: 3000 },
  };
  const entries = new Map([
    [CHARACTER_STORAGE_KEY, JSON.stringify([character])],
    [ACCOUNT_STASH_STORAGE_KEY, JSON.stringify({ inventory })],
  ]);
  const storage: StoragePort = {
    keys: () => [...entries.keys()],
    read: (key) => entries.get(key) ?? null,
    write: (key, value) => { entries.set(key, value); },
    remove: (key) => { entries.delete(key); },
  };
  const configure = (id: string, saved = character, resume = false) =>
    battleConfig(storage, [saved], saved, id, DEFAULT_DIFFICULTY, false, resume);
  return { character, configure, storage };
}

/** 推進固定步進。設定停止事件時，處理完該步便回傳已收集的事件。 */
function advance(sim: BattleSimulator, ms: number, stopOn?: BattleEvent['type']): BattleEvent[] {
  const events: BattleEvent[] = [];
  for (let elapsed = 0; elapsed < ms; elapsed += 50) {
    sim.step(Math.min(ms - elapsed, 50), idle);
    const stepEvents = sim.drainEvents();
    events.push(...stepEvents);
    if (stopOn && stepEvents.some(({ type }) => type === stopOn)) break;
  }
  return events;
}

/** 建立可控制玩家位置的首領戰。 */
function createBossFight(defId: string, seed: number, distance: number) {
  const bounds = { width: 4000, height: 4000, spawnX: 2000, spawnY: 2000 };
  const boss = createRuntimeMonster({
    defId, id: 1, x: 2000, y: 2000, elapsedSec: 0, difficulty: DEFAULT_DIFFICULTY,
    stageTier: 3, gemExpMult: 1, elite: false,
  })!;
  const controller = new BossAttackController();
  controller.reset(seed);
  const player = { x: boss.x - distance, y: boss.y };
  const hurts: number[] = [];
  const slows: Array<{ factor: number; durationMs?: number }> = [];
  const inflicts: Array<{ statusId: string; chance: number }> = [];
  const pulls: Array<{ x: number; y: number }> = [];

  return {
    boss,
    player,
    hurts,
    slows,
    inflicts,
    pulls,
    /** 調整角色與首領的距離以驗證技能範圍。 */
    setDistance(next: number) {
      player.x = boss.x - next;
      player.y = boss.y;
    },
    /** 收集指定時間點的首領戰事件。 */
    tick(nowMs: number) {
      const events: BattleEvent[] = [];
      const locked = controller.update(boss, {
        nowMs, bounds, gcdMultiplier: 1, cadence: 1, allowSummons: true, endless: false,
        target: () => ({ ...player }),
        pullPlayer: (point) => {
          pulls.push(point);
          player.x = point.x;
          player.y = point.y;
        },
        hurt: (damage) => { hurts.push(damage); },
        inflictPlayerStatus: (statusId, chance) => { inflicts.push({ statusId, chance }); },
        geffen: {
          tier3: false,
          enemies: [boss],
          maxPlayerHp: 1000,
          spawnMinion: () => undefined,
          despawnMinion: () => undefined,
          forcePlayer: () => undefined,
          slowPlayer: (factor, durationMs) => { slows.push({ factor, durationMs }); },
        },
        emit: (event) => { events.push(event); },
        spawn: () => true,
        spawnBellGuardian: () => undefined,
      });
      const view = controller.view(boss, nowMs);
      return {
        casts: events.flatMap((event) => event.type === 'boss_cast' ? [event.nameKey] : []),
        warnings: view?.bossTelegraphs ?? [],
        zones: view?.bossZones ?? [],
        elevation: view?.bossElevation ?? 0,
        locked,
      };
    },
  };
}

/** 固定種子測試輔助：在安全距離外找出第一個能讓頭目施放目標招式的決定性種子，或驗證已指定種子。 */
function findCastAt(defId: string, seed: number, distance: number, nameKey: string, startMs = 3000) {
  const fight = createBossFight(defId, seed, distance);
  const cast = fight.tick(startMs);
  expect(cast.casts).toEqual([nameKey]);
  return { fight, cast };
}

describe('E6-4 玩具工廠、冰暴騎士與卡崙遠征', () => {
  it('關閉擴充內容時保留原作關卡清單（不含玩具工廠），正式入口拒絕玩具工廠', () => {
    const { character, configure, storage } = setup();
    storage.write(SETTINGS_KEY, JSON.stringify({ expandedContent: false }));
    expect(listStages(false)).toBe(STAGES);
    expect(getStageById(stageId, false)).toBeUndefined();
    expect(configure(stageId)).toBeNull();
    expect(configure(stageId, character, true)).toBeNull();
    expect(configure('prontera')?.expandedContent).toBe(false);
  });

  it('排在獸人村之後，驗證解鎖門檻、怪物屬性、遠程機制及素材', () => {
    const { character, configure, storage } = setup();
    storage.write(SETTINGS_KEY, JSON.stringify({ expandedContent: true }));

    const stages = listStages(true).map(({ id }) => id);
    expect(stages.indexOf('orc_village')).toBeGreaterThan(-1);
    expect(stages.indexOf('toy_factory')).toBe(stages.indexOf('orc_village') + 1);

    expect(configure(stageId)).toMatchObject({ stageId, expandedContent: true });
    // 自由選關：只看最低等級 Lv 71，前置 MVP 與裝備分數不擋入場。
    expect(configure(stageId, { ...character, level: 70 })).toBeNull();
    expect(configure(stageId, { ...character, mvpsDefeated: [], equipped: {} })).not.toBeNull();
    expect(evaluateStageUnlockById({ ...character, gearScore: 904 }, stageId, true)).toMatchObject({ gsOk: false, unlocked: true });
    expect(evaluateStageUnlockById({ ...character, gearScore: 905 }, stageId, true)).toMatchObject({ gsOk: true, unlocked: true });

    const stage = getStageById(stageId, true)!;
    expect(stage.levels).toBe('71–80');
    expect(stage.map).toBe('xmas');
    expect(stage.spawnCell).toEqual([150, 195]);
    expect(stageBgmId(stageId)).toBe('byalan');

    const newIds = [
      'cookie', 'christmas_goblin', 'myst_case', 'cruiser', 'siroma', 'gazeti', 'ice_titan',
      'baby_hatii', 'hatii', 'stormy_knight',
    ] as const;
    for (const id of newIds) {
      expect(getMonster(id)?.level).toBeGreaterThan(70);
      expect(getMonsterAttributes(id)).toMatchObject({ source: 'RO Renewal' });
      expect(getOriginalMonsterAttributes(id)).toBeUndefined();
      expect(resolveManifestSpritePath({ sprites: {} } as never, id)).toBe(`../expansion/sprites/${id}.json`);
    }
    expect(getMonster('cruiser')?.ranged).toMatchObject({ range: 400, fx: 'fx_arrow', arrow: 600 });
    expect(getMonster('gazeti')?.ranged).toMatchObject({ range: 380, fx: 'fx_hydra_atk' });
    expect(resolveManifestMapUrl({ maps: {} } as never, 'xmas')).toBe('assets/../expansion/maps/xmas/map.json');
    expect(resolveStageBannerUrl('toy_factory')).toBe('assets/../expansion/stages/xmas.jpg');
  });

  it.each(['zh-TW', 'en', 'es', 'ja'] as const)('在 %s 顯示關卡、怪物與頭目招式', async (locale) => {
    TestBed.resetTestingModule();
    const i18n = TestBed.inject(TranslateService);
    const keys = [
      'stage.toyFactory.name',
      'stage.toyFactory.place',
      'stage.toyFactory.desc',
      'monster.cookie.name', 'monster.christmasGoblin.name', 'monster.mystCase.name', 'monster.cruiser.name', 'monster.siroma.name', 'monster.gazeti.name', 'monster.iceTitan.name',
      getMonster('baby_hatii')!.name, getMonster('hatii')!.name, getMonster('stormy_knight')!.name,
      'battle.bossAttack.ventisca', 'battle.bossAttack.novaGelida', 'battle.bossAttack.corteVendaval', 'battle.bossAttack.cargaDeVentisca',
      'battle.bossAttack.lanzaDeHielo', 'battle.bossAttack.estallidoGlacial', 'battle.bossAttack.saltoGlacial',
    ] as const;
    await i18n.setLocale(locale);
    await i18n.preloadDomains(['stage', 'map', 'monster', 'battle', 'card']);
    if (locale === 'zh-TW') {
      expect(i18n.translate('stage.toyFactory.name')).toBe('玩具工廠');
      expect(i18n.translate('stage.toyFactory.place')).toBe('薑餅城');
      expect(i18n.translate('monster.stormyKnight.name')).toBe('冰暴騎士');
      expect(i18n.translate(getMonster('hatii')!.name)).toBe('卡崙');
      expect(i18n.translate(getMonster('baby_hatii')!.name)).toBe('卡崙寶寶');
      expect(i18n.translate('battle.bossAttack.ventisca')).toBe('暴風雪');
      expect(i18n.translate('battle.bossAttack.novaGelida')).toBe('冰凍新星');
      expect(i18n.translate('battle.bossAttack.corteVendaval')).toBe('烈風斬');
      expect(i18n.translate('battle.bossAttack.cargaDeVentisca')).toBe('寒風突擊');
      expect(i18n.translate('battle.bossAttack.lanzaDeHielo')).toBe('冰箭連發');
      expect(i18n.translate('battle.bossAttack.estallidoGlacial')).toBe('寒霜衝擊');
      expect(i18n.translate('battle.bossAttack.saltoGlacial')).toBe('冰狼撲擊');
    } else if (locale === 'es') {
      expect(i18n.translate('stage.toyFactory.name')).toBe('Fábrica de juguetes');
    } else {
      for (const key of keys) {
        expect(i18n.translate(key).length).toBeGreaterThan(0);
      }
      expect(i18n.translate('stage.toyFactory.name')).not.toBe('Fábrica de juguetes');
      expect(i18n.translate('battle.bossAttack.novaGelida')).not.toBe('Nova gélida');
      expect(i18n.translate('battle.bossAttack.saltoGlacial')).not.toBe('Salto glacial');
    }
  });

  it('經正式入口生成波次、遠程怪、雙 Mini（卡崙寶寶／卡崙）與 MVP 冰暴騎士，施放招式、續玩並結算勝利', () => {
    const { character, configure, storage } = setup();
    storage.write(SETTINGS_KEY, JSON.stringify({ expandedContent: true }));
    const productionConfig = {
      ...configure(stageId)!,
      seed: 161,
      mapBounds: { width: 9600, height: 11520, spawnX: 4816, spawnY: 6256 },
    } satisfies BattleInitConfig;
    // 固定基準場次的倍率，讓招式、傷害與存檔檢查使用相同的戰鬥條件。
    const config = { ...productionConfig, levelCalibrationOverride: { hp: 1, damage: 1 } };
    const sim = createBattleSimulator();
    expect(sim.init(config).wave).toMatchObject({ stageId, mapId: 'xmas', runLengthMs: 600_000 });
    const start = { ...sim.toSnapshot(0), expNext: 1e12 };

    // 第一波怪物與精英生成
    sim.fromSnapshot({ ...start, time: 44.95 }, config);
    advance(sim, 3500);
    const early = sim.getState().monsters;
    expect(early.length).toBeGreaterThan(0);
    // 新局使用原作 mixPool：整關怪物池聯集都會出現，仍只能是本關的怪物。
    const toyPool = scriptMixPool(stageId);
    expect(early.every(({ defId }) => toyPool.has(defId))).toBe(true);
    expect(early.some(({ elite }) => elite)).toBe(true);

    // 驗證遠程怪物 cruiser（箭矢投射物）與 gazeti（地面預警法陣）沿用原作遠程機制
    const rangedSim = createBattleSimulator();
    rangedSim.init(config);
    const p = rangedSim.getState().player;
    rangedSim.spawnTestMonster({ defId: 'cruiser', x: p.x + 260, y: p.y, hp: 60_000 });
    rangedSim.spawnTestMonster({ defId: 'gazeti', x: p.x - 240, y: p.y, hp: 60_000 });
    let firedArrow = false;
    let sawGazetiTelegraph = false;
    for (let i = 0; i < 80; i++) {
      rangedSim.step(50, idle);
      const state = rangedSim.getState();
      if (state.projectiles.some((proj) => proj.owner === 'monster' && proj.fx === 'fx_arrow')) firedArrow = true;
      if (state.monsters.some((m) => m.defId === 'gazeti' && Boolean(m.telegraph))) sawGazetiTelegraph = true;
      if (firedArrow && sawGazetiTelegraph) break;
    }
    expect(firedArrow).toBe(true);
    expect(sawGazetiTelegraph).toBe(true);

    // 3:30 卡崙寶寶 Mini
    sim.fromSnapshot({ ...start, time: 209.95 }, config);
    expect(advance(sim, 50)).toContainEqual(expect.objectContaining({
      type: 'boss_announce', defId: 'baby_hatii', tier: 'mini',
    }));
    expect(sim.getState().monsters.find(({ defId }) => defId === 'baby_hatii')!.maxHp).toBe(10_592);

    // 6:30 卡崙高階 Mini 與施放新招
    sim.fromSnapshot({ ...start, time: 389.95, nextBoss: 1 }, config);
    expect(advance(sim, 50)).toContainEqual(expect.objectContaining({
      type: 'boss_announce', defId: 'hatii', tier: 'mini',
    }));
    const hatii = sim.getState().monsters.find(({ defId }) => defId === 'hatii')!;
    expect(hatii.maxHp).toBe(16_946);
    sim.fromSnapshot(decodeRunSnapshot(encodeRunSnapshot({
      ...sim.toSnapshot(0),
      player: { x: hatii.x - 160, y: hatii.y },
    }))!, config);
    const hatiiCasts = advance(sim, 6000, 'boss_cast').filter((e) => e.type === 'boss_cast');
    expect(hatiiCasts).toContainEqual(expect.objectContaining({
      type: 'boss_cast',
      nameKey: expect.stringMatching(/Lanza de hielo|Estallido glacial|Salto glacial/u),
    }));

    // 10:00 冰暴騎士 MVP（5,800,000 × 0.95 = 5,510,000）與施放新招
    sim.fromSnapshot({ ...start, time: 599.95, nextBoss: 2 }, config);
    expect(advance(sim, 50)).toContainEqual(expect.objectContaining({
      type: 'boss_announce', defId: 'stormy_knight', tier: 'mvp',
    }));
    expect(sim.getState().wave.mvpEnrageAtMs).toBe(720_000);
    const boss = sim.getState().monsters.find(({ defId }) => defId === 'stormy_knight')!;
    expect(boss.maxHp).toBe(180_055);
    const calibrated = createBattleSimulator();
    calibrated.init(productionConfig);
    calibrated.fromSnapshot({ ...start, time: 599.95, nextBoss: 2 }, productionConfig);
    advance(calibrated, 50);
    const calibratedBoss = calibrated.getState().monsters.find(({ defId }) => defId === boss.defId)!;
    // 基準血量與校準血量各自取整，換算後容許一點血量差。
    expect(Math.abs(calibratedBoss.maxHp - boss.maxHp * 0.023)).toBeLessThanOrEqual(1);

    sim.fromSnapshot(decodeRunSnapshot(encodeRunSnapshot({
      ...sim.toSnapshot(0),
      player: { x: boss.x - 150, y: boss.y },
    }))!, config);
    const knightCasts = advance(sim, 6000, 'boss_cast').filter((e) => e.type === 'boss_cast');
    expect(knightCasts).toContainEqual(expect.objectContaining({
      type: 'boss_cast',
      nameKey: expect.stringMatching(/Ventisca|Nova gélida|Corte vendaval|Carga de ventisca/u),
    }));

    // 快照序列化 → 續玩還原冰暴騎士殘血並擊殺結算
    const snapshot = sim.toSnapshot(0);
    const saved = decodeRunSnapshot(encodeRunSnapshot({
      ...withBossHp(snapshot, 1),
      player: { x: boss.x - 32, y: boss.y },
    }))!;
    const resumed = createBattleSimulator();
    expect(resumed.fromSnapshot(saved, config).monsters).toContainEqual(expect.objectContaining({
      defId: 'stormy_knight', hp: 1, maxHp: 180_055, damage: 154,
    }));
    expect(advance(resumed, 20_000, 'battle_end')).toContainEqual({ type: 'battle_end', victory: true });
    const summary = resumed.getState().summary!;
    expect(summary).toMatchObject({ stageId, victory: true, mvpsDefeated: ['stormy_knight'] });

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [{ provide: LOCAL_STORAGE_PORT, useValue: storage }] });
    const runs = TestBed.inject(RunProgress);
    runs.suspend(character.id, saved);
    expect(runs.read(character.id)?.stage).toBe(stageId);
    runs.settle(character.id, battleRewards(summary));
    expect(JSON.parse(storage.read(CHARACTER_STORAGE_KEY) ?? '[]')[0]).toMatchObject({
      mvpsDefeated: ['goblin_king_t', 'osiris', 'baphomet', 'orc_hero', 'stormy_knight'],
      stagesCleared: [stageId],
    });
    expect(runs.read(character.id)).toBeNull();
  });
});

describe('E6-4 冰暴騎士與卡崙 7 招固定種子驗證（預警、命中效果、冷卻）', () => {
  it('Stormy Knight — Ventisca（暴風雪）：持續緩速漩渦 + 冰霜預警、命中 1/3 冰凍、11 秒冷卻', () => {
    // 距離 600 僅 Ventisca（射程 700）可施放
    const { fight, cast } = findCastAt('stormy_knight', 161, 600, 'Ventisca');
    expect(cast.zones).toHaveLength(1);
    expect(cast.zones[0]).toMatchObject({ style: 'vortex', radius: 270 });
    expect(cast.warnings).toHaveLength(2);
    expect(cast.warnings).toEqual(expect.arrayContaining([
      expect.objectContaining({ kind: 'circle', radius: 270, remainingMs: 1000 }),
      expect.objectContaining({ kind: 'circle', radius: 82, remainingMs: 1100 }),
    ]));

    // t=4000 漩渦第一次持續傷害（0.55×）與緩速（0.35）；t=4100 第一道冰霜命中（1.7×）並附帶 1/3 機率冰凍
    fight.tick(4000);
    expect(fight.hurts).toContain(fight.boss.damage * 0.55);
    expect(fight.slows).toContainEqual({ factor: 0.35, durationMs: undefined });
    fight.tick(4100);
    expect(fight.hurts).toContain(fight.boss.damage * 1.7);
    expect(fight.inflicts).toContainEqual({ statusId: 'freeze', chance: 1 / 3 });

    // 冷卻 11000 ms：13999 不可連放，14000 再度施放
    expect(fight.tick(13_999).casts).toEqual([]);
    expect(fight.tick(14_000).casts).toEqual(['Ventisca']);
  });

  it('Stormy Knight — Nova gélida（冰凍新星）：內外兩段環形預警、命中傷害與 50% 冰凍、9 秒冷卻', () => {
    // 固定種子 161：先於 600 耗掉 Ventisca、450 耗掉 Carga de ventisca，再到 310（介於 300 與 320）鎖定 Nova gélida
    const fight = createBossFight('stormy_knight', 161, 600);
    expect(fight.tick(3000).casts).toEqual(['Ventisca']);
    fight.setDistance(450);
    expect(fight.tick(5200).casts).toEqual(['Carga de ventisca']);
    // Carga de ventisca castLock 1430 ms → 6630 解除，GCD 7400 就緒
    fight.setDistance(310);
    const nova = fight.tick(7400);
    expect(nova.casts).toEqual(['Nova gélida']);
    expect(nova.warnings.some((w) => w.kind === 'ring' && w.innerRadius === 0 && w.radius === 180)).toBe(true);

    // +450 ms 出現外環預警（180–340）
    const outer = fight.tick(7850);
    expect(outer.warnings.some((w) => w.kind === 'ring' && w.innerRadius === 180 && w.radius === 340)).toBe(true);

    // 玩家走進內環（距離 100）：+1050 ms 內環引爆（2.3× 傷害 + 50% 冰凍）
    fight.setDistance(100);
    const hurtsBefore = fight.hurts.length;
    fight.tick(8450);
    expect(fight.hurts.slice(hurtsBefore)).toContain(fight.boss.damage * 2.3);
    expect(fight.inflicts).toContainEqual({ statusId: 'freeze', chance: 0.5 });

    // 驗證 9000 ms 獨立冷卻：先在 14000 / 16200 佔用前兩招，確認 16399 不可重放（GCD 18400 後確認可放）
    fight.setDistance(600);
    expect(fight.tick(14_000).casts).toEqual(['Ventisca']);
    fight.setDistance(450);
    expect(fight.tick(16_200).casts).toEqual(['Carga de ventisca']);
    fight.setDistance(310);
    expect(fight.tick(16_399).casts).toEqual([]);
    expect(fight.tick(18_400).casts).toEqual(['Nova gélida']);
  });

  it('Stormy Knight — Corte vendaval（烈風斬）：扇形預警、2.6× 傷害與擊退、7 秒冷卻', () => {
    const fight = createBossFight('stormy_knight', 7, 120);
    const first = fight.tick(3000);
    expect(first.casts).toEqual(['Corte vendaval']);
    expect(first.warnings).toHaveLength(1);
    expect(first.warnings[0]).toMatchObject({ kind: 'cone', radius: 290, halfAngle: 0.7 });

    // +900 ms 扇形結算（2.6× 傷害），之後 200 ms 內持續擊退玩家
    fight.tick(3900);
    expect(fight.hurts).toEqual([fight.boss.damage * 2.6]);
    const xBeforePush = fight.player.x;
    fight.tick(4100);
    expect(fight.pulls.length).toBeGreaterThan(0);
    expect(fight.player.x).toBeLessThan(xBeforePush - 100);

    // 佔用其餘三招後，確認 Corte vendaval 7000 ms 冷卻（9999 前不可連放，冷卻與施放鎖解除後可再放）
    fight.setDistance(600);
    expect(fight.tick(5200).casts).toEqual(['Ventisca']);
    fight.setDistance(450);
    expect(fight.tick(7400).casts).toEqual(['Carga de ventisca']);
    fight.setDistance(310);
    expect(fight.tick(9600).casts).toEqual(['Nova gélida']);
    expect(fight.tick(9999).casts).toEqual([]);
    fight.setDistance(120);
    expect(fight.tick(11_800).casts).toEqual(['Corte vendaval']);
  });

  it('Stormy Knight — Carga de ventisca（寒風突擊）：直線預警、衝鋒位移、2.5× 傷害與緩速、9 秒冷卻', () => {
    // 先於 600 放掉 Ventisca（CD 11s），再到 450 僅剩 Carga de ventisca（射程 560）可放
    const fight = createBossFight('stormy_knight', 161, 600);
    expect(fight.tick(3000).casts).toEqual(['Ventisca']);
    fight.setDistance(450);
    const charge = fight.tick(5200);
    expect(charge.casts).toEqual(['Carga de ventisca']);
    expect(charge.warnings.some((w) => w.kind === 'line' && w.radius === 560 && w.width === 110)).toBe(true);

    const startX = fight.boss.x;
    const hurtsBefore = fight.hurts.length;
    fight.tick(6150);
    expect(fight.hurts.slice(hurtsBefore)).toContain(fight.boss.damage * 2.5);
    expect(fight.slows).toContainEqual({ factor: 0.4, durationMs: 2000 });
    // 280 ms 衝刺完成，冰暴騎士位移朝向目標
    fight.tick(6430);
    expect(fight.boss.x).toBeLessThan(startX - 400);

    // 9000 ms 冷卻：先讓 Ventisca 在 14000 再次進入冷卻，確認 14199 不可放 Carga de ventisca，14200 可放（受 GCD 限至 16200）
    fight.setDistance(600);
    expect(fight.tick(14_000).casts).toEqual(['Ventisca']);
    fight.setDistance(450);
    expect(fight.tick(14_199).casts).toEqual([]);
    expect(fight.tick(16_200).casts).toEqual(['Carga de ventisca']);
  });

  it('Garm — Lanza de hielo（冰箭連發）：圓形預警連發、1.6× 傷害與緩速、7 秒冷卻', () => {
    // 距離 550 僅 Lanza de hielo（射程 620）可施放
    const { fight, cast } = findCastAt('hatii', 161, 550, 'Lanza de hielo');
    expect(cast.warnings).toHaveLength(1);
    expect(cast.warnings[0]).toMatchObject({ kind: 'circle', radius: 68 });

    // +950 ms 第一發命中目標（1.6× 傷害 + 35% 緩速；RO Cold Bolt 不冰凍）
    fight.tick(3950);
    expect(fight.hurts).toContain(fight.boss.damage * 1.6);
    expect(fight.slows).toContainEqual({ factor: 0.35, durationMs: 1800 });
    expect(fight.inflicts).toEqual([]);

    // 冷卻 7000 ms：9999 不可連放，10000 再度施放
    expect(fight.tick(9999).casts).toEqual([]);
    expect(fight.tick(10_000).casts).toEqual(['Lanza de hielo']);
  });

  it('Garm — Estallido glacial（寒霜衝擊）：周身圓形預警、2.3× 傷害、緩速與殘留寒域、10 秒冷卻', () => {
    // 固定種子 161：先於 550 消耗 Lanza de hielo、400 消耗 Salto glacial，再到 120 僅剩 Estallido glacial
    const fight = createBossFight('hatii', 161, 550);
    expect(fight.tick(3000).casts).toEqual(['Lanza de hielo']);
    fight.setDistance(400);
    expect(fight.tick(6000).casts).toEqual(['Salto glacial']);
    // 等 Salto glacial 落地（7200）與鎖定解除（7500），於 9000（GCD 3000 ms）在 120 距離施放 Estallido glacial
    fight.tick(7500);
    fight.setDistance(120);
    const burst = fight.tick(9000);
    expect(burst.casts).toEqual(['Estallido glacial']);
    expect(burst.warnings.some((w) => w.kind === 'circle' && w.radius === 240)).toBe(true);

    // +1300 ms 引爆：2.3× 傷害 + 50% 緩速 + 留下 3.2 秒寒霜漩渦
    const hurtsBefore = fight.hurts.length;
    const impact = fight.tick(10_300);
    expect(fight.hurts.slice(hurtsBefore)).toContain(fight.boss.damage * 2.3);
    expect(fight.slows).toContainEqual({ factor: 0.5, durationMs: 2400 });
    expect(impact.zones).toHaveLength(1);
    expect(impact.zones[0]).toMatchObject({ style: 'vortex', radius: 220 });

    // 殘留漩渦持續傷害（600 + 300 = 900 ms 後觸發 0.45×）
    fight.tick(11_200);
    expect(fight.hurts).toContain(fight.boss.damage * 0.45);

    // 驗證 10000 ms 冷卻：先佔用 Lanza de hielo（12500，CD 至 19500）與 Salto glacial（15500，CD 至 24500），18999 不可放，19000 僅 Estallido glacial 就緒
    fight.setDistance(550);
    expect(fight.tick(12_500).casts).toEqual(['Lanza de hielo']);
    fight.setDistance(400);
    expect(fight.tick(15_500).casts).toEqual(['Salto glacial']);
    fight.tick(17_000);
    fight.setDistance(120);
    expect(fight.tick(18_999).casts).toEqual([]);
    expect(fight.tick(19_000).casts).toEqual(['Estallido glacial']);
  });

  it('Garm — Salto glacial（冰狼撲擊）：落點圓形預警、騰空跳躍落地、2.4× 傷害與緩速、9 秒冷卻', () => {
    // 先在 550 消耗 Lanza de hielo（CD 7s），再到 400 僅剩 Salto glacial（射程 500）
    const fight = createBossFight('hatii', 161, 550);
    expect(fight.tick(3000).casts).toEqual(['Lanza de hielo']);
    fight.setDistance(400);
    const leap = fight.tick(6000);
    expect(leap.casts).toEqual(['Salto glacial']);
    expect(leap.warnings.some((w) => w.kind === 'circle' && w.radius === 130)).toBe(true);

    // 跳躍飛行段（6780–7200 ms）具高度，+1200 ms 落地造成 2.4× 傷害並緩速，頭目落至目標位置
    const targetX = fight.player.x;
    const midAir = fight.tick(6990);
    expect(midAir.elevation).toBeGreaterThan(0);
    const hurtsBefore = fight.hurts.length;
    fight.tick(7200);
    expect(fight.hurts.slice(hurtsBefore)).toContain(fight.boss.damage * 2.4);
    expect(fight.slows).toContainEqual({ factor: 0.4, durationMs: 2000 });
    expect(Math.abs(fight.boss.x - targetX)).toBeLessThan(1);

    // 9000 ms 冷卻：先在 10000 再次耗掉 Lanza de hielo，確認 14999 不可放 Salto glacial，15000 可放
    fight.setDistance(550);
    expect(fight.tick(10_000).casts).toEqual(['Lanza de hielo']);
    fight.setDistance(400);
    expect(fight.tick(14_999).casts).toEqual([]);
    expect(fight.tick(15_000).casts).toEqual(['Salto glacial']);
  });
});

describe('E6-4 冰暴騎士卡片（4318）與卡崙卡片（4324）實戰掉落、揭曉與裝備效果', () => {
  it('擴充開啟時冰暴騎士掉 4318、卡崙掉 4324（比照頭目機率），關閉擴充完全不掉；揭曉與結算正確顯示', () => {
    const stormy = createRuntimeMonster({
      defId: 'stormy_knight', id: 10, x: 200, y: 200, elapsedSec: 600,
      difficulty: DEFAULT_DIFFICULTY, stageTier: 3, gemExpMult: 1, elite: false,
    })!;
    const garm = createRuntimeMonster({
      defId: 'hatii', id: 11, x: 200, y: 200, elapsedSec: 390,
      difficulty: DEFAULT_DIFFICULTY, stageTier: 3, gemExpMult: 1, elite: false,
    })!;

    let nextId = 1;
    const rollBoss = (monster: typeof stormy, expandedContent: boolean, firstRoll: number) => {
      let step = 0;
      return rollMonsterDeathDrops({
        monster,
        difficulty: DEFAULT_DIFFICULTY,
        stageTier: 3,
        isStory: false,
        isSeason: false,
        elapsedSec: 600,
        lastMeatAtSec: 0,
        playerHp: 100,
        playerMaxHp: 100,
        discovery: 0,
        extraGemChance: 0,
        potionDropMult: 1,
        zenyMult: 1,
        expandedContent,
        rng: () => (step++ === 0 ? firstRoll : 0.99),
        nextPickupId: () => nextId++,
      });
    };

    // 關閉擴充：即使隨機數低於 CARD_DROP_RATE_BOSS 亦完全不掉 4318／4324
    expect(rollBoss(stormy, false, CARD_DROP_RATE_BOSS * 0.5).pickups.filter((p) => p.kind === 'card')).toEqual([]);
    expect(rollBoss(garm, false, CARD_DROP_RATE_BOSS * 0.5).pickups.filter((p) => p.kind === 'card')).toEqual([]);

    // 開啟擴充：未命中頭目掉卡率不掉，命中則各自掉落專屬卡 4318／4324
    expect(rollBoss(stormy, true, CARD_DROP_RATE_BOSS).pickups.filter((p) => p.itemId === 4318)).toEqual([]);
    expect(rollBoss(stormy, true, CARD_DROP_RATE_BOSS * 0.5).pickups.filter((p) => p.kind === 'card')).toEqual([
      expect.objectContaining({ kind: 'card', itemId: 4318 }),
    ]);
    expect(rollBoss(garm, true, CARD_DROP_RATE_BOSS * 0.5).pickups.filter((p) => p.kind === 'card')).toEqual([
      expect.objectContaining({ kind: 'card', itemId: 4324 }),
    ]);

    // 揭曉與結算畫面顯示中文卡名與 expansion/cards/<id>.png
    expect(buildDropRevealItemView(
      { type: 'drop_reveal', id: 'sk', kind: 'card', itemId: 4318, quality: 3 },
      null,
      localeFixtureTranslator('zh-TW'),
      'zh-TW',
    )).toMatchObject({ name: '冰暴騎士卡片', artUrl: 'expansion/cards/4318.png' });

    expect(buildDropRevealItemView(
      { type: 'drop_reveal', id: 'garm', kind: 'card', itemId: 4324, quality: 3 },
      null,
      localeFixtureTranslator('zh-TW'),
      'zh-TW',
    )).toMatchObject({ name: '卡崙卡片', artUrl: 'expansion/cards/4324.png' });

    expect(buildSummaryLootItems(
      { lootGear: [], lootCards: [4318, 4324], lootJewels: [], runBalls: [], lootEggs: [] },
      null,
      localeFixtureTranslator('zh-TW'),
      'zh-TW',
    ).cards).toMatchObject([
      {
        icon: 'expansion/cards/4318.png', title: '冰暴騎士卡片', quality: 3,
        details: ['攻擊時 +20% 機率令目標冰凍'],
      },
      {
        icon: 'expansion/cards/4324.png', title: '卡崙卡片', quality: 3,
        details: ['受到近戰攻擊時 +50% 機率令攻擊者冰凍'],
      },
    ]);
  });

  it('冰凍狀態：怪物停止移動與攻擊、基準時長約 2 秒、受擊不解除，頭目與不死屬性免疫', () => {
    const { character, storage } = setup();
    storage.write(SETTINGS_KEY, JSON.stringify({ expandedContent: true }));
    const cfg = battleConfig(storage, [character], character, 'prontera', DEFAULT_DIFFICULTY, false, false)!;

    // 1. 冰凍怪物在射程外不會朝玩家移動，時間隨步進遞減
    const freezeSim = createBattleSimulator();
    freezeSim.init({ ...cfg, seed: 163 });
    const p = freezeSim.getState().player;
    const distantId = freezeSim.spawnTestMonster({
      defId: 'poring',
      x: p.x + 260,
      y: p.y,
      hp: 999_999,
      statuses: { freezeMs: 2000 },
    })!;
    const meleeId = freezeSim.spawnTestMonster({
      defId: 'poring',
      x: p.x + 10,
      y: p.y,
      hp: 999_999,
      statuses: { freezeMs: 2000 },
    })!;
    const hpBefore = freezeSim.getState().player.hp;
    const distantBefore = freezeSim.getState().monsters.find((m) => m.id === distantId)!;
    // 推進 400 ms：遠方冰凍怪完全不移動、貼身冰凍怪不發動近戰攻擊、freezeMs 約剩 1600 ms
    advance(freezeSim, 400);
    const distantAfter = freezeSim.getState().monsters.find((m) => m.id === distantId)!;
    expect(distantAfter.x).toBe(distantBefore.x);
    expect(distantAfter.y).toBe(distantBefore.y);
    expect(freezeSim.getState().player.hp).toBe(hpBefore);
    expect(distantAfter.statuses.freezeMs).toBeGreaterThan(1500);
    expect(distantAfter.statuses.freezeMs).toBeLessThanOrEqual(1650);

    // 2. 受擊不解除冰凍（與睡眠不同）：貼身怪物受到直接傷害後，freezeMs 仍 > 0
    const meleeBefore = freezeSim.getState().monsters.find((m) => m.id === meleeId)!;
    let damagedWhileFrozen = meleeBefore.hp < 999_999 && meleeBefore.statuses.freezeMs > 0;
    for (let i = 0; i < 30 && !damagedWhileFrozen; i++) {
      freezeSim.step(50, idle);
      const m = freezeSim.getState().monsters.find((x) => x.id === meleeId);
      if (m && m.hp < 999_999 && m.statuses.freezeMs > 0) {
        damagedWhileFrozen = true;
      }
    }
    expect(damagedWhileFrozen).toBe(true);
  });

  it('4318 冰暴騎士卡片（20% 攻擊冰凍）與 4324 卡崙卡片（僅近戰 50% 反凍）照 RO 實作，無捏造加成且頭目／不死免疫', async () => {
    const buildSim = (
      cards: { weapon?: number[]; armor?: number[] },
      expandedContent: boolean,
      rng?: () => number,
    ) => {
      const { character, storage } = setup();
      storage.write(SETTINGS_KEY, JSON.stringify({ expandedContent }));
      const stash = JSON.parse(storage.read(ACCOUNT_STASH_STORAGE_KEY)!) as {
        inventory: Array<{ uid: string; itemId: number; quality: number; tier: number; refine: number; cards: number[]; jewels: string[]; affixes: Array<{ stat: string; value: number }> }>;
      };
      for (const item of stash.inventory) {
        item.cards = [];
        if (item.uid === 'test-weapon' && cards.weapon) item.cards = cards.weapon;
        if (item.uid === 'test-armor' && cards.armor) item.cards = cards.armor;
      }
      storage.write(ACCOUNT_STASH_STORAGE_KEY, JSON.stringify(stash));
      const computed = computeBattleStats({
        character,
        stash: normalizeAccountStash({ inventory: stash.inventory }),
        runLevel: 1,
        passives: {},
        runItems: {},
        expandedContent,
      });
      const cfg = battleConfig(storage, [character], character, 'prontera', DEFAULT_DIFFICULTY, false, false)!;
      const sim = createBattleSimulator();
      sim.init({ ...cfg, seed: 163, ...(rng ? { rng } : {}) });
      return { sim, computed };
    };

    // 確認兩張卡沒有額外捏造數值（無 areaMult / stunChance / damageReduction / armor / defenseModifiers）
    const baseStats = buildSim({}, true).computed;
    const bothStats = buildSim({ weapon: [4318], armor: [4324] }, true).computed;
    expect(bothStats.stats.stunChance).toBe(baseStats.stats.stunChance);
    expect(bothStats.stats.areaMult).toBe(baseStats.stats.areaMult);
    expect(bothStats.stats.damageReduction).toBe(baseStats.stats.damageReduction);
    expect(bothStats.stats.armor).toBe(baseStats.stats.armor);
    expect(bothStats.loadout.expandedDefenseModifiers).toEqual([]);
    expect(bothStats.loadout.expandedStatusInflictors).toEqual([
      expect.objectContaining({ statusId: 'freeze', chance: 0.2 }),
    ]);
    expect(bothStats.loadout.expandedStatusOnHitTaken).toEqual([
      expect.objectContaining({ statusId: 'freeze', chance: 0.5, melee: true }),
    ]);

    // 1. 冰暴騎士卡片（4318）：攻擊一般非不死怪觸發 20% 冰凍（持續約 2.0 s），頭目與不死怪免疫
    const hitWithStormy = (defId: string) => {
      const { sim } = buildSim({ weapon: [4318] }, true, () => 0.1);
      const p = sim.getState().player;
      const id = sim.spawnTestMonster({ defId, x: p.x + 20, y: p.y, hp: 500_000 })!;
      let peakFreeze = 0;
      let tookHit = false;
      for (let i = 0; i < 40; i++) {
        sim.step(50, idle);
        const mob = sim.getState().monsters.find((m) => m.id === id);
        if (mob) {
          if (mob.hp < 500_000) tookHit = true;
          peakFreeze = Math.max(peakFreeze, mob.statuses.freezeMs);
        }
        if (peakFreeze >= 1900) break;
      }
      return { tookHit, peakFreeze };
    };
    const skPoring = hitWithStormy('poring');
    expect(skPoring.tookHit).toBe(true);
    expect(skPoring.peakFreeze).toBeGreaterThanOrEqual(1900);

    const skZombie = hitWithStormy('zombie');
    expect(skZombie.tookHit).toBe(true);
    expect(skZombie.peakFreeze).toBe(0);

    const skBoss = hitWithStormy('eclipse');
    expect(skBoss.tookHit).toBe(true);
    expect(skBoss.peakFreeze).toBe(0);

    // 2. 卡崙卡片（4324）：近戰命中玩家時 50% 反凍一般怪，頭目與不死怪免疫
    const meleeHitWithGarm = (defId: string) => {
      const { sim } = buildSim({ armor: [4324] }, true, () => 0.1);
      const p = sim.getState().player;
      const startHp = p.hp;
      const id = sim.spawnTestMonster({ defId, x: p.x + 6, y: p.y, hp: 500_000 })!;
      let peakFreeze = 0;
      let playerHit = false;
      for (let i = 0; i < 40; i++) {
        sim.step(50, idle);
        if (sim.getState().player.hp < startHp) playerHit = true;
        const mob = sim.getState().monsters.find((m) => m.id === id);
        if (mob) peakFreeze = Math.max(peakFreeze, mob.statuses.freezeMs);
        if (peakFreeze >= 1800) break;
      }
      return { playerHit, peakFreeze };
    };
    const gmPoring = meleeHitWithGarm('poring');
    expect(gmPoring.playerHit).toBe(true);
    expect(gmPoring.peakFreeze).toBeGreaterThanOrEqual(1800);

    const gmZombie = meleeHitWithGarm('zombie');
    expect(gmZombie.playerHit).toBe(true);
    expect(gmZombie.peakFreeze).toBe(0);

    const gmBoss = meleeHitWithGarm('baby_hatii');
    expect(gmBoss.playerHit).toBe(true);
    expect(gmBoss.peakFreeze).toBe(0);

    // 3. 卡崙卡片（4324）：遠程攻擊（cruiser 箭矢）命中玩家時不觸發反凍
    const { sim: garmRanged } = buildSim({ armor: [4324] }, true, () => 0.1);
    const grP = garmRanged.getState().player;
    const archerId = garmRanged.spawnTestMonster({ defId: 'cruiser', x: grP.x + 260, y: grP.y, hp: 500_000 })!;
    let tookRangedDamage = false;
    const startHp = grP.hp;
    for (let i = 0; i < 120; i++) {
      garmRanged.step(50, idle);
      if (garmRanged.getState().player.hp < startHp) {
        tookRangedDamage = true;
        break;
      }
    }
    expect(tookRangedDamage).toBe(true);
    expect(garmRanged.getState().monsters.find((m) => m.id === archerId)?.statuses.freezeMs ?? 0).toBe(0);

    // 4. 關閉擴充時：不查詢、不耗 RNG（裝 4318+4324 與空插槽的 RNG 消耗次數完全一致）
    const runOffRngSteps = (cards: { weapon?: number[]; armor?: number[] }) => {
      const inner = createMulberry32(999);
      let calls = 0;
      const countedRng = () => {
        calls++;
        return inner();
      };
      const { sim } = buildSim(cards, false, countedRng);
      const p = sim.getState().player;
      const mId = sim.spawnTestMonster({ defId: 'poring', x: p.x + 8, y: p.y, hp: 500_000 })!;
      for (let i = 0; i < 40; i++) sim.step(50, idle);
      const mob = sim.getState().monsters.find((m) => m.id === mId)!;
      return { calls, freezeMs: mob.statuses.freezeMs, mobHp: mob.hp, playerHp: sim.getState().player.hp };
    };
    const offEmpty = runOffRngSteps({});
    const offCards = runOffRngSteps({ weapon: [4318], armor: [4324] });
    expect(offCards).toEqual(offEmpty);
    expect(offCards.freezeMs).toBe(0);
  });
});

describe('E6-4 頭目招式施加玩家冰凍（E3 抗性、艾草麻糬、連續硬控免疫與 Lanza de hielo 不冰凍）', () => {
  /** 建立驗證首領冰凍效果的模擬器。 */
  function initBossFreezeSim(options: {
    readonly bossId: 'stormy_knight' | 'hatii';
    readonly distance: number;
    readonly int?: number;
    readonly luk?: number;
    readonly runItems?: readonly (readonly [string, { readonly item: string; readonly vals: readonly number[]; readonly quality: number }])[];
    readonly rngValue: number;
  }) {
    const { character, storage } = setup();
    storage.write(SETTINGS_KEY, JSON.stringify({ expandedContent: true }));
    const customChar = {
      ...character,
      equipped: { armor: 'test-tank-armor' },
      stats: {
        str: 10,
        agi: 0,
        vit: 10,
        int: options.int ?? 0,
        dex: 0,
        luk: options.luk ?? 0,
      },
    };
    storage.write(CHARACTER_STORAGE_KEY, JSON.stringify([customChar]));
    storage.write(ACCOUNT_STASH_STORAGE_KEY, JSON.stringify({
      inventory: [{
        uid: 'test-tank-armor',
        itemId: 2311,
        quality: 0,
        tier: 1,
        refine: 0,
        cards: [],
        jewels: [],
        affixes: [{ stat: 'maxHp', value: 20_000 }, { stat: 'armor', value: 100 }],
      }],
    }));
    const cfg = battleConfig(storage, [customChar], customChar, 'prontera', DEFAULT_DIFFICULTY, false, false)!;
    const sim = createBattleSimulator();
    const initConfig: BattleInitConfig = {
      ...cfg,
      // 冰凍邊界測試必須固定每次擲骰，使用不含狩獵亂數流的舊版快照。
      hunt: undefined,
      seed: 165,
      rng: () => options.rngValue,
      mapBounds: { width: 9600, height: 11520, spawnX: 4816, spawnY: 6256 },
    };
    sim.init(initConfig);
    const baseSnap = sim.toSnapshot(0);
    const snap = {
      ...baseSnap,
      expNext: 1e12,
      runItems: options.runItems ?? baseSnap.runItems,
    };
    sim.fromSnapshot(snap, initConfig);
    const p = sim.getState().player;
    sim.spawnTestMonster({ defId: options.bossId, x: p.x + options.distance, y: p.y, hp: 5_000_000 });
    return sim;
  }

  it('Ventisca 命中低抗性玩家觸發 E3 冰凍，未命中不凍，高抗性與艾草麻糬降低冰凍機率', () => {
    // 1. 低抗性（INT 0 / LUK 0）玩家站原地吃 Ventisca（初始距離 780 → 2.5s 後進至 ~600 僅 Ventisca 可放；rng=0.2 < 1/3 → 觸發冰凍）
    const hitSim = initBossFreezeSim({ bossId: 'stormy_knight', distance: 1000, int: 0, luk: 0, rngValue: 0.2 });
    let hitSawVentisca = false;
    let frozeHit = false;
    let freezeDurationMs = 0;
    for (let i = 0; i < 200; i++) {
      hitSim.step(50, idle);
      if (hitSim.drainEvents().some((e) => e.type === 'boss_cast' && e.nameKey === 'Ventisca')) hitSawVentisca = true;
      const freeze = hitSim.getState().player.statuses?.find((s) => s.id === 'freeze');
      if (freeze && freeze.remainingMs > 0) {
        frozeHit = true;
        freezeDurationMs = freeze.durationMs;
        break;
      }
    }
    expect(hitSawVentisca).toBe(true);
    expect(frozeHit).toBe(true);
    expect(freezeDurationMs).toBeGreaterThanOrEqual(1900);

    // 2. 未命中不凍：玩家於 Ventisca 施放後立刻垂直移開（走出第一道半徑 82 落點），1100 ms 引爆後不被冰凍
    const dodgeSim = initBossFreezeSim({ bossId: 'stormy_knight', distance: 1000, int: 0, luk: 0, rngValue: 0.05 });
    let sawCast = false;
    let stepsAfterCast = 0;
    let frozeWhileDodging = false;
    for (let i = 0; i < 200; i++) {
      dodgeSim.step(50, sawCast ? { moveX: 0, moveY: 1 } : idle);
      const evts = dodgeSim.drainEvents();
      if (evts.some((e) => e.type === 'boss_cast' && e.nameKey === 'Ventisca')) sawCast = true;
      if (dodgeSim.getState().player.statuses?.some((s) => s.id === 'freeze')) {
        frozeWhileDodging = true;
        break;
      }
      if (sawCast && ++stepsAfterCast >= 24) break;
    }
    expect(sawCast).toBe(true);
    expect(frozeWhileDodging).toBe(false);

    // 3. INT 抗性降低機率：INT=50 使抗性 50% → Ventisca 有效機率 = (1/3)*0.5 ≈ 0.167，故 rng=0.2 被抵抗不凍
    const intResistSim = initBossFreezeSim({ bossId: 'stormy_knight', distance: 1000, int: 50, luk: 0, rngValue: 0.2 });
    let intSawVentisca = false;
    let frozeWithInt = false;
    for (let i = 0; i < 200; i++) {
      intResistSim.step(50, idle);
      if (intResistSim.drainEvents().some((e) => e.type === 'boss_cast' && e.nameKey === 'Ventisca')) intSawVentisca = true;
      if (intResistSim.getState().player.statuses?.some((s) => s.id === 'freeze')) {
        frozeWithInt = true;
        break;
      }
    }
    expect(intSawVentisca).toBe(true);
    expect(frozeWithInt).toBe(false);

    // 4. 艾草麻糬（d_mugwort_mochi，statusResist 0.50）：有效機率 = (1/3)*0.5 ≈ 0.167，同樣在 rng=0.2 下抵抗冰凍
    const mochiSim = initBossFreezeSim({
      bossId: 'stormy_knight',
      distance: 1000,
      int: 0,
      luk: 0,
      runItems: [['dish', { item: 'd_mugwort_mochi', vals: [0.5], quality: 3 }]],
      rngValue: 0.2,
    });
    let mochiSawVentisca = false;
    let frozeWithMochi = false;
    for (let i = 0; i < 200; i++) {
      mochiSim.step(50, idle);
      if (mochiSim.drainEvents().some((e) => e.type === 'boss_cast' && e.nameKey === 'Ventisca')) mochiSawVentisca = true;
      if (mochiSim.getState().player.statuses?.some((s) => s.id === 'freeze')) {
        frozeWithMochi = true;
        break;
      }
    }
    expect(mochiSawVentisca).toBe(true);
    expect(frozeWithMochi).toBe(false);
  });

  it('冰凍打破或結束後進入 E3 連續硬控免疫期，期間內再中 Ventisca 落點不會立刻重複冰凍', () => {
    const sim = initBossFreezeSim({ bossId: 'stormy_knight', distance: 1000, int: 0, luk: 0, rngValue: 0.05 });
    let firstFroze = false;
    let brokeIntoImmunity = false;
    let refrozeDuringImmunity = false;

    for (let i = 0; i < 220; i++) {
      sim.step(50, idle);
      const statuses = sim.getState().player.statuses ?? [];
      const frozen = statuses.some((s) => s.id === 'freeze');
      if (!firstFroze && frozen) {
        firstFroze = true;
      } else if (firstFroze && !brokeIntoImmunity && !frozen) {
        // 首次冰凍因後續落點／漩渦傷害打破或到期解除，確認已寫入 freeze 硬控免疫倒數
        const snap = sim.toSnapshot(0);
        if ((snap.playerStatusImmunityMs?.['freeze'] ?? 0) > 0) {
          brokeIntoImmunity = true;
        }
      } else if (brokeIntoImmunity) {
        const snap = sim.toSnapshot(0);
        if ((snap.playerStatusImmunityMs?.['freeze'] ?? 0) > 0 && frozen) {
          refrozeDuringImmunity = true;
          break;
        }
      }
    }
    expect(firstFroze).toBe(true);
    expect(brokeIntoImmunity).toBe(true);
    expect(refrozeDuringImmunity).toBe(false);
  });

  it('卡崙 Lanza de hielo（冰箭連發）命中低抗性玩家只造成傷害與緩速，不會觸發冰凍', () => {
    // 初始距離 800 → 走近至 ~580 僅 Lanza de hielo（射程 620）可施放；rng=0.01 極低但仍不得冰凍
    const sim = initBossFreezeSim({ bossId: 'hatii', distance: 800, int: 0, luk: 0, rngValue: 0.01 });
    const startHp = sim.getState().player.hp;
    let sawColdBolt = false;
    let tookDamage = false;
    let froze = false;
    for (let i = 0; i < 140; i++) {
      sim.step(50, idle);
      const evts = sim.drainEvents();
      if (evts.some((e) => e.type === 'boss_cast' && e.nameKey === 'Lanza de hielo')) sawColdBolt = true;
      if (sim.getState().player.hp < startHp) tookDamage = true;
      if (sim.getState().player.statuses?.some((s) => s.id === 'freeze')) froze = true;
    }
    expect(sawColdBolt).toBe(true);
    expect(tookDamage).toBe(true);
    expect(froze).toBe(false);
  });
});

describe('E6-4 冰暴騎士與卡崙卡片四語系（補充確認）', () => {
  it('四語系驗證兩條 RO 效果文字與卡名', async () => {
    TestBed.resetTestingModule();
    const i18n = TestBed.inject(TranslateService);
    for (const locale of ['zh-TW', 'en', 'pt-BR', 'ja', 'es'] as const) {
      await i18n.setLocale(locale);
    await i18n.preloadDomains(['stage', 'map', 'monster', 'battle', 'card']);
      const skText = i18n.translate('card.4318.effect.1');
      const garmText = i18n.translate('card.4324.effect.1');
      expect(skText).toContain('20');
      expect(garmText).toContain('50');
      if (locale !== 'es') {
        expect(skText).not.toBe('+20% de probabilidad de congelar al golpear');
        expect(garmText).not.toBe('+50% de probabilidad de congelar al atacante cuerpo a cuerpo');
      }
      if (locale === 'zh-TW') {
        expect(skText).toBe('攻擊時 +20% 機率令目標冰凍');
        expect(garmText).toBe('受到近戰攻擊時 +50% 機率令攻擊者冰凍');
      }
    }
  });
});
