import type { CharacterLook } from '@game/presentation';
import { PLAZA_MAP_ID, PlazaPetPatrol, type PlazaNpc } from '@game/stages';
import { PlazaViewport, type AssetManifest, type PaperdollEquipmentLook } from '@renderer';
import {
  loadPaperdollEquipment, loadPaperdollBodyAndHead, loadSpriteAsset, resolveManifestMapUrl,
} from '@web/adapters/assets';
import { PlazaLookRequests } from './plaza-look-requests';
export { paperdollDirection as directionFromMove } from '@renderer/preview';

/** 連接據點素材與寵物巡邏。每次切換據點都建立新的實例。 */
export class PlazaScene extends PlazaViewport {
  private readonly looks = new PlazaLookRequests();

  /** 將據點定義轉成地形及精靈來源，預設使用中心廣場。 */
  constructor(
    canvas: HTMLCanvasElement,
    private readonly manifest: AssetManifest,
    npcs: readonly PlazaNpc[],
    layout = { mapId: PLAZA_MAP_ID, worldWidth: 4096, worldHeight: 4096 },
  ) {
    const mapUrl = resolveManifestMapUrl(manifest, layout.mapId) ?? 'maps/' + layout.mapId + '/map.json';
    super(canvas, {
      mapRoot: mapUrl.slice(0, mapUrl.lastIndexOf('/') + 1),
      worldWidth: layout.worldWidth,
      worldHeight: layout.worldHeight,
    }, npcs.map(({ id, roX, roZ, direction, spriteId }) => {
      const path = manifest.sprites[spriteId];
      return { id, roX, roZ, direction, loadSprite: path ? () => loadSpriteAsset(path) : undefined };
    }), new PlazaPetPatrol());
  }

  /** 共用相同請求。只有最後一次請求可更新角色，載入失敗時保留舊外觀並允許重試。 */
  setPlayerLook(look: CharacterLook, parts: PaperdollEquipmentLook, petId?: string, falcon = false): Promise<void> {
    const key = JSON.stringify([look, parts, petId, falcon]);
    return this.looks.request(key, () => this.loadLook(look, parts, petId, falcon),
      appearance => this.setAppearance(appearance));
  }

  /** 據點切換會銷毀畫布。停止接受外觀請求並歸還 WebGL context。 */
  override dispose(): void {
    this.looks.dispose();
    super.dispose({ releaseContext: true });
  }

  /** 身體是必要素材。選配部件缺失時仍可顯示角色。 */
  private async loadLook(look: CharacterLook, parts: PaperdollEquipmentLook, petId: string | undefined, falcon: boolean) {
    /** 允許未安裝的寵物或獵鷹缺席。 */
    const optionalSprite = (path?: string) => path ? loadSpriteAsset(path).catch(() => undefined) : undefined;
    const [appearance, equipment, pet, bird] = await Promise.all([
      loadPaperdollBodyAndHead(this.manifest, parts.bodyKey, look),
      loadPaperdollEquipment(this.manifest, parts).catch(() => undefined),
      optionalSprite(petId ? this.manifest.sprites[petId] : undefined),
      optionalSprite(falcon ? this.manifest.characters.falcon : undefined),
    ]);
    return appearance && { ...appearance, equipment, pet, falcon: bird };
  }
}
