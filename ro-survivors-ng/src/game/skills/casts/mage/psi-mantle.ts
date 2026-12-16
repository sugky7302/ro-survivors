import { skillCastVolume } from '../../battle-skill-audio';
import type { ActiveSkillSpec } from '../../skill-specs.schema';
import type { SkillExecutionHost } from '../../skill-execution-host';

/** 能量外套（法師一轉技能）的護盾係數。遊戲沒有魔力資源，改用 INT 與最大 HP；模擬調整只改這裡。 */
export const PSI_MANTLE_SHIELD = {
  intFactor: 4,
  maxHpFactor: 0.1,
  minShield: 20,
} as const;

/** 能量外套的基礎持續時間（毫秒），隨持續時間成長。到期或被打破即消失，增益欄顯示剩餘秒數。 */
export const PSI_MANTLE_DURATION_MS = 15000;

/** 護盾量 =（INT × 4 + 最大 HP × 10%）× 持續時間成長，至少 20。護盾不疊加，只取目前護盾與新護盾的較大值。 */
export function psiMantleShield(host: SkillExecutionHost, durationFactor: number): number {
  const { intFactor, maxHpFactor, minShield } = PSI_MANTLE_SHIELD;
  const base = host.stats.int * intFactor + host.playerMaxHp * maxHpFactor;
  return Math.max(minShield, Math.round(base * durationFactor));
}

/** 在自己身上展開護盾，直到被打破或下次施放。 */
export function castPsiMantle(
  _spec: ActiveSkillSpec, host: SkillExecutionHost, skillId: string, durationFactor: number,
): boolean {
  const amount = psiMantleShield(host, durationFactor);
  host.grantShield(amount);
  // 增益只負責計時與顯示；護盾量由 shield 狀態持有。
  host.applyBuff('psiMantle', amount, Math.round(PSI_MANTLE_DURATION_MS * durationFactor));
  host.emitSkillCast(skillId, host.facingX, host.facingY, true);
  host.emitFx(host.playerX, host.playerY, 70, 'fx_blessing', 600);
  host.emitSfx('ef_beginspell', skillCastVolume('ef_beginspell'));
  return true;
}
