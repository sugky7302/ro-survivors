import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AssetManifest } from '@web/adapters/assets';
import { criticalMonsterHitTier, type MonsterHit, criticalNumberPose, criticalNumberStyle } from '@renderer';
import { BattleDamageNumbers } from './battle-visuals';
import { Matrix4, Scene, Sprite } from '@renderer/testing';

/** 用畫布上的實際字串追蹤拆段結果，不依賴池內物件的配置次序。 */
function setup(overlay = false) {
  const text = new Map<HTMLCanvasElement, string>();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
    return { canvas: this, strokeText: vi.fn(), fillText: (value: string) => text.set(this, value) } as unknown as CanvasRenderingContext2D;
  });
  const scene = new Scene();
  const numbers = new BattleDamageNumbers(scene, { icons: {}, sprites: {} } as AssetManifest, () => 0, overlay);
  numbers.applySettings({ numberDisplay: 'raw', fxQuality: 'high' });
  const update = (dt: number, now = 0) => {
    numbers.beginFrame(dt);
    numbers.update(false, new Matrix4(), now);
  };
  const visible = () => scene.children.filter((child): child is Sprite => child instanceof Sprite && child.visible);
  const labels = () => visible().map(sprite => text.get(sprite.material.map!.image as HTMLCanvasElement) ?? 'burst');
  const draw = () => {
    const order: string[] = [];
    const project = () => ({ x: 250, y: 400, scale: 1 });
    const ctx = { save: vi.fn(), restore: vi.fn(),
      drawImage: (img: HTMLCanvasElement) => order.push(text.get(img) ?? 'burst') } as unknown as CanvasRenderingContext2D;
    numbers.draw(ctx, 800, 600, project);
    return order;
  };
  return { scene, numbers, visible, labels, update, draw };
}

afterEach(() => vi.restoreAllMocks());

const HIT: MonsterHit = {
  type: 'damage', x: 100, y: 200, amount: 14, crit: false,
  skillId: 'atk_sword', isPlayerTarget: false,
};

describe('暴擊浮字', () => {
  it('普攻和技能共用暴擊階級。舊事件歸入第一階，非暴擊與持續傷害回傳零', () => {
    expect(criticalMonsterHitTier({ ...HIT, crit: true })).toBe(1);
    expect(criticalMonsterHitTier({ ...HIT, skillId: 'firebolt', crit: true, critTier: 3 })).toBe(3);
    expect(criticalMonsterHitTier(HIT)).toBe(0);
    expect(criticalMonsterHitTier({ ...HIT, crit: true, isPlayerTarget: true })).toBe(0);
    expect(criticalMonsterHitTier({ ...HIT, crit: true, status: 'burn' })).toBe(0);
  });

  it.each([[1, 37.4], [1111, 38], [1386, 44], [8888, 46], [888888, 62]])('暴擊 %i 依字寬縮放星芒並維持原圖比例', (amount, width) => {
    const { numbers, update, visible } = setup();
    numbers.add({ ...HIT, crit: true, amount }, '#fff', 0);
    update(120);
    const star = visible()[0]!;
    expect(star.scale.x).toBeCloseTo(width * 2.4 * 1.2 * 1.294);
    expect(star.scale.y / star.scale.x).toBeCloseTo(58 / 68);
    numbers.dispose();
  });

  it('各階暴擊共用原圖黑框，星芒同步出現並跟隨到淡出', () => {
    expect(criticalNumberStyle(1)).toMatchObject({ color: '#ffe066', scale: 1.35 });
    expect(criticalNumberStyle(8)).toEqual({ color: '#ffe066', scale: 1.35 });
    const { numbers, update, labels, visible } = setup();
    numbers.add({ ...HIT, crit: true }, '#fff', 0);
    update(0);
    expect(labels()).toEqual(['burst', '14']);
    update(300);
    expect(visible()[0]!.position).toEqual(visible()[1]!.position);
    update(500);
    expect(labels()).toEqual(['burst', '14']);
    expect(visible()[0]!.material.opacity).toBeCloseTo(visible()[1]!.material.opacity);
    update(700);
    expect(labels()).toEqual([]);
    numbers.dispose();
  });

  it('低幀率先推進舊字，再顯示本幀新星芒', () => {
    const { numbers, update, draw } = setup(true);
    numbers.beginFrame(50);
    numbers.add({ ...HIT, crit: true }, '#fff', 50);
    update(0);
    expect(draw()).toEqual(['burst', '14']);
    update(50);
    expect(draw()).toEqual(['burst', '14']);
    numbers.dispose();
  });

  it('即時調整已出現的星芒和暴擊字，保留原本動畫進度', () => {
    const { numbers, update, visible } = setup();
    numbers.add({ ...HIT, crit: true }, '#fff', 0);
    update(0);
    update(100);
    const heights = visible().map(sprite => sprite.scale.y);
    expect(heights).toHaveLength(2);
    numbers.applySettings({ damageNumberScale: 1.8 });
    update(0);
    expect(visible()).toHaveLength(2);
    visible().forEach((sprite, i) => expect(sprite.scale.y).toBeCloseTo(heights[i]! * 1.5));
  });

  it.each([2, 5, 8, 12])('單次攻擊分 %i 段，整數餘數守恆，黃字與最後一段同時出現', count => {
    const { numbers, update, visible, labels } = setup();
    numbers.add({ ...HIT, crit: true, amount: 101, hitCount: count }, '#fff', 0);
    update(0);
    expect(labels()).toHaveLength(1);
    const gap = count > 6 ? 50 : 70;
    update((count - 1) * gap - 1);
    expect(labels()).toHaveLength(count - 1);
    update(1);
    expect(labels()).toHaveLength(count + 1);
    expect(labels().slice(0, count).reduce((sum, v) => sum + Number(v), 0)).toBe(101);
    expect(labels().at(-1)).toBe('101');
    const top = visible()[count - 1]!.position.y;
    expect(top).toBeCloseTo(60 + (count - 1) * (count > 6 ? 22.5 : 30) * 1.2);
    expect(visible().at(-1)!.position.y).toBeCloseTo(top + 40 * 1.2);
    update(650);
    expect(labels()).toEqual(['101']);
    expect(visible()[0]!.position.x).toBe(HIT.x);
    update(450);
    expect(labels()).toEqual([]);
    numbers.dispose();
  });

  it('治療、玩家受擊與一般傷害同步套用目前比例，零傷害不顯示', () => {
    const { numbers, update, visible } = setup();
    numbers.add({ type: 'heal', x: 0, y: 0, amount: 10 }, '#0f0', 0);
    numbers.add({ ...HIT, isPlayerTarget: true }, '#f00', 0);
    numbers.add(HIT, '#fff', 0);
    numbers.add({ ...HIT, amount: 0 }, '#fff', 0);
    update(80);
    expect(visible()).toHaveLength(3);
    for (const sprite of visible()) expect(sprite.scale.y).toBeCloseTo(40 * 1.2 * 1.2075);
    numbers.applySettings({ damageNumberScale: 1.8 });
    update(0);
    for (const sprite of visible()) expect(sprite.scale.y).toBeCloseTo(40 * 1.8 * 1.2075);
    numbers.dispose();
  });

  it('相鄰目標按字形大小避讓，保留各段與總傷且不超出畫面', () => {
    const { numbers } = setup(true);
    numbers.add({ ...HIT, amount: 1, numberTargetId: 1 }, '#fff', 0);
    numbers.add({ ...HIT, x: 120, amount: 4, hitCount: 2, numberTargetId: 2 }, '#fff', 0);
    numbers.beginFrame(70);
    numbers.update(true, new Matrix4());
    const centers: number[] = [];
    const ctx = { save: vi.fn(), restore: vi.fn(),
      drawImage: (_image: HTMLCanvasElement, x: number, _y: number, w: number) => centers.push(x + w / 2),
    } as unknown as CanvasRenderingContext2D;
    numbers.draw(ctx, 800, 600, x => ({ x, y: 400, scale: 1 }));
    expect(centers).toHaveLength(4);
    expect(Math.abs(centers[1]! - centers[0]!)).toBeGreaterThanOrEqual(31.5);
    for (const center of centers) expect(Math.abs(center - 120)).toBeLessThanOrEqual(39);
    numbers.dispose();
  });

  it('手機最大倍率下，邊緣一般字留在畫面內，重疊時垂直避開暴擊字', () => {
    const { numbers } = setup(true);
    numbers.applySettings({ damageNumberScale: 1.8 });
    numbers.add({ ...HIT, amount: 123, x: 5 }, '#fff', 0);
    numbers.add({ ...HIT, amount: 123, x: 65, crit: true }, '#fff', 0);
    numbers.update(true, new Matrix4());
    const centers: number[][] = [];
    const ctx = { save: vi.fn(), restore: vi.fn(),
      drawImage: (_image: HTMLCanvasElement, x: number, y: number, w: number, h: number) =>
        centers.push([x + w / 2, y + h / 2]),
    } as unknown as CanvasRenderingContext2D;
    numbers.draw(ctx, 360, 640, x => ({ x, y: 300, scale: 1 }));
    expect(centers[0]![0]).toBeGreaterThanOrEqual(55 * 1.8 * 1.25 / 2 + 2);
    expect(Math.abs(centers[0]![1]! - 300)).toBeGreaterThan(72);
    expect(centers[1]).toEqual(centers[2]);
    expect(centers[2]).toEqual([65, 300]);
    numbers.dispose();
  });

  it.each([320, 640])('畫面高 %i 時，連擊與總傷為戰況列留白，單段字保留原位', height => {
    const { numbers } = setup(true);
    numbers.applySettings({ damageNumberScale: 1.8 });
    numbers.add({ ...HIT, x: 80 }, '#fff', 0);
    numbers.add({ ...HIT, x: 300, hitCount: 2 }, '#fff', 0);
    numbers.beginFrame(70);
    numbers.update(true, new Matrix4());
    const tops: number[] = [];
    const ctx = { save: vi.fn(), restore: vi.fn(),
      drawImage: (_image: HTMLCanvasElement, _x: number, y: number, _w: number, h: number) =>
        tops.push(y + (h - 32 * 1.8 * 1.25) / 2),
    } as unknown as CanvasRenderingContext2D;
    numbers.draw(ctx, 400, height, x => ({ x, y: x === 80 ? 60 : 190, scale: 1 }));
    expect(tops).toHaveLength(4);
    expect(tops[0]).toBeCloseTo(60 - 32 * 1.8 * 1.25 / 2);
    for (const top of tops.slice(1)) expect(top).toBeGreaterThanOrEqual(Math.min(128, height / 4));
    // 兩段白字與總傷在同一條窄欄內。總傷保留頂端，白字須讓出至少一個字高。
    for (const top of tops.slice(1, 3)) expect(top - tops[3]!).toBeGreaterThanOrEqual(32 * 1.8 * 1.25);
    numbers.dispose();
  });

  it('未標示累加的獨立命中、持續傷害與玩家受擊都不產生黃字', () => {
    const { numbers, labels, update } = setup();
    const series = { endsAtMs: 120 };
    for (let i = 0; i < 2; i++) numbers.add({ ...HIT, numberSeries: series, numberTargetId: 7 }, '#fff', i);
    numbers.add({ ...HIT, status: 'burn', hitCount: 8 }, '#fff', 0);
    numbers.add({ ...HIT, isPlayerTarget: true, hitCount: 8 }, '#fff', 0);
    update(350, 350);
    expect(labels()).toEqual(['14', '14', '14', '14']);
    numbers.dispose();
  });

  it('真實多擊按施放和目標分組，只累加有效傷害，回音不加入', () => {
    const { numbers, labels, update } = setup();
    const numberSeries = { endsAtMs: 160, echoesOnDeadTarget: true as const };
    const hit = { ...HIT, sumHits: true as const, numberSeries, numberTargetId: 1 };
    numbers.add(hit, '#fff', 0);
    numbers.add({ ...hit, numberTargetId: 2 }, '#fff', 0);
    numbers.add({ ...hit, numberSeries: { ...numberSeries } }, '#fff', 0);
    numbers.add({ ...hit, amount: 25 }, '#fff', 50);
    numbers.addEcho(numberSeries, 1, 150);
    update(159, 159);
    expect([...labels()].sort()).toEqual(['14', '14', '14', '25', '25', '39']);
    update(1, 160);
    expect(labels().filter((label) => label === '39')).toHaveLength(1);
    expect(labels()).toHaveLength(6);
    numbers.dispose();
  });

  it('疊圖上的下一段會保留上一段暴擊與星芒，保留最新累計黃字', () => {
    const { numbers, draw, update } = setup(true);
    const hit = { ...HIT, sumHits: true as const, numberSeries: { endsAtMs: 300 }, numberTargetId: 1 };
    numbers.add({ ...hit, crit: true }, '#fff', 0);
    update(0);
    expect(draw()).toEqual(['burst', '14']);
    numbers.add({ ...hit, amount: 25 }, '#fff', 0);
    update(50);
    expect(draw().sort()).toEqual(['14', '25', '39', 'burst']);
    numbers.add({ ...hit, amount: 10 }, '#fff', 0);
    update(0);
    expect(draw().sort()).toEqual(['10', '14', '25', '49', 'burst']);
    numbers.dispose();
  });

  it('同目標跨施放只保留最新出場的總傷，其他目標與單段數字不受影響', () => {
    const { numbers, labels, update } = setup();
    const hit = { ...HIT, sumHits: true as const, numberSeries: { endsAtMs: 300 }, numberTargetId: 1 };
    for (const numberTargetId of [1, 2]) {
      numbers.add({ ...hit, numberTargetId }, '#fff', 0);
      numbers.add({ ...hit, numberTargetId }, '#fff', 0);
    }
    numbers.add({ ...HIT, hitCount: 2, amount: 100, numberTargetId: 1 }, '#fff', 0);
    const next = { ...hit, numberSeries: { endsAtMs: 400 }, amount: 20 };
    numbers.add(next, '#fff', 0);
    update(0);
    expect(labels().filter(label => label === '28')).toHaveLength(2);
    numbers.add(next, '#fff', 0);
    update(69);
    expect(labels().sort()).toEqual(['14', '14', '14', '14', '20', '20', '28', '40', '50']);
    update(1);
    expect(labels().sort()).toEqual(['100', '14', '14', '14', '14', '20', '20', '28', '50', '50']);
    numbers.dispose();
  });

  it('二連矢連發保留四筆單段傷害，黃字只留同一輪的最新總和', () => {
    const { numbers, labels, update } = setup();
    const hit = { ...HIT, skillId: 'double_strafe', sumHits: true as const,
      numberSeries: { endsAtMs: 280 }, numberTargetId: 1 };
    for (const [i, amount] of [22, 22, 23, 23].entries()) {
      const elapsed = 130 + i * 50;
      numbers.add({ ...hit, amount }, '#fff', elapsed, elapsed);
      update(i ? 50 : 0, elapsed);
      if (i === 1) expect(labels().sort()).toEqual(['22', '22', '44']);
      if (i === 2) expect(labels().sort()).toEqual(['22', '22', '23', '67']);
    }
    expect(labels().sort()).toEqual(['22', '22', '23', '23', '90']);
    numbers.dispose();
  });

  it('累計黃字每打一段就更新，不等整組打完', () => {
    const { numbers, labels, update } = setup();
    const numberSeries = { endsAtMs: 300 };
    const hit = { ...HIT, sumHits: true as const, numberSeries, numberTargetId: 1 };
    numbers.add(hit, '#fff', 0);
    update(0, 0);
    expect(labels()).toEqual(['14']);
    numbers.add({ ...hit, amount: 25 }, '#fff', 0);
    update(0, 100);
    expect(labels().sort()).toEqual(['14', '25', '39']);
    numbers.add({ ...hit, amount: 10 }, '#fff', 0);
    update(0, 200);
    expect(labels().sort()).toEqual(['10', '14', '25', '49']);
    expect(labels()).not.toContain('39');
    update(100, 300);
    expect(labels().filter((label) => label === '49')).toHaveLength(1);
    numbers.dispose();
  });

  it('白字、連擊、星芒、暴擊及黃字依圖層與預定出場時間排序', () => {
    const { numbers, update, draw } = setup(true);
    numbers.add({ ...HIT, hitCount: 2, amount: 100 }, '#fff', 0);
    numbers.add({ ...HIT, crit: true, amount: 70 }, '#fff', 0);
    numbers.add(HIT, '#fff', 0);
    update(80);
    expect(draw()).toEqual(['14', '50', '50', 'burst', '70', '100']);
    numbers.add({ ...HIT, crit: true, amount: 80 }, '#fff', 80);
    update(20);
    expect(draw().slice(-3)).toEqual(['70', '100', '80']);
    numbers.dispose();
  });

  it('只顯示總傷保留最後一段時間，關閉浮字和倒轉清空延後演出', () => {
    const { numbers, labels, update, scene } = setup();
    numbers.applySettings({ comboSummaryOnly: true });
    numbers.add({ ...HIT, hitCount: 8 }, '#fff', 0);
    update(349);
    expect(labels()).toEqual([]);
    update(1);
    expect(labels()).toEqual(['14']);
    numbers.clearNumbers();
    numbers.add({ ...HIT, hitCount: 8 }, '#fff', 0);
    numbers.applySettings({ damageNumbers: false });
    update(400);
    expect(scene.children).toHaveLength(0);
    numbers.dispose();
  });

  it('低畫質連續暴擊時，最舊的星芒與黃字成對回收', () => {
    const { numbers, update, draw } = setup(true);
    numbers.applySettings({ fxQuality: 'low' });
    for (let amount = 1; amount <= 30; amount++) numbers.add({ ...HIT, crit: true, amount }, '#fff', 0);
    update(0);
    expect(draw()).toEqual([...Array(12).fill('burst'), ...Array.from({ length: 12 }, (_, i) => String(19 + i))]);
    numbers.dispose();
  });

  it('低畫質連續命中以最新數字取代最舊數字，並回收精靈', () => {
    const { numbers, scene, visible, labels, update } = setup();
    numbers.applySettings({ fxQuality: 'low' });
    for (let i = 1; i <= 25; i++) numbers.add({ ...HIT, amount: i }, '#fff', 0);
    update(1);
    const first = visible()[0];
    numbers.add({ ...HIT, amount: 26 }, '#fff', 1);
    update(1);
    expect(labels()).toHaveLength(25);
    expect(labels().at(-1)).toBe('26');
    expect(visible().at(-1)).toBe(first);
    numbers.dispose();
    expect(scene.children).toHaveLength(0);
  });

  it('直線與減少動態模式保留可讀性', () => {
    expect(criticalNumberPose(160, 2, false, true)).toMatchObject({ scale: 1.35, lift: 0, drift: 0 });
    expect(criticalNumberPose(160, 2, true, false, 20).drift).toBe(0);
  });
});
