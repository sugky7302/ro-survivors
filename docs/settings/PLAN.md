# 遊戲設定（`settings`）

## 1. 目標

讓玩家從選角、廣場或暫停畫面調整共用偏好，並在重開遊戲後沿用。

## 2. 範圍

- **包含**　音效、畫面、遊戲、語系、操作五個分頁、分頁重設、版本及安裝入口。
- **不包含**　聊天頻道與詞彙過濾、線上帳號操作。關卡難度另由 `difficulty` 管理。

## 3. 原作行為

| 行為 | 證據 |
|---|---|
| 音量分主音量、音樂、音效、環境和介面五組。預設 1，滑桿顯示 0–100、步進 1。全域靜音預設關閉，背景靜音預設開啟。 | `build/soul_linker-JI7_ZzFw.js:291` 的 `Vv`；`build/main-B5fPZH1M.js:1130–1133` 的 `U7`、`data-vol`。 |
| 特效透明度為 10–100%、步進 5%。特效品質與解析度有高中低，預設高。FPS 限制預設關閉，預設值 60，可選 30、60、120。天氣特效預設開啟。 | `build/main-B5fPZH1M.js:1130–1135` 的 `X7`、`W7`、`data-pct`；`build/soul_linker-JI7_ZzFw.js:291` 的 `Vv`。 |
| 遊戲分頁提供傷害數字、直線顯示、震動、自動暫停及介面比例。比例值為 0、0.8、0.9、1、1.15、1.35、1.55。0 移除手動比例並回到 CSS 預設。 | `build/main-B5fPZH1M.js:1130,1135–1140` 的 `LA`、`V7`、`m0()`、`--ui`。 |
| 操作分頁顯示鍵盤和手把提示。手把預設啟用。語系與入口共用同一設定。分頁重設只復原指定欄位。 | `build/main-B5fPZH1M.js:1137–1140` 的 `gamepad`、`RP(LA[ki])`；`build/soul_linker-JI7_ZzFw.js:291` 的 `OY()`。 |
| 載入時將已儲存資料合併到預設值。更新後寫回同一物件並通知所有訂閱者。 | `build/soul_linker-JI7_ZzFw.js:291` 的 `kA`、`tD()`、`TA()`、`By()`。 |

## 4. FSD 結構

```text
src/shared/lib/game-audio/
├── settings.ts
└── index.ts
src/shared/lib/preferences/
├── player-preferences.ts
└── index.ts
src/features/game-settings/
├── ui/game-settings.component.ts
├── model/settings-actions.ts
└── index.ts
```

- **職責**　沿用跨廣場和戰鬥使用的 `game-settings`。共用偏好持有單一 signal。既有音訊介面投影偏好並保留訂閱契約。
- **公開 API**　`playerPreferences`、`patchPreferences()`、`resetSettingsTab()`、`GameSettingsComponent`。安裝動作透過共用 PWA 介面。

## 5. 資料模型

```ts
type Quality = 'high' | 'mid' | 'low';
interface PlayerPreferences {
  master: number; music: number; sfx: number; ambient: number; ui: number;
  muted: boolean; muteHidden: boolean; lang: Locale;
  damageNumbers: boolean; straightNumbers: boolean; screenShake: boolean;
  autoPause: boolean; uiScale: 0 | 0.8 | 0.9 | 1 | 1.15 | 1.35 | 1.55;
  fxOpacity: number; fxQuality: Quality; resolution: Quality;
  fpsCap: boolean; fpsLimit: 30 | 60 | 120; weatherFx: boolean; gamepad: boolean;
}
```

- **localStorage**　`ro-survivors:settings`。載入時保留有效既有偏好，移除的聊天欄位不作為執行時設定。
- **v1 存檔**　無對應欄位。

## 5.1 與 my-ro-survivors 對照

| 項目 | 內容 |
|---|---|
| 現有位置 | `my-ro-survivors/src/features/game-settings/ui/game-settings.component.ts`、`my-ro-survivors/src/shared/lib/game-audio/settings.ts`。 |
| 已完成 | 有音樂、音效、靜音、效果品質、重設和本機偏好。 `my-ro-survivors/tests/game-audio.test.mjs` 涵蓋儲存及訂閱。 `my-ro-survivors/docs/部署驗證.md:93` 記錄操作。 |
| 與原作的差異 | 參考版使用 `ro-survivor:game-settings:v1`。音樂預設 0.3、音效 0.6，畫質中間值為 `medium`。原作音量預設 1、中畫質為 `mid`，另有五分頁與解析度、FPS 等控制。 |
| 後端依賴 | 無。以共用本機偏好讀寫，保留既有音訊更新介面。 |
| 可參考的部分 | 可移植音量限制、音效訂閱和共用元件。新專案加入原作預設值、語系與偏好映射。 |

## 6. 相依

- **依賴**　`storage`、`i18n`、`ui-kit`、`input`、`pwa`。共用偏好型別與 `i18n` 的基礎語系型別避免相互引用。
- **被依賴**　`character-select`、`plaza`、`pause-summary` 開啟視窗。`engine`、`audio` 和 `battle` 使用共用偏好。

## 7. 遷移步驟

1. 在新專案建立偏好模型、預設值和共用 signal。測試缺欄位或損壞的舊資料。
2. 移植分頁與控制項。測試滑桿單位轉換、畫質選項和分頁重設。
3. 接入引擎、音效、輸入及語系。測試更改後立即更新並在重開後保留。
4. 掛到三處入口，接入版本與安裝狀態。測試重複開關不留下監聽。

## 8. 驗收條件

- [ ] 新專案的 `scripts/check-boundaries.mjs` 檢查通過，外部引用使用公開 `index.ts`。
- [ ] 三處入口操作同一偏好狀態。
- [ ] 音量、比例、畫質及 FPS 顯示與保存值一致。
- [ ] 分頁重設不覆蓋其他分頁的選項。
- [ ] 切到背景時，靜音和自動暫停依各自選項執行。
- [ ] 舊設定含聊天欄位時仍能載入其他偏好，介面不顯示聊天選項。

## 9. 未解問題

- 高中低品質在各渲染器的最終縮放比例需由 `engine` 驗證。
- 載入期間的暫時畫質覆寫是否完全保留，待渲染行為確認。

## 10. 使用者決定與偏離原作

| 日期 | 需求 | 和原作差異 | 實作 commit | 狀態 |
| --- | --- | --- | --- | --- |
| 2026-12-07 | 提供獨立的擴充內容開關。 | 開啟後加入擴充內容。關閉時沿用原作內容與數值。 | [eeeaa33](https://github.com/sugky7302/ro-survivors/commit/eeeaa336ff7f365f4968412e8587c243b1f08a35)、[4c7cae9](https://github.com/sugky7302/ro-survivors/commit/4c7cae997d3070bbb8584a32dd6d5be79efd6dcd) | 已完成 |
| 2026-12-08 | 選擇資料夾後自動備份 JSON。保留最新檔及最近七天的每日檔，可用既有匯入還原。 | 新增同格式自動備份、寫入排程與重新授權。 | [663ef1a](https://github.com/sugky7302/ro-survivors/commit/663ef1a061b449f8491e162aa892828b3477a93e) | 已完成 |
| 2026-12-08 | 外層介面使用語言 key，維持原有五語系文字。 | 把標題、設定與共用介面文字移至領域檔。 | [723128a](https://github.com/sugky7302/ro-survivors/commit/723128a8724ad4c5706f09c63814dbf1664e9cde) | 已完成（K2） |
| 2026-12-09 | 在「遊戲」分頁切換縮寫或原始數字。 | 預設縮寫。舊存檔缺少欄位時使用預設值。 | 待提交 | 第 289 批 |
