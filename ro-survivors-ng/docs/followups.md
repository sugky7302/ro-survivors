# 待補項目

整合與驗收時要完成的項目。完成後刪除該列。

| 項目 | 來源 | 負責 |
|---|---|---|
| 無盡之塔「Seguir en el piso」的端到端驗證：暫停選單、結算樓層顯示、HUD「Por pisos」、繼續按鈕與 queryParamMap 重載已完成（wave98）。還缺瀏覽器驗證：在真實建置中結束第一層、按下按鈕，確認開始第 n 層、第 n 層結束時存檔中的塔進度增加、頁面只有一個遊戲迴圈，且第二層有音效。 | `wave98-t27` 報告 | battle、qa |
| 寶箱選卡的戰鬥頁接線：元件已完成。戰鬥頁 `pickerView()` 還要在寶箱模式傳入 `chestSlots`（可共用 `buildRunItemHudView()` 的欄位加 `vals`；一般關卡容量 6、無盡之塔 5）與待選神祇格接 `pickDeity()`。自動寶箱控制器尚未有，暫不傳 `canAutoSelectChests`。 | `wave101-t27` 報告 | battle、level-up-picker |
| 戰鬥畫面設定接線：在 `battle.page.ts` 建立 `GameLoop` 後及 `start()` 前呼叫 `loop.setFpsLimit(resolveFpsLimit(prefs))`。建立 `BattleScene` 後及首幀前呼叫 `scene.applyDisplaySettings(prefs)`。用頁面 `effect` 讀取最新偏好，設定變更時更新兩者。 | `wave100-t28` 報告 | battle |
| 畫面震動的事件來源：戰鬥場景已支援 `fx: 'shake'` 並遵守設定（wave100），但戰鬥模型從不送出這個事件。原作在技能、頭目與受傷時呼叫 `shake(秒, 幅度)`（例如 `a.shake(.6,9)`）。請在原作列出全部呼叫點，照原作的時長與幅度從模擬器送出事件。 | `wave100-t28` 報告 | battle |
