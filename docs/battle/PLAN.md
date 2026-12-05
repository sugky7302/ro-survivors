# 戰鬥場景（`battle`）

## 1. 目標

提供即時戰鬥頁面：角色移動、鏡頭控制、地圖碰撞與敵人交戰的場景容器。

## 2. 範圍

- **包含**：戰鬥頁面路由、玩家移動、鏡頭跟隨與縮放、地圖碰撞、戰鬥狀態機（進場／進行／暫停／結算）。
- **不包含**：怪物 AI（`monsters`）、波次排程（`waves`）、技能施放邏輯（`skills`）、HUD（`battle-hud`）、暫停選單（`pause-summary`）。

## 3. 原作行為

| 行為 | 證據 |
|---|---|
| 戰鬥頁為 `#stage`，HUD 為 `#hud`，含 `#story`、`#pause`、`#gameover` | `index.html`：`#stage`、`#hud`、`#story`、`#pause`、`#gameover`（`t26` #2） |
| 移動向量由輸入寫入（`move.x/move.y`），搖桿釋放歸零 | `build/soul_linker-JI7_ZzFw.js`：`this.target.move.x=0,this.target.move.y=0` |
| 鏡頭：俯視到第三人稱縮放、旋轉 | `build/soul_linker-JI7_ZzFw.js`：`"rueda para hacer zoom (desde arriba a tercera persona)"`、`"Girar la cámara"` |
| 3D 世界（`world3d`）與地圖資料 | `build/soul_linker-JI7_ZzFw.js`：`classList.add("world3d")`、`this.cosmos.rebake(this.renderer)` |
| 碰撞依地圖 walk 遮罩 | `build/soul_linker-JI7_ZzFw.js`：`walk:{w,h,mask}`、`heightAt(x,y)` |
| 場景切換流程：進場→戰鬥→結算 | `build/main-B5fPZH1M.js`：`Gt.ready()`、`os()`、`OV()`、`Zi()`、`in-lobby`（`t26` #2） |
| 單機模式 `data-game-mode="standalone"` | `index.html:2`：`data-game-mode="standalone"`（`t26`） |

## 4. FSD 結構

沿用 `my-ro-survivors` 慣例：單局控制與戰鬥模型全部在 `pages/expedition`。

src/pages/expedition/
├── ui/
│   ├── game.component.ts      # 單局控制、canvas、輸入、HUD、選卡、結算
│   ├── game.component.html
│   └── game.css
├── model/
│   ├── battle-engine.ts       # 建立／推進單局、生成、Boss、狀態
│   ├── battle-world.ts        # 關卡與怪物定義
│   ├── battle-progress.ts     # 進度結算
│   ├── battle-loot.ts         # 掉落結算
│   ├── run-snapshot.ts        # 中斷快照
│   └── combat/                # 技能／掉落／升級／場內道具（詳各 slug）
├── lib/                       # 呈現層（field-renderer、projectile-presentation…）
├── api/                       # 本機／遠端 run repository
└── index.ts

- **公開 API**：`createBattle`、`stepBattle`、`battleSnapshot`、`GameComponent`。

## 5. 資料模型

```ts
type BattlePhase = 'entering' | 'running' | 'paused' | 'dead' | 'finished' | 'abandoned';

interface PlayerState {
  x: number;
  y: number;
  cameraAngle: number;
  mapZoom: number;
}

interface BattleState {
  phase: BattlePhase;
  mapId: string;
  player: PlayerState;
  elapsed: number;
  lootUntil: number;
  mvpUntil: number;
}
```

對應 localStorage：`ro-survivors.run.v1.<charId>`（中斷快照：`stage`、`time`、`player:{x,y}`）。

## 5.1 與 my-ro-survivors 對照

| 項目 | 內容 |
|---|---|
| 現有位置 | `src/pages/expedition/`（`ui/game.component.ts`、`model/battle-engine.ts`、`model/battle-world.ts`、`model/battle-progress.ts`、`model/battle-loot.ts`、`model/run-snapshot.ts`） |
| 已完成 | 單局建立／推進、狀態機（進場／進行／暫停／死亡／完成／放棄）、暫停、移動與鏡頭、碰撞查詢、結算與快照恢復（111 次暫存恢復驗證） |
| 與原作的差異 | my-ro-survivors 單人與多人共用引擎，多人走 `server` 20Hz 時鐘；單機版只保留本機 `battle-engine`。原作另有 PixiJS 2D 疊層 |
| 後端依賴 | `server/characters`（多人 battle adapter、結算）——單機版只用本機 repository，移除遠端 repository |
| 可參考的部分 | 可移植 `pages/expedition` 的單局模型（`battle-engine.ts`、`battle-world.ts`、`battle-progress.ts`、`battle-loot.ts`、`run-snapshot.ts`）與 `game.component.ts`；移植時移除遠端／多人 battle repository，只留本機 run repository |

## 6. 相依

- **依賴**：`engine`、`input`、`maps`、`skills`、`monsters`、`waves`、`boss`、`loot`、`audio`。
- **被依賴**：`stage-select`（進場）、`battle-hud`、`pause-summary`、`run-snapshot`。

## 7. 遷移步驟

1. 以 Angular CLI 建立新專案。
2. 建立 `src/pages/expedition/` 路由與 `ui/`、`model/`、`lib/`、`api/` 目錄。
3. 參考 `my-ro-survivors/src/pages/expedition/`，移植單局模型與 `game.component.ts`。
4. 建立本機 run repository，不建立遠端／多人 repository。
5. 移植快照恢復與結算流程。
6. 接 `stage-select` 與 `battle-hud`。

## 8. 驗收條件

- [ ] 進入關卡後角色可在地圖上移動，撞牆被阻擋。
- [ ] 鏡頭跟隨、旋轉、縮放正常。
- [ ] 暫停／繼續／結束階段切換正確。
- [ ] 中斷快照可恢復且不重複領獎。

## 9. 未解問題

- 玩家移動速度與衝刺的數值未還原。
- 鏡頭碰撞（穿牆／遮擋）規則未確認。
