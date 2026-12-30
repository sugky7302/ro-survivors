import { InjectionToken } from '@angular/core';
import { ROOM_TRIAL } from '@web/shared/room-trial';

/** 廣場與角色面板共用入口決定的模式。測試可隔離導覽條件，無須改動分頁位置。 */
export const ROOM_TRIAL_TOWN = new InjectionToken<boolean>('房間試玩城鎮', {
  providedIn: 'root', factory: () => ROOM_TRIAL,
});
