# 待補項目

整合與驗收時要完成的項目。完成後刪除該列。

| 項目 | 來源 | 負責 |
|---|---|---|
| 技能的傷害曲線與基本攻擊成長數值仍在 bundle 的 buildFn 內 | wave2b-t27 | battle、skills |
| 廣場的玩家還沒讀取目前角色的外觀與紙娃娃，固定使用男性劍士 | `town.component.ts` 預設 `characterLook` | plaza |

| Deity 是局內技能進化系統（`runItems.deityLevel`、`skillDeityPending`），不屬於塔。需在戰鬥模擬器實作。 | `main-B5fPZH1M.js` | battle |
| 基本攻擊卡片沒有圖示。原作 `nl()` 使用裝備武器的物品圖示，空手時使用職業起始技能圖示。 | `main-B5fPZH1M.js` `nl` | battle |
| 升級三選一的元件已能顯示稀有度、徽章、標籤、副標與說明行，但模擬器還沒有提供 `badgeKey`、`subKey`、`lines` 資料。原作卡片欄位見 `main-B5fPZH1M.js` 的 `badge`、`fresh`、`sub`、`lines`。 | 驗證伺服器截圖 | battle |
| HUD 的擊殺與連擊標籤是白字放在淺色膠囊上，幾乎看不見。依原作 `.hud-chips` 的 CSS 調整文字顏色。 | 驗證伺服器截圖 | battle |
