import { normalizeAccountStash } from '../inventory/account-stash';
import { createCharacter, DEFAULT_CHARACTER_LOOK } from '../characters/character.rules';
import { initialStats } from '../characters/character-growth.rules';
import { DEFAULT_DIFFICULTY } from '../difficulty/difficulty.catalog';
import { describe, expect, it } from 'vitest';

import { bossTreeSnapshotSchema } from './boss-tree-snapshot';
import { createBattleSimulator } from '../runtime/battle-simulator';

const PLAYER = { x: 1100, y: 1100 };
const ECHO = 'Ecos del sepulcro';
const WINGS = 'Alas de sombra';
const RINGS = 'Anillos de la tumba';

/** 透過正式續玩入口重建頭目，只讓指定招式先完成冷卻。 */
function engage(defId: string, nameKey: string, distance: number, bossUp: 0 | 1 = 1, seed = 42) {
  const config = {
    character: createCharacter({
      name: 'Pyramid', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats(),
    }, { id: 'pyramid-bosses', createdAt: 1, characters: [] }),
    stash: normalizeAccountStash({}),
    difficulty: { ...DEFAULT_DIFFICULTY, bossUp },
    stageId: 'pyramid',
    mapBounds: { width: 2400, height: 2400, spawnX: PLAYER.x, spawnY: PLAYER.y },
    seed,
    rng: () => 0.5,
    // 只驗證頭目招式：固定不啟用 mixPool，避免環境生成影響時間軸。
    stageMixPoolRules: false,
  };
  const sim = createBattleSimulator();
  sim.init(config);
  const snapshot = {
    ...sim.toSnapshot(0), time: 180, nextBoss: 3, expNext: 1e12, player: PLAYER,
    bosses: [{
      id: defId, x: PLAYER.x - distance, y: PLAYER.y, hp: 100_000, maxHp: 100_000,
      combat: { v: 1, gcd: 0, cooldowns: [] },
    }],
  };
  sim.fromSnapshot(snapshot, config);
  sim.step(25, { moveX: 0, moveY: 0 });
  const saved = sim.toSnapshot(0);
  const boss = saved.bosses[0]!;
  const tree = bossTreeSnapshotSchema.parse(boss['bossTree']);
  const combat = boss['combat'] as { cooldowns: { skill: string }[] };
  const skills = combat.cooldowns.map(({ skill }) => skill);
  sim.fromSnapshot({
    ...saved,
    bosses: [{
      ...boss,
      bossTree: {
        ...tree, globalReadyAt: 0,
        readyAt: skills.map((skill) => skill === nameKey ? 0 : tree.born + 300_000),
      },
    }],
  }, config);
  sim.drainEvents();
  const current = () => sim.getState().monsters.find((monster) => monster.defId === defId)!;
  const advance = (ms: number) => {
    for (let elapsed = 0; elapsed < ms; elapsed += 25) {
      sim.step(Math.min(ms - elapsed, 25), { moveX: 0, moveY: 0 });
    }
    return sim.drainEvents();
  };
  return { sim, current, advance, skills };
}

describe('金字塔的強化頭目招式', () => {
  it('墓穴迴響依序畫出三個圓形與兩道連線，重疊區只結算一次固定傷害', () => {
    const { sim, current, advance } = engage('ghostring', ECHO, 280);
    const hp = sim.getState().player.hp;
    const maxHp = sim.getState().player.maxHp;
    expect(advance(25)).toContainEqual(expect.objectContaining({ type: 'boss_cast', nameKey: ECHO }));
    expect(current().bossTelegraphs).toEqual([
      expect.objectContaining({ kind: 'circle', ...PLAYER, radius: 75, totalMs: 1300, tint: 'tier3' }),
    ]);
    advance(900);
    const warnings = current().bossTelegraphs!;
    expect(warnings.map(({ kind }) => kind)).toEqual(['circle', 'circle', 'line', 'circle', 'line']);
    expect(warnings.filter(({ kind }) => kind === 'line')).toEqual([
      expect.objectContaining({ width: 42, radius: 240, totalMs: 1300, tint: 'tier3' }),
      expect.objectContaining({ width: 42, radius: 240, totalMs: 1300, tint: 'tier3' }),
    ]);
    advance(375);
    expect(sim.getState().player.hp).toBe(hp);
    const impact = advance(25);
    expect(impact).toContainEqual(expect.objectContaining({
      type: 'fx', sprite: 'fx_pyramid_blackbubble', spriteOptions: { scale: 75 / 80, playbackRate: 1 },
    }));
    expect(hp - sim.getState().player.hp).toBeCloseTo(maxHp * 0.3, 0);
    const damagedHp = sim.getState().player.hp;
    advance(900);
    expect(sim.getState().player.hp).toBe(damagedHp);
  });

  it('暗影之翼用兩個 540 半徑扇形留出 42 度安全區，命中時播放六個泡泡', () => {
    const { advance, current } = engage('deviling', WINGS, 300);
    expect(advance(25)).toContainEqual(expect.objectContaining({ type: 'boss_cast', nameKey: WINGS }));
    const [first, second] = current().bossTelegraphs!;
    expect(first).toMatchObject({ kind: 'cone', radius: 540, totalMs: 1500, tint: 'tier3' });
    expect(second).toMatchObject({ kind: 'cone', radius: 540, totalMs: 1500, tint: 'tier3' });
    if (first?.kind !== 'cone' || second?.kind !== 'cone') throw Error('暗影之翼缺少扇形');
    expect(first.angle - first.halfAngle).toBeCloseTo(-Math.PI / 2);
    expect(second.angle + second.halfAngle).toBeCloseTo(Math.PI / 2);
    expect(second.angle - second.halfAngle - first.angle - first.halfAngle).toBeCloseTo(42 * Math.PI / 180);
    expect(advance(1475).filter((event) => event.type === 'fx' && event.sprite)).toHaveLength(0);
    const impact = advance(25);
    expect(impact.filter((event) => event.type === 'fx' && event.sprite === 'fx_pyramid_blackbubble')).toHaveLength(6);
  });

  it('墓穴環陣每隔 1200 ms 往外畫一環，邊界外的後續環不會命中', () => {
    const { sim, advance, current } = engage('osiris', RINGS, 105);
    const hp = sim.getState().player.hp;
    const maxHp = sim.getState().player.maxHp;
    const { x, y } = current();
    const origin = { x, y };
    expect(advance(25)).toContainEqual(expect.objectContaining({ type: 'boss_cast', nameKey: RINGS }));
    expect(current().bossTelegraphs).toEqual([
      expect.objectContaining({ kind: 'ring', ...origin, innerRadius: 0, radius: 140, totalMs: 1500, tint: 'tier3' }),
    ]);
    advance(1200);
    expect(current().bossTelegraphs?.[1]).toMatchObject({ ...origin, innerRadius: 140, radius: 280 });
    advance(300);
    expect(hp - sim.getState().player.hp).toBeCloseTo(maxHp * 0.3, 0);
    const damagedHp = sim.getState().player.hp;
    advance(900);
    expect(current().bossTelegraphs?.[1]).toMatchObject({ ...origin, innerRadius: 280, radius: 420 });
    advance(1500);
    expect(sim.getState().player.hp).toBe(damagedHp);
  });

  it.each([['ghostring', ECHO], ['deviling', WINGS], ['osiris', RINGS]])(
    '%s 關閉更強的首領時維持一般招式',
    (defId, nameKey) => {
      const { skills, advance } = engage(defId, nameKey, 200, 0);
      expect(skills.length).toBeGreaterThan(0);
      expect(skills).not.toContain(nameKey);
      expect(advance(300)).not.toContainEqual(expect.objectContaining({ type: 'boss_cast', nameKey }));
    },
  );
});
