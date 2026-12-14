import { describe, expect, it } from 'vitest';
import { evaluateWorldEntry, listWorldEntries } from '@game/stages';
import { entryStateKey, groupLandmarks } from './world-navigation';

describe('世界地圖導覽', () => {
  const destinations = listWorldEntries(true).map(entry => ({
    entry, status: evaluateWorldEntry({ jobLevel: 1, gearScore: 0, mvpsDefeated: [] }, entry),
  }));

  it('地標合併樓層後，每個入口仍可選取且不跨世界', () => {
    for (const { entry } of destinations) {
      const places = groupLandmarks(destinations, entry);
      expect(places.flatMap(place => place.floors).every(item => item.entry.worldId === entry.worldId)).toBe(true);
      expect(places.filter(place => place.selected.entry === entry)).toHaveLength(1);
      expect(new Set(places.map(place => place.selected.entry.locationId)).size).toBe(places.length);
    }
  });

  it('廣場的塔樓未開放時，優先提供可用的特殊副本', () => {
    const plaza = groupLandmarks(destinations, destinations[0].entry)
      .find(place => place.selected.entry.locationId === 'plaza')!;
    expect(plaza.selected.entry.stageId).toBe('mvp_arena');
    expect(plaza.floors).toHaveLength(2);
    expect(entryStateKey(plaza.floors.find(item => item.entry.stageId === 'endless')!.status))
      .toBe('stage.selector.locked');
  });
});
