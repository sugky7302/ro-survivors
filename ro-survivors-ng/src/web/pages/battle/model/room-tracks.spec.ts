import { describe, expect, it } from 'vitest';
import { RoomExpedition } from './room-expedition';
import { RoomTracks, trackCells, previewMove, resolveTrackSkill, type RoomBoost, type RoomCard, type RoomTrackOffer } from './room-tracks';

/** 建立指定順序固定的法師技能池，保留一招放逐技能。 */
function tracks(canFuse?: () => boolean): RoomTracks {
  return new RoomTracks(['coldbolt', 'firebolt', 'lightning', 'fire_wall', 'napalm'], {
    designated: ['coldbolt', 'lightning'], banished: ['firebolt'],
  }, canFuse);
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
    const model = tracks(() => true);
    for (let i = 0; i < 5; i++) model.take(boost('burst'));
    model.take(boost('quick'));
    expect(model.fuse([1, 2, 6])).toBe(false);
    expect(model.fuse([1, 1, 2])).toBe(false);
    expect(model.fuse([1, 2, 3])).toBe(true);
    expect(model.fuse([1, 4, 5])).toBe(false);
    expect(model.rows().flatMap(row => row.cards.map(card => card.uid))).toEqual([1, 4, 5, 6]);
    expect(model.rows()[0].cards[0].level).toBe(2);
  });

  it('預設不開放合成，離店後直接呼叫模型也不得消耗三張卡片', () => {
    let inside = true;
    const model = tracks(() => inside);
    const outside = tracks();
    for (let i = 0; i < 3; i++) {
      model.take(boost('quick'));
      outside.take(boost('quick'));
    }
    expect(outside.fuse([1, 2, 3])).toBe(false);
    inside = false;
    expect(model.fuse([1, 2, 3])).toBe(false);
    expect(model.rows()[0].cards).toHaveLength(3);
  });

  it.each(['0', 'new'])('跨區後擴充 %s 的最後一格保留原卡，升級和加入其他卡也不會收攏', id => {
    const run = new RoomExpedition(['coldbolt', 'firebolt'], { designated: ['coldbolt'], banished: [] });
    const model = run.tracks;
    const first = model.offers('skill')[0];
    model.take(first);
    model.take(model.offers('expand').find(offer => offer.id === id)!);
    const row = id === '0' ? 0 : 2;
    const column = model.rows()[row].capacity - 1;
    expect(model.move(1, row, column)).toBe(true);
    expect(trackCells(model.rows()[row])[column]?.id).toBe('coldbolt');
    expect(trackCells(model.rows()[0])[0]).toBeUndefined();
    run.screen.set('summary');
    run.history.set([{ stage: 'prontera', floor: 1, victory: true, exp: 0, gold: 0, gear: 0, cards: 0, kills: 0, shards: 0 }]);
    expect(run.cross()).toBe(true);
    run.ready();
    model.take(first);
    model.take(model.offers('skill').find(offer => offer.id === 'firebolt')!);
    expect(trackCells(model.rows()[row])[column]).toMatchObject({ id: 'coldbolt', level: 2 });
    expect(model.active().map(skill => skill.id)).toEqual(['firebolt', 'coldbolt']);
  });

  it('把技能移入同軌空格不會帶動其他卡。新增強化仍放在作用技能左側', () => {
    const model = tracks();
    model.take(model.offers('expand')[0]);
    model.take(model.offers('skill')[0]);
    model.take(model.offers('skill')[0]);
    model.move(1, 0, 3);
    expect(trackCells(model.rows()[0]).map(card => card?.uid)).toEqual([undefined, 2, undefined, 1]);
    model.take(boost('quick'));
    expect(trackCells(model.rows()[0]).map(card => card?.uid)).toEqual([3, 2, undefined, 1]);
    expect(model.active()[0].cooldownFactor).toBe(0.8);
    model.discard(3);
    expect(trackCells(model.rows()[0]).map(card => card?.uid)).toEqual([undefined, 2, undefined, 1]);
  });

  it('同軌、跨軌與備用欄只交換指定的兩張卡，不推動中間格或溢出到下一列', () => {
    const model = tracks();
    for (let i = 0; i < 7; i++) model.take(boost('quick'));
    /** 以卡片編號確認位置，不依賴同名卡片的圖示。 */
    const positions = () => model.rows().map(row => trackCells(row).map(card => card?.uid ?? 0));
    model.move(1, 0, 2);
    expect(positions()).toEqual([[3, 2, 1], [4, 5, 6], [7, 0, 0, 0]]);
    model.move(6, 2, 3);
    model.move(3, 1, 0);
    expect(positions()).toEqual([[4, 2, 1], [3, 5, 0], [7, 0, 0, 6]]);
    model.move(2, 2, 0);
    expect(positions()).toEqual([[4, 7, 1], [3, 5, 0], [2, 0, 0, 6]]);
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

describe('軌道 SP 保留量和強化費用', () => {
  it('預設零保留，只允許實際存在的主動軌設定四種百分比，擴充後新軌獨立', () => {
    const model = tracks();
    expect(model.reserve(0)).toBe(0);
    for (const invalid of [-5, 5, 100, NaN]) expect(model.setReserve(0, invalid)).toBe(false);
    for (const row of [-1, 0.5, 2, 3]) expect(model.setReserve(row, 50)).toBe(false);
    for (const percent of [25, 50, 75, 0]) {
      expect(model.setReserve(1, percent)).toBe(true);
      expect(model.setReserve(1, percent)).toBe(false);
      expect(model.reserve(1)).toBe(percent);
      expect(model.reserve(0)).toBe(0);
    }
    model.take(model.offers('expand').find(o => o.id === 'new')!);
    expect(model.reserve(2)).toBe(0);
    expect(model.setReserve(2, 75)).toBe(true);
    expect(model.setReserve(3, 25)).toBe(false);
  });

  it('保留設定留在原軌，跨列移動、合成和丟棄只改變實際作用的強化費用', () => {
    const model = tracks(() => true);
    model.take(model.offers('skill')[0]);
    model.setReserve(0, 25);
    model.setReserve(1, 75);
    model.take(boost('spread'));
    model.take(boost('spread'));
    model.take(boost('spread'));
    expect(model.active()[0]).toMatchObject({ extraSpCost: 2, reservePercent: 25 });
    expect(model.fuse([2, 3, 4])).toBe(true);
    expect(model.active()[0]).toMatchObject({ extraSpCost: 1, reservePercent: 25 });
    model.move(1, 1, 2);
    expect(model.active()[0]).toMatchObject({ extraSpCost: 0, reservePercent: 75 });
    model.move(2, 1, 1);
    expect(model.active()[0]).toMatchObject({ extraSpCost: 1, reservePercent: 75 });
    model.discard(2);
    expect(model.active()[0]).toMatchObject({ extraSpCost: 0, reservePercent: 75 });
    expect(model.reserve(0)).toBe(25);
  });

  it('只把相容的投射、連發與巨大化各計一次，快速冷卻和命中連接不加收', () => {
    const cards: RoomCard[] = (['spread', 'burst', 'giant', 'quick', 'onHit'] as const).map((id, i) =>
      ({ kind: 'boost', id, uid: i + 1, level: 5, name: id }));
    const skill = { id: 'shield_bash', kind: 'skill', uid: 6, level: 1, name: 'shield_bash' } as const;
    expect(resolveTrackSkill(skill, cards, { source: 'bash', reservePercent: 50 })).toMatchObject({
      extraSpCost: 3, reservePercent: 50, afterHit: 'bash',
    });
    expect(resolveTrackSkill({ ...skill, id: 'coldbolt' }, cards).extraSpCost).toBe(2);
    expect(resolveTrackSkill({ ...skill, id: 'magnum' }, cards).extraSpCost).toBe(2);
  });
});
