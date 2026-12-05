# 遊戲引擎與渲染（`engine`）

## 1. 目標

提供單機版的遊戲迴圈、Three.js 3D 場景渲染，以及在 WebGL context 遺失時的安全復原。

## 2. 範圍

- **包含**：requestAnimationFrame 迴圈、固定時間步進、Three.js 場景初始化與生命週期、WebGL context 遺失／復原、相機、碰撞查詢與視覺效果的渲染層。
- **不包含**：地圖資料載入（`maps`）、角色紙娃娃合成（`assets`）、特效粒子（`assets`）、遠端遙測與 `blackbox` 閃退上報（單機版移除）。

## 3. 原作行為

| 行為 | 證據 |
|---|---|
| 以 `requestAnimationFrame` 驅動每幀 `update(e)`，用 `performance.now()` 計時 | `build/soul_linker-JI7_ZzFw.js`：`requestAnimationFrame`、`performance.now`、`deltaTime` |
| PixiJS `Ticker` 排程：`targetFPMS`、`elapsedMS`、`_tick`、`_requestIfNeeded/_cancelIfNeeded` | `build/soul_linker-JI7_ZzFw.js`：`this._requestId=requestAnimationFrame(this._tick)`、`Ks.targetFPMS` |
| 3D 場景標記 `three.js r171` | `build/soul_linker-JI7_ZzFw.js`：`setAttribute("data-engine",\`three.js r${jy}\`)`、`jy="171"` |
| WebGL context 遺失／復原監聽 | `build/soul_linker-JI7_ZzFw.js`：`webglcontextlost`、`webglcontextrestored`、`this.cosmos.rebake(this.renderer)` |
| context 遺失自動重整冷卻（30 秒防迴圈） | `ro-survivors.gl-reload`（sessionStorage，`t28` §3.2 C） |
| 渲染選項：畫面震動、特效透明度／品質、解析度、FPS 上限、天氣特效 | `build/soul_linker-JI7_ZzFw.js`：`screenShake:!0`、`fxOpacity:1`、`fxQuality:"high"`、`resolution:"high"`、`fpsCap:!1`、`fpsLimit:60`、`weatherFx:!0` |

## 4. FSD 結構

沿用 `my-ro-survivors` 慣例：渲染放在 `shared/lib/world-renderer`，迴圈與 context 復原留在 `app` 與戰鬥頁的組裝層。

src/shared/lib/world-renderer/
├── world-renderer.ts        # Three.js 場景、相機、碰撞查詢
├── wall-geometry.ts         # 牆面幾何
├── map-water.ts             # 水面
├── map-effects.ts           # 地圖特效
├── world-effects.ts         # 視覺效果
└── index.ts

src/app/
└── app.component.ts         # 建立／銷毀渲染單例，NgZone 外跑迴圈

- **公開 API**：`WorldRenderer`、`CameraState`、`rebakeAfterContextRestore`。

## 5. 資料模型

```ts
interface EngineConfig {
  fxQuality: 'low' | 'high';
  resolution: 'low' | 'high';
  fpsCap: boolean;
  fpsLimit: number;        // 60
  screenShake: boolean;
  fxOpacity: number;       // 0..1
  weatherFx: boolean;
}

interface TickState {
  deltaMs: number;
  elapsedMs: number;
  fixedStepMs: number;
  running: boolean;
}
```

對應 localStorage：`ro-survivors:settings`（`fxQuality`、`resolution`、`fpsCap`、`fpsLimit`、`screenShake`、`fxOpacity`、`weatherFx`）、sessionStorage `ro-survivors.gl-reload`。

## 5.1 與 my-ro-survivors 對照

| 項目 | 內容 |
|---|---|
| 現有位置 | `src/shared/lib/world-renderer/`（world-renderer、wall-geometry、map-water、map-effects、world-effects）、`src/app/app.component.ts`（渲染單例生命週期） |
| 已完成 | Three.js 場景、相機（含 Q/E 旋轉投影）、碰撞查詢、水面／牆面／地圖特效、鏡頭震動（逐幀偏移不留漂移）、圖集與 STR 動畫取樣、37 種技能 STR 配方 |
| 與原作的差異 | 原作另有 PixiJS v8 負責 2D 疊層；my-ro-survivors 以 Three.js 統一渲染，戰鬥素材 40 圖集 + 50 材質 |
| 後端依賴 | 無 |
| 可參考的部分 | 可移植 `world-renderer.ts`（場景、碰撞、水面、牆面、地圖特效）與 `app.component.ts` 的渲染單例生命週期；移植時把資源路徑改為本專案 `assets/`，並補上 `ro-survivors.gl-reload` 冷卻與 context 復原 |

## 6. 相依

- **依賴**：`assets`（貼圖／模型資源）、`audio`（音訊解鎖）。
- **被依賴**：`battle`、`maps`、`monsters`、`skills`、`boss`、`battle-hud`。

## 7. 遷移步驟

1. 以 Angular CLI 建立新專案（standalone、signals、zoneless）。
2. 建立 `src/shared/lib/world-renderer/` 目錄與 `index.ts`。
3. 參考 `my-ro-survivors/src/shared/lib/world-renderer/`，移植場景、碰撞、水面、牆面與地圖特效，改為本專案 `assets/` 路徑。
4. 在 `src/app` 建立渲染單例，接 `requestAnimationFrame` 迴圈於 NgZone 外執行。
5. 補 `webglcontextlost/restored` 監聽與 `rebake`。
6. 補 `ro-survivors.gl-reload` 30 秒冷卻重整。
7. 從 `settings` 讀取渲染選項並套用。

## 8. 驗收條件

- [ ] 遊戲以固定步進穩定執行，切換分頁不洩漏 rAF。
- [ ] 強制觸發 WebGL context 遺失後，30 秒內自動復原且不重複重整。
- [ ] FPS 上限、畫面震動、特效透明度可即時生效。
- [ ] Angular change detection 不介入每幀渲染。

## 9. 未解問題

- 固定步進的實際步長（`targetFPMS`）未從 bundle 還原。
- `fxQuality`/`resolution` 的具體解析度倍率未確認。
