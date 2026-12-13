import type { ActiveSkillSpec } from '../../skill-specs.schema';
import type { DedicatedSkillCast } from '../../dedicated-skill-cast';
import type {
  RuntimeSkillSlot,
  SkillExecutionHost,
  SkillStandardCastRules,
  SkillTargetRef,
} from '../../skill-execution-host';

/** 在原有的事件時點插入職業行為。沒有專用施放時，沿用技能規格指定的原型。 */
export interface CastHandler {
  readonly cast?: DedicatedSkillCast;
  readonly onPlayerHit?: (
    slot: RuntimeSkillSlot,
    spec: ActiveSkillSpec,
    attacker: SkillTargetRef,
    host: SkillExecutionHost,
    startCooldown: () => void,
  ) => void;
  readonly onLaunch?: (host: SkillExecutionHost) => void;
  readonly areaVisualMs?: (firstHitMs: number) => number;
  readonly flightMs?: number;
  readonly impactFx?: boolean;
  /** 為共用原型提供專屬設定，保留原有入口及回退順序。 */
  readonly standardRules?: SkillStandardCastRules;
}

/** 明確交還標準原型。null 允許回退，false 則會取消這次施放。 */
export const standardCast: DedicatedSkillCast = () => null;
