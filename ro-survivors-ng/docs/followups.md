# 待補項目

整合與驗收時要完成的項目。完成後刪除該列。

| 項目 | 來源 | 負責 |
|---|---|---|
| 技能的傷害曲線與基本攻擊成長數值仍在 bundle 的 buildFn 內 | wave2b-t27 | battle、skills |
| Deity 是局內技能進化系統（`runItems.deityLevel`、`skillDeityPending`），不屬於塔。需在戰鬥模擬器實作。 | `main-B5fPZH1M.js` | battle |
| 塔戰：起始波次、最佳波次寫回、塔詛咒的連擊縮短，隨 t28 第 26 批確認。 | `Gg`、`ju`；t26 第 24 批 | battle |
| Wiki 只移植了一部分：原作 `main-B5fPZH1M.js` 有 563 個行內五語 `S()` 文字，其中 400 個不在新專案中，多數是 Wiki 的章節內容（例如「El ciclo de una partida」、「Jefes y MVP」）。 | 2026-12-06 掃描 | wiki |
| 技能升級卡的數量上限沒有移植：原作 `countStep` 依單位分別封頂，投射物類 +3（`NU`，只限 `Tw` 清單的技能）、脈衝類 `Math.min(4, pulseRoom())`（`GU`）、目標類 +4（`Rw`）、`zw` 清單為 0；新版 `rollSkillUpgrade` 只用 `UPGRADE_ASPECT_SPECS.count.max` 一個上限。常數已放在 `@entities/skill` 的 `CARD_*_CAP`。 | soul_linker `countCardCap`、`targetCardCap`、`pulseRoom` | battle |
| 模擬器沒有寶石掉落：原作 tier 3 關卡的每個頭目與小頭目死亡時掉一顆綠寶石（地上有光柱），簡易模式機率為 `Kl=.33`（`JEWEL_EASY_MODE_DROP_CHANCE`）。新版的拾取支援 `jewel` 種類，但沒有任何地方產生它。 | main `Co.killEnemy`；wiki「Gemas」章 | battle |
| 單機版廣場缺少 Armero（武器商）：原作 `VU(a)` 讓角色用 `Ml` 點 Kafra 重新購買起始武器（`k_` 清單中角色可裝備的），離線時也在本機完成購買。Wiki 廣場章已暫時拿掉這一列，實作後要加回。 | main `VU`、`YA` | plaza |
