# 音效與 BGM（`audio`）

## 1. 目標

管理 BGM、音效與環境音的載入、播放、音量與背景靜音。

## 2. 範圍

- **包含**：BGM、音效、環境音、五組音量、整體靜音、失焦靜音、WebAudio 解鎖。
- **不包含**：語音（無證據）、聊天提示音（`plaza-chat` 單機移除）。

## 3. 原作行為

| 行為 | 證據 |
|---|---|
| 五組音量 + 靜音 + 失焦靜音 | `build/soul_linker-JI7_ZzFw.js`：`{master:1,music:1,sfx:1,ambient:1,ui:1,muted:!1,muteHidden:!0,...}`、`"Volumen general"`、`"Silenciar todo"`、`"Silenciar en segundo plano"` |
| 失焦時依 `muteHidden` 自動靜音 | `build/soul_linker-JI7_ZzFw.js`：`(document.hidden||!document.hasFocus())&&sa.muteHidden`、`applyVolumes()` |
| 13 首 BGM 依地圖／情境切換 | `assets/bgm/`：`title`、`prontera`、`field`、`boss`、`byalan`、`endless`、`geffen`、`glast`、`louyang`、`payon`、`payon_cave`、`sewer`、`sunken` |
| 366 個音效（怪物 attack/damage/die/move、技能、UI） | `assets/sounds/*.wav`：`poring_move.wav`、`ac_concentration.wav`、`attack_dagger.wav`、`arrowstorm.wav` 等 |
| WebAudio 使用（AudioContext、GainNode） | `build/soul_linker-JI7_ZzFw.js`：`new AudioContext({sampleRate:mD,...})`、`ctx.createGain()`、`unlock()` |
| BGM 以 `<audio>` 播放並支援切換 | `build/soul_linker-JI7_ZzFw.js`：`bgmEl`、`this.bgmEl.play().catch(()=>{})`、`bgmEl.pause()` |

## 4. FSD 結構

沿用 `my-ro-survivors` 的 `shared/lib/game-audio`。

src/shared/lib/game-audio/
├── game-audio.ts            # 單例、延遲建立、音效佇列與上限
├── browser-audio.ts         # AudioContext／Gain 接線
├── audio-assets.data.ts     # 11 首音樂、301 個技能／角色音效表
├── map-ambient-audio.ts     # 48 個地圖 WAV、423 個環境音源
├── map-ambient-assets.data.ts
├── settings.ts              # 音樂／音效／靜音／特效品質
└── index.ts

- **公開 API**：`sharedGameAudio()`、`playBgm`、`playSfx`、`setAudioSettings`。

## 5. 資料模型

```ts
type AudioGroup = 'master' | 'music' | 'sfx' | 'ambient' | 'ui';

interface AudioConfig {
  master: number; music: number; sfx: number; ambient: number; ui: number;
  muted: boolean;
  muteHidden: boolean;
}

type BgmId = 'title' | 'prontera' | 'field' | 'boss' | 'byalan' | 'endless'
  | 'geffen' | 'glast' | 'louyang' | 'payon' | 'payon_cave' | 'sewer' | 'sunken';
```

對應 localStorage：`ro-survivors:settings`（`master`、`music`、`sfx`、`ambient`、`ui`、`muted`、`muteHidden`）。

## 5.1 與 my-ro-survivors 對照

| 項目 | 內容 |
|---|---|
| 現有位置 | `src/shared/lib/game-audio/`（game-audio、browser-audio、settings、audio-assets.data、map-ambient-audio、map-ambient-assets.data） |
| 已完成 | 延遲單例與 App 統一銷毀、手勢解鎖、單一循環 BGM 播放器、音效同類間隔／數量上限、背景暫停、48 種技能 49 筆施放音、環境音二維距離平方衰減與相機投影左右聲道 |
| 與原作的差異 | my-ro-survivors 為 11 首音樂 + 301 音效 + 48 地圖 WAV + 423 環境音源；原作 13 首 BGM + 366 音效。數量不同，需以原作 `assets/` 為準補齊 |
| 後端依賴 | 無 |
| 可參考的部分 | 可移植 `game-audio.ts` 單例生命週期、音效佇列與上限、環境音距離衰減與相機投影左右聲道；移植時以原作 `assets/bgm`（13 首）與 `assets/sounds`（366 個）校正音檔表 |

## 6. 相依

- **依賴**：`storage`（設定讀寫）。
- **被依賴**：`engine`（解鎖時機）、`battle`、`boss`、`maps`、`settings`、`title-screen`。

## 7. 遷移步驟

1. 以 Angular CLI 建立新專案。
2. 建立 `src/shared/lib/game-audio/` 目錄與 `index.ts`。
3. 參考 `my-ro-survivors/src/shared/lib/game-audio/`，移植單例生命週期、BGM 循環播放、音效佇列與環境音。
4. 以原作 `assets/bgm`／`assets/sounds` 校正音檔表，補回差異曲目與音效。
5. 接 `ro-survivors:settings` 的五組音量與失焦靜音。

## 8. 驗收條件

- [ ] 進入戰鬥播放對應地圖 BGM，Boss 登場切換 `boss.mp3`。
- [ ] 五組音量獨立調整，靜音與失焦靜音即時生效。
- [ ] 分頁切到背景時 BGM 靜音，回前景恢復。
- [ ] 音效不因未互動而被瀏覽器阻擋。

## 9. 未解問題

- `ambient` 與 `ui` 的具體音檔對應未逐一確認。
- BGM loop 是否無縫（fade）未從 bundle 還原。

## 10. 使用者決定與偏離原作

| 日期 | 需求 | 和原作差異 | 實作 commit | 狀態 |
| --- | --- | --- | --- | --- |
| 2026-12-08 | 玩家受傷時顯示變形與閃光，並播放清楚的受傷聲。 | 新增紙娃娃短暫縮身與傾斜及受傷音效。只作用於畫面與聲音。 | [3c7680f](https://github.com/sugky7302/ro-survivors/commit/3c7680f3aced6f2509c89b5cfca65a97520ae12a) | 已完成 |
| 2026-12-08 | 加強命中回饋。加入爆擊停頓、視覺退位、屬性火花、爆擊數字與重擊音。 | 新增只影響呈現的打擊效果。減少動態效果時縮減動畫。 | [b7c9d37](https://github.com/sugky7302/ro-survivors/commit/b7c9d371a820f6e13006abcb61d69abc90b2a42f) | 已完成 |
| 2026-12-08 | 手杖普攻改用原作的藍白光球，命中時發出音效。 | 先採原作光球和 ef_firehit。命中聲後續依第 216 批改為 ef_hit2。 | [8907dd2](https://github.com/sugky7302/ro-survivors/commit/8907dd28770100b987e81fed36b6c87767a305c7)、[30c10c6](https://github.com/sugky7302/ro-survivors/commit/30c10c6a4c44e35c490148f31ea4e139cddf00d2) | 已完成 |
| 2026-12-08 | 升級卡點選或用數字鍵選取時播放統一的 UI 點擊聲。 | 新增選卡時的短促 tick。 | [e95f739](https://github.com/sugky7302/ro-survivors/commit/e95f739ebd7a36a29e5e8eeba16ce51fb74cc918)、[893e07e](https://github.com/sugky7302/ro-survivors/commit/893e07ee66d3ed5f1a3ec594e6656f54fd3246e9) | 已完成 |
| 2026-12-08 | 按鈕、頁籤、開關和卡片使用登入畫面的同一聲 tick。 | 沿用原作合成音，套用到共用互動元件。戰鬥技能列和觸控操作區保持靜音。 | [3015a6d](https://github.com/sugky7302/ro-survivors/commit/3015a6d8a2fb98e144efd778324a718dac16d8d0)、[893e07e](https://github.com/sugky7302/ro-survivors/commit/893e07ee66d3ed5f1a3ec594e6656f54fd3246e9) | 已完成 |
| 2026-12-08 | 補上聖靈召喚及同類投射物的命中特效和命中聲。 | 依原作補上命中分支。 | [725c79d](https://github.com/sugky7302/ro-survivors/commit/725c79d6046ae32e35fb6e37c28ab2644193d7ad) | 已完成 |
| 2026-12-08 | 補上開始詠唱音效，保留技能的專屬出手聲。 | 沿用原作 ef_beginspell 與專屬音效。 | [a993b23](https://github.com/sugky7302/ro-survivors/commit/a993b23f97a762dbc92b3a862b110cb0385201d8) | 已完成 |
| 2026-12-08 | 拾取經驗結晶時播放清脆的入袋聲。限制密集拾取的播放量。 | 原作預設拾取沒有音效。新版新增 ef_coin2。 | [a993b23](https://github.com/sugky7302/ro-survivors/commit/a993b23f97a762dbc92b3a862b110cb0385201d8) | 已完成 |
| 2026-12-08 | 補上火狩環繞火球、灼燒命中特效及音效。 | 依原作用 fx_sight 火球與灼燒素材。 | [e5d4626](https://github.com/sugky7302/ro-survivors/commit/e5d46267d98679500e7459fdd354e6eff443d9f9) | 已完成 |
| 2026-12-08 | 修正冰箭術出手與落地命中音效。 | 依原作改用冰箭素材及 hit_fist3／hit_fist4，在落地時播放命中音。 | [e5d4626](https://github.com/sugky7302/ro-survivors/commit/e5d46267d98679500e7459fdd354e6eff443d9f9) | 已完成 |
| 2026-12-08 | 讓冰箭術每發固定使用 ef_icearrow1。 | 原作在 1～3 之間變化。此固定規則隨後撤回。 | [570ebd4](https://github.com/sugky7302/ro-survivors/commit/570ebd4a7eb05716e9227bd4be0928f887767908)、[82fc2b6](https://github.com/sugky7302/ro-survivors/commit/82fc2b6673c121801001f3b96b088b4c5ee288f6) | 已被 82fc2b6 取代 |
| 2026-12-08 | 冰箭術恢復原作變體，並把出手與命中聲調大。 | 新版依施放與發射順序輪替，不消耗戰鬥亂數。出手 0.6、命中 0.5。 | [82fc2b6](https://github.com/sugky7302/ro-survivors/commit/82fc2b6673c121801001f3b96b088b4c5ee288f6) | 已完成 |
| 2026-12-08 | 提高雷暴術落雷音量。每道雷即使命中多個目標也只播放一次。 | 落雷增益由 0.30 提高到 0.55。出手聲上限沿用原作。 | [570ebd4](https://github.com/sugky7302/ro-survivors/commit/570ebd4a7eb05716e9227bd4be0928f887767908)、[30c10c6](https://github.com/sugky7302/ro-survivors/commit/30c10c6a4c44e35c490148f31ea4e139cddf00d2) | 已完成 |
| 2026-12-08 | 手杖（`atk_rod`）的命中聲不要和火箭術共用 `ef_firehit`，會蓋過火箭術 | 原作手杖命中也用 `ef_firehit`；新版改用較輕、無火系尾音的 `ef_hit2`（與鈍器、拳套同一組撞擊聲，明顯不同於火箭的音效） | [30c10c6](https://github.com/sugky7302/ro-survivors/commit/30c10c6a4c44e35c490148f31ea4e139cddf00d2) | 已完成 |
| 2026-12-08 | 所有技能的出手聲與命中聲都要加大，不只火箭術 | 原作技能音量偏小、各素材響度差異大。新版統一基準：技能出手 0.6、技能命中 0.5、普攻命中 0.3，再依素材 RMS（dBFS）只補不減地正規化（最多 +9 dB，結果夾在 1 以下） | [30c10c6](https://github.com/sugky7302/ro-survivors/commit/30c10c6a4c44e35c490148f31ea4e139cddf00d2) | 已完成 |
| 2026-12-08 | 普攻命中要維持比技能小，讓技能聽得出來 | 原作普攻與技能命中多為同級音量；新版普攻固定 0.3，技能命中至少 0.5 | [30c10c6](https://github.com/sugky7302/ro-survivors/commit/30c10c6a4c44e35c490148f31ea4e139cddf00d2) | 已完成 |
| 2026-12-08 | 技能先播放出手動畫與音效。投射物抵達或落點成立後，再播放命中特效和音效。 | 火箭術、冰箭術、雷擊術在 450 ms 後結算，聖靈召喚為 250 ms，隕石術首波為 300 ms。雷暴術與即發範圍技能的首波使用下一次排程更新。新版將雷擊聲移到出手。狂擊維持立即扣血，命中回饋延後 100 ms。 | [f0427f9](https://github.com/sugky7302/ro-survivors/commit/f0427f93bb7bf8d7e71c9eaa9e1f2894ce530581) | 已完成 |
| 2026-12-08 | 雷擊術先顯示雷雲，第一道落雷觸地才播放命中特效與命中聲並扣血。 | 原作在 450 ms 同時啟動雷擊 STR 和命中回饋。新版於出手播放雷擊 STR，從第 26 格開始並保留 450 ms 落地。雷暴術首波對齊第 12 格，聖靈召喚已在抵達後命中。 | [f8b0cf8](https://github.com/sugky7302/ro-survivors/commit/f8b0cf8642a070d8b76235e4f5f9eca3f69c7198) | 已完成 |
| 2026-12-08 | 冰箭術命中保留拳擊聲，另加清楚的冰聲。同一步只加一次冰聲。 | 原作只有 hit_fist3／hit_fist4。新版疊加 ef_frostdiver2，增益為 0.30。 | [f8b0cf8](https://github.com/sugky7302/ro-survivors/commit/f8b0cf8642a070d8b76235e4f5f9eca3f69c7198) | 已完成 |
| 2026-12-08 | 補齊海葵等遠程怪物的攻擊音效。 | 海葵在提示開始時播放 `hydra_attack.wav`，音量 0.3，同時最多三個聲部。預載可用音檔。三份擴充音檔未隨素材提供。 | [725b604](https://github.com/sugky7302/ro-survivors/commit/725b60488d8c0eb75bd218c9c018c3cf6243ae87) | 已完成 |

- 音量規則實作在 `pages/battle/model/battle-skill-audio.ts`（`skillCastVolume()`／`skillHitVolume()`／
  `BASIC_HIT_VOLUME`），RMS 由 `ffmpeg volumedetect` 對 `assets/sounds/*.wav` 量測後寫成表。
- 怪物、介面、拾取音效不受影響（`emitRangedSound` 等怪物音效維持原音量）。
| 2026-12-09 | 普攻與技能暴擊播放原作撞擊聲。 | 沿用 ef_hit2、ef_hit4 與原作音量 0.5。兩個變體共用三個聲部，實際起音至少間隔 50 ms。 | 待提交 | 已實作（第 248 批） |
| 2026-12-09 | 依原作對照技能出手、落點及命中音效。 | 補上箭雨及金錢之雨的每波音效、毒藥瓶及手推車攻擊的落地聲，以及金錢攻擊與聖擊的打擊聲。保留既有音量正規化。 | 待提交 | 已實作（第 262 批） |
| 2026-12-09 | 自爆時播放海洋球與墨蛇的專用音效。 | 依原作使用 water_spray 與 ef_poisonattack，增益 0.45，每種最多三個聲部。兩種缺音弓箭手沒有替代音效。 | 待提交 | 已交件（第 270 批） |
| 2026-12-09 | 讓技能出手聲、落點聲及特效各自對應到正式事件。 | 盾擊成形後才播放發射聲，首面盾牌在消失時播放敲擊聲。自動念咒先送出對應元素特效及聲音，再於原作相同模擬步結算。 | 待提交 | 已實作（第 275 批） |
| 2026-12-09 | 使用者決定以現有音效代替 Gazeti、獸人弓箭手與 Cruiser 缺少的攻擊聲。 | Gazeti 沿用 Penomena 的 hydra_attack。獸人弓箭手與 Cruiser 在箭矢發射時播放 skel_archer_attack。獸人弓箭手的箭命中時播放 hit_arrow。沿用怪物音效的 0.3 音量與 3 聲部上限。 | 待提交 | 已實作（第 282 批） |
| 2026-12-09 | 新增火之獵殺與地屬性附加的戰鬥回饋。 | 火焰命中沿用 `ef_firehit`。地屬性附加的施放與武器命中使用 `ef_stonecurse`。 | 待提交 | 第 283 批 |
| 2026-12-09 | 短劍命中時播放 `hit_fist1.wav`。 | 新增設計，原作短劍命中無音效。出手保留 `attack_dagger`。命中音量為 0.3，起音至少間隔 50 ms，同時最多三個聲部。 | 待提交 | 已實作（第 318 批） |
