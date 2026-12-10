import { describe, expect, it, vi } from 'vitest';
import { Matrix4, PerspectiveCamera, Scene, Sprite, Vector3 } from 'three';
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

  it('拋物線依原作飛行 1500 毫秒，結尾不夾住高度', () => {
    for (const tier of [0, 1]) {
      const quarter = criticalNumberPose(250, tier, false, false);
      expect(quarter.lift).toBeCloseTo(50.661616);
      expect(quarter.drift).toBeCloseTo(43.333333);
      expect(quarter.scale).toBeCloseTo(2.125 * 5 / 6);
      expect(quarter.opacity).toBeCloseTo(5 / 6);
      expect(criticalNumberPose(1000, tier, false, false).lift).toBeCloseTo(-193.333333);
      expect(criticalNumberPose(1500, tier, false, false)).toEqual({
        lift: -430, drift: 260, scale: 0, opacity: 0,
      });
    }
  });

  it('直線模式依實際行進時間上升與平移，最後四成才淡出', () => {
    expect(criticalNumberPose(540, 0, true, false, 20)).toMatchObject({ scale: 1, opacity: 1 });
    const pose = criticalNumberPose(720, 0, true, false, -20);
    expect(pose.lift).toBeCloseTo(43.2);
    expect(pose.drift).toBeCloseTo(-14.4);
    expect(pose.opacity).toBeCloseTo(0.5);
    expect(criticalNumberPose(900, 0, true, false, 20)).toEqual({ lift: 54, drift: 18, scale: 1, opacity: 0 });
    expect(criticalNumberPose(150, 0, true, false, 10, 600)).toEqual({ lift: 36, drift: 6, scale: 1, opacity: 1 });
    expect(criticalNumberPose(540, 0, true, true, 20)).toEqual({ lift: 0, drift: 0, scale: 1, opacity: 1 });
  });

  it('相機俯角影響垂直位移，水平位移與大小採用地面比例上限', () => {
    const canvas = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
      return { canvas: this, strokeText: vi.fn(), fillText: vi.fn() } as unknown as CanvasRenderingContext2D;
    });
    const scene = new Scene();
    const numbers = new BattleDamageNumbers(scene, { icons: {}, sprites: {} } as AssetManifest, () => 8);
    const camera = new PerspectiveCamera(45, 1.6, 1, 30000);
    camera.position.set(350, 170, 360);
    camera.lookAt(HIT.x, 32, HIT.y);
    camera.updateMatrixWorld();
    const pixels = 400 / Math.tan(camera.fov * Math.PI / 360);
    try {
      numbers.add({ ...HIT, crit: true }, '#ffffff', 0);
      numbers.update(500, false, camera.matrixWorld, 500, undefined, pixels);
      const [sprite] = scene.children as Sprite[];
      const liftScale = 1 / Math.max(0.5, camera.matrixWorld.elements[5]);
      const groundDepth = -new Vector3(HIT.x, 8, HIT.y).applyMatrix4(camera.matrixWorldInverse).z;
      const anchored = new Vector3(HIT.x, 8 + (60 + 140 - 290 / 3) * liftScale, HIT.y).project(camera);
      const groundScale = Math.min(2.5, pixels / groundDepth);
      const actual = sprite!.position.clone().project(camera);
      expect((actual.x - anchored.x) * 640).toBeCloseTo(260 / 3 * groundScale);
      expect(actual.y).toBeCloseTo(anchored.y, 10);
      const raisedDepth = -sprite!.position.clone().applyMatrix4(camera.matrixWorldInverse).z;
      expect(sprite!.scale.y * pixels / raisedDepth).toBeCloseTo(72 * 2.125 * 2 / 3 * groundScale);
    } finally {
      numbers.dispose();
      canvas.mockRestore();
    }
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

  it('累計沿用同一浮字，更新時年齡最多為 150 毫秒並逐幀收回彈大比例', () => {
    const paints: { text: string; color: string }[] = [];
    const drawImage = vi.fn();
    const canvas = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
      return {
        canvas: this, strokeText: vi.fn(), clearRect: vi.fn(), drawImage,
        /** 記錄累計重繪的色票。 */
        fillText(this: CanvasRenderingContext2D, text: string) {
          paints.push({ text, color: String(this.fillStyle) });
        },
      } as unknown as CanvasRenderingContext2D;
    });
    const scene = new Scene();
    const numbers = new BattleDamageNumbers(scene, { icons: {}, sprites: {} } as AssetManifest, () => 0);
    const camera = new Matrix4();
    const hit = { ...HIT, skillId: 'firebolt', numberSeries: { endsAtMs: 700 }, numberTargetId: 1 };
    try {
      const burst = new Image(80, 50);
      Object.defineProperty(numbers, 'burst', { value: burst });
      numbers.applySettings({ numberDisplay: 'compact' });
      numbers.add({ ...hit, amount: 100_000 }, '#ffffff', 0);
      const sprite = scene.children[0] as Sprite;
      const texture = sprite.material.map;
      const height = sprite.scale.y;
      numbers.update(400, false, camera, 400);
      numbers.add({ ...hit, x: HIT.x + 70, amount: 200_000, numberElementMult: 1.5 }, '#ffffff', 400, 400);
      numbers.update(0, false, camera, 400);
      const reset = criticalNumberPose(150, 0, false, false);
      expect(sprite.position.x).toBeCloseTo(HIT.x + reset.drift);
      expect(sprite.scale.y).toBeCloseTo(height * reset.scale * 1.35);
      expect(sprite.material.opacity).toBeCloseTo(reset.opacity);

      numbers.update(70, false, camera, 470);
      expect(sprite.scale.y).toBeCloseTo(height * criticalNumberPose(220, 0, false, false).scale * 1.175);
      numbers.update(70, false, camera, 540);
      expect(sprite.scale.y).toBeCloseTo(height * criticalNumberPose(290, 0, false, false).scale);
      numbers.add({ ...hit, amount: 100_000, numberElementMult: 0.75 }, '#ffffff', 600, 600);
      numbers.add({ ...hit, amount: 100_000, crit: true, critTier: 3 }, '#ffffff', 650, 650);
      numbers.add({ ...hit, amount: 100_000, numberFinishedAtMs: 700 }, '#ffffff', 700, 700);
      expect(paints).toEqual([
        { text: '100K', color: '#ffffff' }, { text: '300K', color: '#ff9a4a' },
        { text: '400K', color: '#a8b0b8' }, { text: '500K', color: '#ffe066' },
        { text: '600K', color: '#ffe066' },
      ]);
      expect(drawImage.mock.calls.map(([source]) => source)).toEqual([burst, burst]);
      expect(scene.children).toEqual([sprite]);
      expect(sprite.material.map).toBe(texture);
      // 最後一擊（700 毫秒）後先停留 500 毫秒，2050 毫秒時已在 1500 毫秒的淡出途中。
      numbers.update(1350, false, camera, 2050);
      expect(scene.children).toEqual([sprite]);
      expect(sprite.material.opacity).toBeLessThan(1);
      numbers.update(1500, false, camera, 3550);
      expect(scene.children).toHaveLength(0);
    } finally {
      numbers.dispose();
      canvas.mockRestore();
    }
  });

  it('一般動態的累計浮字在最後一擊後停在頭頂半秒才開始上飄淡出', () => {
    const canvas = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
      return {
        canvas: this, strokeText: vi.fn(), fillText: vi.fn(), clearRect: vi.fn(), drawImage: vi.fn(),
      } as unknown as CanvasRenderingContext2D;
    });
    const scene = new Scene();
    const numbers = new BattleDamageNumbers(scene, { icons: {}, sprites: {} } as AssetManifest, () => 0);
    const camera = new Matrix4();
    const hit = { ...HIT, skillId: 'firebolt', numberSeries: { endsAtMs: 600 }, numberTargetId: 1 };
    try {
      numbers.add({ ...hit, amount: 500 }, '#ffffff', 0);
      numbers.update(16, false, camera, 16);
      numbers.add({ ...hit, amount: 700 }, '#ffffff', 300, 300);
      const sprite = scene.children[0] as Sprite;
      // 累計期間照原作邊命中邊上飄淡出。
      numbers.update(16, false, camera, 316);
      expect(sprite.material.opacity).toBeLessThan(1);
      // 最後一擊後停留：固定在頭頂（地面 0 + START_LIFT 60）、維持全不透明且不再移動。
      numbers.update(16, false, camera, 600);
      expect(sprite.material.opacity).toBe(1);
      expect(sprite.position.y).toBeCloseTo(60);
      const held = sprite.position.clone();
      numbers.update(400, false, camera, 732);
      numbers.update(300, false, camera, 1032);
      expect(sprite.position.equals(held)).toBe(true);
      expect(sprite.material.opacity).toBe(1);
      // 停留結束（600 + 500 毫秒）後才回到原本 1500 毫秒的漂浮與淡出。
      numbers.update(16, false, camera, 1116);
      expect(sprite.material.opacity).toBeLessThan(1);
      expect(sprite.position.equals(held)).toBe(false);
      numbers.update(1500, false, camera, 3116);
      expect(scene.children).toHaveLength(0);
    } finally {
      numbers.dispose();
      canvas.mockRestore();
    }
  });

  it('舊累計跳完後直接移除，新一輪累計不會與淡出中的舊數字並存', () => {
    const canvas = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
      return {
        canvas: this, strokeText: vi.fn(), fillText: vi.fn(), clearRect: vi.fn(), drawImage: vi.fn(),
      } as unknown as CanvasRenderingContext2D;
    });
    const scene = new Scene();
    const numbers = new BattleDamageNumbers(scene, { icons: {}, sprites: {} } as AssetManifest, () => 0);
    const camera = new Matrix4();
    const first = { ...HIT, skillId: 'firebolt', numberSeries: { endsAtMs: 300 }, numberTargetId: 1 };
    const second = { ...HIT, skillId: 'firebolt', numberSeries: { endsAtMs: 2000 }, numberTargetId: 1 };
    try {
      numbers.add({ ...first, amount: 100 }, '#ffffff', 0);
      numbers.add({ ...first, amount: 200 }, '#ffffff', 200, 200);
      const stale = scene.children[0] as Sprite;
      // 停留 500 毫秒後開始淡出，此時舊累計仍留在畫面上。
      numbers.update(16, false, camera, 816);
      expect(stale.material.opacity).toBeLessThan(1);
      // 新一輪累計在同一目標開始：舊的立刻收掉，場上只留一個數字。
      numbers.add({ ...second, amount: 300 }, '#ffffff', 1200, 1200);
      expect(scene.children).toHaveLength(1);
      // 精靈由池子回收重用，判準放在「只剩一個數字且為全不透明的新累計」。
      expect((scene.children[0] as Sprite).material.opacity).toBe(1);
    } finally {
      numbers.dispose();
      canvas.mockRestore();
    }
  });

  it('二連矢首箭擊殺後，次箭在同一張浮字更新數值與色票', () => {
    const paints: { text: string; color: string }[] = [];
    const canvas = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
      return {
        canvas: this, strokeText: vi.fn(), clearRect: vi.fn(),
        fillText(this: CanvasRenderingContext2D, text: string) {
          paints.push({ text, color: String(this.fillStyle) });
        },
      } as unknown as CanvasRenderingContext2D;
    });
    const scene = new Scene();
    const numbers = new BattleDamageNumbers(scene, { icons: {}, sprites: {} } as AssetManifest, () => 0);
    const series = { endsAtMs: 180, echoesOnDeadTarget: true as const };
    try {
      numbers.addEcho(series, 1, 100);
      expect(scene.children).toHaveLength(0);
      numbers.add({ ...HIT, amount: 50, skillId: 'double_strafe', numberSeries: series, numberTargetId: 1,
        numberFinishedAtMs: 130, numberElementMult: 0.75 }, '#ffffff', 130, 130);
      const sprite = scene.children[0] as Sprite;
      const texture = sprite.material.map;
      numbers.update(50, false, new Matrix4(), 180);
      const position = sprite.position.clone();
      numbers.addEcho(series, 1, 180);
      expect(scene.children).toEqual([sprite]);
      expect(sprite.material.map).toBe(texture);
      expect(sprite.position).toEqual(position);
      expect(paints.map(({ color }) => color)).toEqual(['#a8b0b8', '#a8b0b8']);
      expect(Number(paints[1]?.text)).toBeGreaterThanOrEqual(95);
      expect(Number(paints[1]?.text)).toBeLessThanOrEqual(105);
    } finally {
      numbers.dispose();
      canvas.mockRestore();
    }
  });

  it('直線累計重設年齡時保留已行進的位置與亂數速度', () => {
    const canvas = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
      return { canvas: this, strokeText: vi.fn(), clearRect: vi.fn(), fillText: vi.fn() } as unknown as CanvasRenderingContext2D;
    });
    const random = vi.spyOn(globalThis.crypto, 'getRandomValues').mockReturnValue(new Uint32Array([0xc0000000]));
    const scene = new Scene();
    const numbers = new BattleDamageNumbers(scene, { icons: {}, sprites: {} } as AssetManifest, () => 0);
    const hit = { ...HIT, numberSeries: { endsAtMs: 650 }, numberTargetId: 1 };
    const camera = new Matrix4();
    try {
      numbers.applySettings({ straightNumbers: true });
      numbers.add(hit, '#ffffff', 0);
      const sprite = scene.children[0] as Sprite;
      numbers.update(500, false, camera, 500);
      numbers.add(hit, '#ffffff', 500, 500);
      numbers.update(100, false, camera, 600);
      expect(random).toHaveBeenCalledTimes(1);
      expect(sprite.position.toArray()).toEqual([HIT.x + 6, 96, HIT.y]);
      expect(sprite.material.opacity).toBe(1);
    } finally {
      numbers.dispose();
      canvas.mockRestore();
      random.mockRestore();
    }
  });

  it('減少動態效果時單段結束後移入 WebGL，累計維持頭頂位置', () => {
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
      numbers.update(0, true, camera.matrixWorld, 180);
      numbers.drawTotals(overlay, () => ({ x: 320, y: 240, scale: 1 }), 640, 480);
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

  it('只限制多段累計，隱藏的累計仍能接收命中並在有空位時出現', () => {
    const painted = new Map<HTMLCanvasElement, string>();
    const canvas = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
      const surface = this;
      return {
        canvas: surface, clearRect: vi.fn(), strokeText: vi.fn(),
        fillText: (value: string) => painted.set(surface, value),
      } as unknown as CanvasRenderingContext2D;
    });
    const numbers = new BattleDamageNumbers(new Scene(), { icons: {}, sprites: {} } as AssetManifest, () => 0, true);
    const overlay = { save: vi.fn(), restore: vi.fn(), drawImage: vi.fn() };
    const project = () => ({ x: 320, y: 300, scale: 1 });
    const numberSeries = { endsAtMs: 800 };
    try {
      numbers.add({ ...HIT, amount: 900, numberTargetId: 9, numberSeries }, '#fff', 0);
      for (let i = 1; i <= 5; i++) {
        const hit = { ...HIT, amount: i * 10, numberTargetId: i, numberSeries };
        numbers.add(hit, '#fff', 0);
        numbers.add(hit, '#fff', 0);
      }
      numbers.drawTotals(overlay as unknown as CanvasRenderingContext2D, project, 640, 480);
      expect(overlay.drawImage.mock.calls.map(([image]) => painted.get(image)))
        .toEqual(['900', '100', '80', '60', '40']);

      const previous = overlay.drawImage.mock.calls.slice(1).map(([, , y]) => y);
      expect(previous.every((y, i) => i === 0 || y < previous[i - 1])).toBe(true);

      numbers.add({ ...HIT, amount: 200, numberTargetId: 1, numberSeries }, '#fff', 100);
      overlay.drawImage.mockClear();
      numbers.drawTotals(overlay as unknown as CanvasRenderingContext2D, project, 640, 480);
      expect(overlay.drawImage.mock.calls.map(([image]) => painted.get(image)))
        .toEqual(['900', '100', '80', '60', '220']);
    } finally {
      numbers.dispose();
      canvas.mockRestore();
    }
  });
});
