/** 查找背包、裝備與方案面板的裝備名稱。 */
export function equipmentNameKey(itemId: number): string {
  return `equipment.${itemId}.name`;
}
