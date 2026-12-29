import type {
  BattleBossTraceArea, BattlePhase, BattlePickupKind, CharacterLook, MonsterTier,
} from '@game/presentation';
import type { AssetManifest } from '../resources/manifest.types';
import type { SpriteAsset } from '../resources/sprite.types';
import type { PaperdollEquipmentLook, PaperdollEquipmentAssets } from '../resources/paperdoll.types';
import type { StrAnimationAsset, StrAnimationData, StrLayerPose } from '../resources/str.types';

/** 只接收場景和浮字會讀取的偏好。 */
export interface BattleDisplaySettings {
  readonly screenShake: boolean;
  readonly criticalScreenShake: boolean;
  readonly criticalVibration: boolean;
  readonly fxOpacity: number;
  readonly damageNumberScale: number;
  readonly damageNumbers: boolean;
  readonly straightNumbers: boolean;
  readonly comboSummaryOnly: boolean;
  readonly numberDisplay: 'compact' | 'raw';
  readonly fxQuality: 'high' | 'mid' | 'low';
}

/** 由宿主依當前語系解析畫面文字。 */
export type BattleTranslator = (key: string, args?: Readonly<Record<string, string | number>>) => string;

/** 只提供場景可見的怪物色彩和尺寸。 */
interface MonsterArt {
  readonly tint?: number;
  readonly aura?: number;
  readonly radius?: number;
  readonly scale?: number;
}

/** 讓墨跡預警依遊戲提供的同一條折線取樣。 */
interface Stroke {
  readonly length: number;
  /** 回傳指定區間內的預警形狀。 */
  segments(width: number, from: number, to: number): readonly BattleBossTraceArea[];
}

/** 由宿主提供的素材查詢與解碼。圖層只借用圖像，各自持有 GPU 資源。 */
interface BattleAssets {
  readonly resolveManifestSpritePath: (manifest: AssetManifest, key: string) => string | undefined;
  readonly resolveManifestMapUrl: (manifest: AssetManifest, key: string) => string | null;
  readonly resolveManifestFxTextureUrl: (manifest: AssetManifest, key: string) => string | null;
  readonly resolveManifestIconUrl: (manifest: AssetManifest, key: string) => string | null;
  readonly resolveHdItemIcon: (original: string) => string | null;
  readonly resolveManifestItemIconUrl: (manifest: AssetManifest, key: number | string) => string | null;
  readonly loadSpriteAsset: (path: string, palette?: number) => Promise<SpriteAsset>;
  readonly loadPaperdollBodyAndHead: (
    manifest: AssetManifest, bodyKey: string, look: CharacterLook, load: BattleAssets['loadSpriteAsset'],
  ) => Promise<{ readonly body: SpriteAsset; readonly head?: SpriteAsset } | null>;
  readonly loadPaperdollEquipment: (
    manifest: AssetManifest, look: PaperdollEquipmentLook,
  ) => Promise<PaperdollEquipmentAssets>;
  readonly sharedStrLoader: {
    /** 解碼後的圖像可跨場景共用，完成時場景可能已卸載。 */
    loadAnimation(manifest: AssetManifest, key: string): Promise<StrAnimationAsset>;
  };
  readonly strAnimationDuration: (data: StrAnimationData) => number;
  readonly sampleStrAnimation: (data: StrAnimationData, seconds: number) => Array<StrLayerPose | null>;
}

/** 固定單次組裝所需的查詢、時間與畫面常數。不得傳入模擬器或可寫入的單局。 */
export interface BattleRenderServices extends BattleAssets {
  readonly selectEquipmentAttackAction: (equipment?: PaperdollEquipmentAssets) => string;
  readonly DEFAULT_PREFERENCES: BattleDisplaySettings;
  readonly formatTranslation: BattleTranslator;
  readonly formatCompactNumber: (value: number, display: BattleDisplaySettings['numberDisplay']) => string;
  readonly MonsterTier: typeof MonsterTier;
  readonly BattlePhase: typeof BattlePhase;
  readonly BattlePickupKind: typeof BattlePickupKind;
  readonly getMonster: (id: string) => MonsterArt | undefined;
  readonly getRarityByIndex: (quality: number) => { readonly color: number };
  readonly JEWEL_COLOR_META: { readonly g: { readonly icon: string } };
  readonly gemIconForValue: (value: number) => string;
  readonly bossAttackLabelKey: (id: string) => string;
  readonly bossPath: (points: readonly { x: number; y: number }[]) => Stroke;
  readonly CALLIGRAPHY: readonly (readonly (readonly [number, number])[])[];
  readonly FALCON_RETURN_MS: number;
  readonly MONSTER_ATTACK_ANIMATION_MS: number;
  readonly MONSTER_HURT_ANIMATION_MS: number;
  readonly ELEMENT_BOLT_FLIGHT_MS: number;
  readonly LIGHTNING_STR_START_MS: number;
  readonly SOUL_STRIKE_FLIGHT_MS: number;
  readonly PYRAMID_BOSS_IMPACT_SPRITE: string;
}
