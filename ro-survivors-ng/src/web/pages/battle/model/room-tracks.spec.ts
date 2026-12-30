import { describe, expect, it } from 'vitest';
import { RoomTracks, previewMove, resolveTrackSkill, type RoomBoost, type RoomCard, type RoomTrackOffer } from './room-tracks';

/** 建立指定順序固定的法師技能池，保留一招放逐技能。 */
function tracks(): RoomTracks {
  return new RoomTracks(['coldbolt', 'firebolt', 'lightning', 'fire_wall', 'napalm'], {
    designated: ['coldbolt', 'lightning'], banished: ['firebolt'],
  });
}

/** 模擬已由商品房抽出的特定強化。 */
function boost(id: RoomBoost): RoomTrackOffer {
  return { kind: 'boost', id, name: id, description: id, params: {} };
}

describe('房間技能軌道', () => {
  it('商店不占指定名額，放逐技能不出現，後續技能房同時保留指定與可升級技能', () => {
    const model = tracks();
    expect(model.offers('skill', { market: true }).map(card => card.id)).not.toContain('firebolt');
    const first = model.offers('skill')[0];
    expect(first.id).toBe('coldbolt');
    model.take(first);
    expect(model.offers('skill').slice(0, 2).map(card => card.id)).toEqual(['lightning', 'coldbolt']);
  });

  it('升到五級才可選覺醒，同一技能不能再次覺醒或超過五級', () => {
    const model = tracks();
    const first = model.offers('skill')[0];
    for (let i = 0; i < 5; i++) {
      expect(model.offers('awaken')).toEqual([]);
      expect(model.take(first)).toBe(true);
    }
    expect(model.take(first)).toBe(false);
    expect(model.offers('skill').map(card => card.id)).not.toContain('coldbolt');
    const awaken = model.offers('awaken');
    expect(awaken).toHaveLength(2);
    expect(model.take(awaken[1])).toBe(true);
    expect(model.take(awaken[0])).toBe(false);
    expect(model.active()).toMatchObject([{ id: first.id, level: 5, awakening: 'rapid', cooldownFactor: .55 }]);
  });

  it('放手前只預覽，放手後更新第一個右側目標，收起的技能與強化暫時停用', () => {
    const model = tracks();
    model.take(model.offers('skill')[0]);
    model.take(boost('spread'));
    model.take(model.offers('skill')[0]);
    const [card, cold] = model.rows()[0].cards;
    expect(previewMove(model.rows(), card.uid, 0, 1)?.[0].cards[0]).toBe(cold);
    expect(model.active().map(skill => skill.extraCount)).toEqual([1, 0]);
    model.move(card.uid, 0, 1);
    expect(model.active().map(skill => skill.extraCount)).toEqual([0, 1]);
    model.move(card.uid, 2, 0);
    model.move(cold.uid, 2, 1);
    expect(model.active()).toMatchObject([{ id: 'lightning', extraCount: 0 }]);
    expect(model.move(cold.uid, 1, 4)).toBe(false);
  });

  it('三張同名同階才可合成，錯誤選取不消耗任何卡片', () => {
    const model = tracks();
    for (let i = 0; i < 5; i++) model.take(boost('burst'));
    model.take(boost('quick'));
    expect(model.fuse([1, 2, 6])).toBe(false);
    expect(model.fuse([1, 1, 2])).toBe(false);
    expect(model.fuse([1, 2, 3])).toBe(true);
    expect(model.fuse([1, 4, 5])).toBe(false);
    expect(model.rows().flatMap(row => row.cards.map(card => card.uid))).toEqual([1, 4, 5, 6]);
    expect(model.rows()[0].cards[0].level).toBe(2);
  });

  it('跨軌滿格時交換卡片，容量已滿可先移除再取得新卡', () => {
    const model = tracks();
    for (let i = 0; i < 10; i++) expect(model.take(boost('quick'))).toBe(true);
    expect(model.take(boost('burst'))).toBe(false);
    model.move(1, 1, 0);
    expect(model.rows().map(row => row.cards[0].uid)).toEqual([4, 1, 7]);
    model.discard(1);
    expect(model.take(boost('burst'))).toBe(true);
  });

  it('每趟最多三條各六格，備用欄維持四格，新遠征回復兩條各三格', () => {
    const model = tracks();
    const third = model.offers('expand').find(offer => offer.id === 'new')!;
    expect(model.take(third)).toBe(true);
    expect(model.take(third)).toBe(false);
    expect(model.rows().map(row => row.capacity)).toEqual([3, 3, 2, 4]);
    for (let i = 0; i < 10; i++) expect(model.take(model.offers('expand')[0])).toBe(true);
    expect(model.offers('expand')).toEqual([]);
    expect(model.rows().map(row => row.capacity)).toEqual([6, 6, 6, 4]);
    expect(tracks().rows().map(row => row.capacity)).toEqual([3, 3, 4]);
  });

  it('投射數與連發套用獨立上限，不相容的強化不收冷卻代價', () => {
    const skill = { kind: 'skill', uid: 1, level: 5, id: 'firebolt', name: 'firebolt' } as const;
    const boosts: RoomCard[] = ['spread', 'spread', 'spread', 'burst', 'burst'].map((id, i) =>
      ({ kind: 'boost', uid: i + 2, level: 5, id: id as RoomBoost, name: id }));
    const stats = resolveTrackSkill(skill, boosts);
    expect(stats.extraCount).toBe(29);
    expect(stats.burst).toBe(20);
    expect(resolveTrackSkill(skill, [{ kind: 'boost', uid: 2, level: 1, id: 'giant', name: '' }]))
      .toMatchObject({ cooldownFactor: 1, area: 0 });
  });
});

describe('房間連接卡與強化自動裝配', () => {
  it('前兩次選新招後，第三間強化房可領連接卡，移到開頭或備用欄就解除串聯', () => {
    const model = tracks();
    model.take(model.offers('skill')[0]);
    expect(model.offers('boost').some(card => card.id === 'onHit')).toBe(false);
    model.take(model.offers('skill')[0]);
    const link = model.offers('boost')[0];
    expect(link.id).toBe('onHit');
    model.take({ ...link, level: 2 });
    const [first, bridge, second] = model.rows()[0].cards;
    expect([first.id, bridge.id, second.id]).toEqual(['coldbolt', 'onHit', 'lightning']);
    expect(model.active()[1]).toMatchObject({ afterHit: 'coldbolt', cooldownFactor: .9 });
    model.move(bridge.uid, 0, 0);
    expect(model.active().every(skill => !skill.afterHit)).toBe(true);
    model.move(bridge.uid, 2, 0);
    expect(model.active().every(skill => !skill.afterHit)).toBe(true);
  });

  it('高階強化放在首招左側，移入備用欄仍可升級同一招', () => {
    const model = tracks();
    const first = model.offers('skill')[0];
    model.take(first);
    model.take({ ...boost('burst'), level: 2 });
    const [card, skill] = model.rows()[0].cards;
    expect(card).toMatchObject({ id: 'burst', level: 2 });
    expect(model.active()[0].extraBurst).toBe(2);
    model.move(skill.uid, 2, 0);
    model.take(first);
    expect(model.active()).toHaveLength(0);
    expect(model.rows()[2].cards[0]).toMatchObject({ uid: skill.uid, level: 2 });
    model.move(skill.uid, 0, 1);
    expect(model.active()[0]).toMatchObject({ level: 2, burst: 4 });
  });
});
