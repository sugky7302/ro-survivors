/** 可寫入續玩快照的局外回程據點。省略時返回中心廣場。 */
export const RunReturnHub = { SouthGate: 'south-gate' } as const;

/** 驗證回程據點。無盡之塔及重播的路線固定在中心廣場。 */
export function resolveRunReturnHub(stageId: string, value: unknown): typeof RunReturnHub.SouthGate | undefined {
  return stageId !== 'endless' && value === RunReturnHub.SouthGate ? RunReturnHub.SouthGate : undefined;
}
