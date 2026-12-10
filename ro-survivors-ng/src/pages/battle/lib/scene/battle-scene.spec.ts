import { battlePlayerDirection, battlePlayerAction, loadBattlePaperdollAppearance } from '../actors/battle-player-visuals';
import { monsterScale, monsterBaseTint, monsterFrame, monsterStatusVisual, monsterSpriteTint } from '../actors/battle-monster-visuals';
import { describe, expect, it, vi } from 'vitest';
import { normalizeCharacter } from '@entities/character';
import type { GearInstance } from '@entities/account-stash';
import { COSMETIC_HIDE } from '@entities/cosmetics';
import { getRarityByIndex } from '@entities/item';
import { MonsterTier } from '@entities/monster';
import { buildPaperdollLook } from '@features/manage-cosmetics';
import type { AssetManifest, PaperdollEquipmentAssets, SpriteAsset } from '@shared/lib/assets';
import {
} from './battle-scene';
import { damageNumberColor } from '../damage-numbers/critical-number-style';
import { bossZoneOpacity, telegraphOpacity } from '../encounters/battle-boss-visuals';
import { shakeOffset } from './battle-camera';
import { pickupBeamColor } from '../pickups/battle-pickup-visuals';
import type { BattleMonsterState } from '../../model/battle-state';

/** 建立可覆寫動作、朝向與縮放的場上怪物。 */
function monster(overrides: Partial<BattleMonsterState>): BattleMonsterState {
  return {
    id: 1,
    defId: 'poring',
    name: 'Poring',
    sprite: 'poring',
    tier: 'normal',
    elite: false,
    enraged: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    facingX: 1,
    radius: 14,
    scale: 1,
    hp: 10,
    maxHp: 10,
    speed: 1,
    damage: 1,
    exp: 1,
    hitFlashMs: 0,
    attackCooldownMs: 0,
    statuses: {
      poisonMs: 0, poisonStacks: 0, poisonDps: 0, burnMs: 0, burnDps: 0,
      bleedMs: 0, bleedDps: 0, slowMs: 0, slowFactor: 1, stunMs: 0,
      freezeMs: 0, petrifyMs: 0, vulnMs: 0, vulnMult: 1, markedMs: 0,
    },
    ...overrides,
  };
}

describe('battle-scene 純規則', () => {
  it('怪物只套用生成時已確定的顯示倍率', () => {
    expect(monsterScale(monster({}))).toBeCloseTo(1);
    expect(monsterScale(monster({ elite: true, scale: 1.35 }))).toBeCloseTo(1.35);
    expect(monsterScale(monster({ tier: 'mvp', scale: 1.5 }))).toBeCloseTo(1.5);
    expect(monsterScale(monster({ tier: 'mini', scale: 2.8 }))).toBeCloseTo(2.8);
  });

  it('羅達蛙向東移動時使用圖集第六方向，依原作步行週期選影格', () => {
    const dirs = Array.from({ length: 8 }, (_, dir) =>
      Array.from({ length: 14 }, (_, frame) => dir * 14 + frame));
    const frames = Array.from({ length: 112 }, (_, frame) => [frame, 0, 24, 24, 12, 20]);
    const asset = {
      data: { frames, actions: { walk: { dirs, delay: 38 } } },
    } as unknown as SpriteAsset;
    const frog = monster({ defId: 'roda_frog', sprite: 'roda_frog', vx: 78 });
    expect(monsterFrame(asset, frog, 0)?.x).toBe(84);
    expect(monsterFrame(asset, frog, 39)?.x).toBe(85);
  });

  it('telegraphOpacity：越接近結束越濃', () => {
    expect(telegraphOpacity(1000, 1000)).toBeCloseTo(0.25);
    expect(telegraphOpacity(0, 1000)).toBeCloseTo(0.75);
    expect(telegraphOpacity(500, 0)).toBe(0);
  });

  it('頭目預警及火區在特效透明度為 0 時仍維持原強度', () => {
    const zone = { id: 1, x: 200, y: 300, radius: 48, style: 'fire', totalMs: 2000, remainingMs: 1000 } as const;
    expect(bossZoneOpacity(zone, 0)).toBeCloseTo(0.55);
    expect(bossZoneOpacity(zone, 1)).toBeCloseTo(0.55);
    expect(bossZoneOpacity({ ...zone, style: 'poison' }, 0)).toBe(0);
  });

  it('shakeOffset：無震幅時為零', () => {
    expect(shakeOffset(0, 0)).toEqual({ x: 0, y: 0 });
  });

  it('shakeOffset：震幅夾在合理範圍', () => {
    const offset = shakeOffset(100, 24);
    expect(Math.abs(offset.x)).toBeLessThanOrEqual(24);
    expect(Math.abs(offset.y)).toBeLessThanOrEqual(24);
  });

  it('damageNumberColor：爆擊金、毒紫、玩家受擊紅、一般白', () => {
    expect(damageNumberColor({ type: 'heal', x: 0, y: 0, amount: 1 })).toBe('#00ff00');
    expect(
      damageNumberColor({ type: 'damage', x: 0, y: 0, amount: 1, crit: true, isPlayerTarget: false, skillId: 'a' }),
    ).toBe('#ffd24a');
    expect(
      damageNumberColor({ type: 'damage', x: 0, y: 0, amount: 1, crit: false, isPlayerTarget: true, skillId: 'a' }),
    ).toBe('#ff0000');
    expect(damageNumberColor({
      type: 'damage', x: 0, y: 0, amount: 1, crit: false, isPlayerTarget: true, skillId: 'a', status: 'poison',
    })).toBe('#ff0000');
  });

  it('菁英加金色。未設定光暈色的小頭目與 MVP 沿用圖集顏色', () => {
    expect(monsterBaseTint(monster({ defId: 'roda_frog', elite: true }))).toBe(0xffe9a0);
    expect(monsterBaseTint(monster({ defId: 'toad', tier: MonsterTier.Mini }))).toBe(0xffffff);
    expect(monsterBaseTint(monster({ defId: 'mastering', tier: MonsterTier.Mvp }))).toBe(0xffffff);
    expect(monsterBaseTint(monster({ defId: 'tarou_bite', tier: MonsterTier.Mini }))).toBe(0xff9b93);
    expect(monsterBaseTint(monster({ defId: 'gef_argiope', tier: MonsterTier.Mini }))).toBe(11571400);
  });

  it('精靈閃白與受擊色蓋過冰凍。狀態解除後恢復菁英底色', () => {
    const baseTint = 0xffe9a0;
    const frozen = monster({ statuses: { ...monster({}).statuses, freezeMs: 150, slowMs: 500 } });
    const status = monsterStatusVisual(frozen.statuses);
    expect(monsterSpriteTint(baseTint, { ...frozen, hitFlashMs: 120 }, status, true)).toBe(0xffffff);
    expect(monsterSpriteTint(baseTint, { ...frozen, hitFlashMs: 80 }, status, false)).toBe(0xff7070);
    expect(monsterSpriteTint(baseTint, frozen, status, false)).toBe(0x9fd8ff);
    expect(monsterSpriteTint(baseTint, monster({}), null, false)).toBe(baseTint);
  });

  it('battlePlayerDirection：依原作 pU 八方向表對應移動與面向', () => {
    expect(battlePlayerDirection({ vx: 0, vy: 1, facingX: 1, facingY: 0, moving: true })).toBe(0);
    expect(battlePlayerDirection({ vx: -1, vy: 0, facingX: 1, facingY: 0, moving: true })).toBe(2);
    expect(battlePlayerDirection({ vx: 0, vy: -1, facingX: 1, facingY: 0, moving: true })).toBe(4);
    expect(battlePlayerDirection({ vx: 1, vy: 0, facingX: 0, facingY: 1, moving: true })).toBe(6);
    expect(battlePlayerDirection({ vx: 0, vy: 0, facingX: 0, facingY: -1, moving: false })).toBe(4);
  });

  it('battlePlayerAction：依死亡、攻擊、施法、移動與手持裝備決定動作', () => {
    expect(battlePlayerAction({ dead: true, attackAnimMs: 100, castAnimMs: 0, moving: true })).toBe('dead');
    expect(battlePlayerAction({ dead: false, attackAnimMs: 120, castAnimMs: 0, moving: true })).toBe('attack');
    expect(battlePlayerAction({ dead: false, attackAnimMs: 0, castAnimMs: 80, moving: false })).toBe('cast');
    expect(battlePlayerAction({ dead: false, attackAnimMs: 0, castAnimMs: 0, moving: true })).toBe('walk');
    expect(battlePlayerAction({ dead: false, attackAnimMs: 0, castAnimMs: 0, moving: false })).toBe('idle');
    const fakeAsset = { data: { frames: [], actions: {} }, image: {} as HTMLCanvasElement } as SpriteAsset;
    const withWeapon: PaperdollEquipmentAssets = { headgear: [], weapon: fakeAsset };
    expect(battlePlayerAction({ dead: false, attackAnimMs: 0, castAnimMs: 0, moving: false }, withWeapon)).toBe('ready');
  });

  it('個人服裝缺少攻擊或施法影格時維持走路或備戰，保留可播放的戰鬥動作', () => {
    const body: SpriteAsset = {
      image: {} as HTMLCanvasElement,
      data: {
        frames: [[0, 0, 32, 48, 16, 40], [32, 0, 32, 48, 16, 40]],
        actions: {
          attack: { delay: 100, dirs: [[[0, 5, -60], [0, 5, -60]]] },
          attack2: { delay: 100, dirs: [[[0, 5, -60], [1, 7, -60]]] },
          cast: { delay: 100, dirs: [[[0, 5, -60], [0, 5, -60]]] },
          walk: { delay: 100, dirs: [[[0, 5, -60], [1, 5, -60]]] },
        },
      },
    };
    const outfit = { ...body, personalOutfit: true };
    const moving = { dead: false, moving: true, attackAnimMs: 120, castAnimMs: 0 };
    const idle = { ...moving, moving: false };

    expect(battlePlayerAction(moving, undefined, { body: outfit, direction: 0 })).toBe('walk');
    expect(battlePlayerAction({ ...moving, attackAnimMs: 0 }, undefined,
      { body: outfit, direction: 0, activeAction: 'cast' })).toBe('walk');
    expect(battlePlayerAction(idle, undefined, { body: outfit, direction: 0, activeAction: 'cast' })).toBe('idle');
    expect(battlePlayerAction(idle, { weapon: body, headgear: [] },
      { body: outfit, direction: 0, activeAction: 'attack3' })).toBe('ready');
    expect(battlePlayerAction(moving, undefined, { body: outfit, direction: 0, activeAction: 'attack2' })).toBe('attack2');
    expect(battlePlayerAction(moving, undefined, { body, direction: 0 })).toBe('attack');
  });

  it('D5 外觀一致：戰鬥紙娃娃與廣場使用相同的頭飾外觀覆寫、隱藏頭飾與服裝染料（cloth）', async () => {
    const manifest: AssetManifest = {
      sprites: { poring: 'sprites/poring.json' },
      icons: {},
      sounds: {},
      bgm: {},
      maps: {},
      characters: {
        bodies: { swordsman: { f: { json: 'chars/swordsman_f.json', palettes: 5 }, m: { json: 'chars/swordsman_m.json', palettes: 5 } } },
        heads: { f: { '5': { json: 'chars/head_f_5.json', palettes: 9 } }, m: {} },
      },
      items: {},
      cards: {},
      equipment: {
        headgear: {
          '2206': { f: 'equip/head_2206_f.json', m: 'equip/head_2206_m.json' },
          '2201': { f: 'equip/head_2201_f.json', m: 'equip/head_2201_m.json' },
        },
        weapons: {
          swordsman: {
            f: { '1104': 'equip/wpn_1104_f.json', '1105': 'equip/wpn_1105_f.json' },
            m: {},
          },
        },
        shields: {
          swordsman: {
            f: { '2102': 'equip/shd_2102_f.json', '2103': 'equip/shd_2103_f.json' },
            m: {},
          },
        },
        dual: {},
      },
      carts: [],
      str: {},
      fxTextures: {},
    };

    const character = normalizeCharacter({
      id: 'hero-cos',
      slot: 0,
      name: 'CosTest',
      job: 'swordsman',
      look: { gender: 'f', hair: 5, hairColor: 2, cloth: 3 },
      equipped: {
        head_top: 'g-ht',
        head_mid: 'g-hm',
        weapon: 'g-wpn',
        shield: 'g-shd',
      },
      record: {},
    });
    const inventory: GearInstance[] = [
      { uid: 'g-ht', itemId: 2207, quality: 1, refine: 0, cards: [] },
      { uid: 'g-hm', itemId: 2201, quality: 1, refine: 0, cards: [] },
      { uid: 'g-wpn', itemId: 1105, quality: 1, refine: 0, cards: [] },
      { uid: 'g-shd', itemId: 2103, quality: 1, refine: 0, cards: [] },
    ];
    const worn = {
      head_top: 2206,
      head_mid: COSMETIC_HIDE,
      weapon: 1104,
      shield: 2102,
    };

    // 廣場與戰鬥共用同一個 buildPaperdollLook 解析結果（對齊原作 Qs / iI）。
    const parts = buildPaperdollLook(manifest, character, inventory, worn);
    expect(parts.headTop).toBe(2206);
    expect(parts.headMid).toBeUndefined();
    expect(parts.weapon).toBe(1104);
    expect(parts.shield).toBe(2102);

    const fakeSprite = { data: { frames: [], actions: {} }, image: {} as HTMLCanvasElement } as SpriteAsset;
    const loadSprite = vi.fn(async () => fakeSprite);
    const loadEquipment = vi.fn(async () => ({ headgear: [fakeSprite], weapon: fakeSprite, shield: fakeSprite }));

    const loaded = await loadBattlePaperdollAppearance(
      manifest,
      character.look,
      parts,
      'poring',
      { loadSprite, loadEquipment },
    );

    expect(loaded).not.toBeNull();
    expect(loadSprite).toHaveBeenCalledWith('chars/swordsman_f.json', 3);
    expect(loadSprite).toHaveBeenCalledWith('chars/head_f_5.json', 2);
    expect(loadSprite).toHaveBeenCalledWith('sprites/poring.json', 0);
    expect(loadEquipment).toHaveBeenCalledWith(manifest, parts);
  });

  it('pickupBeamColor：寶石與稀有掉落依品質顯示光柱色碼，一般經驗球與金幣無光柱', () => {
    expect(pickupBeamColor({ kind: 'jewel', quality: 1 })).toBe(getRarityByIndex(1).color);
    expect(pickupBeamColor({ kind: 'jewel', quality: 2 })).toBe(getRarityByIndex(2).color);
    expect(pickupBeamColor({ kind: 'jewel', quality: 3 })).toBe(getRarityByIndex(3).color);
    expect(pickupBeamColor({ kind: 'gear', quality: 4 })).toBe(getRarityByIndex(4).color);
    expect(pickupBeamColor({ kind: 'card', quality: 2 })).toBe(getRarityByIndex(2).color);
    expect(pickupBeamColor({ kind: 'egg', quality: 3 })).toBe(getRarityByIndex(3).color);
    expect(pickupBeamColor({ kind: 'gem' })).toBeNull();
    expect(pickupBeamColor({ kind: 'zeny' })).toBeNull();
  });

  it('monsterStatusVisual：怪物冰凍顯示 ❄ 圖示與淡藍著色', () => {
    const base = monster({}).statuses;
    expect(monsterStatusVisual(base)).toBeNull();
    expect(monsterStatusVisual({ ...base, freezeMs: 1800 })).toEqual({
      id: 'freeze',
      glyph: '❄',
      bgColor: '#1a4f7a',
      borderColor: '#8ce8ff',
      tint: 0x9fd8ff,
    });
  });
});
