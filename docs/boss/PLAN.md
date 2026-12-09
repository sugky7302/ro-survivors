# Boss（`boss`）

## 1. 目標

管理 MVP 限時登場、Boss 血條與狂暴機制。

## 2. 範圍

- **包含**：MVP 登場通告、限時擊敗倒數、Boss 血條、狂暴（enrage）狀態、MVP 擊敗統計。
- **不包含**：故事 Boss 的劇情流程（`story`）、怪物資料（`monsters`）、掉落（`loot`）。

## 3. 原作行為

| 行為 | 證據 |
|---|---|
| MVP 限時登場通告 | `build/soul_linker-JI7_ZzFw.js`：`"¡MVP {name} ha aparecido!":"MVP {name} has appeared!"`、`"Tiempo para vencer al MVP":"Time left to defeat the MVP"` |
| Boss 血條多段（boss-bar、boss-segs） | `index.html` / CSS：`#boss-bar`、`boss-more`、`boss-name`、`boss-row`、`boss-segs`（`t28` #11） |
| 狂暴機制 | `build/soul_linker-JI7_ZzFw.js`：`"¡{name} se enfurece!":"{name} is enraged!"`、`"¡Los jefes se han enfurecido!":"The bosses are enraged!"`、`"{s} s to kill the bosses before they enrage!"` |
| 狂暴前限時擊殺（難度詛咒可提前狂暴） | `build/soul_linker-JI7_ZzFw.js`：`"Los jefes se enfurecen {v} antes":"Bosses enrage {v} earlier"` |
| Boss 專屬 BGM | `assets/bgm/boss.mp3` |
| Boss 名單 | `build/soul_linker-JI7_ZzFw.js`：`Drake`、`Ghostring`、`Baphomet`、`Eddga`、`Moonlight Flower`、`White Lady`、`Evil Snake Lord`、`Goblin King`、`King Dramoh`、`Golden Thief Bug`、`Kraken`、`Orc Hero`、`Osiris` |
| MVP 擊敗統計 | `build/soul_linker-JI7_ZzFw.js`：`"MVPs vencidos":"MVPs defeated"`、`ro-survivors.run.v1.<charId>.mvpsKilled` |
| Boss 掉落／卡片 | `build/soul_linker-JI7_ZzFw.js`：`"Cartas de MVP"`、`"Boss loot"` |

## 4. FSD 結構

沿用 `my-ro-survivors` 慣例：Boss 生成與狂暴在 `pages/expedition/model`，血條在 `pages/expedition/ui`。

src/pages/expedition/model/
├── battle-engine.ts           # spawnedBosses、defeatedBosses、groupEnragePaid、mvpUntil
├── battle-catalog.data.ts     # 頭目目錄
└── battle-world.ts            # stage.bosses、bossHp

src/pages/expedition/ui/
└── game.component.ts          # Boss 血條與登場通告

- **公開 API**：`spawnMonster(run, ..., {boss:true})`、`battleStage(run).bosses`（經 `pages/expedition`）。

## 5. 資料模型

```ts
interface BossDef {
  id: string;
  tier: 'mvp' | 'mini';
  hpSegments: number;
  enrageAfterSec: number;
  cardId?: string;
  music: 'boss';
}

interface BossState {
  bossId: string;
  visible: boolean;
  hpRemaining: number;
  enraged: boolean;
  timeLeftSec: number;
  defeated: boolean;
}
```

對應 localStorage：`ro-survivors.run.v1.<charId>.bosses`、`mvpsKilled`、`bossKills`。

## 5.1 與 my-ro-survivors 對照

| 項目 | 內容 |
|---|---|
| 現有位置 | `src/pages/expedition/model/battle-engine.ts`（`spawnedBosses`、`defeatedBosses`、`groupEnragePaid`、`mvpUntil`、頭目生命覆寫）、`battle-catalog.data.ts`、`battle-world.ts`（`stage.bosses`、`bossHp`） |
| 已完成 | 192 個排程頭目模擬、頭目生命覆寫、同組雙王最後死亡者擲掉落、頭目掉落曲線（最高 12.5 倍）與卡片（0.1% 基礎） |
| 與原作的差異 | 原作有獨立多段血條 DOM（boss-segs）與狂暴倒數；my-ro-survivors 的狂暴倒數需確認是否已呈現於 HUD |
| 後端依賴 | `server/characters`（多人頭目共享與結算）——單機版只用本機 |
| 可參考的部分 | 可移植 `battle-engine.ts` 的頭目生成／擊敗統計（`spawnedBosses`、`defeatedBosses`、`groupEnragePaid`、`mvpUntil`、頭目生命覆寫）與 `battle-catalog.data.ts`；移植時補 Boss 多段血條與狂暴通告的 HUD 呈現 |

## 6. 相依

- **依賴**：`monsters`、`engine`、`audio`（boss.mp3）、`waves`（登場時機）。
- **被依賴**：`battle`、`story`（故事 Boss）、`loot`（Boss 掉落）、`battle-hud`（血條顯示）、`difficulty`（狂暴提前）。

## 7. 遷移步驟

1. 以 Angular CLI 建立新專案。
2. 建立 `src/pages/expedition/model/` 目錄。
3. 參考 `my-ro-survivors` 的 `battle-engine.ts`，移植 Boss 生成與擊敗統計。
4. 補 Boss 多段血條與登場／狂暴通告 HUD。
5. 接 `audio` 切換 boss.mp3。
6. 接 `loot` 與 `cards` 的 Boss 掉落。

## 8. 驗收條件

- [ ] MVP 登場顯示通告與限時倒數。
- [ ] Boss 血條依段顯示，受擊正確扣減。
- [ ] 時間到未擊敗則狂暴。
- [ ] 擊敗後寫入 MVP 統計並掉落專屬卡片。

## 9. 未解問題

- 狂暴的具體數值加成（傷害、速度）未還原。
- Boss 血條段數與各 Boss 血量未確認。

## 10. 使用者決定與偏離原作

| 日期 | 需求 | 和原作差異 | 實作 commit | 狀態 |
| --- | --- | --- | --- | --- |
| 2026-12-08 | 同步金字塔強化頭目招式、跆拳踢技與二轉傷害平衡。 | 依原作 1.2.0 的招式與數值。 | [eedc43b](https://github.com/sugky7302/ro-survivors/commit/eedc43b3afa3e35401147bff80c3076622c524d9) | 已完成（U4、U5） |
| 2026-12-08 | 頭目預警圓、扇形、線形和環形在斜坡與高地上仍要清楚。 | 沿用原作提示形狀。新版修正地形遮擋的繪製順序。 | [725c79d](https://github.com/sugky7302/ro-survivors/commit/725c79d6046ae32e35fb6e37c28ab2644193d7ad) | 已完成 |
| 2026-12-08 | 一般怪物和頭目死亡時原地漸亮化光，接著淡出。 | 新版取代死亡飛行與碎片。一般 620 毫秒、頭目 760 毫秒。 | [30eeeae](https://github.com/sugky7302/ro-survivors/commit/30eeeaeaefcbdd1aaf8f146b3be8bc7b41c01b8e) | 已完成 |
| 2026-12-09 | 補上冰暴騎士暴風雪的完整範圍預警。 | 玩具工廠擴充招式在第一波漩渦傷害前顯示 1 秒預警，並在第一波傷害開始時顯示爆發。 | 待提交 | 已交件（第 263 批） |
| 2026-12-09 | 讓頭目的地面爆發、持續區與軌跡跨越隆起地形。 | 沿用頭目預警的地面深度與繪製順序。 | 待提交 | 已交件（第 270 批） |
| 2026-12-09 | 新增深潮裂口的菁英與頭目招式。 | 增加槍線、扇斬、潮波、環形預警缺口與可擊破的潮柱。出招與命中沿用現有特效及音效。 | 待提交 | 已交件（第 278 批） |
