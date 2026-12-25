# 無盡之塔系統（`endless-tower`）

## 1. 目標

提供二轉角色專屬的終局挑戰模式「無盡之塔（Endless Tower）」。結合 1 分鐘樓層制與六主題動態地圖切換、神祇祝福技能（Deity）、樓層卡片構築、20 項塔內永久強化、多倍速切換與本機紀錄重播檢視器。

## 2. 範圍

- **包含**：
  - 進入資格檢查：僅限二轉職業，按順序擊敗 6 個主題關卡 MVP（普隆德拉、下水道、沉船、海洞、斐揚、斐揚洞穴，含替代 MVP 認定）每主題解鎖 10 層，正常上限 60 層（公式可推算至 100 層以上）。
  - 塔準備介面（`ManageTowerComponent`）：樓層選擇、初選技能配置（最多 5 格，檢查武器／盾牌限制）、20 項塔內永久強化購買與 500 卡普拉點數重置、以及「本機個人歷史最佳紀錄」（取代線上月度排行榜）。
  - 樓層戰鬥機制（`entities/tower` + `pages/expedition/model/tower-battle.ts`）：一般層 60 秒達標門檻與小首領、第 10 層 MVP 120 秒、過層回血 25% 與 5 秒休息、神祇選取與每跨 10 層升階、樓層卡片挑選（第 5/10 層後為史詩卡）。
  - 塔內專屬 HUD 與控制：配額進度條（`#endless-hud`）、3 秒連擊倍率條（`#endless-combo`，每 20 連擊 +0.1x 最高 3x）與 `1×` / `2×` / `4×` 倍速切換（`ro-survivors:tower-speed`）。
  - **本機紀錄重播檢視器**（`#demo-bar`，只播放本機紀錄，支援暫停、時間條、倍速與展開當時 Build）。原作網路暫存由伺服器保存七日。
- **不包含**：
  - 線上月度職業排行榜（`/api/tower/leaderboard`、伺服端驗分）與觀賞他人重播。
  - 伺服端防作弊錄影上傳與審查。

## 3. 原作行為

| 行為 | 證據 |
|---|---|
| 僅二轉職業可入塔；角色塔進度存於 `ro-survivors.characters.v1` 的 `endless` 欄位：`{ reached, best, earned, spent, ups, skills }`。 | `build/main-B5fPZH1M.js`：`Solo los personajes con 2nd job pueden entrar en la torre.`、`function Xn(a)`、`function qu(a,e)` |
| 最高解鎖樓層 `Wc(char)` 與連續擊敗主題 MVP 數 `fA(char)` 成正比（`fA(char) * 10`）；塔點獎勵 `mA(floor) = 1 + floor((f-1)/10) + (mod===5 ? 1 : mod===10 ? 3 : 0)`。 | `build/main-B5fPZH1M.js`：`function mA(a)`、`function fA(a)`、`function Wc(a)`、`function Lp(a){return a.earned-a.spent}` |
| 20 項塔內永久強化（對應 `assets/runitems/*.png` 圖示表 `h9`）：`damage`、`crit`、`critDmg`、`haste`、`area`、`hp`、`guard`、`speed`、`regen`、`proj`、`boss`、`dot`、`double`、`cast`、`reach`、`targets`、`pierce`、`flee`、`lifesteal`；下一階費用 `ceil(base * (rank+1) * 1.08^rank)`，重置消耗 500 卡普拉點數。 | `build/main-B5fPZH1M.js`：`h9={damage:"e_dmg",...,lifesteal:"b_lifesteal"}`、`tk-up-tiles`；`my-ro-survivors/docs/tower-rules.md` |
| 塔內使用多主題共享地圖 `assets/maps/endless/`，依樓層區塊動態切換 `cells_prontera/payon/payon_cave/byalan/sewer/sunken.bin` 與對應水面；每層開始前選神威或卡片，樓層模式提供 `tkp-scroll` 橫向選卡與 `#tk-floor-pick`/`#tk-floor-reset`。 | `assets/maps/endless/`；`build/main-B5fPZH1M.js`：`this.setTheme(this.wave.block,1.6)`、`towerDeitySkills()`、`tkp-scroll` |
| Build `7e733d390` 的塔詛咒只保留語系資料。塔內選項為神祇與卡片。擊殺後重填三秒連擊，樓層通關恢復 25% 最大 HP。 | `soul_linker-JI7_ZzFw.js @1123071–1124805`；`main-B5fPZH1M.js` 的 `tS=3 @409542`、`Xz @415149`、`offerCard @417960`、`onKill @422813` 與 `clearWave @423128` |
| 塔內提供 `1×`/`2×`/`4×` 三段倍速。 | `main-B5fPZH1M.js` 的 `Bm=[1,2,4]`、`_3="ro-survivors:tower-speed"` |
| 重播檢視器（`#demo-bar`）顯示紀錄標題、時間、分數、播放／暫停、進度條、倍速按鈕與可展開角色 Build（`demo-build`、`db-tal`）。 | `build/main-B5fPZH1M.js`：`id="demo-bar"`、`demo-build-btn`、`demo-build` |

## 4. FSD 結構

直接沿用 `my-ro-survivors/` 的三層分工：`entities/tower` 放純規則與本機重播模型，`features/manage-tower` 放塔準備與本機最佳紀錄介面，`pages/expedition` 放塔戰鬥控制、無盡 HUD 與本機重播列（角色實體不反向引用塔實體）。

```text
src/entities/tower/
├── model/
│   ├── types.ts                # TowerProgress, TowerFloorSpec, TowerRun, LocalTowerReplay
│   ├── tower-catalog.data.ts   # 6 主題、20 項升級、93 魔物數值
│   ├── floors.ts               # 樓層上限、怪物縮放、配額、點數與連擊公式
│   ├── progress.ts             # readTowerProgress / upgradeTower / resetTowerUpgrades / selectTowerSkills
│   ├── run.ts                  # startTowerRun / chooseTowerDeity / chooseTowerCard / suspend / resume
│   └── local-replay.store.ts   # 本機最佳重播紀錄儲存（取代 ranking.ts 線上月榜）
└── index.ts

src/features/manage-tower/
├── ui/
│   ├── manage-tower.component.ts    # 樓層、技能、20 強化與本機最佳紀錄分頁（移除線上 tower-api.ts）
│   ├── manage-tower.component.html
│   └── manage-tower.css
└── index.ts

src/pages/expedition/
├── model/
│   └── tower-battle.ts              # 塔戰鬥引擎接合、倍速與重播錄製／播放
└── ui/
    ├── endless-hud.component.ts     # 配額條、連擊條與 1x/2x/4x 倍速切換（頁面私有）
    ├── tower-floor-picker.component.ts # 神祇與樓層橫向選卡（頁面私有）
    └── replay-bar.component.ts      # #demo-bar 本機重播控制列與 Build 展開（頁面私有）
```

- **公開 API**：
  - `entities/tower`：`TOWER_BLOCKS`、`TOWER_UPGRADES`、`towerMaximumFloor`、`towerFloorSpec`、`towerPointReward`、`readTowerProgress`、`upgradeTower`、`resetTowerUpgrades`、`selectTowerSkills`、`startTowerRun`、`chooseTowerDeity`、`chooseTowerCard`、`suspendTowerRun`、`resumeTowerRun`、`LocalTowerReplayStore`。
  - `features/manage-tower`：`ManageTowerComponent`、`TowerAction`。

## 5. 資料模型

對應 `localStorage` key：
- `ro-survivors.characters.v1`（角色物件的 `endless` 欄位，納入 `ro-survivors-save` v1 存檔）。
- `ro-survivors:tower-speed`（`1 | 2 | 4`）。
- 單機版新增本機重播儲存（IndexedDB `ro-survivors-replays` 或 `localStorage` 上限控制），不寫入 `ro-survivors-save` v1 白名單。

```ts
export type TowerSpeed = 1 | 2 | 4;

export interface TowerProgress {
  reached: number;
  best: number;
  earned: number;
  spent: number;
  ups: Record<string, number>;
  skills: string[];
}

export interface LocalTowerReplay {
  id: string;
  charId: string;
  charName: string;
  job: string;
  startedAt: number;
  score: number;
  floorReached: number;
  seed: number;
  charSnapshot: unknown;
  inputs: unknown[];
}
```

## 5.1 與 my-ro-survivors 對照

| 項目 | 內容 |
|---|---|
| 現有位置 | `my-ro-survivors/src/entities/tower/`（`floors.ts`、`progress.ts`、`ranking.ts`、`run.ts`、`tower-catalog.data.ts`、`types.ts`）、`my-ro-survivors/src/features/manage-tower/`（`manage-tower.component.*`、`api/tower-api.ts`）、`my-ro-survivors/src/pages/expedition/model/tower-battle.ts`；規則與驗證見 `my-ro-survivors/docs/tower-rules.md` 與 `docs/六十層通關驗證.md` |
| 已完成 | 已完整實作 6 主題 60 層（含 100+ 層公式）、20 項永久強化與 500 卡普拉重置、5 格初選技能、神威升階、每層選卡與史詩卡、單次 7 日暫存恢復、第 50 層染料與第 55/60 層外觀解鎖，並通過 `tests/tower-domain.test.mjs` 與 1 至 60 層完整引擎通關驗證。 |
| 與原作的差異 | 舊版缺少 Build `7e733d390` 的塔倍速持久化（`ro-survivors:tower-speed`）和重播檢視器（`#demo-bar`）。舊版的排行榜串接線上 `/api/tower/leaderboard`，單機版改用本機最佳紀錄與重播。 |
| 後端依賴 | 原有 `features/manage-tower/api/tower-api.ts` 與 `server/characters/application/battle-service.mjs` 負責線上強化扣款、月榜查詢與驗分；單機版移除 `tower-api.ts` 與線上月榜，強化與結算直接寫入 `LocalCharacterRepository`，重播改存本機 `LocalTowerReplayStore`。 |
| 可參考的部分 | 可高度移植 `my-ro-survivors/src/entities/tower/`（`floors.ts`、`progress.ts`、`run.ts`、`tower-catalog.data.ts`、`types.ts`）、`tests/tower-domain.test.mjs` 與 `src/pages/expedition/model/tower-battle.ts` 已通過 60 層驗證的純規則與戰鬥接合；移植至新專案時，跳過 `tower-api.ts` 與線上月榜，將 `ManageTowerComponent` 排行榜分頁改為本機最佳紀錄，並新增 `1×`/`2×`/`4×` 倍速持久化與本機重播檢視器（`#demo-bar`）。 |

## 6. 相依

- **依賴**：`engine`、`assets`、`audio`、`ui-kit`、`i18n`、`storage`、`jobs`、`skills`、`maps`、`waves`、`boss`、`combo`、`level-up-picker`、`run-items`、`pause-summary`。
- **被依賴**：`plaza`、`battle`、`wiki`。

## 7. 遷移步驟

1. 在新專案建立 `src/entities/tower/`，參考並移植 `my-ro-survivors` 的 `types.ts`、`tower-catalog.data.ts`、`floors.ts`、`progress.ts` 與 `run.ts`（不移植線上月榜 `ranking.ts`），並引入對應領域測試驗證 60 層與 100+ 層規則。
2. 在 `entities/tower` 接上本機重播儲存。
3. 在新專案建立 `src/features/manage-tower/`，參考 `my-ro-survivors` 的準備與 20 項強化介面（不建立 `tower-api.ts`），所有升級、500 Kafra 重置與歷史最佳紀錄皆對接本機儲存。
4. 在新專案建立 `src/pages/expedition/model/tower-battle.ts` 與頁面私有元件 `endless-hud.component.ts`、`tower-floor-picker.component.ts`、`replay-bar.component.ts`，串接 6 主題地圖切換、`1×`/`2×`/`4×` 倍速（`ro-survivors:tower-speed`）與決定性本機重播錄製／回放。
5. 驗證從 `ManageTowerComponent` 購買強化、重置、入塔通關後，可在「本機紀錄」分頁重播該局並展開當時角色 Build。

## 8. 驗收條件

- [ ] 1280×800 桌面與 390×844 手機常駐顯示四個分頁，六區分別以 3×2 與 2×3 排列。以實際樓層規格顯示時限，並在畫面內保留挑戰操作與下一區解鎖條件。
- [ ] 技能頁區分可選、已選與固定來源。換頁、配技和購買強化後保留手選樓層。
- [ ] 20 項強化依效果分組，單次升級沿用既有價格。重置前先顯示返還塔點、500 卡普拉點數費用及扣後餘額。取消不扣款，確認後重新驗證並儲存。
- [ ] 紀錄頁分別顯示舊存檔的最佳樓層和本機可播放場次。重播以時間軸支援鍵盤定位，保留六種倍速、角色配置及返回廣場。
- [ ] 一轉角色無法進入無盡之塔；二轉角色依連續擊敗之主題 MVP 數解鎖最高樓層（每主題 10 層，最高 60 層）。
- [ ] 通關樓層正確頒發塔點數（第 5 層 +1、第 10 層 +3），20 項強化可購買並可消耗 500 卡普拉點數重置退點。
- [ ] 塔內依區塊自動切換 6 組主題地圖與水面，支援選擇神威與樓層卡片。
- [ ] 塔內倍速（`1×`/`2×`/`4×`）即時生效並記憶於 `ro-survivors:tower-speed`。
- [ ] 本機紀錄分頁零網路請求，可列出個人最佳紀錄並於 `#demo-bar` 重播與檢視當時 Build。

## 9. 未解問題

- 本機重播檔案若採 IndexedDB 儲存，建議每個職業最多保留前 3 筆最佳本機紀錄以避免佔用過多磁碟空間，保留上限策略待使用者確認。

## 10. 使用者決定與偏離原作

| 日期 | 需求 | 和原作差異 | 實作 commit | 狀態 |
| --- | --- | --- | --- | --- |
| 2026-12-06 | 保留無盡之塔的續玩與重播。重播只播放本機紀錄。 | 新版省略線上排行、他人重播與上傳。 | [2ee9fa0](https://github.com/sugky7302/ro-survivors/commit/2ee9fa01506b87b3af2c30f3ddc0e3744c3e91ce)、[f3952f5](https://github.com/sugky7302/ro-survivors/commit/f3952f583e82e039cd0bc8f0ab77c3f5f2ce0d17)、[b797c6b](https://github.com/sugky7302/ro-survivors/commit/b797c6bf5cbb941dd614691a92b2ab61b9d4a7ed) | 已完成 |
| 2026-12-08 | 升級卡第一行顯示本次增加量，第二行以灰字顯示「目前」。零值也顯示。新學技能省略目前值。 | 原作使用舊值到新值的箭頭。新版分兩行。 | [e95f739](https://github.com/sugky7302/ro-survivors/commit/e95f739ebd7a36a29e5e8eeba16ce51fb74cc918)、[9c526d3](https://github.com/sugky7302/ro-survivors/commit/9c526d3d7f74d5e50ae9632c687d4189bd1d0ede) | 已完成 |
| 2026-12-08 | 遷移選關、百科、成就、節慶與無盡之塔。 | 將相關介面文字移到領域檔，維持五語系顯示。 | 待提交 | 已交件（第 244 批） |
| 2026-12-09 | 將樓層主題、強化與可預選技能改存 JSON。 | 新版使用語言 key 負責顯示，並保留管理畫面與重播的既有用語及數值。 | 待提交 | 已交件（D5、第 255 批） |
| 2026-12-25 | 核准無盡之塔介面改版。四頁常駐，六區完整可見，強化分組，重置須確認，重播支援鍵盤定位。 | 原作「魔物終結塔」統一為「無盡之塔」，「排行榜」更名為「紀錄」。保留塔之守護者、既有資格條件、重播格式與塔點經濟。 | 此變更 | 已實作，待合併 |

## 11. agy 版樓層介面

桌面用三欄呈現六區。右欄顯示目前樓層、區域首領、已選技能與塔強化。手機用兩欄呈現六區，樓層控制在地圖上方，配置與規則在地圖下方。挑戰按鈕固定在頁尾。

各區首領與下一區的解鎖條件依遊戲設定顯示。失事輪的首領是海盜之王。開放下一區可採計魔鬼大烏賊、虎王或月夜貓。樓層欄位保留直接輸入。

保留「無盡之塔」「紀錄」、塔之守護者、500 卡普拉點數的重置確認與本機重播控制。配技與強化摘要讀取目前角色的塔進度，沿用既有存檔。

[桌面設計](https://www.figma.com/design/KMhqMFT1r2oZwuMitskTPZ?node-id=3-440) · [手機設計](https://www.figma.com/design/KMhqMFT1r2oZwuMitskTPZ?node-id=3-561)
