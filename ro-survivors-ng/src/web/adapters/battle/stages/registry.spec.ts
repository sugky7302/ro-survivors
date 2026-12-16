import { describe, expect, it, vi } from 'vitest';
import { createStageRegistry, resolveStageStory } from '@game/stages';
import { stageRegistry, type StageModule } from '../index';
import * as THREE from '@renderer/testing';

describe('戰場公開入口', () => {
  it('正式關卡可解析。普隆德拉沿用共用規則，素材地圖和未知 ID 不註冊', () => {
    expect(stageRegistry.resolve('prt_castle')?.story?.mapId).toBe('prt_throne');
    expect(stageRegistry.resolve('prt_throne')).toBeUndefined();
    const prontera = stageRegistry.resolve('prontera');
    expect(prontera?.id).toBe('prontera');
    expect(prontera?.story).toBeUndefined();
    expect(prontera?.encounter).toBeUndefined();
    expect(prontera?.view).toBeUndefined();
    expect(stageRegistry.resolve('unknown')).toBeUndefined();
  });

  it('沉船共用模組，但只有劇情入口掛上任務和固定首領血量', () => {
    expect(stageRegistry.resolve('sunken_story')).toBe(stageRegistry.resolve('sunken'));
    expect(resolveStageStory('sunken')).toBeUndefined();
    expect(resolveStageStory('sunken_story')).toMatchObject({
      mapId: 'sunken', bossHp: { ghostring: 1700, drake: 8000 },
    });
  });

  it('沉船等到第一個傳送陣影格才載入貼圖，卸載後到達的貼圖只釋放一次', async () => {
    const scene = new THREE.Scene();
    const camera = new THREE.Camera();
    const texture = new THREE.Texture<HTMLImageElement>();
    const released = vi.spyOn(texture, 'dispose');
    const load = vi.spyOn(THREE.TextureLoader.prototype, 'loadAsync').mockResolvedValue(texture);
    try {
      const view = stageRegistry.resolve('sunken_story')!.view!({
        scene,
        manifest: {
          sprites: {}, icons: {}, sounds: {}, bgm: {}, maps: {}, items: {}, cards: {}, carts: [], str: {},
          characters: { bodies: {}, heads: { f: {}, m: {} } },
          equipment: { headgear: {}, weapons: {}, shields: {}, dual: {} },
          fxTextures: { tex_ring_blue: 'ring.png' },
        },
        loadPaperdoll: async () => null,
        heightAt: () => 0,
      });
      view.render(undefined, camera, 1, 16);
      expect(load).not.toHaveBeenCalled();
      const frame = { actors: [], portals: [{ x: 5, y: 6 }] };
      view.render(frame, camera, 1, 16);
      view.render(frame, camera, 1, 16);
      expect(load).toHaveBeenCalledTimes(1);
      const portal = scene.children[0]!.children[0]!;
      // 貼圖尚未到達且特效透明時，仍保留傳送陣底圈及路線箭頭。
      view.render({ ...frame, guidance: [{ x: 5, y: 206 }, frame.portals[0]!] }, camera, 0, 16);
      expect(portal.visible).toBe(true);
      expect(portal.children[2]!.visible).toBe(true);
      expect(scene.children[0]!.children[1]!.visible).toBe(true);
      view.render({ actors: [], portals: [] }, camera, 1, 16);
      expect(portal.visible).toBe(false);
      expect(scene.children[0]!.children[1]!.visible).toBe(false);
      const point = { x: 30, y: 60 };
      view.render({ ...frame, mechanism: { ...point, progress: 0.5 } }, camera, 1, 16);
      const ring = scene.getObjectByName('mechanism-ring') as THREE.Mesh;
      expect(ring.visible).toBe(true);
      expect(ring.geometry.drawRange.count).toBe(216);
      view.render(frame, camera, 1, 16);
      expect(ring.visible).toBe(false);
      const complete = { ...frame, unlockedMechanism: point };
      view.render(complete, camera, 1, 200);
      expect(ring.visible).toBe(true);
      view.render(complete, camera, 1, 250);
      expect(ring.scale.x).toBeGreaterThan(1);
      view.render(complete, camera, 1, 16);
      expect(ring.visible).toBe(false);
      const material = (portal.children[0] as THREE.Mesh<THREE.CylinderGeometry, THREE.MeshBasicMaterial>).material;
      expect(material).toMatchObject({ transparent: true, depthWrite: false, depthTest: true });
      const disposed = vi.spyOn(material, 'dispose');
      // 先卸載，再讓貼圖載入的回呼執行。
      view.dispose();
      view.dispose();
      await Promise.resolve();
      view.render(frame, camera, 1, 16);
      expect(scene.children).toHaveLength(0);
      expect(disposed).toHaveBeenCalledTimes(1);
      expect(released).toHaveBeenCalledTimes(1);
      expect(material.map).toBeNull();
    } finally {
      load.mockRestore();
    }
  });

  it('只以正式 ID 登錄深潮裂口的生成與招式掛鉤', () => {
    expect(stageRegistry.resolve('deep_tide_rift')?.spawning?.connectedToStart).toBe(true);
    expect(stageRegistry.resolve('deep_tide_rift')?.encounter?.startBossAtom).toBeTypeOf('function');
    expect(stageRegistry.resolve('byalan_field')).toBeUndefined();
  });

  it('玩具工廠沿用共用動作樹，素材地圖維持獨立', () => {
    const factory = stageRegistry.resolve('toy_factory');
    expect(factory?.id).toBe('toy_factory');
    expect(factory?.encounter?.startBossAtom).toBeUndefined();
    expect(stageRegistry.resolve('xmas')).toBeUndefined();
  });

  it('從正式 ID 或別名找到同一模組。地圖 ID 不會自動成為別名', () => {
    const sunken: StageModule = { id: 'sunken', aliases: ['sunken_story'] };
    const registry = createStageRegistry([sunken]);
    expect(registry.resolve('sunken')).toBe(sunken);
    expect(registry.resolve('sunken_story')).toBe(sunken);
    expect(registry.resolve('alb2trea')).toBeUndefined();
    expect(sunken.id).toBe('sunken');
  });

  it('以迷宮的正式 ID 啟用原生波次', () => {
    expect(stageRegistry.resolve('maze')?.spawning?.nativeEncounterWaves).toBe(true);
    expect(stageRegistry.resolve('prt_maze02')).toBeUndefined();
  });

  it('以獸人村的正式 ID 啟用原生波次', () => {
    expect(stageRegistry.resolve('orc_village')?.spawning?.nativeEncounterWaves).toBe(true);
    expect(stageRegistry.resolve('gef_fild10')).toBeUndefined();
  });

  it('營地的關卡模組提供既有 BGM', () => {
    expect(stageRegistry.resolve('goblin_camp')?.bgm).toBe('geffen');
    expect(stageRegistry.resolve('gef_fild09_sur')).toBeUndefined();
  });

  it('王座延後首領倒數，也提供牆邊獸潮位置', () => {
    const throne = stageRegistry.resolve('goblin_throne');
    expect(throne?.encounter?.deferredMvpClock?.bossId).toBe('goblin_king_t');
    expect(throne?.spawning?.prepareHordePoint).toBeTypeOf('function');
    expect(stageRegistry.resolve('goblin_camp')?.encounter?.deferredMvpClock).toBeUndefined();
  });

  it('金字塔的生成與快照行為由模組提供', () => {
    const pyramid = stageRegistry.resolve('pyramid');
    expect(pyramid?.mapFirePoints).toBe(true);
    expect(pyramid?.bossEffectSprites).toHaveLength(1);
    expect(pyramid?.spawning?.connectedToStart).toBe(true);
    expect(pyramid?.expedition?.nativeCombatSnapshot).toBe(true);
    expect(pyramid?.encounter?.mapSummonId?.('osiris', 'zombie')).toBe('mummy');
    expect(stageRegistry.resolve('prontera')?.expedition).toBeUndefined();
  });

  it('拒絕主 ID、別名彼此重複', () => {
    expect(() => createStageRegistry([{ id: 'sunken' }, { id: 'sunken' }])).toThrow('sunken');
    expect(() => createStageRegistry([{ id: 'sunken', aliases: ['sunken_story'] }, { id: 'sunken_story' }]))
      .toThrow('sunken_story');
    expect(() => createStageRegistry([{ id: 'sunken', aliases: ['sunken', 'another'] }])).toThrow('sunken');
  });
});
