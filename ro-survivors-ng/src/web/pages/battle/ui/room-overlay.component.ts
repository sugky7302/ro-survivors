import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { getEquipmentById } from '@game/equipment';
import type { PlayerStatusHudView, SkillCooldownView } from '@web/ui/battle-hud';
import type { BattleState } from '@game';
import type { BattleScene } from '@web/adapters/battle';
import {
  resolveManifestItemIconUrl, resolveAssetUrl, resolveManifestIconUrl, resolveRunItemIconUrl, type AssetManifest,
} from '@web/adapters/assets';
import { TranslatePipe } from '@web/adapters/locale';
import { LevelUpPickerComponent, PICKER_SKILL_COPY, type PickerView } from '@web/ui/level-up-picker';
import { RoButtonDirective, RoItemIconDirective } from '@web/ui/controls';
import { RoomExpedition, type RoomChoice, type RoomEncounter, type RoomItem } from '../model/room-expedition';
import { affixShardEffect } from '../model/loot/field-reward-info';
import { roomBoostIcon, roomBoostTags } from '../model/room-tracks';
import { ROUTE_LENGTH } from '../model/room-route';
import { RoomSmithComponent } from './room-smith.component';
import { RoomMarketComponent, type MarketProduct } from './room-market.component';
import { RoomPortalsComponent } from './room-portals.component';
import { RoomRouteMapComponent } from './room-route-map.component';
import { RoomTracksComponent } from './room-tracks';

const iconIds: Record<string, string> = {
  skill: 'mg_firebolt', boost: 'mg_energycoat', shop: 'mc_vending',
  awaken: 'mg_sight',
};

/** 只在兩區試玩顯示房間狀態與選路。投影沿用場景鏡頭，選卡與補給由宿主套用到當前場次。 */
@Component({
  selector: 'app-room-overlay',
  // 戰場會攔截 Enter 作為確認鍵。保留按鈕的原生鍵盤啟用行為。
  host: { '(keydown.enter)': '$event.stopPropagation()' },
  standalone: true,
  imports: [RoomMarketComponent, RoomSmithComponent, TranslatePipe, RoButtonDirective, RoItemIconDirective, LevelUpPickerComponent, RoomTracksComponent, RoomRouteMapComponent, RoomPortalsComponent],
  templateUrl: './room-overlay.component.html',
  styleUrl: './room-overlay.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RoomOverlayComponent {
  readonly state = input.required<BattleState>();
  readonly run = input.required<RoomExpedition>();
  readonly portraitUrl = input<string>();
  readonly hudStatuses = input<readonly PlayerStatusHudView[]>();
  readonly hudSkills = input<readonly SkillCooldownView[]>([]);
  readonly manifest = input<AssetManifest | null>();
  readonly scene = input<BattleScene | null>();
  readonly nextRoom = output<RoomEncounter>();
  readonly approach = output<number>();
  readonly shopAction = output<'smith' | 'dummy' | 'reset'>();
  readonly useItem = output<number>();
  readonly tracksChanged = output<void>();
  readonly pause = output<void>();
  readonly openOptions = output<void>();
  readonly finish = output<void>();
  protected readonly routeLength = ROUTE_LENGTH;
  // 三處共用同一組局內道具圖。高清圖載入失敗時，圖示指令會退回對應的藥瓶小圖。
  protected readonly itemIcons: Record<RoomItem, string> = {
    heal: resolveRunItemIconUrl('p_hp'),
    speed: resolveRunItemIconUrl('p_speed'),
    freeze: resolveRunItemIconUrl('e_area'),
  };
  protected readonly routeIcons = computed(() => ({
    shop: 'hd/skills/v1/mc_vending.webp', chest: this.icon('chest'),
    skill: 'hd/skills/v1/mg_firebolt.webp', boost: 'hd/skills/v1/mg_energycoat.webp', gear: this.icon('gear'), material: this.icon('material'),
  }));
  protected readonly products = computed<readonly MarketProduct[]>(() => {
    const trip = this.run();
    if (!trip.shopping()) return [];
    return trip.choices().map(choice => {
      const offer = choice.offer;
      const skill = offer?.kind === 'skill' ? PICKER_SKILL_COPY[offer.id] : undefined;
      return {
        choice, icon: this.choiceIcon(choice), name: this.choiceName(choice),
        appliesToKeys: offer?.kind === 'boost' ? roomBoostTags(offer.id) : undefined,
        description: skill?.descriptionKey ?? offer?.description ?? 'battle.rooms.' + choice.item + 'Hint',
      };
    });
  });
  protected readonly areaName = computed(() => this.run().area() ? 'battle.rooms.cave' : 'battle.rooms.field');
  protected readonly room = computed(() => this.state().roomCombat);
  /** 從目前戰鬥快照讀取限時狀態。清房只清除異常，仍有效的增益會跟著玩家過門。 */
  protected readonly timedStatuses = computed(() => {
    const player = this.state().player;
    const entries = this.hudStatuses();
    if (player.dead || !entries?.length) return [];
    const seen = new Set<string>();
    return entries.flatMap(status => {
      if (seen.has(status.id)) return [];
      const fromBuffs = status.isBuff || status.id === 'slow';
      const active = fromBuffs
        ? player.buffs?.find(buff => buff.id === status.id && (status.id !== 'slow' || buff.value > 0))
        : player.statuses?.find(effect => effect.id === status.id);
      // HUD 可能尚未更新。只使用本幀剩餘時間，排除無時限層數、已失效及已清除的狀態。
      if (!active || active.remainingMs <= 0 || active.remainingMs >= Number.MAX_SAFE_INTEGER / 2 ||
        active.durationMs <= 0 || active.stacks <= 0 || (!status.isBuff && this.room()?.cleared)) return [];
      seen.add(status.id);
      return [{ status, seconds: Math.ceil(active.remainingMs / 100) / 10 }];
    });
  });
  protected readonly nearbyPlate = computed(() => {
    const { roomCombat, player } = this.state();
    const plate = roomCombat?.plate;
    if (!plate || plate.used || Math.hypot(player.x - plate.x, player.y - plate.y) > plate.radius * 4) return;
    return plate;
  });
  protected readonly hp = computed(() => Math.ceil(Math.max(0, this.state().player.hp)));
  protected readonly roomPicker = computed<PickerView | null>(() => {
    const trip = this.run();
    const reward = trip.reward();
    if (trip.screen() !== 'choose' || !trip.choices().length ||
        (reward !== 'skill' && reward !== 'boost' && reward !== 'chest' && reward !== 'gear' && reward !== 'material' && reward !== 'expand')) return null;
    return {
      source: 'room', roomTitleKey: 'battle.rooms.' + reward,
      rerollsLeft: 0, banishesLeft: 0, focusesLeft: 0,
      choices: trip.choices().map(choice => {
        const offer = choice.offer;
        const shard = choice.material && affixShardEffect(choice.material);
        const skill = offer?.kind === 'skill' ? PICKER_SKILL_COPY[offer.id] : undefined;
        return {
          id: String(offer?.id ?? choice.equipment?.itemId ?? choice.material),
          titleKey: this.choiceName(choice),
          icon: this.choiceIcon(choice),
          // 強化卡從一階開始，選卡畫面的品質索引則從零開始。
          rarity: offer?.kind === 'boost' ? (offer.level ?? 1) - 1 : choice.equipment?.quality,
          descriptionKey: shard?.key ?? skill?.descriptionKey ?? offer?.description ?? 'battle.rooms.' + reward + 'Hint',
          descriptionArgs: shard?.args ?? offer?.params,
          subKey: reward === 'chest' ? 'battle.rooms.fine' : offer?.kind === 'expand' ? 'skill.roomTracks.capacity'
            : shard ? 'battle.rooms.materialHint' : skill ? offer?.description : undefined,
          badgeKey: skill?.typeKey,
          appliesToKeys: offer?.kind === 'boost' ? roomBoostTags(offer.id) : undefined,
          freshKey: offer?.kind === 'skill' && offer.params['level'] === 1 ? 'skill.picker.newSkill' : undefined,
        };
      }),
    };
  });
  /** 洞穴提示跟隨角色所在位置，圈的投影與倒數由場景繪製。 */
  protected readonly insideSeal = computed(() => {
    const warning = this.room()?.warning;
    const player = this.state().player;
    return !!warning && Math.hypot(player.x - warning.x, player.y - warning.y) <= warning.radius;
  });

  /** 技能沿用素材索引，房間使用遊戲已有的像素圖示。 */
  protected icon(id: string, original?: string): string {
    // 裝備與材料取自實際獎勵池，寶箱直接使用單格銀箱圖。
    if (!original && id === 'gear') return resolveAssetUrl(this.run().area() ? 'items/2404.png' : 'items/2102.png');
    if (!original && id === 'material') return resolveAssetUrl('items/985.png');
    if (!original && id === 'chest') return resolveAssetUrl('sprites/chest_silver.png');
    const manifest = this.manifest();
    const resolved = original && manifest && resolveManifestIconUrl(manifest, original);
    return resolved || resolveAssetUrl('icons/' + (iconIds[id] ?? 'mg_sight') + '.png');
  }

  /** 顯示實際將入庫的裝備圖示，尚未載入時使用獎勵類型圖。 */
  protected choiceIcon(choice: RoomChoice): string {
    if (choice.item) return this.itemIcons[choice.item];
    if (choice.offer?.kind === 'expand' && choice.offer.icon) return choice.offer.icon;
    const manifest = this.manifest();
    if (choice.offer?.kind === 'boost') {
      const icon = roomBoostIcon(choice.offer.id);
      if (icon) return icon;
    }
    const gear = choice.equipment;
    if (gear && manifest) return resolveManifestItemIconUrl(manifest, gear.itemId) || this.icon('gear');
    return this.icon(choice.offer?.id ?? this.run().reward(), choice.offer?.icon);
  }

  /** 裝備使用原生目錄的顯示鍵，材料則標明會取得的詞綴種類。 */
  protected choiceName(choice: RoomChoice): string {
    if (choice.equipment) return getEquipmentById(choice.equipment.itemId)?.name ?? 'battle.rooms.gear';
    return choice.offer?.name ?? 'battle.rooms.' + (choice.material ?? choice.item ?? this.run().reward());
  }

  /** 領獎後回到選門，擴充後接覺醒或區域結算。滿格時保留本次選項，讓玩家整理軌道或略過。 */
  protected pickRoomCard(index: number): void {
    const trip = this.run();
    const choice = trip.choices()[index];
    if (!this.roomPicker() || !choice || trip.picked() || trip.mapOpen()) return;
    this.choose(choice);
    if (trip.picked() === choice) this.next();
  }

  /** 有效領取後通知戰鬥同步，重新選擇要替換的補給不會先扣款。 */
  protected choose(choice: RoomChoice, index?: number): void {
    const trip = this.run();
    const before = trip.picked();
    trip.take(choice, index);
    if (before !== trip.picked() && trip.picked() === choice) this.tracksChanged.emit();
  }

  /** 結束當前選項。只有遠征要求開戰時才通知宿主換房。 */
  protected next(): void {
    const next = this.run().proceed();
    if (next) this.nextRoom.emit(next);
  }
}
