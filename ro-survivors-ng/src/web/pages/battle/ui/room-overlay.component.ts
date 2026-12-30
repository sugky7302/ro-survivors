import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { getEquipmentById } from '@game/equipment';
import type { BattleState } from '@game';
import type { BattleScene } from '@web/adapters/battle';
import { resolveManifestItemIconUrl, resolveAssetUrl, resolveManifestIconUrl, type AssetManifest } from '@web/adapters/assets';
import { TranslatePipe } from '@web/adapters/locale';
import { RoButtonDirective } from '@web/ui/controls';
import { RoomExpedition, type RoomChoice, type RoomEncounter } from '../model/room-expedition';
import { RoomTracksComponent } from './room-tracks';

const iconIds: Record<string, string> = {
  gear: 'bs_weaponresearch', material: 'bs_steel', skill: 'mg_firebolt', boost: 'mg_energycoat', shop: 'mc_vending', chest: 'mc_discount',
  heal: 'al_heal', speed: 'al_incagi', freeze: 'mg_frostdiver', expand: 'cr_autoguard', awaken: 'mg_sight',
  giant: 'mg_firewall', spread: 'mg_coldbolt', burst: 'sm_bash', quick: 'al_incagi',
};

/** 只在兩區試玩顯示房間狀態與選路。投影沿用場景鏡頭，選卡與補給由宿主套用到當前場次。 */
@Component({
  selector: 'app-room-overlay',
  standalone: true,
  imports: [TranslatePipe, RoButtonDirective, RoomTracksComponent],
  templateUrl: './room-overlay.component.html',
  styleUrl: './room-overlay.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RoomOverlayComponent {
  readonly state = input.required<BattleState>();
  readonly run = input.required<RoomExpedition>();
  readonly manifest = input<AssetManifest | null>();
  readonly scene = input<BattleScene | null>();
  readonly nextRoom = output<RoomEncounter>();
  readonly useItem = output<number>();
  readonly tracksChanged = output<void>();
  readonly pause = output<void>();
  readonly finish = output<void>();
  protected readonly paths = computed(() => {
    const step = this.run().cleared();
    if (step === 2) return ['skill', 'boost', 'gear'] as const;
    if (step === 3) return ['skill', 'boost', 'material'] as const;
    return ['skill', 'boost'] as const;
  });
  protected readonly depths = [1, 2, 3, 4];
  protected readonly areaName = computed(() => this.run().area() ? 'battle.rooms.cave' : 'battle.rooms.field');
  protected readonly room = computed(() => this.state().roomCombat);
  protected readonly hp = computed(() => Math.ceil(Math.max(0, this.state().player.hp)));
  protected readonly marker = computed(() => {
    const warning = this.room()?.warning;
    if (!warning) return;
    const scene = this.scene();
    const center = scene?.projectPlayerFeet(warning.x, warning.y);
    if (!center) return;
    const edge = scene?.projectPlayerFeet(warning.x + warning.radius, warning.y);
    const radius = edge ? Math.hypot(edge.x - center.x, edge.y - center.y) : warning.radius * center.scale;
    return {
      x: center.x, y: center.y, width: Math.max(48, 2 * radius), ratio: 1 - warning.remainingMs / warning.durationMs,
      inside: Math.hypot(this.state().player.x - warning.x, this.state().player.y - warning.y) <= warning.radius,
    };
  });

  /** 技能沿用素材索引，消耗品與房間使用遊戲已有的像素圖示。 */
  protected icon(id: string, original?: string): string {
    const manifest = this.manifest();
    const resolved = original && manifest && resolveManifestIconUrl(manifest, original);
    return resolved || resolveAssetUrl('icons/' + (iconIds[id] ?? 'mg_sight') + '.png');
  }

  /** 顯示實際將入庫的裝備圖示，尚未載入時使用獎勵類型圖。 */
  protected choiceIcon(choice: RoomChoice): string {
    const manifest = this.manifest();
    const gear = choice.equipment;
    if (gear && manifest) return resolveManifestItemIconUrl(manifest, gear.itemId) || this.icon('gear');
    return this.icon(choice.item ?? choice.offer?.id ?? this.run().reward(), choice.offer?.icon);
  }

  /** 裝備使用原生目錄的顯示鍵，材料則標明會取得的詞綴種類。 */
  protected choiceName(choice: RoomChoice): string {
    if (choice.equipment) return getEquipmentById(choice.equipment.itemId)?.name ?? 'battle.rooms.gear';
    return choice.offer?.name ?? 'battle.rooms.' + (choice.material ?? choice.item ?? 'unlock');
  }

  /** 從支線返回時只解鎖主線，第二次繞路必須先擊退追兵。 */
  protected visit(): void {
    const next = this.run().visitSide();
    if (next) this.nextRoom.emit(next);
  }

  /** 有效領取後通知戰鬥同步，重新選擇要替換的補給不會先扣款。 */
  protected choose(choice: RoomChoice, index?: number): void {
    this.run().take(choice, index);
    if (this.run().picked()) this.tracksChanged.emit();
  }

  /** 領取主線獎勵後直接入房，其餘流程留在目前的戰場。 */
  protected next(): void {
    const next = this.run().proceed();
    if (next) this.nextRoom.emit(next);
  }

  /** 以清房深度判斷路線圖上的當前位置，王房在迷霧中仍可見。 */
  protected currentDepth(): number {
    const run = this.run();
    return Math.min(4, run.cleared() + (run.screen() === 'combat' && this.room()?.kind !== 'pursuit' ? 1 : 0));
  }
}
