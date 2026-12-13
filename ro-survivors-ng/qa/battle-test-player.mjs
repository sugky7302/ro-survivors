/** 在臨時瀏覽器建立測試角色。全程使用相同角色，避免讀取正式存檔。 */
export async function createBattleTestPlayer(cdp, url) {
  await cdp.goto(url + '/characters');
  await cdp.wait('#charselect #slots button.slot.empty');
  await cdp.click('#charselect .roster-actions .spacer + button');
  await cdp.wait('app-character-create dialog[open]');
  await cdp.fill('app-character-create input[type="text"]', 'QA Knight');
  await cdp.click('app-character-create button[type="submit"]');
  await cdp.wait('#slots button.slot:not(.empty) .slot-name');
  return cdp.evaluate(() => JSON.parse(localStorage.getItem('ro-survivors.characters.v1'))[0].id);
}
