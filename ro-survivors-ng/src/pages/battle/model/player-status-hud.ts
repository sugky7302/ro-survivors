import type { Translator } from '@shared/lib/i18n';
import type { PlayerStatusHudView } from '@widgets/battle-hud';
import type { BattleBuffState, BattlePlayerState } from './battle-state';

/** 玩家增益的效果欄位對應戰鬥執行器中的數值單位。 */
const BUFF_EFFECTS: Readonly<Record<string, readonly [string, 'percent' | 'number' | 'flag' | 'charges']>> = {
  damage: ['damage', 'percent'],
  blessing: ['damage', 'percent'],
  morale: ['damage', 'percent'],
  ambush: ['damage', 'percent'],
  dodgeDmg: ['damage', 'percent'],
  wallRage: ['damage', 'percent'],
  lastBreath: ['damage', 'percent'],
  crit: ['crit', 'percent'],
  trueSight: ['damage', 'percent'],
  trueSightPierce: ['pierce', 'percent'],
  lifesteal: ['lifesteal', 'percent'],
  flee: ['flee', 'percent'],
  armor: ['armor', 'number'],
  reduction: ['reduction', 'percent'],
  soulWard: ['reduction', 'percent'],
  brace: ['reduction', 'percent'],
  bashGuard: ['reduction', 'percent'],
  immune: ['immune', 'flag'],
  haste: ['haste', 'number'],
  adrenaline: ['haste', 'number'],
  speed: ['speed', 'percent'],
  slow: ['slow', 'percent'],
  regen: ['regen', 'number'],
  pickup: ['pickup', 'percent'],
  agiDex: ['agiDex', 'number'],
  kaizel: ['kaizel', 'flag'],
  kaupe: ['kaupe', 'charges'],
  autoguard: ['guard', 'percent'],
  fervor: ['fervor', 'charges'],
  safetywall: ['safetywall', 'charges'],
  marketCry: ['marketCry', 'charges'],
  windWalk: ['windWalk', 'charges'],
  swordDanceCharge: ['swordDanceCharge', 'number'],
  hindsight: ['hindsight', 'flag'],
  enchant_poison: ['enchantPoison', 'flag'],
  igniteWeapon: ['igniteWeapon', 'flag'],
  kaahi: ['kaahi', 'flag'],
  grace: ['grace', 'percent'],
  bastion: ['bastion', 'number'],
  armoredCart: ['armoredCart', 'flag'],
  drum: ['drum', 'flag'],
  siegfried: ['siegfried', 'flag'],
  impositio: ['impositio', 'flag'],
  magnificat: ['magnificat', 'flag'],
  quicken: ['quicken', 'flag'],
  wp: ['wp', 'flag'],
  cp: ['cp', 'flag'],
};

/** 依剩餘時間與層數組成增益和異常狀態共用的資料列。 */
function statusRows(remainingMs: number, stacks: number, t: Translator, charges = false) {
  const rows = [];
  if (remainingMs < Number.MAX_SAFE_INTEGER / 2) {
    rows.push({
      label: t('hud.runTooltip.remaining'),
      value: t('hud.runTooltip.seconds', { seconds: Math.ceil(remainingMs / 100) / 10 }),
    });
  }
  if (stacks > 1 || charges) rows.push({ label: t('hud.runTooltip.stacks'), value: String(stacks) });
  return rows;
}

/** 顯示增益的實際有效數值與剩餘時間。 */
function buffView(buff: BattleBuffState, t: Translator): PlayerStatusHudView | undefined {
  const effect = BUFF_EFFECTS[buff.id];
  if (!effect || buff.remainingMs <= 0 || buff.stacks <= 0) return undefined;
  const [key, format] = effect;
  const labelKey = 'hud.runTooltip.effect.' + key;
  const effectLabel = t(labelKey);
  const value = buff.value;
  const rows = statusRows(buff.remainingMs, buff.stacks, t, format === 'charges');
  if (format === 'number' || format === 'percent') {
    rows.unshift({
      label: effectLabel,
      value: format === 'percent' ? Math.round(value * 1000) / 10 + '%' : String(Math.round(value * 10) / 10),
    });
  }
  return {
    id: buff.id,
    labelKey,
    remainingSec: buff.remainingMs / 1000,
    ...(buff.remainingMs >= Number.MAX_SAFE_INTEGER / 2 ? { stacks: buff.stacks } : {}),
    isBuff: buff.id !== 'slow',
    tooltip: {
      title: effectLabel,
      body: {
        subtitle: t(buff.id === 'slow' ? 'hud.runTooltip.status' : 'hud.runTooltip.buff'),
        rows,
      },
    },
  };
}

/**
 * 收集 HUD 中可定位的增益與異常狀態，並附上當前時間和層數。
 * `soulCharge` 為聖靈召喚神祇的充能層數，0 層時不產生圖示（原作以 buff 條顯示）。
 */
export function buildPlayerStatusHud(
  player: BattlePlayerState,
  t: Translator,
  soulCharge = 0,
): PlayerStatusHudView[] {
  const buffs = player.buffs.flatMap((buff) => buffView(buff, t) ?? []);
  const statuses: PlayerStatusHudView[] = [...buffs, ...(player.statuses ?? []).map((status) => {
    const labelKey = `hud.status.${status.id}`;
    return {
      id: status.id,
      labelKey,
      remainingSec: status.remainingMs / 1000,
      tooltip: {
        title: t(labelKey),
        body: {
          subtitle: t('hud.runTooltip.status'),
          lines: [t('hud.runTooltip.statusEffect.' + status.id)],
          rows: statusRows(status.remainingMs, status.stacks, t),
        },
      },
    };
  })];
  if (soulCharge > 0) {
    const labelKey = 'hud.status.soulCharge';
    statuses.push({
      id: 'soulCharge',
      labelKey,
      // 充能沒有時間限制，HUD 只會顯示層數。
      remainingSec: Number.MAX_SAFE_INTEGER / 1000,
      stacks: soulCharge,
      isBuff: true,
      icon: '✦',
      animateOnStackChange: true,
      tooltip: {
        title: t(labelKey),
        body: {
          subtitle: t('hud.runTooltip.buff'),
          lines: [t('hud.runTooltip.soulChargeEffect', { n: soulCharge })],
          rows: [{ label: t('hud.runTooltip.stacks'), value: String(soulCharge) }],
        },
      },
    });
  }
  return statuses;
}
