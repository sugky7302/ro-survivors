/** 只在初次開啟房間制試玩網址時啟用，後續路由切換仍使用同一份隔離進度。 */
export const ROOM_TRIAL = typeof location !== 'undefined' &&
  new URLSearchParams(location.search).get('trial') === 'rooms';
export { canStartRoom, roomFloors } from './room-destination';
