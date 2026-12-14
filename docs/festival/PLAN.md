# 洛陽燈籠節（`festival`）

## 目前規則（2026-12-14）

由遠征地圖進入洛陽。擊敗指定魔物後取得碎片，自選造型。區域成就另有兩件限定造型。轉蛋與獨立節慶 NPC 已移除。舊活動球可折抵同色碎片。詳細規則見 [M6 遠征特殊區域與洛陽造型](../battle-fsd-split/PLAN.md#遠征特殊區域與洛陽造型)。

以下各節保留原版設計與來源，供核對舊存檔及上游差異。現行驗收以 M6 為準。

## 1. 原版目標

保留「花燈節（Festival de los Faroles / Louyang）」完整單機活動體驗。讓玩家遊玩節慶關卡收集 3 色轉蛋球，在節慶視窗中抽獎取得外觀與節慶 Boss 卡片，將重複外觀轉換為碎片以合成香火（Incienso），並點燃香火提升關卡稀有掉落機率。

## 2. 範圍

- **包含**：
  - 節慶對話框（`#festival`）3 個分頁：轉蛋抽獎（`#fe-gacha`）、外觀收藏圖鑑（`#fe-col`）、碎片合成香火（`#fe-inc`）。
  - 頂部資產列（`#fe-bar`）：3 色轉蛋球持有數、3 色碎片持有數與香火持有數。
  - 3 色轉蛋球單抽／連抽（`×1`、`×N`）與拉霸捲軸揭曉動畫（`fe-reel`、`fe-strip`）、重複外觀破碎轉碎片動畫（`fe-break`/`fe-shard`）與音效（`gc_roulette`、`ef_coin`、`peco_egg_crash`、`ef_blessing`）。
  - 節慶專屬關卡（`louyang`／`assets/maps/festival/`）快速出發按鈕（`#festival-play`）與「點燃香火」（`#festival-inc`）開關。
  - 單機本地化實作：抽獎、碎片轉換與香火合成全部改由本機純規則執行並寫入 `ro-survivors.account.v1` 與 `ro-survivors.cosmetics.v1`。
- **不包含**：
  - 原作線上活動伺服端抽獎 API（`a.roll`、`a.info`、`a.craft`）與 `my-ro-survivors/server/festival` 後端 SQLite 錢包與 800 秒授點冷卻。
  - 線上營運期限鎖定（單機版永久開放體驗）。

## 3. 原作行為

| 行為 | 證據 |
|---|---|
| 節慶關卡為 `louyang`（`Festival de los Faroles`，Tier 2，推薦 Lv 26–30，`gsMin: 0`），地圖對應 `assets/maps/festival/`；戰鬥中取得的轉蛋球透過 `runBalls` 記錄於關卡快照並於結算發放。 | `build/main-B5fPZH1M.js`：`id:"louyang",name:"Festival de los Faroles"`、`festivalBallsFromSave(snapshot)`、`snapshot.runBalls` |
| 共有 3 種轉蛋球，對應物品 ID `Fc = [25761, 25764, 25759]`、碎片物品 ID `vi = [22682, 6481, 11723]`、香火物品 ID `ku = 7555`；每種球另有稀有機率抽出節慶 Boss 卡片池 `oR = [[4210, 4259, 4227, 4217], [4372], [4330]]`。 | `build/main-B5fPZH1M.js`：`Fc=[25761,25764,25759]`、`oR=[[4210,4259,4227,4217],[4372],[4330]]`、`vi=[22682,6481,11723]`、`ku=7555` |
| 每次轉蛋從該色轉蛋球對應的外觀池（`dx(ballIdx)`）抽取 1 件外觀或稀有機率獲得 Boss 卡片；若抽到已擁有的外觀，改為獲得該色碎片並於揭曉時播放破碎音效 `peco_egg_crash`。 | `build/main-B5fPZH1M.js`：`dx(a)`、`F.kind==="cosmetic"&&F.dup`、`peco_egg_crash`、`Un cosmético repetido da un fragmento de esa bola, que sirve para craftear incienso.` |
| 捲軸揭曉（`#fe-reveal`）使用 CSS 變數 `--reel` 與 `--glow` 驅動 `fe-strip` 捲動停格，並依減速曲線節奏觸發 `gc_roulette` 與 `ef_coin` 音效。 | `build/main-B5fPZH1M.js`：`fe-reelbox`、`fe-strip`、`gc_roulette`、`ef_coin` |
| 香火分頁（`#fe-inc`）消耗對應碎片合成香火並播放 `ef_blessing`；在出征前勾選 `#festival-inc`（或關卡卡片上的 `#trip-inc`）可消耗香火提升稀有節慶掉落機率。 | `build/main-B5fPZH1M.js`：`fe-inc`、`festival-inc`、`trip-inc`、`+{n} incienso`、`ef_blessing` |

## 4. FSD 結構

沿用 `my-ro-survivors/docs/architecture.md` 頁面優先慣例：節慶對話框只於主城開啟，留在 `src/pages/town/ui/`，不建立單頁專用 feature；抽獎與香火的跨處共用常數與純規則放於 `src/entities/expedition/model/festival.ts`（供主城、戰鬥結算與百科使用）。

```text
src/entities/expedition/
├── model/
│   └── festival.ts                    # 3 色球／碎片／香火常數、外觀池與 Boss 卡池、抽獎與合成純函式
└── index.ts

src/pages/town/ui/
├── festival-dialog.component.ts       # #festival 主視窗、捲軸揭曉、收藏圖鑑與香火合成（頁面私有）
├── festival-dialog.component.html
└── festival-dialog.css
```

- **公開 API**：由 `src/entities/expedition/index.ts` 匯出 `FESTIVAL_ITEM_IDS`、`FestivalBallIndex`、`GachaDrawItem`、`rollFestivalBall`、`craftFestivalIncense`；`FestivalDialogComponent` 為 `pages/town` 頁面內部元件。

## 5. 資料模型

對應 `localStorage` key：`ro-survivors.account.v1`（`materials` 存放轉蛋球、碎片與香火計數、`cards` 存放抽得 Boss 卡）、`ro-survivors.cosmetics.v1`（`owned` 新增抽得外觀）與 `ro-survivors.run.v1.<charId>`（`runBalls`）。

```ts
export type FestivalBallIndex = 0 | 1 | 2;

export const FESTIVAL_ITEM_IDS = {
  balls: [25761, 25764, 25759] as const,
  fragments: [22682, 6481, 11723] as const,
  incense: 7555,
  bossCardPools: [
    [4210, 4259, 4227, 4217],
    [4372],
    [4330],
  ] as const,
};

export interface GachaDrawItem {
  kind: 'cosmetic' | 'card';
  itemId: number;
  ballIndex: FestivalBallIndex;
  duplicate: boolean;
  fragmentGranted?: number;
}
```

## 5.1 與 my-ro-survivors 對照

| 項目 | 內容 |
|---|---|
| 現有位置 | 前端在 `my-ro-survivors/src/pages/town/ui/festival-dialog.component.ts`、`festival-dialog.component.html`、`festival-dialog.css`、`src/pages/town/api/festival-api.ts`；後端在 `my-ro-survivors/server/festival/`；對照文件在 `my-ro-survivors/docs/festival-reference.md` |
| 已完成 | 已實作主城節慶對話框架構、聖誕節與元宵節雙活動點數抽獎（2 點一抽、最多 5 抽、96% 綁定裝備 / 4% 卡片）、冪等交易與 HTTP 測試（`tests/festival-service.test.mjs`）。 |
| 與原作的差異 | 機制完全不同：`my-ro-survivors` 對標的是另一版原站的「活動點數抽 T3–T8 綁定裝備＋卡片（聖誕／元宵）」；本次目標 Build `7e733d390` 為「花燈節 3 色轉蛋球（`25761`/`25764`/`25759`）拉霸抽外觀＋Boss 卡、重複外觀轉 3 色碎片、碎片合成香火（`7555`）點燃增幅掉落」。 |
| 後端依賴 | `my-ro-survivors` 依賴 `server/festival` 的 `festival_wallets`／`festival_awards`／`festival_draws` SQLite 資料表與 `festival-api.ts`；單機版移除 `festival-api.ts` 與後端表，直接於 `entities/expedition/model/festival.ts` 運算並寫回本機 `ro-survivors.account.v1` 與 `ro-survivors.cosmetics.v1`。 |
| 可參考的部分 | 可參考 `my-ro-survivors/src/pages/town/ui/festival-dialog.*` 的主城頁面優先放置位置與彈窗外殼樣式，以及 `docs/festival-reference.md` 的單元測試策略；移植至新專案時，不移植 `festival-api.ts` 與點數抽裝備機制，改依 Build `7e733d390` 從零實作 3 色轉蛋球／拉霸捲軸／外觀收藏／香火合成純規則與對話框。 |

## 6. 相依

- **依賴**：`assets`、`audio`、`ui-kit`、`i18n`、`storage`、`inventory`、`cards`、`cosmetics`、`stage-select`。
- **被依賴**：`plaza`、`battle`、`loot`、`wiki`。

## 7. 遷移步驟

1. 在新專案建立 `src/entities/expedition/model/festival.ts`，從 `build/soul_linker-JI7_ZzFw.js` 抽離 3 色轉蛋球外觀池（`_a` 含 `ball` 屬性）、Boss 卡池（`oR`）與碎片／香火物品 ID。
2. 實作純函式 `rollFestivalBall(ballIndex, count, ownedCosmetics, rng?)` 與 `craftFestivalIncense(ballIndex, count, materials)`，撰寫單元測試覆蓋重複外觀轉碎片與庫存扣減。
3. 在新專案建立 `src/pages/town/ui/festival-dialog.*`（參考 `my-ro-survivors` 的主城彈窗外殼，不建立 `festival-api.ts`），實作 3 分頁、拉霸捲軸停格動畫（`--reel`）、重複碎裂與音效。
4. 在新專案的 `TownComponent` 串接花燈節 NPC 與 `#festival-play` 出發 `louyang` 關卡，驗證點燃香火於關卡啟動時扣減香火並套用稀有掉落加權。

## 8. 驗收條件

- [ ] 單機離線模式下可開啟節慶對話框並操作轉蛋、收藏與香火 3 個分頁，無任何後端 API 呼叫。
- [ ] 消耗對應轉蛋球單抽或連抽時，捲軸正確停於目標獎項並播放 `gc_roulette`／`ef_coin`。
- [ ] 抽中未擁有外觀立即寫入 `ro-survivors.cosmetics.v1.owned`；重複外觀轉為該色碎片並播放 `peco_egg_crash`。
- [ ] 碎片足夠時可合成香火並即時更新 `account.v1.materials[7555]`。
- [ ] 勾選點燃香火並出發花燈節關卡時正確消耗香火並生效。

## 9. 未解問題

- 原作單抽抽出節慶 Boss 卡片的精確機率、以及「幾片碎片合成 1 個香火」與連抽倍數 `em`，須由 `main-B5fPZH1M.js` 剩餘片段或使用者拍板單機數值。
- 使用者是否要完全改採 Build `7e733d390` 的 3 色球＋外觀＋香火機制，或同時保留 `my-ro-survivors` 的聖誕節關卡與點數抽獎，待使用者確認。

## 10. 使用者決定與偏離原作

| 日期 | 需求 | 和原作差異 | 實作 commit | 狀態 |
| --- | --- | --- | --- | --- |
| 2026-12-06 | 單機仍保留節慶、轉蛋、收藏、碎片兌換和活動紀錄。 | 新版在本機保存節慶進度與活動紀錄。 | [367ebb4](https://github.com/sugky7302/ro-survivors/commit/367ebb4cc5f76f1f8330f04b5b784caee7654cf1) | 已完成 |
| 2026-12-08 | 補齊單機關卡與元宵節獎勵，依進度解鎖，沿用原作存檔鍵。 | 依原作 1.2.0 補齊缺少的掉落、活動獎勵和解鎖條件。 | [aaae1c9](https://github.com/sugky7302/ro-survivors/commit/aaae1c94829f9b39c8315dfdc22b78fabff37303) | 已完成（U12） |
| 2026-12-08 | 遷移選關、百科、成就、節慶與無盡之塔。 | 將相關介面文字移到領域檔，維持五語系顯示。 | 待提交 | 已交件（第 244 批） |
| 2026-12-10 | 燈籠節建議角色等級 40，出發需裝備分數 500。 | 等級僅供提示。點香及續玩沿用原規則。 | 待提交 | 已實作 |
| 2026-12-10 | 從南門出發打燈籠節，結算及存檔離開後回南門。 | 沿用同一燈籠節窗口、香火庫存及出發驗證。續玩快照保留回程據點。 | 待提交 | 第 404 批 |
