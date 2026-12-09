import { describe, expect, it, vi } from 'vitest';
import { Matrix4, PerspectiveCamera, Scene, Sprite } from 'three';
import type { AssetManifest } from '@shared/lib/assets';
import { BattleDamageNumbers, criticalNumberPose, criticalNumberStyle } from './battle-damage-numbers';
import { BattleSpriteBatches } from './battle-sprite-batches';

import type { BattleEvent, BattleMonsterState, BattleState } from '../model/battle-state';
import {
  BattleHitFeedback, criticalMonsterHitTier, hitSparkGroups, isDirectMonsterHit,
  monsterHitStopMs, monsterRecoilPixels, type MonsterHit,
} from './battle-hit-feedback';

const HIT: MonsterHit = {
  type: 'damage', x: 100, y: 200, amount: 14, crit: false,
  skillId: 'atk_sword', isPlayerTarget: false,
};
const TARGET = { id: 1, x: 100, y: 200, maxHp: 100, hitFlashMs: 120, facingX: 1 } as BattleMonsterState;
const PLAYER = { x: 50, y: 200 } as BattleState['player'];

describe('戰鬥打擊回饋的時間與觸發條件', () => {
  it('直接命中才觸發，頭目擊殺優先於爆擊與 15% 門檻', () => {
    expect(isDirectMonsterHit(HIT)).toBe(true);
    expect(isDirectMonsterHit({ ...HIT, amount: 0 })).toBe(false);
    expect(isDirectMonsterHit({ ...HIT, isPlayerTarget: true })).toBe(false);
    expect(isDirectMonsterHit({ ...HIT, status: 'burn' })).toBe(false);
    expect(isDirectMonsterHit({ ...HIT, skillId: 'status_bleed' })).toBe(false);
    expect(monsterHitStopMs(14.999, 100, false, false)).toBe(0);
    expect(monsterHitStopMs(15, 100, false, false)).toBe(50);
    expect(monsterHitStopMs(1, 100, true, false)).toBe(50);
    expect(monsterHitStopMs(1, 100, true, true)).toBe(80);
  });

  it('後退最高 6 px 並於 120 毫秒回位', () => {
    expect(monsterRecoilPixels(0)).toBe(0);
    expect(monsterRecoilPixels(24)).toBe(6);
    expect(monsterRecoilPixels(90)).toBeLessThan(6);
    expect(monsterRecoilPixels(120)).toBe(0);
  });

  it('爆擊凍結 50 毫秒，解凍後才後退，閃白在第 80 毫秒結束', () => {
    const feedback = new BattleHitFeedback();
    const state = { monsters: [TARGET], player: PLAYER };
    feedback.consume(state, [{ ...HIT, crit: true }], 100, false);
    expect(feedback.pose(1, 149.9, false)).toMatchObject({ stopped: true, flash: true, recoilPixels: 0 });
    expect(feedback.pose(1, 150, false)).toMatchObject({ stopped: false, flash: true, recoilPixels: 0 });
    expect(feedback.pose(1, 174, false)).toMatchObject({ flash: true, recoilPixels: 6, directionX: 1, directionY: 0 });
    expect(feedback.pose(1, 180, false)?.flash).toBe(false);
    feedback.consume(state, [], 270, false);
    expect(feedback.pose(1, 270, false)).toBeUndefined();
  });

  it('頭目擊殺保留原影格 80 毫秒，普通怪物的重擊擊殺保留 50 毫秒', () => {
    const feedback = new BattleHitFeedback();
    const state = { monsters: [TARGET, { ...TARGET, id: 2, x: 150 }], player: PLAYER };
    feedback.consume(state, [], 90, false);
    const killed = (monsterId: number, tier: 'mvp' | 'normal', x: number): BattleEvent =>
      ({ type: 'monster_die', monsterId, tier, defId: 'test', x, y: 200 });
    feedback.consume({ ...state, monsters: [] }, [
      killed(1, 'mvp', 100), { ...HIT, x: 150, amount: 15 }, killed(2, 'normal', 150),
    ], 100, false);
    expect(feedback.retainsDefeated(1, 179.999, false)).toBe(true);
    expect(feedback.retainsDefeated(1, 180, false)).toBe(false);
    expect(feedback.retainsDefeated(2, 149.999, false)).toBe(true);
    expect(feedback.retainsDefeated(2, 150, false)).toBe(false);
  });

  it('每幀最多 24 組屬性火花，減少動態效果時火花減半並保留閃白', () => {
    const feedback = new BattleHitFeedback();
    const hits = Array.from({ length: 40 }, () => ({ ...HIT, crit: true, element: 'fire' }));
    expect(hitSparkGroups(hits, false)).toHaveLength(24);
    expect(hitSparkGroups(hits, false)[0]).toMatchObject({ count: 10, color: 0xff462f, durationMs: 280 });
    expect(feedback.consume({ monsters: [TARGET], player: PLAYER }, hits, 100, true)[0]).toMatchObject({ count: 5 });
    expect(feedback.pose(1, 124, true)).toMatchObject({ stopped: false, flash: true, recoilPixels: 0 });
    expect(hitSparkGroups([{ ...HIT, element: 'water' }, { ...HIT, element: 'wind' },
      { ...HIT, element: 'earth' }, HIT], true).map(({ color, count }) => [color, count]))
      .toEqual([[0x65c8ff, 4], [0xffdc58, 4], [0xc88751, 4], [0xffffff, 4]]);
  });

  it('座標相同且無法分辨目標時仍顯示火花，不凍結任一怪物', () => {
    const feedback = new BattleHitFeedback();
    const sparks = feedback.consume({ monsters: [TARGET, { ...TARGET, id: 2 }], player: PLAYER },
      [{ ...HIT, crit: true }], 100, false);
    expect(sparks).toHaveLength(1);
    expect(feedback.pose(1, 100, false)).toBeUndefined();
    expect(feedback.pose(2, 100, false)).toBeUndefined();
  });
});

describe('暴擊浮字', () => {
  it('普攻和技能共用暴擊階級。舊事件歸入第一階，非暴擊與持續傷害回傳零', () => {
    expect(criticalMonsterHitTier({ ...HIT, crit: true })).toBe(1);
    expect(criticalMonsterHitTier({ ...HIT, skillId: 'firebolt', crit: true, critTier: 3 })).toBe(3);
    expect(criticalMonsterHitTier(HIT)).toBe(0);
    expect(criticalMonsterHitTier({ ...HIT, crit: true, isPlayerTarget: true })).toBe(0);
    expect(criticalMonsterHitTier({ ...HIT, crit: true, status: 'burn' })).toBe(0);
  });

  it('暴擊浮字由黃轉橘再轉紅，字級與驚嘆號隨階級增加', () => {
    const styles = [1, 2, 3, 4, 5, 8, 20].map(criticalNumberStyle);
    expect(styles.map(({ color }) => color))
      .toEqual(['#ffe066', '#ffc052', '#ff9f3d', '#ff7d49', '#ff5a55', '#ff5a55', '#ff5a55']);
    expect(styles.map(({ markCount }) => markCount)).toEqual([0, 2, 3, 4, 5, 8, 8]);
    expect(styles.map(({ scale }) => scale)).toEqual([1, 1.08, 1.16, 1.24, 1.24, 1.24, 1.24]);
  });

  it('暴擊浮字上彈後淡出，直線與減少動態模式保留可讀性', () => {
    expect(criticalNumberPose(0, 1, false, false).scale).toBe(2.125);
    expect(criticalNumberPose(160, 1, false, false).lift).toBeGreaterThan(0);
    expect(criticalNumberPose(160, 2, false, true).lift).toBe(0);
    expect(criticalNumberPose(900, 1, true, false).opacity).toBe(0);
    expect(criticalNumberPose(1500, 1, false, false).opacity).toBe(0);
  });

  it('一般傷害浮字預設走原作拋物線，開啟直線模式才直線上飄', () => {
    const arc = criticalNumberPose(160, 0, false, false);
    expect(arc.lift).toBeGreaterThan(0);
    expect(arc.drift).toBeGreaterThan(0);
    expect(criticalNumberPose(1500, 0, false, false).lift).toBeLessThan(0);
    const straight = criticalNumberPose(160, 0, true, false);
    expect(straight.drift).toBe(0);
    expect(straight.lift).toBeGreaterThan(0);
  });

  it('一般傷害、治療與受傷的字級為同時點一階暴擊的八成', () => {
    const canvas = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
      return { canvas: this, strokeText: vi.fn(), fillText: vi.fn() } as unknown as CanvasRenderingContext2D;
    });
    const scene = new Scene();
    const numbers = new BattleDamageNumbers(scene, { icons: {}, sprites: {} } as AssetManifest, () => 0);
    try {
      numbers.add(HIT, '#fff', 0);
      numbers.add({ type: 'heal', x: HIT.x, y: HIT.y, amount: HIT.amount }, '#00ff00', 0);
      numbers.add({ ...HIT, isPlayerTarget: true }, '#ff0000', 0);
      numbers.add({ ...HIT, crit: true }, '#ffe066', 0);
      numbers.update(160, false, new Matrix4());

      const glyphScales = scene.children.map((child) => {
        expect(child).toBeInstanceOf(Sprite);
        const sprite = child as Sprite;
        return sprite.scale.y / (sprite.material.map!.image as HTMLCanvasElement).height;
      });
      expect(glyphScales).toHaveLength(4);
      for (const regular of glyphScales.slice(0, 3)) expect(regular).toBeCloseTo(glyphScales[3] * 0.8);
    } finally {
      numbers.dispose();
      canvas.mockRestore();
    }
  });

  it.each([true, false])('玩家受傷與一般傷害共用錨點時錯開，保留一般傷害原位（先受傷 %s）', (incomingFirst) => {
    const canvas = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
      return { canvas: this, strokeText: vi.fn(), fillText: vi.fn() } as unknown as CanvasRenderingContext2D;
    });
    const scene = new Scene();
    const numbers = new BattleDamageNumbers(scene, { icons: {}, sprites: {} } as AssetManifest, () => 0);
    const incoming = { ...HIT, amount: 2, isPlayerTarget: true };
    const outgoing = { ...HIT, amount: 2 };
    try {
      numbers.add(incomingFirst ? incoming : outgoing, incomingFirst ? '#ff0000' : '#fff', 0);
      numbers.add(incomingFirst ? outgoing : incoming, incomingFirst ? '#fff' : '#ff0000', 0);
      numbers.update(0, true, new Matrix4());
      const [first, second] = scene.children as Sprite[];
      const red = incomingFirst ? first! : second!;
      const white = incomingFirst ? second! : first!;
      expect(white.position.toArray()).toEqual([HIT.x, 60, HIT.y]);
      expect(red.position.y - white.position.y).toBeGreaterThan(white.scale.y);
      expect(red.scale.toArray()).toEqual(white.scale.toArray());
    } finally {
      numbers.dispose();
      canvas.mockRestore();
    }
  });

  it('三重或四重提示在暴擊浮字相交時提高位置', () => {
    const canvas = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
      return { canvas: this, strokeText: vi.fn(), fillText: vi.fn() } as unknown as CanvasRenderingContext2D;
    });
    const numbers = new BattleDamageNumbers(new Scene(), { icons: {}, sprites: {} } as AssetManifest, () => 0);
    try {
      numbers.add({ ...HIT, crit: true }, '#fff', 0);
      const project = (x: number, y: number, z: number) => ({ x, y: z - y, scale: 1 });
      expect(numbers.clearNoticeY(100, 120, 32, 22, project)).toBe(102);
      expect(numbers.clearNoticeY(300, 120, 32, 22, project)).toBe(120);
    } finally {
      numbers.dispose();
      canvas.mockRestore();
    }
  });

  it('同點暴擊依可見區域錯開，最新浮字最後繪製並保留命中位置', () => {
    const canvas = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
      return { canvas: this, strokeText: vi.fn(), fillText: vi.fn() } as unknown as CanvasRenderingContext2D;
    });
    const scene = new Scene();
    const numbers = new BattleDamageNumbers(scene, { icons: {}, sprites: {} } as AssetManifest, () => 0, true);
    const drawImage = vi.fn();
    const overlay = { save: vi.fn(), restore: vi.fn(), drawImage } as unknown as CanvasRenderingContext2D;
    try {
      numbers.add({ ...HIT, crit: true, critTier: 2, amount: 1234 }, '#fff', 0);
      numbers.add({ ...HIT, crit: true, critTier: 4, amount: 5678 }, '#fff', 0);
      numbers.update(0, false, new Matrix4());
      const draw = () => numbers.drawCritical(overlay, 640, 480, () => ({ x: 320, y: 240, scale: 3 }));
      draw();
      expect(scene.children).toHaveLength(0);
      expect(drawImage).toHaveBeenCalledTimes(2);
      const [old, newest] = drawImage.mock.calls;
      expect(newest![1] + newest![3] / 2).toBeCloseTo(320);
      expect(newest![2] + newest![4] / 2).toBeCloseTo(240);
      expect(old![2] + old![4] / 2).toBeLessThan(225);
      expect(newest![3] * (8 * 17 + 4) / 256).toBeCloseTo(160);
      draw();
      expect(drawImage.mock.calls.slice(2)).toEqual([old, newest]);
    } finally {
      numbers.dispose();
      canvas.mockRestore();
    }
  });

  it('普攻與技能暴擊共用滾動限額，低品質限制同時浮字，關閉浮字後立即釋放', () => {
    const canvas = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
      return { canvas: this, strokeText: vi.fn(), fillText: vi.fn() } as unknown as CanvasRenderingContext2D;
    });
    const scene = new Scene();
    const numbers = new BattleDamageNumbers(scene, { icons: {}, sprites: {} } as AssetManifest, () => 0);
    try {
      numbers.applySettings({ fxQuality: 'low' });
      numbers.add(HIT, '#fff', 0);
      expect(scene.children[0]?.renderOrder).toBe(20);
      for (let i = 0; i < 3; i++) numbers.add({ ...HIT, crit: true }, '#fff', 0);
      numbers.add({ ...HIT, skillId: 'firebolt', crit: true }, '#fff', 49.9);
      expect(scene.children.filter(({ renderOrder }) => renderOrder === 21)).toHaveLength(3);
      numbers.add({ ...HIT, skillId: 'firebolt', crit: true, critTier: 2 }, '#fff', 50);
      expect(scene.children.filter(({ renderOrder }) => renderOrder === 21)).toHaveLength(4);
      for (let i = 0; i < 120; i++) numbers.add(HIT, '#fff', 50);
      expect(scene.children).toHaveLength(19);
      numbers.applySettings({ damageNumbers: false });
      numbers.add({ ...HIT, crit: true }, '#fff', 100);
      expect(scene.children).toHaveLength(0);
    } finally {
      numbers.dispose();
      canvas.mockRestore();
    }
  });

  it('累計固定在同一錨點，舊字先淡出才換字，總額顯示後才起飛', () => {
    const paints: { text: string; color: string }[] = [];
    const shadows: { color: string; blur: number; composite: string }[] = [];
    const strokeText = vi.fn();
    const clearRect = vi.fn();
    const canvas = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
      return {
        canvas: this, strokeText, clearRect, fillStyle: '', save: vi.fn(), restore: vi.fn(),
        /** 記錄累計貼圖使用的陰影與合成方式。 */
        drawImage(this: CanvasRenderingContext2D) {
          shadows.push({
            color: this.shadowColor, blur: this.shadowBlur, composite: this.globalCompositeOperation,
          });
        },
        /** 記錄重繪數字的字串與色票。 */
        fillText(this: CanvasRenderingContext2D, text: string) {
          paints.push({ text, color: String(this.fillStyle) });
        },
      } as unknown as CanvasRenderingContext2D;
    });
    const scene = new Scene();
    const numbers = new BattleDamageNumbers(scene, { icons: {}, sprites: {} } as AssetManifest, () => 0);
    const camera = new Matrix4();
    const series = { endsAtMs: 650 };
    const firebolt = { ...HIT, skillId: 'firebolt', numberSeries: series, numberTargetId: 1 };
    try {
      numbers.applySettings({ numberDisplay: 'compact' });
      numbers.add({ ...firebolt, amount: 100_000 }, '#fff', 450);
      const first = scene.children[0] as Sprite;
      const texture = first.material.map;
      const height = first.scale.y;
      numbers.add({ ...firebolt, numberTargetId: 2, x: 140, amount: 60_000 }, '#fff', 450);
      numbers.update(100, false, camera, 550, () => ({ x: 102, y: 0, z: 200 }));
      expect(first.position.toArray()).toEqual([102, 92, 200]);

      numbers.add({ ...firebolt, amount: 200_000, crit: true, critTier: 2 }, '#fff', 550, 550);
      numbers.add({ ...firebolt, numberTargetId: 2, x: 140, amount: 50_000 }, '#fff', 550, 550);
      const anchor = [100, 92, 200];
      numbers.update(0, false, camera, 550);
      numbers.update(16, false, camera, 566);
      expect(first.material.opacity).toBeCloseTo(0.5);
      expect(first.position.toArray()).toEqual(anchor);
      expect(paints).not.toContainEqual({ text: '300K', color: '#ffffff' });

      numbers.update(16, false, camera, 582);
      expect(first.material.opacity).toBe(0);
      expect(paints).toContainEqual({ text: '300K', color: '#ffffff' });
      numbers.update(16, false, camera, 598);
      expect(first.material.opacity).toBeCloseTo(0.5);
      numbers.update(16, false, camera, 614);
      expect(first.material.opacity).toBe(1);
      expect(first.position.toArray()).toEqual(anchor);
      expect(scene.children).toHaveLength(3);
      expect(scene.children[2]?.renderOrder).toBe(21);
      expect(first.material.map).toBe(texture);
      expect(first.scale.y).toBe(height);
      expect(strokeText).toHaveBeenCalledTimes(1);
      strokeText.mockClear();

      numbers.add({ ...firebolt, amount: 120_000 }, '#fff', 650, 650);
      numbers.add({ ...firebolt, amount: 180_000 }, '#fff', 650, 650);
      numbers.update(36, false, camera, 650);
      numbers.update(31, false, camera, 681);
      expect(first.position.toArray()).toEqual(anchor);
      expect(paints).not.toContainEqual({ text: '600K', color: '#f6ff02' });
      numbers.update(1, false, camera, 682);
      expect(first.material.opacity).toBe(0);
      expect(paints.slice(-2)).toEqual([{ text: '600K', color: '#f6ff02' }, { text: '110K', color: '#f6ff02' }]);
      numbers.update(32, false, camera, 714);
      expect(first.material.opacity).toBe(1);
      expect(strokeText).not.toHaveBeenCalled();
      expect(shadows).toEqual(Array.from({ length: 6 }, () => [
        { color: '#101420', blur: 3, composite: 'destination-over' },
        { color: 'rgba(16, 20, 32, 0.65)', blur: 2, composite: 'destination-over' },
      ]).flat());
      numbers.update(79, false, camera, 793);
      expect(first.position.toArray()).toEqual(anchor);
      numbers.update(1, false, camera, 794);
      numbers.update(120, false, camera, 914);
      expect(first.position.y).toBeGreaterThan(92);
      expect(first.material.map).toBe(texture);
      expect(clearRect).toHaveBeenCalledTimes(6);
    } finally {
      numbers.dispose();
      canvas.mockRestore();
    }
  });

  it('混合暴擊時累計值讓開星爆，暴擊保留在原錨點', () => {
    const canvas = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
      return {
        canvas: this, clearRect: vi.fn(), strokeText: vi.fn(), fillText: vi.fn(),
        drawImage: vi.fn(), save: vi.fn(), restore: vi.fn(),
      } as unknown as CanvasRenderingContext2D;
    });
    const drawImage = vi.fn();
    const overlay = { save: vi.fn(), restore: vi.fn(), drawImage } as unknown as CanvasRenderingContext2D;
    const numbers = new BattleDamageNumbers(new Scene(), { icons: {}, sprites: {} } as AssetManifest, () => 0, true);
    const hit = { ...HIT, numberSeries: { endsAtMs: 100 }, numberTargetId: 1 };
    try {
      numbers.add(hit, '#fff', 0);
      numbers.add({ ...hit, crit: true }, '#fff', 100);
      const project = () => ({ x: 320, y: 240, scale: 3 });
      numbers.drawCritical(overlay, 640, 480, project);
      numbers.drawTotals(overlay, project);
      expect(drawImage).toHaveBeenCalledTimes(2);
      const [critical, total] = drawImage.mock.calls;
      expect(critical![2] + critical![4] / 2).toBe(240);
      const criticalInkTop = 240 - critical![4] * 32 / 96 / 2;
      const totalInkBottom = total![2] + total![4] / 2 + total![4] * 32 / 40 / 2;
      expect(totalInkBottom).toBeLessThan(criticalInkTop);
    } finally {
      numbers.dispose();
      canvas.mockRestore();
    }
  });

  it('單段累計結束後移入 WebGL 批次，Canvas 2D 繼續繪製多段總額', () => {
    const canvas = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
      return {
        canvas: this, clearRect: vi.fn(), strokeText: vi.fn(), fillText: vi.fn(),
        drawImage: vi.fn(), save: vi.fn(), restore: vi.fn(),
      } as unknown as CanvasRenderingContext2D;
    });
    const scene = new Scene();
    const batches = new BattleSpriteBatches(scene);
    const numbers = new BattleDamageNumbers(scene, { icons: {}, sprites: {} } as AssetManifest, () => 0, true, batches);
    const camera = new PerspectiveCamera();
    const drawImage = vi.fn();
    const overlay = { save: vi.fn(), restore: vi.fn(), drawImage } as unknown as CanvasRenderingContext2D;
    const hit = { ...HIT, numberSeries: { endsAtMs: 100 }, numberTargetId: 1 };
    try {
      numbers.add(hit, '#fff', 0);
      numbers.add({ ...hit, numberTargetId: 2 }, '#fff', 0);
      numbers.add({ ...hit, numberTargetId: 2 }, '#fff', 100);
      numbers.update(0, false, camera.matrixWorld, 180);
      numbers.drawTotals(overlay, () => ({ x: 320, y: 240, scale: 1 }));
      batches.prepare(camera);
      expect(drawImage).toHaveBeenCalledTimes(1);
      expect(scene.children.map(({ name }) => name)).toEqual(['battle-number-batch']);
      numbers.clearNumbers();
      batches.prepare(camera);
      expect(scene.children[0]?.visible).toBe(false);
    } finally {
      numbers.dispose();
      batches.dispose();
      canvas.mockRestore();
    }
  });
});
