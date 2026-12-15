import { resolveAssetUrl } from '@web/adapters/assets';
import type { Translator } from '@web/adapters/locale';
import type { PlayerStatusHudView } from '@web/ui/battle-hud';
import type { BattleBuffState, BattlePlayerStatusState } from '@game/stages';
import type { BattlePlayerState } from '@game/presentation';

/** 玩家增益的效果欄位對應戰鬥執行器中的數值單位。 */
const BUFF_EFFECTS: Readonly<Record<string, readonly [label: string, format: 'percent' | 'number' | 'flag' | 'charges', icon: string]>> = {
  damage: ['damage', 'percent', 'sm_provoke'],
  blessing: ['damage', 'percent', 'al_blessing'],
  morale: ['damage', 'percent', 'sm_provoke'],
  ambush: ['damage', 'percent', 'as_sonicblow'],
  dodgeDmg: ['damage', 'percent', 'tf_backsliding'],
  wallRage: ['damage', 'percent', 'mg_sight'],
  lastBreath: ['damage', 'percent', 'lk_berserk'],
  crit: ['crit', 'percent', 'mo_explosionspirits'],
  trueSight: ['damage', 'percent', 'sn_sight'],
  trueSightPierce: ['pierce', 'percent', 'sn_sight'],
  lifesteal: ['lifesteal', 'percent', 'wl_drainlife'],
  flee: ['flee', 'percent', 'tf_miss'],
  armor: ['armor', 'number', 'sm_endure'],
  reduction: ['reduction', 'percent', 'cr_defender'],
  soulWard: ['reduction', 'percent', 'mg_energycoat'],
  brace: ['reduction', 'percent', 'sm_endure'],
  bashGuard: ['reduction', 'percent', 'sm_bash'],
  immune: ['immune', 'flag', 'pr_kyrie'],
  haste: ['haste', 'number', 'al_incagi'],
  adrenaline: ['haste', 'number', 'bs_adrenaline'],
  speed: ['speed', 'percent', 'al_incagi'],
  slow: ['slow', 'percent', 'al_decagi'],
  regen: ['regen', 'number', 'al_heal'],
  pickup: ['pickup', 'percent', 'mc_cartrevolution'],
  agiDex: ['agiDex', 'number', 'ac_concentration'],
  kaizel: ['kaizel', 'flag', 'sl_kaizel'],
  kaupe: ['kaupe', 'charges', 'sl_kaupe'],
  autoguard: ['guard', 'percent', 'cr_autoguard'],
  fervor: ['fervor', 'charges', 'sm_provoke'],
  safetywall: ['safetywall', 'charges', 'pr_safetywall'],
  marketCry: ['marketCry', 'charges', 'mc_vending'],
  windWalk: ['windWalk', 'charges', 'sn_windwalk'],
  swordDanceCharge: ['swordDanceCharge', 'number', 'sm_sword'],
  hindsight: ['hindsight', 'flag', 'sa_autospell'],
  enchant_poison: ['enchantPoison', 'flag', 'as_enchantpoison'],
  igniteWeapon: ['igniteWeapon', 'flag', 'sa_flamelauncher'],
  kaahi: ['kaahi', 'flag', 'sl_kaahi'],
  grace: ['grace', 'percent', 'al_angelus'],
  bastion: ['bastion', 'number', 'cr_defender'],
  armoredCart: ['armoredCart', 'flag', 'mc_pushcart'],
  drum: ['drum', 'flag', 'bd_drumbattlefield'],
  siegfried: ['siegfried', 'flag', 'bd_siegfried'],
  impositio: ['impositio', 'flag', 'pr_impositio'],
  magnificat: ['magnificat', 'flag', 'pr_magnificat'],
  quicken: ['quicken', 'flag', 'kn_twohandquicken'],
  wp: ['wp', 'flag', 'am_cp_weapon'],
  cp: ['cp', 'flag', 'am_cp_armor'],
};

/** 依異常狀態的效果選用現有技能或狀態圖示。 */
const STATUS_ICONS: Readonly<Record<BattlePlayerStatusState['id'], string>> = {
  stun: 'sm_fatalblow',
  freeze: 'mg_frostdiver',
  petrify: 'mg_stonecurse',
  sleep: 'ht_sandman',
  poison: 'tf_poison',
  curse: 'curse_breathless',
  silence: 'pr_lexdivina',
  blind: 'curse_fog',
  bleed: 'lk_headcrush',
};

/** 大於此值的增益使用戰鬥的無限時限標記。 */
const UNTIMED_THRESHOLD_MS = Number.MAX_SAFE_INTEGER / 2;

/** 同一類效果依套用後經過的時間排序。 */
interface TimedStatusView {
  readonly view: PlayerStatusHudView;
  readonly ageMs: number;
}

/** 以效果總長度換算扇形比例，將無限時限留給純層數徽章。 */
function statusCountdown(remainingMs: number, durationMs: number): PlayerStatusHudView['countdown'] {
  if (remainingMs >= UNTIMED_THRESHOLD_MS || durationMs <= 0) return undefined;
  return { ratio: Math.max(0, Math.min(1, remainingMs / durationMs)), expiring: remainingMs <= 3000 };
}

/** 依剩餘時間與層數組成增益和異常狀態共用的資料列。 */
function statusRows(remainingMs: number, stacks: number, t: Translator, charges = false) {
  const rows = [];
  if (remainingMs < UNTIMED_THRESHOLD_MS) {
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
  const effect = BUFF_EFFECTS[buff.id.slice(buff.id.indexOf('.') + 1)];
  if (!effect || buff.remainingMs <= 0 || buff.stacks <= 0) return undefined;
  const [key, format, icon] = effect;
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
    iconUrl: resolveAssetUrl(`icons/${icon}.png`),
    countdown: statusCountdown(buff.remainingMs, buff.durationMs),
    stacks: buff.stacks > 1 || format === 'charges' ? buff.stacks : undefined,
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

/** 依異常狀態的時間及實際層數建立顯示與提示。 */
function debuffView(status: BattlePlayerStatusState, t: Translator): PlayerStatusHudView {
  const labelKey = `hud.status.${status.id}`;
  return {
    id: status.id,
    labelKey,
    iconUrl: resolveAssetUrl(`icons/${STATUS_ICONS[status.id]}.png`),
    countdown: statusCountdown(status.remainingMs, status.durationMs),
    stacks: status.stacks > 1 ? status.stacks : undefined,
    tooltip: {
      title: t(labelKey),
      body: {
        subtitle: t('hud.runTooltip.status'),
        lines: [t('hud.runTooltip.statusEffect.' + status.id)],
        rows: statusRows(status.remainingMs, status.stacks, t),
      },
    },
  };
}

/** 依最近一次有效套用時間排序可顯示的狀態。同時套用時，後加入的效果先顯示。 */
export function buildPlayerStatusHud(
  player: BattlePlayerState,
  t: Translator,
  soulCharge = 0,
  soulChargeAgeMs = 0,
): PlayerStatusHudView[] {
  const entries: TimedStatusView[] = [...player.buffs].reverse().flatMap((buff) => {
    const view = buffView(buff, t);
    return view ? [{ view, ageMs: Math.max(0, buff.durationMs - buff.remainingMs) }] : [];
  });
  for (const status of [...(player.statuses ?? [])].reverse()) {
    if (status.remainingMs <= 0) continue;
    entries.push({ view: debuffView(status, t), ageMs: Math.max(0, status.durationMs - status.remainingMs) });
  }
  if (soulCharge > 0) {
    const labelKey = 'hud.status.soulCharge';
    entries.unshift({
      ageMs: soulChargeAgeMs,
      view: {
        id: 'soulCharge',
        labelKey,
        stacks: soulCharge,
        isBuff: true,
        iconUrl: resolveAssetUrl('icons/mg_soulstrike.png'),
        animateOnStackChange: true,
        tooltip: {
          title: t(labelKey),
          body: {
            subtitle: t('hud.runTooltip.buff'),
            lines: [t('hud.runTooltip.soulChargeEffect', { n: soulCharge })],
            rows: [{ label: t('hud.runTooltip.stacks'), value: String(soulCharge) }],
          },
        },
      },
    });
  }
  return entries.sort((a, b) => a.ageMs - b.ageMs).map(({ view }) => view);
}
