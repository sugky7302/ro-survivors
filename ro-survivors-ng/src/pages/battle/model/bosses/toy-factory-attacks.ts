/**
 * E6-4 玩具工廠（xmas）頭目招式定義：Stormy Knight（冰暴騎士，MVP）與 Garm（卡崙，高階 Mini）。
 * 兩隻頭目於原作皆無招式，此處全數沿用 `cast.ts` 共用原語（預警、環形波、持續區域、衝鋒、跳躍），
 * 數值倍率與冷卻對照同階 Tier 3 頭目（baphomet、orc_hero、osiris、goblin_steamrider）並以 RO 技能命名。
 */
import { type AreaImpact, type BossCast, type Factory } from './cast';

export const FROST_IMPACT: AreaImpact = {
  fx: 'str_freeze',
  sound: 'ef_frostdiver',
  volume: 0.35,
  limit: 4,
  areaFx: 'wave',
  shake: { durationMs: 180, magnitude: 4 },
};

export const FROST_NOVA_IMPACT: AreaImpact = {
  fx: 'str_freeze',
  sound: 'ef_frostdiver2',
  volume: 0.4,
  limit: 3,
  areaFx: 'wave',
  shake: { durationMs: 220, magnitude: 5 },
};

export const COLD_BOLT_IMPACT: AreaImpact = {
  fx: 'str_waterhit',
  sound: 'ef_icearrow1',
  volume: 0.35,
  limit: 4,
  areaFx: 'wave',
};

export const WIND_CUTTER_IMPACT: AreaImpact = {
  fx: 'str_windhit2',
  sound: 'wx_wind2',
  volume: 0.45,
  limit: 3,
  areaFx: 'wave_cone',
  shake: { durationMs: 180, magnitude: 4 },
};

/** 在第一波漩渦傷害前標示完整範圍。各道冰霜打擊另有落點及冰凍判定。 */
export const stormGust: Factory = (cast: BossCast) => {
  const center = cast.aim();
  const vortexArea = { kind: 'circle', ...center, radius: 270 } as const;
  const vortexDamage = { intervalMs: 600, delayMs: 400, multiplier: 0.55 };
  cast.face(center);
  cast.attack();
  cast.warn(vortexArea, vortexDamage.intervalMs + vortexDamage.delayMs, 0, { areaFx: 'wave' });
  cast.persist(vortexArea, 3600, {
    style: 'vortex',
    slow: 0.35,
    damage: vortexDamage,
  });
  for (let i = 0; i < 9; i++) {
    cast.at(i * 220, () => {
      const aim = cast.aim();
      const angle = cast.rng() * Math.PI * 2;
      const offset = i === 0 ? 0 : cast.rng() * 230;
      const area = {
        kind: 'circle' as const,
        x: aim.x + Math.cos(angle) * offset,
        y: aim.y + Math.sin(angle) * offset,
        radius: 82,
      };
      cast.warn(area, 1100, 1.7, FROST_IMPACT, undefined, undefined, () => {
        cast.inflictPlayerStatus('freeze', 1 / 3);
      });
    });
  }
  return 1200;
};

/** 冰暴騎士 2：冰凍新星（Frost Nova）— 以自身為中心依序綻放內圈與外環兩段寒冰衝擊波（RO 冰凍新星命中機率冰凍，採 50% 基礎機率）。 */
export const frostNova: Factory = (cast: BossCast) => {
  const origin = cast.origin();
  const rings: readonly [number, number][] = [
    [0, 180],
    [180, 340],
  ];
  rings.forEach(([innerRadius, radius], index) => {
    cast.at(index * 450, () => {
      cast.warn(
        { kind: 'ring', ...origin, innerRadius, radius },
        1050,
        2.3,
        FROST_NOVA_IMPACT,
        () => cast.attack(),
        undefined,
        () => cast.inflictPlayerStatus('freeze', 0.5),
      );
    });
  });
  return 450 + 1050 + 300;
};

/** 冰暴騎士 3：烈風斬（Wind Cutter）— 朝目標劈出大角度風刃扇形並擊退命中者。 */
export const windCutter: Factory = (cast: BossCast) => {
  const origin = cast.origin();
  const aim = cast.aim();
  const angle = Math.atan2(aim.y - origin.y, aim.x - origin.x);
  cast.face(aim);
  cast.warn(
    { kind: 'cone', ...origin, angle, halfAngle: 0.7, radius: 290 },
    900,
    2.6,
    WIND_CUTTER_IMPACT,
    () => cast.attack(),
    undefined,
    () => cast.pushPlayer(angle, 140, 200),
  );
  return 900 + 200;
};

/** 冰暴騎士 4：寒風突擊（Gale Charge）— 蓄力後直線高速衝鋒並在沿途留下霜爆。 */
export const galeCharge: Factory = (cast: BossCast) => {
  const origin = cast.origin();
  const aim = cast.aim();
  const angle = Math.atan2(aim.y - origin.y, aim.x - origin.x);
  const length = 560;
  const width = 110;
  const windupMs = 950;
  const travelMs = 280;
  const destination = {
    x: origin.x + Math.cos(angle) * length,
    y: origin.y + Math.sin(angle) * length,
  };
  cast.face(aim);
  const area = { kind: 'line' as const, ...origin, angle, radius: length, width };
  cast.warn(
    area,
    windupMs,
    2.5,
    undefined,
    () => {
      cast.attack();
      cast.move(origin, destination, 0, travelMs, 'dash');
      cast.areaEffect(area, 'charge');
      for (let i = 0; i < 3; i++) {
        cast.at(((i + 0.5) / 3) * travelMs, () => {
          const point = cast.origin();
          cast.areaEffect({ kind: 'circle', ...point, radius: width / 2 }, 'wave');
          cast.effect(
            point,
            width / 2,
            i === 0 ? { fx: 'str_freeze', sound: 'ef_icearrow', volume: 0.4, limit: 3 } : { fx: 'str_freeze' },
          );
        });
      }
    },
    undefined,
    () => cast.slowPlayer(0.4, 2000),
  );
  return windupMs + travelMs + 200;
};

/** 卡崙 1：冰箭連發（Cold Bolt）— 鎖定玩家周圍連續降下 5 發冰箭圓形打擊。 */
export const coldBoltBarrage: Factory = (cast: BossCast) => {
  cast.attack();
  for (let i = 0; i < 5; i++) {
    cast.at(i * 240, () => {
      const aim = cast.aim();
      const angle = cast.rng() * Math.PI * 2;
      const offset = i === 0 ? 0 : cast.rng() * 150;
      const area = {
        kind: 'circle' as const,
        x: aim.x + Math.cos(angle) * offset,
        y: aim.y + Math.sin(angle) * offset,
        radius: 68,
      };
      cast.warn(area, 950, 1.6, COLD_BOLT_IMPACT, undefined, undefined, () => {
        cast.slowPlayer(0.35, 1800);
      });
    });
  }
  return 900;
};

/** 卡崙 2：寒霜衝擊（Frost Diver）— 周身大範圍冰爆並留下持續 3.2 秒的緩速寒域。 */
export const frostDiverBurst: Factory = (cast: BossCast) => {
  const origin = cast.origin();
  cast.warn(
    { kind: 'circle', ...origin, radius: 240 },
    1300,
    2.3,
    FROST_NOVA_IMPACT,
    () => {
      cast.attack();
      cast.persist({ kind: 'circle', ...origin, radius: 220 }, 3200, {
        style: 'vortex',
        slow: 0.35,
        damage: { intervalMs: 600, delayMs: 300, multiplier: 0.45 },
      });
    },
    undefined,
    () => cast.slowPlayer(0.5, 2400),
  );
  return 1300 + 200;
};

/** 卡崙 3：冰狼撲擊（Glacial Leap）— 躍向玩家落點砸出寒霜震波並附帶緩速。 */
export const glacialLeap: Factory = (cast: BossCast) => {
  const landing = cast.jumpLanding(cast.aim());
  const windupMs = 1200;
  const flightMs = Math.min(420, windupMs * 0.45);
  cast.face(landing);
  cast.move(cast.origin(), landing, windupMs - flightMs, flightMs, 'jump');
  cast.warn(
    { kind: 'circle', ...landing, radius: 130 },
    windupMs,
    2.4,
    FROST_NOVA_IMPACT,
    () => cast.attack(),
    undefined,
    () => cast.slowPlayer(0.4, 2000),
  );
  return windupMs + 300;
};
