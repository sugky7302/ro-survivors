# 待補項目

整合與驗收時要完成的項目。完成後刪除該列。

| 項目 | 來源 | 負責 |
|---|---|---|
| 技能的傷害曲線與基本攻擊成長數值仍在 bundle 的 buildFn 內 | wave2b-t27 | battle、skills |
| 模擬器沒有寶石掉落：原作 tier 3 關卡的每個頭目與小頭目死亡時掉一顆綠寶石（地上有光柱），簡易模式機率為 `Kl=.33`（`JEWEL_EASY_MODE_DROP_CHANCE`）。新版的拾取支援 `jewel` 種類，但沒有任何地方產生它。 | main `Co.killEnemy`；wiki「Gemas」章 | battle |
| 單機版廣場缺少 Armero（武器商）：原作 `VU(a)` 讓角色用 `Ml` 點 Kafra 重新購買起始武器（`k_` 清單中角色可裝備的），離線時也在本機完成購買。Wiki 廣場章已暫時拿掉這一列，實作後要加回。 | main `VU`、`YA` | plaza |
