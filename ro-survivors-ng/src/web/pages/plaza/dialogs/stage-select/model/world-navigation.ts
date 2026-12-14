import { Injectable } from '@angular/core';
import { WorldEntryMode, type StageUnlockStatus, type WorldEntry } from '@game/stages';

/** 連結目的地、即時資格與顯示等級。地圖與樓層選單共用這份資料。 */
export interface Destination {
  readonly entry: WorldEntry;
  readonly status: StageUnlockStatus;
  readonly levels?: string;
}

/** 同一地點只放一個標記。選取後可分別查看每個入口的資格。 */
export interface Landmark {
  readonly selected: Destination;
  readonly floors: readonly Destination[];
}

/** 依地點合併同址入口。尚未選取時優先顯示可進入的狩獵區。 */
export function groupLandmarks(destinations: readonly Destination[], current: WorldEntry): Landmark[] {
  const places = new Map<string, Destination[]>();
  for (const destination of destinations) {
    const { worldId, locationId } = destination.entry;
    if (worldId !== current.worldId) continue;
    const floors = places.get(locationId) ?? [];
    floors.push(destination);
    places.set(locationId, floors);
  }
  return Array.from(places.values(), floors => {
    const hunt = floors.filter(item => item.entry.mode === WorldEntryMode.Hunt);
    const selected = floors.find(item => item.entry.entryId === current.entryId)
      ?? hunt.find(item => item.status.canEnter) ?? hunt[0]
      ?? floors.find(item => item.status.canEnter) ?? floors[0];
    return { selected, floors };
  });
}

/** 以底圖比例記住視窗中心，讓不同尺寸的畫面可以還原同一區域。 */
export interface MapView {
  readonly location: string;
  readonly x: number;
  readonly y: number;
  readonly zoom: number;
}

/** 同一次遊戲期間依角色保存地圖位置。每次回到廣場仍須重新計算資格。 */
@Injectable({ providedIn: 'root' })
export class WorldNavigation {
  readonly lastEntry = new Map<string, string>();
  readonly views = new Map<string, MapView>();
}

/** 同步清單、地圖預覽與詳情的狀態，已關閉的劇情不能再入場。 */
export function entryStateKey(status: StageUnlockStatus): string {
  if (status.closed) return 'stage.selector.closed';
  if (!status.canEnter) return 'stage.selector.locked';
  return status.cleared ? 'stage.selector.cleared' : 'stage.selector.available';
}
