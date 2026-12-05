# 輸入系統（`input`）

## 1. 目標

統一鍵盤滑鼠、觸控搖桿與遊戲手把三種輸入，轉換為移動、鏡頭與選單指令。

## 2. 範圍

- **包含**：WASD／方向鍵移動、Q/E 或右鍵拖曳旋轉鏡頭、滾輪縮放、Esc 暫停、M 靜音、Enter 確認；單指虛擬搖桿、雙指鏡頭縮放；手把左搖桿移動、右搖桿／LB RB 轉鏡頭、十字鍵選單導航。
- **不包含**：選單 UI 本身（`ui-kit`）、操作提示畫面（`battle-hud` 的說明視窗）、鍵位自訂（原作無證據）。

## 3. 原作行為

| 行為 | 證據 |
|---|---|
| WASD／方向鍵移動，Q/E 或右鍵拖曳轉鏡頭，滾輪縮放，Esc 暫停，M 靜音，Enter 遊玩 | `build/soul_linker-JI7_ZzFw.js`：`"WASD / ↑↓←→"`、`"WASD / flechas para moverte · Q/E o clic derecho para girar la cámara · rueda para hacer zoom · Esc para pausar · M para silenciar · Enter para jugar"` |
| 鍵盤事件與按鍵讀取 | `build/soul_linker-JI7_ZzFw.js`：`keydown`、`.key`（57）、`Space`（142）、`Enter`（32）、`Escape`（7）、`Shift`（5）、`Tab`（14） |
| 滑鼠拖曳與滾輪 | `build/soul_linker-JI7_ZzFw.js`：`mousedown`、`mousemove`、`mouseup`、`wheel` |
| 單指拖曳＝虛擬搖桿移動，雙指＝旋轉＋縮放 | `build/soul_linker-JI7_ZzFw.js`：`"Un dedo":"One finger"`、`"Moverse (joystick)"`、`"Dos dedos":"Two fingers"`、`"Girar la cámara y hacer zoom"`、`fingers.size>=2` |
| 虛擬搖桿狀態與釋放 | `build/soul_linker-JI7_ZzFw.js`：`releaseJoystick(){this.joyId=null,this.target.move.x=0,this.target.move.y=0,...}`、`joyId`、`base`、`press/dragged` |
| 觸控事件 | `build/soul_linker-JI7_ZzFw.js`：`touchstart`、`touchmove`、`touchend`、`changedTouches` |
| 手把：左搖桿移動、右搖桿／LB RB 轉鏡頭、十字鍵選單 | `build/soul_linker-JI7_ZzFw.js`：`Mando:"Controller"`、`"Stick izquierdo":"Left stick"`、`"Stick derecho / LB RB"`、`"Stick derecho ↑↓"`、`"Cruceta / stick":"D-pad / stick"`、`"Moverse por los menús"` |
| 手把啟用旗標 | `build/soul_linker-JI7_ZzFw.js`：`gamepad:!0`（預設設定） |

## 4. FSD 結構

沿用 `my-ro-survivors` 慣例：戰鬥輸入留在 `pages/expedition`，選單導航共用 `shared/lib/grid-navigation`。

src/pages/expedition/ui/
└── game.component.ts       # canvas pointerdown/pointermove/pointerup、window keydown、移動／鏡頭意圖

src/shared/lib/grid-navigation/
└── index.ts                # 鍵盤／手把在選單的網格導航

- **公開 API**：`gridNavigation`（選單）；戰鬥輸入不跨 slice 公開，由 `game.component` 直接寫入 battle engine 的 input 佇列。

## 5. 資料模型

```ts
type MoveIntent = { x: number; y: number };        // -1..1
type CameraIntent = { rotate: number; zoom: number };

interface BattleInput {
  move: MoveIntent;
  cameraAngle: number;
  targetCameraAngle: number;
  mapZoom: number;
}
```

對應 localStorage：`ro-survivors:settings.gamepad`（手把開關）。

## 5.1 與 my-ro-survivors 對照

| 項目 | 內容 |
|---|---|
| 現有位置 | `src/pages/expedition/ui/game.component.ts`（`pointerDown/pointerMove/pointerUp`、`keydown`、`Escape`/`P` 暫停、`cameraAngle`、`mapZoom`）、`src/shared/lib/grid-navigation/`（選單導航） |
| 已完成 | canvas 指標拖曳、鍵盤移動／暫停／選單快捷（Esc、U 開升級佇列）、鏡頭角與縮放（`zoomMap`） |
| 與原作的差異 | 原作有獨立虛擬搖桿 DOM（`joy-base`/`joy-knob`）與手把提示；my-ro-survivors 以 canvas pointer 事件取代搖桿，手把導航在 grid-navigation |
| 後端依賴 | 無 |
| 可參考的部分 | 可移植 `game.component.ts` 的 canvas pointer ／ window keydown ／ `cameraAngle` ／ `mapZoom` 與 `grid-navigation` 的手把選單導航；移植時補原作虛擬搖桿 DOM（`joy-base`/`joy-knob`）與戰鬥手把輪詢 |

## 6. 相依

- **依賴**：`engine`（每幀 poll）、`audio`（M 靜音）、`settings`（gamepad 旗標）。
- **被依賴**：`battle`、`battle-hud`、`pause-summary`、`title-screen`、`plaza`。

## 7. 遷移步驟

1. 以 Angular CLI 建立新專案。
2. 建立 `src/pages/expedition/ui/` 與 `src/shared/lib/grid-navigation/` 目錄。
3. 參考 `my-ro-survivors` 的 `game.component.ts`，移植 canvas pointer／keydown 輸入與 input 佇列。
4. 補觸控虛擬搖桿（單指移動、雙指縮放）。
5. 補手把戰鬥輸入（左搖桿移動、右搖桿轉鏡頭）。
6. 參考 `grid-navigation` 移植選單導航。
7. 接 `settings.gamepad` 開關。

## 8. 驗收條件

- [ ] 桌面：WASD 移動、Q/E 轉鏡頭、滾輪縮放、Esc 暫停、M 靜音全數有效。
- [ ] 行動：單指拖曳移動、雙指縮放旋轉，放開後移動歸零。
- [ ] 手把：左搖桿移動、右搖桿轉鏡頭、十字鍵在選單導航。
- [ ] `gamepad` 設定關閉後手把不再產生意圖。

## 9. 未解問題

- 鍵位是否可自訂（bundle 未見鍵位重設 UI，僅「鍵位一覽」）。
- 手把軸死區與靈敏度未確認。
