# 待補項目

整合與驗收時要完成的項目。完成後刪除該列。

| 項目 | 來源 | 負責 |
|---|---|---|
| 天賦模擬器的二轉說明段落未翻譯（含插值的字串） | 第 3 批截圖 | i18n |
| 裝備分頁中央的紙娃娃仍是佔位框 | wave3-t28 | character-panel |
| 寵物與外觀分頁尚未接入角色面板 | wave3-t28 | pets、cosmetics |
| 技能的傷害曲線與基本攻擊成長數值仍在 bundle 的 buildFn 內 | wave2b-t27 | battle、skills |
| 外觀目錄缺少塔樓層獎勵 ID 對應 | wave2-t26 | cosmetics、endless-tower |
| 廣場的玩家還沒讀取目前角色的外觀與紙娃娃，固定使用男性劍士 | `town.component.ts` 預設 `characterLook` | plaza |

| Deity 是局內技能進化系統（`runItems.deityLevel`、`skillDeityPending`），不屬於塔。需在戰鬥模擬器實作。 | `main-B5fPZH1M.js` | battle |
