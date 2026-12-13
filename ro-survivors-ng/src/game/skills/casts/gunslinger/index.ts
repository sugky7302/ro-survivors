import { type CastHandler, standardCast } from '../shared/handler';

/** 槍手共用原型的命中流程，僅在原本的出手時點補上專屬特效。 */
export const gunslingerCastHandlers = {
  triple_action: { cast: standardCast },
  rapid_shower: { cast: standardCast },
  spread_attack: { cast: standardCast },
  desperado: { cast: standardCast },
  ground_drift: { cast: standardCast, areaVisualMs: (firstHitMs) => Math.max(200, firstHitMs) },
  tracking: {
    cast: standardCast,
    onLaunch: (host) => host.emitFx(host.playerX, host.playerY, 0, 'fx_tracking_cast', 450),
  },
} satisfies Record<string, CastHandler>;
