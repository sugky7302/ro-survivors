import { describe, expect, it } from 'vitest';
import { getMap, mapAltitudeUrl, mapBaseUrl, mapCollisionUrl, mapManifestUrl, mapMinimapUrl, mapThemeCellsUrl } from './map-rules';
import { maps as MAPS } from '../data/maps.data.json';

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

describe('19 張地圖都能載入', () => {
  it('每張地圖都有碰撞遮罩與高度資料，且資源 URL 可解析', () => {
    for (const map of MAPS) {
      expect(map.collision.file.length).toBeGreaterThan(0);
      expect(map.altitude.file.length).toBeGreaterThan(0);
      expect(map.width).toBeGreaterThan(0);
      expect(map.height).toBeGreaterThan(0);
      expect(mapManifestUrl(map.id)).toBe(`assets/maps/${map.id}/map.json`);
      expect(mapCollisionUrl(map.id)).toBe(`assets/maps/${map.id}/${map.collision.file}`);
      expect(mapAltitudeUrl(map.id)).toBe(`assets/maps/${map.id}/${map.altitude.file}`);
      expect(mapMinimapUrl(map.id)).toBe(`assets/maps/${map.id}/minimap.png`);
    }
    expect(MAPS).toHaveLength(19);
  });
});
