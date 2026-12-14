import { describe, expect, it } from 'vitest';
import type { GearInstance } from '@game/inventory';
import { createCharacter, DEFAULT_CHARACTER_LOOK, initialStats } from '@game/characters';
import { WeaponType } from '@game/items';
import { resolveEquipmentSpritePaths, type AssetManifest } from '@web/adapters/assets';
import { buildPaperdollLook, characterBodyKey, previewPose } from './paperdoll-appearance';
import { isStylistLookAllowed, stylistDyes } from './stylist';

const character = createCharacter(
  { name: '諾亞', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
  { id: 'hero', characters: [], createdAt: 0 },
);
const part = { json: 'body', palettes: 2 };
const manifest: AssetManifest = {
  sprites: {},
  icons: {},
  sounds: {},
  bgm: {},
  maps: {},
  items: {},
  cards: {},
  carts: [],
  str: {},
  fxTextures: {},
  characters: {
    bodies: { swordsman: { m: part, f: part } },
    heads: { m: { 1: part }, f: {} },
    dyes: [
      { id: 11, name: 'Naranja', creation: true, row: 17, rgb: [200, 102, 37] },
      { id: 32, name: 'Blood Savage', row: 23, rgb: [128, 24, 32] },
    ],
  },
  equipment: {
    headgear: { 5367: { m: 'mask', f: 'mask' }, 2270: { m: 'mouth', f: 'mouth' } },
    weapons: { swordsman: { m: { 1104: 'sword' }, f: {} } },
    shields: {},
    dual: {},
  },
};

describe('紙娃娃與造型', () => {
  it('騎士與十字軍點出坐騎天賦後改騎大嘴鳥，其他職業不受影響', () => {
    const knight = { ...character, job: 'knight' as const, promotion: 'knight' as const };
    const crusader = { ...character, job: 'crusader' as const, promotion: 'crusader' as const };
    expect(characterBodyKey(knight)).toBe('knight');
    const lord = { ...knight, advancedJob: 'lord_knight' as const };
    expect(characterBodyKey(lord)).toBe('lord_knight');
    expect(characterBodyKey({ ...lord, talents: { 'knight.0.p0': 1 } })).toBe('lord_knight_peco');
    expect(characterBodyKey({ ...crusader, advancedJob: 'paladin', talents: { 'crusader.0.p0': 1 } }))
      .toBe('paladin_peco');
    expect(characterBodyKey({ ...knight, talents: { 'knight.0.p0': 1 } })).toBe('knight_peco');
    expect(characterBodyKey({ ...crusader, talents: { 'crusader.0.p0': 1 } })).toBe('crusader_peco');
    // 只認自己的第 0 列 p0 天賦；沒坐騎的職業與其他天賦都不改身體。
    expect(characterBodyKey({ ...knight, talents: { 'knight.0.p1': 5 } })).toBe('knight');
    expect(characterBodyKey({ ...character, talents: { 'swordsman.0.p0': 1 } })).toBe('swordsman');
  });

  it('有武器或盾牌時使用備戰影格，空手時使用行走影格', () => {
    const sprite = { image: {} as HTMLCanvasElement, data: { frames: [], actions: {} } };
    expect(previewPose({ weapon: sprite })).toBe('ready');
    expect(previewPose({ shield: sprite })).toBe('ready');
    expect(previewPose()).toBe('walk');
  });

  it('合成真裝備及覆蓋頭飾，保留原有裝備與染色', () => {
    const equipped = { ...character, equipped: { weapon: 'weapon', head_low: 'mouth' } };
    const gear: GearInstance[] = [
      { uid: 'weapon', itemId: 1104, cards: [] },
      { uid: 'mouth', itemId: 2270, cards: [] },
    ];
    expect(buildPaperdollLook(manifest, equipped, gear, {})).toMatchObject({
      headLow: 2270,
      weapon: 1104,
    });
    expect(buildPaperdollLook(manifest, equipped, gear, { head_top: 5367 })).toMatchObject({
      headTop: 5367,
      weapon: 1104,
    });
    expect(
      buildPaperdollLook(manifest, equipped, gear, { head_top: 5367 }).headLow,
    ).toBeUndefined();
    expect(buildPaperdollLook(manifest, equipped, gear, { head_low: 0 }).headLow).toBeUndefined();
    expect(equipped.equipped.head_low).toBe('mouth');
  });

  it('同類外觀可取代武器。缺圖時使用同類素材，雙手劍不能借用單手劍外觀', () => {
    const equipped = { ...character, look: { ...character.look, gender: 'm' as const }, equipped: { weapon: 'weapon' } };
    const gear = [{ uid: 'weapon', itemId: 1105, cards: [] }];
    const look = buildPaperdollLook(manifest, equipped, gear, {});
    expect(look.weaponTypes).toMatchObject({ 1104: WeaponType.Sword, 1105: WeaponType.Sword });
    expect(resolveEquipmentSpritePaths(manifest, look).weapon).toBe('sword');
    expect(buildPaperdollLook(manifest, equipped, gear, { weapon: 1104 }).weapon).toBe(1104);
    const twoHand = buildPaperdollLook(manifest, equipped, [{ ...gear[0], itemId: 1117 }], { weapon: 1104 });
    expect(twoHand.weapon).toBe(1117);
    expect(resolveEquipmentSpritePaths(manifest, twoHand).weapon).toBeUndefined();
  });

  it('可以預覽已鎖定染料，只在既有染色、成就或第 50 層時允許保存', () => {
    const draft = { ...character.look, cloth: 23 };
    expect(stylistDyes(manifest, character, [], 49).find(({ row }) => row === 23)?.locked).toBe(
      true,
    );
    expect(isStylistLookAllowed(manifest, character, draft, [], 49)).toBe(false);
    expect(isStylistLookAllowed(manifest, character, draft, [32], 49)).toBe(true);
    expect(isStylistLookAllowed(manifest, character, draft, ['Blood Savage'], 49)).toBe(true);
    expect(isStylistLookAllowed(manifest, character, draft, [], 50)).toBe(true);
    expect(isStylistLookAllowed(manifest, character, { ...draft, hairColor: 3 }, [], 50)).toBe(
      false,
    );
  });
});
