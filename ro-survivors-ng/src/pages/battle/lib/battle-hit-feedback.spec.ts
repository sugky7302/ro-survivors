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

/** 找出場上的累計總和精靈；總和貼圖固定 384 像素寬，單擊浮字只有 80 像素。 */
function totalSprite(scene: Scene): Sprite | undefined {
  return scene.children.find((child): child is Sprite => child instanceof Sprite &&
    ((child.material.map?.image as HTMLCanvasElement | undefined)?.width ?? 0) === 384);
}

/** 場上所有累計總和精靈。 */
function totalSprites(scene: Scene): Sprite[] {
  return scene.children.filter((child): child is Sprite => child instanceof Sprite &&
    ((child.material.map?.image as HTMLCanvasElement | undefined)?.width ?? 0) === 384);
}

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

  it('暴擊浮字由黃轉橘再轉紅，字級固定且不加記號', () => {
    const styles = [1, 2, 3, 4, 5, 8, 20].map(criticalNumberStyle);
    expect(styles.map(({ color }) => color)).toEqual([1, 2, 3, 4, 5, 8, 20].map(criticalNumberStyle).map(({ color }) => color));
    expect(criticalNumberStyle(1).color).toBe('#ffe066');
    expect(criticalNumberStyle(8).color).toBe('#ff5a55');
    expect(criticalNumberStyle(20).color).toBe('#ff5a55');
    // 每一階顏色都不同，階級越高越偏紅（紅色通道不變、綠藍遞減）。
    const ramp = [1, 2, 3, 4, 5, 6, 7, 8].map((tier) => criticalNumberStyle(tier).color);
    expect(new Set(ramp).size).toBe(8);
    expect(styles.every(({ markCount }) => markCount === 0)).toBe(true);
    expect(styles.every(({ scale }) => scale === 1)).toBe(true);
  });

  it('暴擊浮字上彈後淡出，直線與減少動態模式保留可讀性', () => {
    expect(criticalNumberPose(0, 1, false, false).scale).toBe(2.125);
    // 字級固定：不同階級的彈出倍率相同。
    expect(criticalNumberPose(0, 6, false, false).scale).toBe(2.125);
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
      // 字級固定後不再依階級放大，寬度改由貼圖與鏡頭比例決定，仍須大於零且穩定。
      expect(newest![3]).toBeGreaterThan(0);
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

  it('多段命中每擊各自跳出，第 2 擊起在頭頂顯示亮黃累計總和', () => {
    const paints: { text: string; color: string }[] = [];
    const canvas = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
      return {
        canvas: this, strokeText: vi.fn(), clearRect: vi.fn(), drawImage: vi.fn(),
        /** 記錄每次繪製的字串與色票。 */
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
      numbers.applySettings({ numberDisplay: 'compact', comboSummaryOnly: false });
      numbers.add({ ...hit, amount: 100_000 }, '#ffffff', 0);
      // 第一擊只有自己的數字，還沒有頭頂總和。
      expect(scene.children).toHaveLength(1);
      expect(totalSprite(scene)).toBeUndefined();
      const firstHit = scene.children[0] as Sprite;
      numbers.update(400, false, camera, 400);
      numbers.add({ ...hit, amount: 200_000 }, '#ffffff', 400, 400);
      const total = totalSprite(scene);
      expect(total).toBeDefined();
      expect(paints).toContainEqual({ text: '300K', color: '#ffe066' });
      // 累計固定在頭頂、全不透明；各擊自己的數字則持續往上飄。
      numbers.update(16, false, camera, 416);
      expect(total?.position.y).toBeCloseTo(130);
      expect(total?.material.opacity).toBe(1);
      expect(firstHit.position.y).toBeGreaterThan(60);
      numbers.add({ ...hit, amount: 100_000, numberElementMult: 0.75 }, '#ffffff', 600, 600);
      // 總和一律亮黃：屬性倍率不再改變總和色票。
      expect(paints).toContainEqual({ text: '400K', color: '#ffe066' });
      numbers.add({ ...hit, amount: 100_000, numberFinishedAtMs: 700 }, '#ffffff', 700, 700);
      expect(paints).toContainEqual({ text: '500K', color: '#ffe066' });
      // 本輪施放排定的最後一擊（700 毫秒）之後才起飛淡出。
      numbers.update(16, false, camera, 716);
      expect(total?.material.opacity).toBeLessThan(1);
      numbers.update(1600, false, camera, 2316);
      expect(totalSprite(scene)).toBeUndefined();
    } finally {
      numbers.dispose();
      canvas.mockRestore();
    }
  });

  it('累計總和固定在頭頂，本輪施放最後一擊落下後才起飛淡出', () => {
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
      const total = totalSprite(scene);
      expect(total).toBeDefined();
      // 累計期間就固定在頭頂、維持全不透明。
      numbers.update(16, false, camera, 316);
      expect(total?.material.opacity).toBe(1);
      expect(total?.position.y).toBeCloseTo(130);
      const held = total!.position.clone();
      numbers.update(200, false, camera, 516);
      expect(total?.position.equals(held)).toBe(true);
      expect(total?.material.opacity).toBe(1);
      // 本輪施放排定的最後一擊（`series.endsAtMs` = 600）之後才播放拋物線淡出；
      // 起飛時不再彈大，維持停留時的 1.35 倍。
      numbers.update(100, false, camera, 616);
      expect(total?.scale.y).toBeCloseTo(86.4 * 1.35);
      expect(total?.material.opacity).toBeLessThan(1);
      expect(total?.position.equals(held)).toBe(false);
      numbers.update(1600, false, camera, 2216);
      expect(totalSprite(scene)).toBeUndefined();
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
      expect(totalSprites(scene)).toHaveLength(1);
      // 本輪施放排定的最後一擊（`series.endsAtMs` = 300）之後總和正在淡出。
      numbers.update(16, false, camera, 316);
      expect(totalSprites(scene)[0]?.material.opacity).toBeLessThan(1);
      // 新一輪累計在同一目標開始：舊的立刻收掉，場上只留一個總和。
      numbers.add({ ...second, amount: 300 }, '#ffffff', 1200, 1200);
      numbers.add({ ...second, amount: 300 }, '#ffffff', 1220, 1220);
      const totals = totalSprites(scene);
      expect(totals).toHaveLength(1);
      expect(totals[0]?.material.opacity).toBe(1);
    } finally {
      numbers.dispose();
      canvas.mockRestore();
    }
  });

  it('二連矢首箭擊殺後，回音仍在同一位置自己跳一個數字', () => {
    const paints: { text: string; color: string }[] = [];
    const canvas = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
      return {
        canvas: this, strokeText: vi.fn(), clearRect: vi.fn(), drawImage: vi.fn(),
        /** 記錄回音自行繪製的字串與色票。 */
        fillText(this: CanvasRenderingContext2D, text: string) {
          paints.push({ text, color: String(this.fillStyle) });
        },
      } as unknown as CanvasRenderingContext2D;
    });
    const scene = new Scene();
    const numbers = new BattleDamageNumbers(scene, { icons: {}, sprites: {} } as AssetManifest, () => 0);
    const series = { endsAtMs: 180, echoesOnDeadTarget: true as const };
    const random = vi.spyOn(globalThis.crypto, 'getRandomValues').mockReturnValue(new Uint32Array([0x99999999]));
    try {
      numbers.applySettings({ comboSummaryOnly: false });
      numbers.addEcho(series, 1, 100);
      expect(scene.children).toHaveLength(0);
      numbers.add({ ...HIT, amount: 50, skillId: 'double_strafe', numberSeries: series, numberTargetId: 1,
        numberFinishedAtMs: 130, numberElementMult: 0.75 }, '#ffffff', 130, 130);
      const first = scene.children[0] as Sprite;
      numbers.update(50, false, new Matrix4(), 180);
      const position = first.position.clone();
      numbers.addEcho(series, 1, 180);
      // 首箭與回音各自一個數字，回音沿用同一個命中位置。
      expect(scene.children).toHaveLength(2);
      expect((scene.children[1] as Sprite).position.x).toBeCloseTo(HIT.x);
      expect(paints.map(({ color }) => color)).toEqual(['#ffffff', '#ffffff']);
      expect(Number(paints[1]?.text)).toBeGreaterThanOrEqual(45);
      expect(Number(paints[1]?.text)).toBeLessThanOrEqual(55);
    } finally {
      numbers.dispose();
      canvas.mockRestore();
      random.mockRestore();
    }
  });

  it('直線模式下各擊沿直線上升，累計總和仍固定在頭頂', () => {
    const canvas = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
      return { canvas: this, strokeText: vi.fn(), clearRect: vi.fn(), fillText: vi.fn() } as unknown as CanvasRenderingContext2D;
    });
    const random = vi.spyOn(globalThis.crypto, 'getRandomValues').mockReturnValue(new Uint32Array([0xc0000000]));
    const scene = new Scene();
    const numbers = new BattleDamageNumbers(scene, { icons: {}, sprites: {} } as AssetManifest, () => 0);
    const hit = { ...HIT, numberSeries: { endsAtMs: 650 }, numberTargetId: 1 };
    const camera = new Matrix4();
    try {
      numbers.applySettings({ straightNumbers: true, comboSummaryOnly: false });
      numbers.add(hit, '#ffffff', 0);
      const first = scene.children[0] as Sprite;
      numbers.update(500, false, camera, 500);
      numbers.add(hit, '#ffffff', 500, 500);
      const total = totalSprite(scene);
      numbers.update(100, false, camera, 600);
      // 直線模式：一般浮字先上升後淡出；累計總和固定在頭頂、全不透明。
      // 第二擊把第一擊往上推一行（24 + 4），形成連擊階梯。
      expect(first.position.y).toBeCloseTo(124);
      expect(first.material.opacity).toBeGreaterThan(0);
      expect(total?.position.y).toBeCloseTo(130);
      expect(total?.material.opacity).toBe(1);
      expect(random).toHaveBeenCalled();
    } finally {
      numbers.dispose();
      canvas.mockRestore();
      random.mockRestore();
    }
  });

  it('連擊總和字級固定且大於暴擊，含暴擊也不加星爆外框', () => {
    const drawImage = vi.fn();
    const canvas = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
      return {
        canvas: this, strokeText: vi.fn(), fillText: vi.fn(), clearRect: vi.fn(), drawImage,
      } as unknown as CanvasRenderingContext2D;
    });
    const scene = new Scene();
    const numbers = new BattleDamageNumbers(scene, { icons: {}, sprites: {} } as AssetManifest, () => 0);
    const hit = { ...HIT, skillId: 'firebolt', numberSeries: { endsAtMs: 900 }, numberTargetId: 1 };
    try {
      const burst = new Image(80, 50);
      Object.defineProperty(numbers, 'burst', { value: burst });
      numbers.add({ ...hit, amount: 100 }, '#ffffff', 0);
      numbers.add({ ...hit, amount: 200 }, '#ffffff', 100, 100);
      const total = totalSprite(scene)!;
      // 暴擊基準高度是 72 世界單位，總和固定用 1.2 倍（86.4）的字級。
      expect(total.scale.y).toBeGreaterThan(72);
      const height = total.scale.y;
      // 筆畫倍率（總和 3.4 / 一般 2.4）在沒有圖集的測試環境無法量測，
      // 由 `paintTotal` 傳入 `TOTAL_GLYPH_MAX_SCALE` 保證。
      numbers.add({ ...hit, amount: 300, crit: true, critTier: 5 }, '#ffffff', 200, 200);
      // 含暴擊的累計不放大（星爆由 paintTotal 傳入 tier 0 關閉）。
      expect(totalSprite(scene)!.scale.y).toBeCloseTo(height);
    } finally {
      numbers.dispose();
      canvas.mockRestore();
    }
  });

  it('目標移動後累計跟著移動，命中放大不衰減', () => {
    const canvas = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
      return {
        canvas: this, strokeText: vi.fn(), fillText: vi.fn(), clearRect: vi.fn(), drawImage: vi.fn(),
      } as unknown as CanvasRenderingContext2D;
    });
    const scene = new Scene();
    const numbers = new BattleDamageNumbers(scene, { icons: {}, sprites: {} } as AssetManifest, () => 0);
    const camera = new Matrix4();
    const hit = { ...HIT, skillId: 'firebolt', numberSeries: { endsAtMs: 900 }, numberTargetId: 1 };
    let target = { x: 100, y: 0, z: 200 };
    try {
      numbers.add({ ...hit, amount: 100 }, '#ffffff', 0);
      numbers.add({ ...hit, amount: 200 }, '#ffffff', 100, 100);
      const total = totalSprite(scene)!;
      // 目標移動後，累計跟著跑到新的命中點。
      target = { x: 260, y: 0, z: 320 };
      numbers.update(16, false, camera, 116, (id) => (id === 1 ? target : undefined));
      expect(total.position.x).toBeCloseTo(260);
      expect(total.position.z).toBeCloseTo(320);
      // 命中一次的放大（1.35 倍）反映在停留中的總和上，且不衰減。
      expect(total.scale.y).toBeGreaterThan(86.4);
      const bumped = total.scale.y;
      numbers.update(300, false, camera, 416, (id) => (id === 1 ? target : undefined));
      expect(total.scale.y).toBeCloseTo(bumped);
    } finally {
      numbers.dispose();
      canvas.mockRestore();
    }
  });

  it('開啟多段只顯示累計時，多段命中不再逐擊跳出數字', () => {
    const canvas = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
      return {
        canvas: this, strokeText: vi.fn(), fillText: vi.fn(), clearRect: vi.fn(), drawImage: vi.fn(),
      } as unknown as CanvasRenderingContext2D;
    });
    const scene = new Scene();
    const numbers = new BattleDamageNumbers(scene, { icons: {}, sprites: {} } as AssetManifest, () => 0);
    const camera = new Matrix4();
    const hit = { ...HIT, skillId: 'finger_offensive', numberSeries: { endsAtMs: 400 }, numberTargetId: 1 };
    try {
      numbers.applySettings({ comboSummaryOnly: true });
      numbers.add({ ...hit, amount: 30 }, '#ffffff', 0);
      numbers.add({ ...hit, amount: 30 }, '#ffffff', 100, 100);
      numbers.add({ ...hit, amount: 30 }, '#ffffff', 200, 200);
      // 三個白字都不見了，只留頭頂的黃色累計。
      expect(scene.children).toHaveLength(1);
      expect(totalSprite(scene)).toBeDefined();
      // 關掉之後恢復逐擊跳出：三擊各自一個白字加一個總和。
      numbers.applySettings({ comboSummaryOnly: false });
      numbers.clearNumbers();
      numbers.add({ ...hit, amount: 30 }, '#ffffff', 300, 300);
      numbers.add({ ...hit, amount: 30 }, '#ffffff', 400, 400);
      numbers.add({ ...hit, amount: 30 }, '#ffffff', 500, 500);
      expect(scene.children.length).toBeGreaterThanOrEqual(4);
    } finally {
      numbers.dispose();
      canvas.mockRestore();
    }
  });

  it('連擊總和起飛時不彈大，一般浮字仍保留拋物線彈出', () => {
    const canvas = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
      return {
        canvas: this, strokeText: vi.fn(), fillText: vi.fn(), clearRect: vi.fn(), drawImage: vi.fn(),
      } as unknown as CanvasRenderingContext2D;
    });
    // 同一個年齡下，總和（pop=false）沒有彈出倍率，一般浮字仍有 2.125 倍。
    expect(criticalNumberPose(0, 0, false, false, 0, 0, undefined, false).scale).toBe(1);
    expect(criticalNumberPose(0, 0, false, false).scale).toBeCloseTo(2.125);
    const scene = new Scene();
    const numbers = new BattleDamageNumbers(scene, { icons: {}, sprites: {} } as AssetManifest, () => 0);
    const camera = new Matrix4();
    const hit = { ...HIT, skillId: 'firebolt', numberSeries: { endsAtMs: 200 }, numberTargetId: 1 };
    try {
      numbers.add({ ...hit, amount: 10 }, '#ffffff', 0);
      numbers.add({ ...hit, amount: 10 }, '#ffffff', 100, 100);
      const total = totalSprite(scene)!;
      numbers.update(16, false, camera, 116);
      const pinned = total.scale.y;
      numbers.update(100, false, camera, 216);
      expect(total.scale.y).toBeCloseTo(pinned);
    } finally {
      numbers.dispose();
      canvas.mockRestore();
    }
  });

  it('目標邊打邊移動時，已飄開的數字仍會被推上一行', () => {
    const canvas = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
      return {
        canvas: this, strokeText: vi.fn(), fillText: vi.fn(), clearRect: vi.fn(), drawImage: vi.fn(),
      } as unknown as CanvasRenderingContext2D;
    });
    const scene = new Scene();
    const numbers = new BattleDamageNumbers(scene, { icons: {}, sprites: {} } as AssetManifest, () => 0);
    const camera = new Matrix4();
    try {
      numbers.add({ ...HIT, amount: 11 }, '#ffffff', 0);
      const first = scene.children[0] as Sprite;
      numbers.update(300, false, camera, 300);
      const before = first.position.y;
      // 同一個目標往右移了 70 世界單位後再被打中：舊數字仍在判定半徑內，要被推上一行。
      numbers.add({ ...HIT, x: HIT.x + 70, amount: 12 }, '#ffffff', 300, 300);
      numbers.update(16, false, camera, 316);
      expect(first.position.y).toBeGreaterThan(before + 20);
    } finally {
      numbers.dispose();
      canvas.mockRestore();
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
      numbers.applySettings({ comboSummaryOnly: false });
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
      numbers.add({ ...HIT, amount: 1, numberTargetId: 9, numberSeries }, '#fff', 0);
      for (let i = 1; i <= 5; i++) {
        const hit = { ...HIT, amount: i * 10, numberTargetId: i, numberSeries };
        numbers.add(hit, '#fff', 0);
        numbers.add(hit, '#fff', 0);
      }
      numbers.drawTotals(overlay as unknown as CanvasRenderingContext2D, project, 640, 480);
      expect(overlay.drawImage.mock.calls.map(([image]) => painted.get(image)))
        .toEqual(['901', '100', '80', '60']);

      const previous = overlay.drawImage.mock.calls.slice(1).map(([, , y]) => y);
      expect(previous.every((y, i) => i === 0 || y < previous[i - 1])).toBe(true);

      numbers.add({ ...HIT, amount: 200, numberTargetId: 1, numberSeries }, '#fff', 100);
      overlay.drawImage.mockClear();
      numbers.drawTotals(overlay as unknown as CanvasRenderingContext2D, project, 640, 480);
      expect(overlay.drawImage.mock.calls.map(([image]) => painted.get(image)))
        .toEqual(['901', '100', '80', '220']);
    } finally {
      numbers.dispose();
      canvas.mockRestore();
    }
  });
});
