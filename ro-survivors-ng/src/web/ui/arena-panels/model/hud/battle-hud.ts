import { battleChestCost, getActiveSkillSpec, resolveStageStory, type StoryController } from '@game/stages';
import { BattlePickupKind, type BattleState } from '@game';
import { resolveManifestIconUrl } from '@web/adapters/assets';
import { CELL_SIZE } from '@renderer';
import { MonsterTier } from '@game/monsters';
import { RUN_SKILL_SLOTS } from '@game/characters';
import { getJob } from '@game/jobs';
import { getSkill, getSkillTags } from '@game/skills';
import { buildHudBosses, resolveBattleAreaName } from './area-and-bosses';
import { buildRunItemHudView } from './run-item-hud';
import { buildGearEffectBadges } from '../gear-effects/gear-effect-hud';
import { buildPlayerStatusHud } from '../player-status-hud';
import { minimapGridCoord, minimapFindArea, minimapAreaCoord } from '../minimap.rules';
import type { BattleHudView } from '@web/ui/battle-hud';
import { buildSkillTooltipDetails, basicAttackIcon } from './skill-tooltip';
import type { BattleViewContext } from '../battle-view-context';

/** 每次發佈 HUD 時讀取場景投影與介面開關，不持有場景生命週期。 */
export interface HudContext extends BattleViewContext {
  readonly zenyIconUrl: string;
  readonly minimapUrl: string;
  readonly mapId: string;
  readonly statsOpen: boolean;
  readonly showDps: boolean;
  readonly portraitUrl: string;
  readonly scene: {
    /** 將人物腳底投影到目前畫布，畫面外回傳空值。 */
    projectPlayerFeet(x: number, y: number): { x: number; y: number; scale: number } | null;
  } | null;
  readonly story: StoryController | undefined;
}

/** 以同一個單局狀態組裝 HUD、快捷欄與小地圖。 */
export function buildHudView(context: HudContext, state: BattleState): BattleHudView {
  const player = state.player;
  const runItemHud = buildRunItemHudView(
    {
      runItemSlots: player.runItemSlots,
      runItems: player.runItems,
      level: player.level,
      isEndless: context.stageId === 'endless',
      translate: (key, args) => context.label(key, args),
      locale: context.translate.locale(),
      skillCooldowns: player.skills,
    },
    context.manifest,
  );
  return {
    hp: player.hp,
    maxHp: player.maxHp,
    ...(player.shield > 0 && { shield: player.shield }),
    exp: player.exp,
    expNext: player.expNext,
    level: player.level,
    elapsedMs: state.wave.elapsedMs,
    mvpEnrageAtMs: state.wave.mvpEnrageAtMs,
    lootUntilMs: state.wave.lootUntilMs,
    bosses: buildHudBosses(state.wave.activeBossIds, state.monsters, state.firstRun),
    gearEffects: buildGearEffectBadges(state.gearEffectIds ?? [], state.gearEffectState, state.gearEffectRules),
    playerStatuses: buildPlayerStatusHud(player, (key, args) => context.label(key, args)),
    kills: state.wave.kills,
    zeny: state.loot.zeny,
    chestCost: battleChestCost(state.wave.stageId, state.loot.chestsOpened, player.stats.chestDiscount),
    ...(state.loot.altarCurses?.length && { curses: state.loot.altarCurses }),
    zenyIcon: context.zenyIconUrl ?? '',
    portraitUrl: context.portraitUrl,
    weatherLabel: resolveWeatherLabel(context, state.wave.elapsedMs),
    maxSkills: RUN_SKILL_SLOTS[player.jobRank ?? getJob(player.promotionId ?? player.jobId)?.rank ?? 1],
    dpsOpen: context.showDps,
    playerBar: buildPlayerWorldBar(context, state),
    combo: state.combo.count,
    playerName: player.name,
    jobLabel: getJob(player.promotionId ?? player.jobId)?.nameKey ?? player.jobId,
    banking: player.bankMode,
    statsOpen: context.statsOpen,
    bankCount: player.bankedLevels + (player.bankedChests ?? 0),
    skills: player.skills.map<BattleHudView['skills'][number]>((slot) => {
      const spec = getActiveSkillSpec(slot.id);
      const icon = slot.isBasic
        ? basicAttackIcon(context, player)
        : (spec && context.manifest ? (resolveManifestIconUrl(context.manifest, spec.icon) ?? '') : '');
      const level = slot.gearLevel;
      const levelFormula = level
        ? [level.run, ...(level.shared ? [level.shared] : []), level.gear].join('+') + '=' + level.effective
        : undefined;
      return {
        id: slot.id,
        nameKey: spec?.name ?? slot.id,
        icon,
        cooldownMs: slot.cooldownMs,
        maxCooldownMs: slot.maxCooldownMs,
        retrying: slot.retrying,
        isBasic: slot.isBasic,
        level: slot.level,
        ...(levelFormula && { levelFormula }),
        tooltip: {
          id: slot.id, nameKey: spec?.name ?? slot.id, icon, level: slot.level, type: spec?.type,
          tags: getSkillTags(slot.id),
          ...buildSkillTooltipDetails(context, slot, spec?.type),
        },
      };
    }).concat(Object.entries(player.passives).map(([id, level]) => {
      const skill = getSkill(id);
      const icon = (skill && context.manifest && resolveManifestIconUrl(context.manifest, skill.icon)) || '';
      return { id, nameKey: skill?.name ?? id, icon, level, isPassive: true, cooldownMs: 0, maxCooldownMs: 0 };
    })),
    minimap: buildMinimapView(context, state),
    runItemSlotViews: runItemHud.slots,
    runItems: runItemHud.runItems,
    runItemSlots: runItemHud.runItemSlots,
    runItemMaxSlots: runItemHud.runItemMaxSlots,
  };
}

/** 原作 `dS.label()` / `uS()` / `iH()`：原野關卡顯示時段與天氣（如「早晨 · 晴朗」）。 */
function resolveWeatherLabel(context: HudContext, elapsedMs: number): string {
  const mapId = context.mapId;
  const outdoor = /_fild\d/.test(mapId) || mapId === 'prontera_field' || mapId === 'payon_field' || mapId === 'festival';
  if (!outdoor) return '';
  const phase = (0.3 + elapsedMs / 1000 / 300) % 1;
  const periodKey = phase < 0.21 || phase >= 0.86
    ? 'battle.ui.night'
    : phase < 0.3
      ? 'battle.ui.dawn'
      : phase < 0.45
        ? 'battle.ui.morning'
        : phase < 0.62
          ? 'battle.ui.midday'
          : phase < 0.73
            ? 'battle.ui.afternoon'
            : 'battle.ui.dusk';
  return `${context.label(periodKey)} · ${context.translate.translate('battle.ui.clear')}`;
}

/** 原作 `placePlayerBar()`：將角色腳下座標投影至螢幕以顯示綠色血條。 */
function buildPlayerWorldBar(context: HudContext, state: BattleState): BattleHudView['playerBar'] {
  const player = state.player;
  if (player.dead || !context.scene || context.story?.frame?.camera) return null;
  const projected = context.scene.projectPlayerFeet(player.x, player.y);
  if (!projected) return null;
  const hpRatio = player.maxHp > 0 ? Math.max(0, Math.min(1, player.hp / player.maxHp)) : 0;
  const shieldRatio = player.maxHp > 0 && player.shield > 0 ? player.shield / player.maxHp : 0;
  return { ...projected, hpRatio, ...(shieldRatio > 0 && { shieldRatio }) };
}

/** 依 lR 建立小地圖 view：底圖、寶箱、Boss（紅／橘）與玩家。 */
function buildMinimapView(context: HudContext, state: BattleState): BattleHudView['minimap'] {
  const bounds = state.mapBounds;
  if (!bounds.width || !bounds.height) return null;
  const dots = state.monsters
    .filter((monster) => monster.tier !== MonsterTier.Normal)
    .map((monster) => ({ x: monster.x, y: monster.y, kind: monster.tier as 'mvp' | 'mini' }));
  const chests = state.pickups
    .filter((pickup) => pickup.kind === BattlePickupKind.Chest)
    .map((pickup) => ({ x: pickup.x, y: pickup.y }));
  const { l, c } = minimapGridCoord(state.player.x, state.player.y, CELL_SIZE);
  const areas = resolveStageStory(context.stageId)?.minimapAreas;
  const area = areas && minimapFindArea(l, c, areas);
  const coord = minimapAreaCoord(l, c, area ?? { x0: 0, y1: (bounds.height * 2) / CELL_SIZE });
  return {
    width: bounds.width,
    height: bounds.height,
    playerX: state.player.x,
    playerY: state.player.y,
    facingX: state.player.facingX,
    facingY: state.player.facingY,
    imageUrl: context.minimapUrl ?? '',
    areaName: area
      ? context.label(area.nameKey)
      : resolveBattleAreaName(context.stageId, context.mapId, (key) => context.label(key)),
    coordX: coord.x,
    coordY: coord.y,
    dots,
    chests,
  };
}
