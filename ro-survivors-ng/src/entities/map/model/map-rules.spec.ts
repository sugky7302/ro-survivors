import { describe, expect, it } from 'vitest';
import { getMap, mapAltitudeUrl, mapBaseUrl, mapCollisionUrl, mapMinimapUrl, mapThemeCellsUrl } from './map-rules';

describe('map-rules', () => {
  it('收錄 19 張地圖', () => {
    expect(getMap('prontera')).toBeDefined();
    expect(getMap('endless')).toBeDefined();
  });

  it('getMap 回傳碰撞與海拔尺寸', () => {
    expect(getMap('prontera')?.collision.w).toBe(312);
    expect(getMap('prontera')?.collision.h).toBe(392);
  });

  it('mapBaseUrl 指向 assets/maps/<id>', () => {
    expect(mapBaseUrl('prontera')).toBe('assets/maps/prontera');
  });

  it('mapCollisionUrl 用 map.json 的 collision.file', () => {
    expect(mapCollisionUrl('prontera')).toBe('assets/maps/prontera/walk.bin');
  });

  it('mapAltitudeUrl 用 map.json 的 altitude.file', () => {
    expect(mapAltitudeUrl('prontera')).toBe('assets/maps/prontera/altitude.bin');
  });

  it('mapMinimapUrl 指向 minimap.png', () => {
    expect(mapMinimapUrl('prontera')).toBe('assets/maps/prontera/minimap.png');
  });

  it('mapThemeCellsUrl 回傳無盡塔樓層主題格資料', () => {
    expect(mapThemeCellsUrl('endless', 'payon')).toBe('assets/maps/endless/cells_payon.bin');
  });
});
