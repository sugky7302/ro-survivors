import type { BattleBossTraceArea, BattleEvent, BattleState } from '@game/presentation';
import type { BattleRenderServices } from '../../scene/battle-render-services';

/** 綁定節慶儀式的畫面依賴。各場景分別建立及釋放實例。 */
export function bindFestivalVisuals(services: BattleRenderServices) {
  const { bossPath, CALLIGRAPHY } = services;

  const RING = bossPath(Array.from({ length: 49 }, (_, index) => {
    const angle = index / 48 * 2 * Math.PI;
    return { x: Math.cos(angle) * 230, y: Math.sin(angle) * 230 };
  }));
  const SYMBOLS = CALLIGRAPHY.map((points) => bossPath(points.map(([x, y]) => ({ x: x * 140, y: y * 140 }))));

  /** 依模擬時鐘投影儀式筆觸。墨環先描畫，九筆符文再依序出現。 */
  function festivalRitualAreas(elapsedMs: number): readonly BattleBossTraceArea[] {
    /** 限制每筆符文可見部分，讓續玩能直接重建中途畫面。 */
    const visible = (sketchMs: number, paintMs: number) => Math.max(0, Math.min(1, (elapsedMs - sketchMs) / paintMs));
    return [
      ...RING.segments(46, 0, RING.length * visible(300, 1500)),
      ...SYMBOLS.flatMap((path, index) =>
        path.segments(34, 0, path.length * visible(1800 + index * 3400 / SYMBOLS.length, 240))),
    ];
  }

  /** 交給共用渲染器更新墨跡，並以穩定的鍵保留原本的回收順序。 */
  function renderFestivalRitual(
    ritual: BattleState['wave']['festivalRitual'],
    renderTrace: (key: string, style: 'ink_stroke', area: BattleBossTraceArea) => void,
  ): void {
    if (!ritual) return;
    for (const [index, area] of festivalRitualAreas(ritual.elapsedMs).entries()) {
      renderTrace('festival-ritual:' + index, 'ink_stroke', { ...area, x: ritual.x + area.x, y: ritual.y + area.y });
    }
  }

  /** 節慶命中沿用原本的地面色調及壽命。 */
  const festivalAreaVisuals = {
    wood: { color: 0xa97a4f, durationMs: 420 },
    wood_line: { color: 0xa97a4f, durationMs: 960 },
    peach: { color: 0xf6ac92, durationMs: 420 },
    peach_line: { color: 0xf6ac92, durationMs: 800 },
    flour: { color: 0xf6edd3, durationMs: 420 },
    ink_burst: { color: 0x6a359e, durationMs: 460 },
  } as const;

  /** 提供節慶投射物的材質色。其他投射物交給原渲染器選色。 */
  function festivalProjectileColor(event: BattleEvent): number | undefined {
    if (event.type !== 'boss_festival_projectile') return undefined;
    return event.style === 'peach' ? 0xf6ac92 : 0xfaf5e6;
  }

  /** 以與共用飛行效果相同的時鐘更新節慶投射物角度。 */
  function rotateFestivalProjectile(event: BattleEvent, ageMs: number, rotation: { z: number }): void {
    if (event.type === 'boss_festival_projectile') rotation.z = ageMs * event.spin;
  }

  return { festivalRitualAreas, renderFestivalRitual, festivalAreaVisuals, festivalProjectileColor, rotateFestivalProjectile };
}
