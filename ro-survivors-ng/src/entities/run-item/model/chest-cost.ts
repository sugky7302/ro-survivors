/** main-B5fPZH1M.js 的 Co.chestCost，輸入已開啟的寶箱數。 */
export function chestCost(chestsOpened: number): number {
  return Math.round(30 + 25 * chestsOpened + 1.5 * chestsOpened ** 2);
}
