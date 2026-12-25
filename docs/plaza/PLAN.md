# 普隆德拉廣場（`plaza`）

## 1. 目標

讓玩家以選定角色探索廣場，使用 NPC 功能或出發。提供查看角色、切換角色及設定入口。

## 2. 範圍

- **包含**　`prontera_plaza` 場景、角色與寵物、移動、NPC 標籤和互動、場景載入、廣場操作列與預載生命週期。
- **不包含**　好友、分流、其他玩家、聊天、組隊、交易、信箱及線上重整資料。

## 3. 原作行為

| 行為 | 證據 |
|---|---|
| 選定角色後載入 `prontera_plaza` 和外觀資源。場景就緒才收起遮罩。廣場建立時帶入角色當前寵物。 | `build/main-B5fPZH1M.js:1322,5435` 的 `Hf`、`os()`、`new mU`、`world3d.whenReady()`、`setPet()`。 |
| 寵物依實際位移決定朝向。離角色 46 世界單位後開始追趕，超過 420 時移到角色附近。停下時維持待機。 | `build/main-B5fPZH1M.js:1112,1452` 的 `M1.update`、`Pd`、`QH` 與廣場的行走碰撞回呼。 |
| 廣場起點為 `roX: 0`、`roZ: 40`。原作用場景單位距離 170 搜尋最近的 NPC。接近後顯示提示，可用空白鍵或 Enter 互動。 | `build/main-B5fPZH1M.js:1322` 的 `g$`、`T0=170`、`Math.hypot`、`this.near.onTalk()`、`lobby-prompt`。 |
| NPC 註冊資料包含 ID、精靈圖、名稱、互動文案、位置及方向。找不到精靈圖時跳過該 NPC 並記錄提示。 | `build/main-B5fPZH1M.js:1322,5435` 的 `addNpc()`、`sheetInfo()`、`Sprite no extraído`。 |
| 探險隊長座標為 141、378、方向 0；礦物商人為 475、584、方向 3；寵物管理員為 -250、352、方向 6；造型師為 -475、584、方向 5。 | `build/main-B5fPZH1M.js:5435` 的 `npc_knight`、`npc_vendor`、`npc_petkeeper`、`npc_stylist`。 |
| 特殊副本（原 Ms008）入口位於 -6、470、方向 0，以 `addAvatarNpc` 建立，對話開啟 `openSpecialDungeons` 的雙欄選單。線上下載頭像失敗時跳過該 NPC。 | `build/main-B5fPZH1M.js` 的 `addAvatarNpc("event", ...)`、`specialDungeonNpcName()`、`openSpecialDungeons`、`zV`。 |
| `C` 開角色、`X` 切角色，`Esc` 提供設定。離開廣場時關閉 NPC 視窗並取消資源預載。 | `index.html:95–118` 的 `lobby-char`、`lobby-switch`、`lobby-options`；`build/main-B5fPZH1M.js:5416,5435` 的 `Ws()`、`warm-stop`。 |

## 4. FSD 結構

```text
src/pages/town/
├── ui/town.component.ts
├── ui/plaza-hud.component.ts
├── model/town-engine.ts
├── model/plaza-pet-patrol.ts
├── model/npc-registry.ts
├── lib/plaza-scene.ts
└── index.ts
```

- **職責**　沿用主城頁面。場景在 Angular 變更偵測之外更新。NPC 註冊、專用商店和 HUD 留在本頁。角色與戰鬥輸出由應用程式組合。
- **公開 API**　`TownComponent`。出發與切換角色透過頁面事件交給 `app`。

## 5. 資料模型

```ts
interface PlazaNpc {
  id: string; spriteId: string; label: string; actionLabel: string;
  roX: number; roZ: number; direction: number;
}
interface PlazaSession { characterId: string; mapId: 'prontera_plaza'; nearNpcId?: string }
```

- **localStorage**　廣場不增加專屬鍵。原作分流與重整鍵不帶入。
- **v1 存檔**　讀取選定角色及外觀、寵物資料。廣場位置與互動狀態不匯出。

## 5.1 與 my-ro-survivors 對照

| 項目 | 內容 |
|---|---|
| 現有位置 | `my-ro-survivors/src/pages/town/ui/town.component.ts`、`model/town-engine.ts`、`my-ro-survivors/src/shared/lib/world-renderer/`。 |
| 已完成 | 參考版有十位 NPC、碰撞、移動和互動距離。 `my-ro-survivors/tests/town-domain.test.mjs` 涵蓋可行走格及最近 NPC。 `my-ro-survivors/docs/驗證/手機靠近NPC.jpg` 提供手機證據。 |
| 與原作的差異 | 參考版使用座標起點 `(1300,1000)`、互動距離 180 及自己的 NPC 排列。原作採 RO 座標起點及門檻 170。需先對齊座標尺度。 |
| 後端依賴 | 參考版廣場社群、節慶和部分 NPC 動作接遠端。單機版刪除社群，保留的 NPC 讀寫本機角色和共享資產。 |
| 可參考的部分 | 可參考 `pages/town` 結構，可移植 Three.js 繪圖和輸入管線。新專案對齊原作座標、尺度和 NPC 入口。 |

## 6. 相依

- **依賴**　`engine`、`maps`、`assets`、`input`、`audio`、`i18n`、`ui-kit`、`pwa`、`character-panel`、`settings`。NPC 入口組合 `stage-select`、`npc-shop`、`blacksmith`、`jeweler`、`pets`、`cosmetics`、`achievements`、`festival`、`wiki`、`loadout-presets`、`endless-tower`。
- **被依賴**　`character-select` 和戰鬥結束流程透過路由進入廣場。

## 7. 遷移步驟

1. 在新專案建立 `pages/town` 並掛接角色與渲染介面。以地圖和起點測試就緒遮罩及場景銷毀。
2. 註冊 NPC。測試距離門檻、多 NPC 最近者及資源缺失。
3. 掛接操作列與 NPC 功能。從鍵盤、觸控各完成一次互動。
4. 掛接角色外觀刷新與預載。測試連續切角與快速出發。

## 8. 驗收條件

- [ ] 新專案的 `scripts/check-boundaries.mjs` 檢查通過，外部引用使用公開 `index.ts`。
- [ ] 選角後可載入 `prontera_plaza`，顯示所選角色及寵物。
- [ ] 接近 NPC 時只提示最近者，可用滑鼠、鍵盤或觸控開啟。
- [ ] 可開角色面板、設定與 NPC 視窗，可回選角及出發。
- [ ] 離開後場景、對話框、輸入監聽與預載均已釋放。
- [ ] 廣場不建立多人 WebSocket 或呼叫線上玩家功能。

## 9. 未解問題

- 場景縮放後的 170 單位需用實際地圖驗證互動範圍。
- 原作武器商的本機入口存在，但功能清單未為它分配獨立 slug。廣場保留範圍待確認。

## 10. 使用者決定與偏離原作

| 日期 | 需求 | 和原作差異 | 實作 commit | 狀態 |
| --- | --- | --- | --- | --- |
| 2026-12-06 | 單機版移除線上帳號、帳號同步、分流、聊天、好友、組隊、交易、信箱、組隊擲骰與伺服器遙測。 | 新版以本機進度為資料來源，省略原作依賴伺服器的功能。 | [eaa67bf](https://github.com/sugky7302/ro-survivors/commit/eaa67bfea2279cb79eac36eb2363744632fa5d9a)、[671de63](https://github.com/sugky7302/ro-survivors/commit/671de631f3a678a1fa5dccacc5b929632019c39c)、[9b7fd61](https://github.com/sugky7302/ro-survivors/commit/9b7fd61e6e206d80a1df56e9846a80c500896231) | 已完成 |
| 2026-12-08 | 修正角色腳部裁切、走路懸空和紙娃娃對齊。 | 依原作半格地形高度、直立精靈和部件深度。 | [123f600](https://github.com/sugky7302/ro-survivors/commit/123f6004a51629885eb70a60d330649ed693953a) | 已完成 |
| 2026-12-08 | 地形與精靈畫好才顯示場景。轉場避免閃綠畫面。 | 沿用原作藍色載入背景。 | [8907dd2](https://github.com/sugky7302/ro-survivors/commit/8907dd28770100b987e81fed36b6c87767a305c7) | 已完成 |
| 2026-12-08 | 把寵物的平常跟隨位置移得更遠。 | 新版廣場與戰鬥使用 80 世界單位的側後方停靠點。受地形阻擋時調整。 | [aa27330](https://github.com/sugky7302/ro-survivors/commit/aa2733074fcc8281f6ed7afdbba80a88d4afe842) | 已完成 |
| 2026-12-10 | 廣場寵物在角色周圍隨機巡邏。 | 寵物在 60～140 世界單位內選擇可達點，抵達後等待 1.5～4 秒。超過 180 單位時追趕，超過 600 單位時移到角色附近。寵物依自身移動播放動畫。啟用減少動態時在角色附近待機。 | 待提交 | 已實作（第 355 批） |
| 2026-12-08 | 廣場與 NPC 使用語言 key，維持原有五語系文字。 | 把廣場、商店、寵物管理員、鐵匠與珠寶匠遷移至領域檔。 | [7e8b0d0](https://github.com/sugky7302/ro-survivors/commit/7e8b0d0cacb94b6cf0add5016040d86eb3bb868f) | 已完成（K3） |
| 2026-12-08 | Esc 每次只關閉最上層視窗或提示。廣場沒有覆蓋層時才開啟設定。 | 沿用原作的關閉優先順序。由原生對話框處理城鎮、NPC 與共用確認框的關閉請求。 | 待提交 | 已實作（第 235 批） |
| 2026-12-09 | 同步上游 1.3.0 的獵人獵鷹。 | 學會閃電衝擊的獵人會在肩上顯示獵鷹。部件跟隨角色方向及身體動作的頭部錨點。啟用減少動態效果時，獵鷹保持靜止。 | 待提交 | 已實作（第 297 批） |
| 2026-12-09 | 同步上游 1.3.0 的特殊副本 NPC（原 Ms008）。 | 原作以遠端下載的活動頭像建立入口，單機改用既有的 `npc_counselor` 精靈。座標與方向照原作 -6、470、0。點擊後開啟隊長風格的雙欄選單。 | 待提交 | 已實作（第 298 批） |
| 2026-12-10 | 特殊副本加入 1.4.0 的獸人英雄和巴風特挑戰，清單卡與橫幅以巴風特表示。 | 新局 1:00 開始從既有 40 位名單依序生成，末尾加入兩位 MVP。個別血量以原作競技場曲線計算，兩位均為 150 萬。以 `arenaChallengeRules` 保留舊續玩名單及索引。通關仍以 `ms008-prize` 每份存檔發放一次現有獎品。 | 待提交 | 已實作（第 405 批） |
| 2026-12-09 | 特殊副本視窗的樣式要與專案其他視窗一致，特別是選擇型按鈕；橫幅被裁切與頭目區巢狀捲動也要修掉。 | 改為共用樣式：狀態徽章、橫幅圖層、頭目格與戰利品格集中在遠征視窗的共用 CSS；「即時／累積」改用 `ro-primitives` 的分段膠囊按鈕，難度面板同步改用同一組。右欄改成單一捲動，頭目格換行後由右欄一起捲動。 | 待提交 | 已實作（第 303 批） |
| 2026-12-09 | 續玩提示按「繼續」沒有反應。 | 續玩提示改由共用規則 `resumeBlock()` 判斷可用性：擴充關卡但關閉擴充內容、續玩資料無法讀取、資料缺少時都在提示內顯示原因並停用「繼續」，不再留下沒有反應的按鈕。新制裝備等待選詞時先關閉提示再顯示原因，避免提示被對話框蓋住。 | 待提交 | 已交件（第 312 批） |
| 2026-12-09 | 出征前的續玩提示可放棄未完成的一局。 | 同步上游 1.3.0：放棄需二次確認，只刪除續玩快照，不結算也不發獎勵。若因續玩被攔下，放棄後直接前往剛才選擇的關卡。 | 待提交 | 已實作（第 299 批） |
| 2026-12-10 | 移植 1.4.0 的南門據點、服務 NPC 及往返。 | 南門與中心廣場共用城鎮頁面、NPC 視窗、角色及本機倉庫。由中心廣場工具列前往南門。從南門選擇返回廣場即可回到噴泉廣場。 | 待提交 | 第 404 批 |
| 2026-12-10 | 南門可以出發打燈籠節和特殊副本，結算或存檔離開後要回南門。 | 快照只增記回程據點。缺少欄位時回中心廣場。無盡之塔及塔樓重播維持從中心廣場進出。 | 待提交 | 第 404 批 |
| 2026-12-10 | 手機南門把角色與離開按鈕收進標題區。 | 寬度 600px 以下，角色、返回廣場及設定共用標題區。以同一組控制項支援滑鼠、鍵盤及觸控。 | 待提交 | 第 404 批 |
| 2026-12-25 | 允許角色和百科直接開啟目前城鎮的 NPC 服務，保留廣場 NPC。 | 只在目前城鎮有該名 NPC 時開啟捷徑。服務視窗關閉後恢復來源視窗、原分頁或章節、捲動和焦點。 | 此變更 | 已實作，待擁有者審核。 |
