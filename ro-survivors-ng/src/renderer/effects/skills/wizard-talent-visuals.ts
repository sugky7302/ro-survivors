import { type Camera, Group, InstancedMesh, Mesh, ShaderMaterial } from 'three';
import { addDoublePageChantVisual, addDoublePageContactVisual } from './double-page-chant-visuals';
import { addIcePrisonVisual, ICE_PRISON_DISPLAY_MS } from './ice-prison-visuals';
import { IcePrisonModelCache } from './ice-prison-model';
import { addThunderIceNeedleVisual } from './thunder-ice-needle-visuals';
import type { WizardEffectMotion, WizardGround } from './wizard-talent-geometry';

/** 冰牢扣血後留給冰柱完成圍合的呈現時間。 */
export const ICE_PRISON_PRESENTATION_MS = 33;

/** 只消化巫師天賦的特效事件。普通箭術仍由原有圖層繪製。 */
interface WizardVisualEvent {
  readonly fx: string;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly durationMs?: number;
  readonly points?: readonly { readonly x: number; readonly y: number }[];
  readonly targetX?: number;
  readonly targetY?: number;
}

/** 管理單次天賦效果的資源與場內顯示時間。 */
interface WizardVisual {
  readonly group: Group;
  readonly durationMs: number;
  readonly motion?: WizardEffectMotion;
  elapsedMs: number;
  startsAtPaint?: boolean;
}

/** 使用戰場的技能圖層接收天賦事件，離場或效果結束就釋放網格。 */
export class WizardTalentVisuals {
  private readonly active: WizardVisual[] = [];
  private readonly iceModels = new IcePrisonModelCache();
  private iceCastModel?: IcePrisonModelCache['current'];
  private readonly reducedMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');

  /** 借用地形取樣。每個效果自行管理網格資源。 */
  constructor(private readonly parent: Group, private readonly ground: WizardGround, private readonly camera?: Camera,
    private readonly lowIceQuality: () => boolean = () => false) {}

  /** 預先載入場景共用的冰柱，不等待下載完成。 */
  preloadIcePrison(): void {
    this.iceModels.preload();
  }

  /** 消化一筆辨識到的事件。回傳 false 時由宿主繼續交給原本的技能圖層。 */
  add(event: WizardVisualEvent, player?: { readonly x: number; readonly y: number }): boolean {
    const { x, y, radius, fx, targetX, targetY, durationMs, points = [] } = event;
    if (!fx.startsWith('fx_trial_')) return false;
    // 這一筆只由怪物精靈讀取，不為每隻怪物另外分配一份晶柱。
    if (fx === 'fx_trial_ice_prison_enemy') return true;
    const group = new Group();
    group.name = fx;
    let motion: WizardEffectMotion | undefined;
    switch (fx) {
      case 'fx_trial_ice_prison_close':
      case 'fx_trial_ice_prison':
        if (fx === 'fx_trial_ice_prison_close') this.iceCastModel = this.iceModels.current;
        else {
          for (const opening of this.active.filter(effect => effect.group.name === 'fx_trial_ice_prison_close')) {
            this.release(opening.group);
          }
        }
        motion = addIcePrisonVisual(group, this.ground, x, y, radius, fx === 'fx_trial_ice_prison_close',
          player, this.iceCastModel, this.lowIceQuality());
        break;
      case 'fx_trial_thunder_ice_needle':
        motion = addThunderIceNeedleVisual(group, this.ground, x, y,
          points.length > 0 ? points : targetX === undefined || targetY === undefined ? [{ x, y }] : [{ x, y }, { x: targetX, y: targetY }]);
        break;
      case 'fx_trial_double_page_chant':
        motion = addDoublePageChantVisual(group, this.ground, x, y, points, this.camera);
        break;
      case 'fx_trial_page_contact':
        motion = addDoublePageContactVisual(group, this.ground, points.length > 0 ? points : [{ x, y }]);
        break;
      default: return false;
    }
    motion?.(0, this.reducedMotion?.matches ?? false);
    if (fx.startsWith('fx_trial_ice_prison')) group.userData['iceVfx'] = true;
    this.parent.add(group);
    // 預備晶柱保留到同一個聲畫接觸事件抵達。
    const lifespan = fx === 'fx_trial_ice_prison' ? ICE_PRISON_DISPLAY_MS :
      (durationMs ?? 450) + (fx === 'fx_trial_ice_prison_close' ? ICE_PRISON_PRESENTATION_MS : 0);
    this.active.push({ group, durationMs: lifespan, motion, elapsedMs: 0, startsAtPaint: fx === 'fx_trial_ice_prison' });
    return true;
  }

  /** 依可見戰鬥時間衰減透明度。減少動態時保留靜態形狀與同一壽命。 */
  update(dtMs: number, opacity: number): void {
    const reduced = this.reducedMotion?.matches ?? false;
    for (let i = this.active.length - 1; i >= 0; i--) {
      const effect = this.active[i]!;
      // 接觸當格才送出冰牢音效。前一格的耗時不該提前消耗碎裂前的停頓。
      if (effect.startsAtPaint) effect.startsAtPaint = false;
      else effect.elapsedMs += dtMs;
      if (!effect.group.parent || effect.elapsedMs >= effect.durationMs) {
        if (effect.group.parent) this.release(effect.group);
        this.active.splice(i, 1);
        continue;
      }
      const progress = effect.elapsedMs / effect.durationMs;
      effect.motion?.(progress, reduced);
      const fading = effect.group.name === 'fx_trial_ice_prison_close' ? 1 : Math.min(1, (1 - progress) * 3.2);
      effect.group.traverse(object => {
        if (!(object instanceof Mesh)) return;
        const material = object.material as import('three').Material;
        if (effect.group.userData['iceVfx'] && material instanceof ShaderMaterial) {
          const alpha = material.uniforms['alpha'];
          if (alpha) alpha.value = (object.userData['wizardAlpha'] ?? alpha.value) * fading * opacity;
          return;
        }
        material.opacity = object.userData['wizardAlpha'] * fading * opacity;
      });
    }
  }

  /** 場景退役時釋放尚在播放的天賦特效。 */
  dispose(): void {
    for (const { group } of this.active) if (group.parent) this.release(group);
    this.active.length = 0;
    this.iceModels.dispose();
    this.iceCastModel = undefined;
  }

  /** 此圖層持有個別網格的材質與幾何，可在離場或到期時一起回收。 */
  private release(group: Group): void {
    group.removeFromParent();
    group.traverse(object => {
      if (object instanceof Mesh) {
        if (!object.userData['borrowedGeometry']) object.geometry.dispose();
        (object.material as import('three').Material).dispose();
        if (object instanceof InstancedMesh) object.dispose();
      }
    });
  }
}
