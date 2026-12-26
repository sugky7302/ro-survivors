import { type Camera, Group, InstancedMesh, Mesh, ShaderMaterial } from 'three';
import { addDoublePageChantVisual, addDoublePageContactVisual, PAGE_CAST_MS, type DoublePageChantVisual, type WizardCeiling } from './double-page-chant-visuals';
import { DoublePageModelCache } from './double-page-book-model';
import { addIcePrisonVisual, ICE_PRISON_DISPLAY_MS } from './ice-prison-visuals';
import { IcePrisonModelCache } from './ice-prison-model';
import { addThunderIceNeedleVisual, NEEDLE_BOLT_MS } from './thunder-ice-needle-visuals';
import { NeedleStrAtlas } from './thunder-needle-str';
import type { StrAnimationAsset } from '../../resources/str.types';
import type { WizardEffectMotion, WizardGround } from './wizard-talent-geometry';

/** 冰牢扣血後留給冰柱完成圍合的呈現時間。 */
export const ICE_PRISON_PRESENTATION_MS = 33;

export const WIZARD_VISUAL_SOUNDS = {
  needleIce: 'battle/talent-needle-ice.wav',
  needleThunder: 'battle/talent-needle-thunder.wav',
  pageFlip: 'battle/talent-page-flip.wav',
  pageCast: 'battle/talent-page-cast.wav',
} as const;

/** 與接觸影格一同交付的試玩音效。 */
export type WizardCue = (typeof WIZARD_VISUAL_SOUNDS)[keyof typeof WIZARD_VISUAL_SOUNDS];

/** 視覺時間線採用同一組時間點，掉幀時兩個媒體仍一起交付。 */
const SOUND_TIMELINE: Readonly<Record<string, readonly (readonly [number, WizardCue])[]>> = {
  fx_trial_thunder_ice_needle: [[0, WIZARD_VISUAL_SOUNDS.needleIce], [NEEDLE_BOLT_MS, WIZARD_VISUAL_SOUNDS.needleThunder]],
  fx_trial_double_page_chant: [[0, WIZARD_VISUAL_SOUNDS.pageFlip], [PAGE_CAST_MS, WIZARD_VISUAL_SOUNDS.pageCast]],
};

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
  readonly land?: DoublePageChantVisual['land'];
  elapsedMs: number;
  startsAtPaint?: boolean;
  cueIndex: number;
}

/** 使用戰場的技能圖層接收天賦事件，離場或效果結束就釋放網格。 */
export class WizardTalentVisuals {
  private readonly active: WizardVisual[] = [];
  private readonly needleAtlas = new NeedleStrAtlas();
  private readonly iceModels = new IcePrisonModelCache();
  private readonly bookModels = new DoublePageModelCache();
  private bookTerrain?: WizardCeiling;
  private readonly cues: WizardCue[] = [];
  private iceCastModel?: IcePrisonModelCache['current'];
  private readonly reducedMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');

  /** 借用地形取樣。每個效果自行管理網格資源。 */
  constructor(private readonly parent: Group, private readonly ground: WizardGround, private readonly camera?: Camera,
    private readonly lowIceQuality: () => boolean = () => false,
    private readonly needleSources?: () => readonly [StrAnimationAsset, StrAnimationAsset] | undefined) {}

  /** 預先載入場景共用的冰柱，不等待下載完成。 */
  preloadIcePrison(): void {
    this.iceModels.preload();
  }

  /** 註冊渲染地表高度並啟動魔法書背景下載。 */
  preloadDoublePage(ceiling: WizardCeiling): void {
    this.bookTerrain = ceiling;
    this.bookModels.preload();
  }

  /** 渲染後送出本格新跨過的音效時間點。 */
  drainCues(): readonly WizardCue[] {
    return this.cues.length ? this.cues.splice(0) : this.cues;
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
    let land: DoublePageChantVisual['land'] | undefined;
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
          points.length > 0 ? points : targetX === undefined || targetY === undefined ? [{ x, y }] : [{ x, y }, { x: targetX, y: targetY }],
          this.iceModels.current, this.camera, this.lowIceQuality(),
          () => this.needleAtlas.prepare(this.needleSources?.()));
        break;
      case 'fx_trial_double_page_chant': {
        const cast = addDoublePageChantVisual(group, this.ground, x, y, points, this.camera,
          this.bookModels.current, this.bookTerrain, this.lowIceQuality());
        motion = cast.update;
        land = cast.land;
        break;
      }
      case 'fx_trial_page_contact': {
        const impacts = points.length > 0 ? points : [{ x, y }];
        // 這個短效果不會和下一次詠唱重疊。以最後命中點校正彈道結束的位置。
        this.active.find(effect => effect.land)?.land?.(impacts);
        motion = addDoublePageContactVisual(group, this.ground, impacts, this.camera,
          this.bookTerrain, this.lowIceQuality());
        break;
      }
      default: return false;
    }
    motion?.(0, this.reducedMotion?.matches ?? false);
    this.parent.add(group);
    // 預備晶柱保留到同一個聲畫接觸事件抵達。
    const lifespan = fx === 'fx_trial_ice_prison' ? ICE_PRISON_DISPLAY_MS :
      (durationMs ?? 450) + (fx === 'fx_trial_ice_prison_close' ? ICE_PRISON_PRESENTATION_MS : 0);
    this.active.push({ group, durationMs: lifespan, motion, land, elapsedMs: 0, cueIndex: 0,
      startsAtPaint: fx === 'fx_trial_ice_prison' || fx === 'fx_trial_page_contact' || Boolean(SOUND_TIMELINE[fx]) });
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
      const timeline = SOUND_TIMELINE[effect.group.name];
      let cue = timeline?.[effect.cueIndex];
      while (cue && effect.elapsedMs >= cue[0]) {
        this.cues.push(cue[1]);
        cue = timeline?.[++effect.cueIndex];
      }
      const fading = effect.group.name === 'fx_trial_ice_prison_close' ? 1 : Math.min(1, (1 - progress) * 3.2);
      effect.group.traverse(object => {
        if (!(object instanceof Mesh)) return;
        const material = object.material as import('three').Material;
        if (material instanceof ShaderMaterial) {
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
    this.needleAtlas.dispose();
    this.bookModels.dispose();
    this.cues.length = 0;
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
