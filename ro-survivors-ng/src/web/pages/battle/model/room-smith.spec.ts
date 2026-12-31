import { signal } from '@angular/core';
import { describe, expect, it, vi } from 'vitest';
import { createCharacter, DEFAULT_CHARACTER_LOOK, initialStats } from '@game/characters';
import type { GearInstance } from '@game/inventory';
import { rollFieldGear } from '@game/stages';
import { RoomSmith, type RoomSmithStock } from './room-smith';

const character = createCharacter(
  { job: 'mage', slot: 0, name: '測試', stats: initialStats(), look: DEFAULT_CHARACTER_LOOK },
  { id: 'traveller', characters: [], createdAt: 1 },
);
const shield = rollFieldGear('shield', 2102, 1, 1, 1, 0, () => .35);
const sword = rollFieldGear('sword', 1104, 1, 1, 1, 0, () => .25);

/** 模擬商店與鐵匠共用的錢包，消費必須同步反映到下次報價。 */
function trial(gear: readonly GearInstance[] = [shield, sword], random = () => 0) {
  const wallet = signal(30);
  const spend = vi.fn((amount: number) => wallet.update(value => value - amount));
  const stock: RoomSmithStock = { character, gear, wallet, spend, materials: { 985: 2, 1010: 1 } };
  const smith = new RoomSmith(random);
  smith.open(stock);
  return { wallet, spend, stock, smith };
}

describe('遠征鐵匠', () => {
  it('排除新手裝、不可精煉部位、未鑑定與他人裝備，滿級顯示上限', () => {
    const { smith, wallet } = trial([
      { ...shield, itemId: 2301, uid: 'starter' },
      { ...shield, itemId: 2262, uid: 'low' },
      { ...sword, unid: true, uid: 'unknown' },
      { ...sword, owner: 'another', uid: 'other' },
      { ...shield, refine: 7 },
    ]);
    expect(smith.items().map(item => item.uid)).toEqual(['shield']);
    expect(smith.quote()).toMatchObject({ currentLevel: 7, maxLevel: 7, blocked: 'smithCap' });
    expect(smith.attempt(smith.quote()!)).toBe(false);
    expect(wallet()).toBe(30);
  });

  it('報價切換與金幣變動使舊請求失效，缺料或金幣不足不扣款', () => {
    const { smith, wallet, spend, stock } = trial();
    const first = smith.quote()!;
    expect(first).toMatchObject({ nextLevel: 1, ore: 985, oreCount: 1, oreOwned: 2, cost: 5, successRate: 100 });
    smith.select(sword.uid);
    const second = smith.quote()!;
    expect(second.ore).toBe(1010);
    expect(smith.attempt(first)).toBe(false);
    wallet.set(4);
    expect(smith.attempt(second)).toBe(false);
    expect(smith.quote()?.blocked).toBe('smithGold');
    expect(smith.attempt(smith.quote()!)).toBe(false);
    wallet.set(30);
    smith.open({ ...stock, materials: { 1010: 9, 7619: 10 } });
    expect(smith.quote()?.blocked).toBe('smithOre');
    expect(smith.attempt(smith.quote()!)).toBe(false);
    expect(spend).not.toHaveBeenCalled();
    expect(smith.attemptedUids().size).toBe(0);
  });

  it('兩間店沿用同一件裝備，結算重算只替換原物件並扣除一次材料', () => {
    const { smith, wallet, stock, spend } = trial();
    const first = smith.quote()!;
    expect(smith.attempt(first)).toBe(true);
    expect(smith.attempt(first)).toBe(false);
    expect(smith.result()).toEqual({ level: 1, success: true });
    expect(smith.quote()).toMatchObject({ currentLevel: 1, nextLevel: 2, oreOwned: 1, cost: 8 });
    const stale = smith.quote()!;
    smith.close();
    expect(smith.attempt(stale)).toBe(false);
    smith.open(stock);
    expect(smith.attempt(stale)).toBe(false);
    expect(smith.attempt(smith.quote()!)).toBe(true);
    expect(wallet()).toBe(17);
    expect(spend).toHaveBeenCalledTimes(2);
    const raw = [sword, shield, shield];
    const applied = smith.apply(raw, stock.materials);
    expect(applied.gear).toHaveLength(2);
    expect(applied.gear[0]).toBe(sword);
    expect(applied.gear[1]).toMatchObject({ ...shield, refine: 2 });
    expect(applied.materials).toEqual({ 1010: 1 });
    expect(smith.apply(raw, stock.materials)).toEqual(applied);
    expect(smith.apply([], {}).gear).toEqual([]);
    expect(shield.refine).toBe(0);
    expect(stock.materials).toEqual({ 985: 2, 1010: 1 });
    expect([...smith.attemptedUids()]).toEqual(['shield']);
    smith.reset();
    expect(smith.apply(stock.gear, stock.materials)).toEqual({ gear: stock.gear, materials: stock.materials });
    expect(smith.attemptedUids().size).toBe(0);
  });

  it('精煉失敗保留原等級與保底，成敗都扣除該階金幣及鋁', () => {
    const { smith, stock, wallet } = trial([{ ...shield, refine: 4 }], () => .99);
    wallet.set(44);
    expect(smith.quote()).toMatchObject({ successRate: 90, ore: 985, cost: 22 });
    expect(smith.attempt(smith.quote()!)).toBe(true);
    expect(smith.result()).toEqual({ success: false, level: 4 });
    expect(smith.apply(stock.gear, stock.materials).gear[0].refinement?.failures).toBe(1);
    expect(smith.attemptedUids().has(shield.uid)).toBe(true);
    smith.open(stock);
    expect(smith.quote()).toMatchObject({ successRate: 100, oreOwned: 1 });
    expect(smith.attempt(smith.quote()!)).toBe(true);
    expect(smith.result()).toEqual({ success: true, level: 5 });
    expect(wallet()).toBe(0);
    expect(smith.apply(stock.gear, stock.materials).materials).toEqual({ 1010: 1 });
  });

  it('拒絕關店後付款與宿主未接受的交易，未支付的精煉不能入帳', () => {
    const { smith, stock } = trial();
    const active = signal(true);
    const spend = vi.fn(() => false);
    smith.open({ ...stock, active, spend });
    expect(smith.attempt(smith.quote()!)).toBe(false);
    active.set(false);
    expect(smith.attempt(smith.quote()!)).toBe(false);
    expect(spend).toHaveBeenCalledTimes(1);
    expect(smith.apply(stock.gear, stock.materials)).toEqual({ gear: stock.gear, materials: stock.materials });
    expect(smith.result()).toBeNull();
  });
});

describe('同趟遠征跨區精煉', () => {
  it('換區保留已入帳的實物，先扣原野鋁，洞穴只結算新裝備與未花掉的材料', () => {
    const { smith, stock, wallet } = trial();
    const prior = { ...shield, uid: 'banked-shield', isNew: true };
    const raw = { ...shield, uid: 'new', refine: 3 };
    smith.captureBanked([prior], { 985: 2 });
    smith.reset();
    const area = { ...stock, gear: [raw], materials: { 985: 3, 1010: 2 } };
    smith.open(area);
    expect(smith.items().map(item => item.uid)).toEqual(['banked-shield', 'new']);
    expect(smith.quote()).toMatchObject({ oreOwned: 5, currentLevel: 0, cost: 5 });
    expect(smith.attempt(smith.quote()!)).toBe(true);
    expect(smith.bankedChanges()?.materials).toEqual({ 985: 1 });
    expect(smith.settle(area.gear, area.materials)).toEqual({ gear: [raw], materials: area.materials });
    smith.close();
    smith.open(area);
    smith.select(raw.uid);
    expect(smith.quote()).toMatchObject({ currentLevel: 3, oreCount: 2, oreOwned: 4, cost: 15 });
    expect(smith.attempt(smith.quote()!)).toBe(true);
    expect(wallet()).toBe(10);
    const expected = { gear: [{ uid: raw.uid, refine: 4 }], materials: { 985: 2, 1010: 2 } };
    expect(smith.settle([prior, raw], area.materials)).toMatchObject(expected);
    expect(smith.settle(area.gear, area.materials)).toMatchObject(expected);
    expect(smith.bankedChanges()).toMatchObject({
      gear: [{ before: prior, after: { uid: prior.uid, refine: 1 } }], materials: { 985: 2 },
    });
    expect(prior.refine).toBe(0);
    expect(raw.refine).toBe(3);
  });

  it('前區裝備失敗只帶回保底變更，未使用的已結算資源不重發', () => {
    const { smith, stock } = trial([], () => .99);
    const prior = { ...shield, uid: 'old', refine: 4 };
    smith.captureBanked([prior], { 985: 3 });
    smith.reset();
    smith.open({ ...stock, materials: {} });
    expect(smith.bankedChanges()).toBeUndefined();
    expect(smith.attempt(smith.quote()!)).toBe(true);
    expect(smith.bankedChanges()).toMatchObject({
      gear: [{ before: prior, after: { uid: prior.uid, refine: 4, refinement: { failures: 1 } } }],
      materials: { 985: 1 },
    });
    expect(smith.settle([], {})).toEqual({ gear: [], materials: {} });
  });

  it('新裝備可以消耗前區礦石，原野未變更的裝備不列入異動', () => {
    const { smith, stock } = trial([shield]);
    smith.captureBanked([sword], { 985: 1 });
    smith.reset();
    smith.open({ ...stock, materials: {} });
    smith.select(shield.uid);
    expect(smith.attempt(smith.quote()!)).toBe(true);
    expect(smith.bankedChanges()).toEqual({ gear: [], materials: { 985: 1 } });
    expect(smith.settle([shield], {})).toMatchObject({ gear: [{ uid: shield.uid, refine: 1 }], materials: {} });
  });
});
