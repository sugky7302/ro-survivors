# 待補項目

整合與驗收時要完成的項目。完成後刪除該列。

| 項目 | 來源 | 負責 |
|---|---|---|
| 頭目專屬招式分段：原作 69 處 `shake()` 中有 46 處沒有對應的觸發點，因為新版缺少這些頭目招式分段（例如 Kraken 渦流與十字水浪、Golden Thief Bug 金殼爆發與金幣棋盤、Wooden Golem 地震與倒木、Bacsojin 湖面攻擊、Goblin Leader 鉤爪與捕網、Moonlight 鐘罩、Evil Snake Lord 召喚儀式）。完整清單、所在函式與參數見 `docs/boss/shake-calls.md`。逐一比對頭目 PLAN 後，照原作補上招式與震動。 | `wave105-t28` 報告 | battle、boss |
| 小地圖座標／縮放、鏡頭旋轉縮放：缺 battle-hud 小地圖縮放與 battle-scene 鏡頭縮放測試（>2h）。 | `wave111-t27` 報告 | battle-hud、battle |
| 故事關卡依序解鎖：解鎖邏輯在 plaza，非本批範圍；需 plaza 批次補測試（>2h）。 | `wave111-t27` 報告 | plaza |
| 轉職後保留一轉天賦：缺跨轉職天賦保留測試（>2h，涉及 character-panel 天賦邏輯）。 | `wave111-t27` 報告 | battle、character-panel |
| 任務框顯示目標：任務框在 battle.page 範本（非 battle-hud widget）；需頁面元件測試或抽純函式（>2h）。 | `wave111-t27` 報告 | battle |
| 冷卻、範圍、投射物數在戰鬥生效：缺各自模擬器斷言測試（>2h，逐項補）。 | `wave111-t27` 報告 | battle |
| 選卡倒數結束自動處理：原作 pickDeadline 在倒數結束時自動處理選卡，新版沒有 picker 倒數機制；需先查原作倒數規則並移植（>2h）。 | `wave111-t27` 報告 | battle |
