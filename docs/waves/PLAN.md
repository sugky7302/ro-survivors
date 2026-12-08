# 波次（`waves`）

## 1. 目標

管理 1 分鐘波次、無盡波次與自由模式的生成排程與計時。

## 2. 範圍

- **包含**：波次計時、怪物生成排程、波次結束（撿寶／MVP 登場）、時間到流星雨、起始波次與最佳波次記錄。
- **不包含**：難度滑桿（`difficulty`）、怪物資料（`monsters`）、Boss 登場（`boss`）。

## 3. 原作行為

| 行為 | 證據 |
|---|---|
| 標準模式為 1 分鐘一波 | `build/soul_linker-JI7_ZzFw.js`：`"Oleadas de 1 minuto":"1-minute waves"` |
| 無盡波次模式 | `build/soul_linker-JI7_ZzFw.js`：`"Oleadas sin fin":"Endless waves"` |
| 自由模式：無時間限制、無難度、可組隊 | `build/soul_linker-JI7_ZzFw.js`：`"Sin límite de tiempo, sin dificultad y a velocidad normal. Se puede jugar en grupo."` |
| 可從已達最高波次開始 | `build/soul_linker-JI7_ZzFw.js`：`"Empezar en la oleada":"Start at wave"`、`"Desde la oleada 1":"From wave 1"`、`"Mejor oleada":"Best wave"` |
| 波次結束勝利與限時撿寶 | `build/soul_linker-JI7_ZzFw.js`：`"Victoria! You have {n} s to pick up the loot"` |
| 時間到觸發流星雨 | `build/soul_linker-JI7_ZzFw.js`：`"¡Se acabó el tiempo! Lluvia de meteoritos":"Time's up! Meteor shower"` |
| MVP 限時登場 | `build/soul_linker-JI7_ZzFw.js`：`"¡MVP {name} ha aparecido!"`、`"Tiempo para vencer al MVP"` |

## 4. FSD 結構

沿用 `my-ro-survivors` 慣例：波次邏輯在 `pages/expedition/model/battle-engine.ts`（生成）與 `battle-world.ts`（關卡 waves 表）。

src/pages/expedition/model/
├── battle-engine.ts       # spawnMonster、波次時鐘、精英／horde 排程
├── battle-world.ts        # stage.waves（pool、from、to）
└── lap-rules.ts           # 一至六周生成曲線

- **公開 API**：`spawnMonster(...)`、`battleStage(run).runLength`、`expeditionLap(...)`。

## 5. 資料模型

```ts
type WaveMode = 'timed' | 'endless' | 'free';

interface WaveSpec {
  from: number;            // 秒
  to: number;              // 秒
  pool: string[];          // 怪物池
}

interface WaveConfig {
  mode: WaveMode;
  waveDurationSec: number;   // 60
  startWave: number;
  spawnCount: number;
}

interface WaveState {
  wave: number;
  remainingSec: number;
  spawned: number;
  killed: number;
  bestWave: number;
  meteorTimer: number;
  meteors: unknown[];
}
```

對應 localStorage：`ro-survivors.run.v1.<charId>`（`stage`、`time`、`bosses`）、`ro-survivors.difficulty.v1`（`count`、`events`）。

## 5.1 與 my-ro-survivors 對照

| 項目 | 內容 |
|---|---|
| 現有位置 | `src/pages/expedition/model/battle-engine.ts`（`spawnMonster`、`nextEliteAt=45/events`、`nextHordeAt=120/events`、`spawnAccumulator`）、`battle-world.ts`（`stage.waves`）、`lap-rules.ts` |
| 已完成 | 依 `stage.waves` 的 `from/to/pool` 排程生成、精英與 horde 排程、難度 `count/events` 影響生成、一至六周爬升 |
| 與原作的差異 | 原作另有「無盡波次」與「自由模式」兩種模式；my-ro-survivors 以關卡 waves 表 + 塔樓層模型為主，需確認自由模式是否已涵蓋 |
| 後端依賴 | 多人共同時鐘（20Hz）在 `server`——單機版只用本機推進 |
| 可參考的部分 | 可移植 `battle-engine.ts` 的生成排程（`spawnMonster`、`nextEliteAt`、`nextHordeAt`、`spawnAccumulator`）、`battle-world.ts` 的 `stage.waves` 與 `lap-rules.ts`；移植時補自由模式（無時間限制、無難度）與流星雨收尾 |

## 6. 相依

- **依賴**：`monsters`、`difficulty`、`maps`、`engine`。
- **被依賴**：`battle`、`boss`（MVP 登場）、`loot`（波次結束撿寶）、`battle-hud`。

## 7. 遷移步驟

1. 以 Angular CLI 建立新專案。
2. 建立 `src/pages/expedition/model/` 目錄。
3. 參考 `my-ro-survivors` 的 `battle-engine.ts` 與 `battle-world.ts`，移植生成排程與 `stage.waves`。
4. 移植精英／horde 排程。
5. 補自由模式與流星雨收尾。
6. 記錄最佳波次。

## 8. 驗收條件

- [ ] 1 分鐘波次模式每波計時正確。
- [ ] 時間到觸發流星雨並結束。
- [ ] 勝利後限時撿寶倒數正確。
- [ ] 可從已達最高波次開始，最佳波次被記錄。

## 9. 未解問題

- 各波次的怪物數量成長曲線未還原。
- 流星雨的傷害與範圍數值未確認。

## 10. 使用者決定與偏離原作

| 日期 | 需求 | 和原作差異 | 實作 commit | 狀態 |
| --- | --- | --- | --- | --- |
| 2026-12-08 | 怪物群生成成功後顯示公告並播放提示聲。公告放在計時器與角色之間。 | 沿用原作公告與 mc_loud。位置依新版 HUD 調整。 | [704bf38](https://github.com/sugky7302/ro-survivors/commit/704bf38487741fe5c1d974cdaee4120134018a27)、[c1e042f](https://github.com/sugky7302/ro-survivors/commit/c1e042f5f254ef514deb0e9f2902b894f2780a53) | 已完成 |
| 2026-12-09 | 將原生、擴充與特殊關卡的波次改存 JSON。 | 新版在建置時驗證時間區段、怪物池與出怪限制。 | 待提交 | 已交件（D5、第 255 批） |
