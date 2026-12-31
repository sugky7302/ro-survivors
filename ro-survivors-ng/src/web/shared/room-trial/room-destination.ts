/** 房間試玩只依角色通關紀錄開放起始樓層。空陣列表示地點尚未實裝。 */
export function roomFloors(stage: string): readonly number[] {
  if (stage === 'prontera') return [1];
  return stage === 'payon_cave' ? [1, 2, 3, 4, 5] : [];
}

/** 同時驗證地圖選擇與實際出發請求，避免略過前置通關或指定不存在的樓層。 */
export function canStartRoom(stage: string, floor: number, cleared: readonly string[] = []): boolean {
  return roomFloors(stage).includes(floor) && (stage === 'prontera' || cleared.includes('prontera'));
}
