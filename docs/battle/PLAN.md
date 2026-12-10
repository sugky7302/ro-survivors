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

## 10. 使用者決定與偏離原作

| 日期 | 需求 | 和原作差異 | 實作 commit | 狀態 |
| --- | --- | --- | --- | --- |
| 2026-12-08 | 修正角色腳部裁切、走路懸空和紙娃娃對齊。 | 依原作半格地形高度、直立精靈和部件深度。 | [123f600](https://github.com/sugky7302/ro-survivors/commit/123f6004a51629885eb70a60d330649ed693953a) | 已完成 |
| 2026-12-08 | 玩家受傷時顯示變形與閃光，並播放清楚的受傷聲。 | 新增紙娃娃短暫縮身與傾斜及受傷音效。只作用於畫面與聲音。 | [3c7680f](https://github.com/sugky7302/ro-survivors/commit/3c7680f3aced6f2509c89b5cfca65a97520ae12a) | 已完成 |
| 2026-12-08 | 戰鬥邏輯固定每秒 60 步，畫面在相鄰步之間插值。 | 取代新版的 30 Hz 步進。畫面可在高更新率螢幕平順更新。 | [669c921](https://github.com/sugky7302/ro-survivors/commit/669c92141f56e0df4e8e1c098b90328332a088bd) | 已完成 |
| 2026-12-08 | 加強命中回饋。加入爆擊停頓、視覺退位、屬性火花、爆擊數字與重擊音。 | 新增只影響呈現的打擊效果。減少動態效果時縮減動畫。 | [b7c9d37](https://github.com/sugky7302/ro-survivors/commit/b7c9d371a820f6e13006abcb61d69abc90b2a42f) | 已完成 |
| 2026-12-08 | 使用 cannon-es 讓掉落物彈跳後停在實際拾取點。 | 新增只影響畫面的物理。實際座標和拾取判定沿用戰鬥規則。 | [67a2c81](https://github.com/sugky7302/ro-survivors/commit/67a2c81595f5d4fd57091edd20f8a36e9440147c)、[c6731ca](https://github.com/sugky7302/ro-survivors/commit/c6731cab2a529a394142726c4876a68381f6a412)、[30eeeae](https://github.com/sugky7302/ro-survivors/commit/30eeeaeaefcbdd1aaf8f146b3be8bc7b41c01b8e) | 已完成 |
| 2026-12-08 | 地形與精靈畫好才顯示場景。轉場避免閃綠畫面。 | 沿用原作藍色載入背景。 | [8907dd2](https://github.com/sugky7302/ro-survivors/commit/8907dd28770100b987e81fed36b6c87767a305c7) | 已完成 |
| 2026-12-08 | 讓怪物在斜坡與高低差處完整站在地面。 | 沿用原作直立精靈和深度偏移。 | [8907dd2](https://github.com/sugky7302/ro-survivors/commit/8907dd28770100b987e81fed36b6c87767a305c7) | 已完成 |
| 2026-12-08 | 手杖普攻改用原作的藍白光球，命中時發出音效。 | 先採原作光球和 ef_firehit。命中聲後續依第 216 批改為 ef_hit2。 | [8907dd2](https://github.com/sugky7302/ro-survivors/commit/8907dd28770100b987e81fed36b6c87767a305c7)、[30c10c6](https://github.com/sugky7302/ro-survivors/commit/30c10c6a4c44e35c490148f31ea4e139cddf00d2) | 已完成 |
| 2026-12-08 | 頭目預警圓、扇形、線形和環形在斜坡與高地上仍要清楚。 | 沿用原作提示形狀。新版修正地形遮擋的繪製順序。 | [725c79d](https://github.com/sugky7302/ro-survivors/commit/725c79d6046ae32e35fb6e37c28ab2644193d7ad) | 已完成 |
| 2026-12-08 | 範圍技能詠唱時在地面顯示旋轉魔法陣。角色顯示對應屬性的光柱。 | 沿用原作魔法陣與屬性光柱。地形隆起也能看到提示。 | [5c26777](https://github.com/sugky7302/ro-survivors/commit/5c26777391b040e2d7da33fa611e1e270cf287bd)、[5ae7638](https://github.com/sugky7302/ro-survivors/commit/5ae7638c8ac2040c57d5096d660a9d126f7a912a) | 已完成 |
| 2026-12-08 | 改善後期滿怪時的繪製流暢度，保持畫面和戰鬥結果。 | 新版合批繪製怪物精靈。300 怪平均幀時間達標，DPR 2 的 P95 隨輪次波動。 | [5ae7638](https://github.com/sugky7302/ro-survivors/commit/5ae7638c8ac2040c57d5096d660a9d126f7a912a) | 已完成（合批繪製） |
| 2026-12-08 | 範圍技能在詠唱開始時鎖定落點。提示、主要命中、持續區域和回音用同一點。 | 原作自身型魔法陣跟著玩家。新版固定在詠唱起點。 | [a993b23](https://github.com/sugky7302/ro-survivors/commit/a993b23f97a762dbc92b3a862b110cb0385201d8) | 已完成 |
| 2026-12-08 | 自動鎖定依序選首領、菁英、普通怪物。多目標依順序填名額。 | 原作部分主動技能把首領和菁英合為同一組，普攻取最近。新版在有效射程內分三層，同層保留距離、生命值或固定種子隨機規則。 | [1295da6](https://github.com/sugky7302/ro-survivors/commit/1295da68320b7f54a7d4d7c23c408b18aa387655) | 已完成 |
| 2026-12-08 | 把寵物的平常跟隨位置移得更遠。 | 新版廣場與戰鬥使用 80 世界單位的側後方停靠點。受地形阻擋時調整。 | [aa27330](https://github.com/sugky7302/ro-survivors/commit/aa2733074fcc8281f6ed7afdbba80a88d4afe842) | 已完成 |
| 2026-12-08 | 雷暴術擊殺時立即化光。同步檢查雷擊術、聖靈召喚、火牆與冰箭術。 | 依原作於歸零當步移除怪物。新版用可見畫面的時間播放淡出，寶箱選卡暫停時仍會化光。 | [9df8b06](https://github.com/sugky7302/ro-survivors/commit/9df8b06d6c93d045305473ed4da861565b8902ed) | 已完成 |
| 2026-12-09 | 掉落表、局內道具、天賦鉤子與擴充狀態資料改用 JSON。 | 新版保留既有數值及事件順序。固定種子驗證選卡、王座與野外頭目輸出。 | 待提交 | 已交件（D7、第 257 批） |
| 2026-12-09 | 加速高負載下易逾時的塔樓、哥布林首領、野外首領與玩具工廠測試。 | t24 提列的維護項目。測試從鄰近關鍵事件的檢查點步進，保留正式結算及固定種子回歸。 | 待提交 | 已交件（第 259 批） |
| 2026-12-09 | 量測一般戰鬥、300 隻怪物、升級選單與寶箱選單的卡頓。減少大量命中的紋理配置。 | 新版選卡期間降低背景繪製頻率。死亡事件仍立即開始化光，並使用累計的可見影格時間。同數值、同顏色的傷害浮字共用紋理，最後一個浮字離場時釋放。 | 第 250 批補丁 | 已交件 |
| 2026-12-09 | 普攻與技能暴擊顯示原作像素數字及紅色星爆。 | 第一階使用原作黃字。第二階起追加等於階級數的驚嘆號並放大，字色由黃經橘轉紅。第五階達紅色，第八階達字級和驚嘆號上限。沿用浮字品質上限，每 50 ms 最多建立三個暴擊浮字。 | 待提交 | 已實作（第 248 批） |
| 2026-12-09 | 多個暴擊浮字相近時仍能讀出數字。 | 原作將浮字畫在血條上方。新版暴擊也在血條之後繪製，並讓較舊浮字保留空位或依序錯開。空間不足時保留最新浮字。第四階達字級上限，高階像素區最多 160 × 112 CSS px。 | 待提交 | 已實作（第 269 批） |
| 2026-12-09 | 同次施放對同一目標的多段傷害在頭頂逐段累計，再用無描邊黃字跳出總和。 | 參考 roBrowser 的逐段累計和總額色票。新版沿用技能命中間隔，總額換成一階暴擊黃後停留 80 ms，再依既有傷害浮字設定起飛。暴擊段保留獨立星爆，累計值也計入該段。 | 待提交 | 已實作（第 334 批） |
| 2026-12-09 | 提高累計傷害在草地、沙地、石板和雪地上的辨識度。 | 總額採使用者截圖筆畫的亮黃 `#f6ff02`。逐段累計用白字，兩者共用柔和深色陰影。暴擊保留階級色、星爆與驚嘆號。治療沿用 `#00ff00`。 | `eeed9ce4`；色票補丁待提交 | 第 344 批色票已確認 |
| 2026-12-10 | 怪物密集時，累計傷害數字依畫面格錯開，同格最多顯示四層，優先保留高傷害。 | 依使用者決定偏離原作。累計浮字以 90 × 45 CSS px 分格。密集時限制該格的累計圖示尺寸，入選後保留相對層位。有空位時往下補位，減少動態效果時立即補位。 | 待提交 | 已實作（第 374 批） |
| 2026-12-09 | 依原作修正技能出手、飛行、落點及命中演出的順序。 | 補上狂擊出手、箭雨及金錢之雨演出。依原作延遲結算秘法射擊、火焰箭、神聖之光、毒藥瓶與手推車攻擊。保留傷害公式及暴擊浮字。 | 待提交 | 已實作（第 262 批） |
| 2026-12-09 | 讓怪物的自爆、暴風雪及地刺效果在高低地面上保持可見。 | 怪物範圍特效沿用頭目預警圖層。地刺水花沿用落地精靈圖層。 | 待提交 | 已交件（第 270 批） |
| 2026-12-09 | 以原作投射物時序及技能素材修正一轉技能演出。 | 已加入二連矢、盾擊、衝鋒箭、投石、劍舞、聖光球、推車衝刺、治療柱、持續地面特效、逐目標刀刃命中及怒爆演出。推車衝刺沿用既有碰撞範圍。 | 待提交 | 已實作（第 275 批） |
| 2026-12-09 | 校準巫師與賢者新增技能的替換配裝。 | 主動採 RO 職業技能。開啟擴充內容的新一般出征保存獨立的 S2 規則。續玩保存詠唱或附魔。 | 待提交 | 第 283 批 |
| 2026-12-09 | 加快新局前期升級與取得技能的速度。 | 新局 Lv.1 到 Lv.5 各次門檻為 3／6／9／14／19 EXP。Lv.21～24 逐步接回原作，Lv.25 起沿用原作。舊續玩與舊重播維持原曲線。 | 待提交 | 已實作（第 285 批） |
| 2026-12-09 | 普攻提示全中文並於結算關閉；戰鬥頻道顯示普攻顯示名稱。 | 移除舊西語相容層後的殘留；提示在結算出現時關閉。 | 待提交 | 已交件（第 280 批） |
| 2026-12-09 | 一般傷害數字照原作走拋物線，只有開啟「直線傷害數字」才直線上飄。 | 原作 pJ 對所有傷害浮字使用同一條拋物線；新版先前只有暴擊走拋物線，一般傷害沿世界 z 軸直線移動。 | 待提交 | 進行中 |
| 2026-12-09 | 戰鬥大數值支援 K／M／B 縮寫與原始數字。 | 100,000 起縮寫至兩位小數（使用者 2026-12-09 由 10,000 改為 100,000）。所有傷害與治療浮字共用原作圖集。一般傷害、治療與受傷浮字的字級為一階暴擊的 80%。治療用 `#00ff00`，玩家受傷用 `#ff0000`。 | 待提交 | 第 289 批 |
| 2026-12-09 | 怪物多、傷害數字大量跳出時會卡頓，需要降低浮字造成的負擔。 | 每次命中原本都新建並在淡出後釋放 `THREE.Sprite` 與 `SpriteMaterial`。新版改用精靈池：淡出後放回池中重用，只歸還共用紋理；池上限等於最高畫質的同時顯示上限（120），不會無限成長。 | 待提交 | 已實作（物件池） |
| 2026-12-09 | 修正職業經驗過早衰減。 | 使用關卡設定的 Job 門檻，獨立讀取倍率。依上游 513c8c8c 累計轉職等級。一般關卡用一轉門檻，T3 用二轉門檻。達到門檻當級起衰減。 | 待提交 | 第 295 批 |
| 2026-12-09 | 滿 HP 時地上的肉保留給受傷後使用。 | 新局依當下 HP 逐塊判定吸附及拾取。續玩與塔樓重播各自保存 `meatPickupRules`，舊資料缺省時沿用既有拾取行為。 | 待提交 | 第 316 批 |
| 2026-12-09 | 一般生成與獸潮的怪物池照原作 `mixPool`（整關聯集），波次池只用於血量與傷害基準。 | 原作 `Co` 以 `mixPool` 生成並用 `waveRef` 平均縮放；新版先實作旗標 `stageMixPoolRules` 與縮放，預設關閉待測試重建。 | 待提交 | 已交件（第 324 批） |
| 2026-12-09 | 降低大量怪物時雷暴術與其他範圍技的卡頓。 | 單一目標查找使用識別碼索引，範圍命中沿用原碰撞半徑及場上順序。怪物圖集共用影格幾何，每幀取一次相機朝向。 | 待提交 | 第 332 批 |
| 2026-12-09 | 大量怪物、浮字和受擊火花使用 GPU 批次，降低雷暴術時的繪製提交。 | 怪物與 WebGL 浮字按原透明順序合併。怪物保留地形深度測試、影子及光暈；浮字沿用圖集與精靈池。受擊火花沿用既有粒子批次。 | 待提交 | 第 336 批 |
| 2026-12-09 | 同位置的玩家受傷與一般傷害浮字需要錯開。 | 提高相交的玩家受傷浮字。保留其他浮字的錨點及玩家受傷的色票、字級與淡出時間。 | 待提交 | 第 343 批 |
| 2026-12-09 | 多段傷害累計時，在頭頂同一位置依序淡出舊值和淡入新值。累計完成後才讓總和沿拋物線跳出。 | 以同一張浮字貼圖依序交換數字。每階段淡化 32 毫秒。亮黃總和完全顯示後停留 80 毫秒再起飛。減少動態效果時直接換字。 | 415bf217 | 第 366 批取代一般模式的動畫與色票 |
| 2026-12-10 | 採用第 354 批建議 1 與 3，減少大量怪物時的呈現負擔。 | 批次重用怪物變換及實例緩衝區，只提交有變動的區段。畫面插值重用索引及雙緩衝區，只覆寫位置、頭目高度及動畫年齡。 | 待提交 | 第 359 批 |
| 2026-12-10 | 傷害浮字的拋物線、直線模式及多段累計沿用原作。 | 依原作相機換算。拋物線不設下限。直線先上升，再於最後四成淡出。累計立即換字並彈大，沿用原作屬性與暴擊色票、圖集描邊及星爆。減少動態效果時保留固定位置與淡出。 | 待提交 | 第 366 批 |
| 2026-12-10 | 試用累計命中音調上揚、暴擊畫面震動及手機暴擊震動。 | 三項為新版呈現。累計命中首段維持原音，後續每段提高 3%，最高 1.45。暴擊的相機脈衝衰減約 100 毫秒，與首領事件共用幅度上限。手機短震 18 毫秒，起震間隔至少 150 毫秒。三個開關預設開啟。系統減少動態效果時關閉兩種震動。戰鬥及重播使用同一呈現層。 | 待提交 | 第 373 批 |
