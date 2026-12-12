import type { SkillExecutionHost } from '../../skill-execution-host';

/** 放大技能基礎範圍，供區域判定與詠唱提示共同使用。 */
export function scaledSkillArea(baseRadius: number, host: SkillExecutionHost, areaFactor: number): number {
  return baseRadius * host.stats.areaMult * areaFactor;
}
