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

| 日期 | 需求 | 和原作差異 | 狀態 |
|---|---|---|---|
| 2026-12-08 | 手杖（`atk_rod`）的命中聲不要和火箭術共用 `ef_firehit`，會蓋過火箭術 | 原作手杖命中也用 `ef_firehit`；新版改用較輕、無火系尾音的 `ef_hit2`（與鈍器、拳套同一組撞擊聲，明顯不同於火箭的音效） | 已完成（`wave216`） |
| 2026-12-08 | 所有技能的出手聲與命中聲都要加大，不只火箭術 | 原作技能音量偏小、各素材響度差異大。新版統一基準：技能出手 0.6、技能命中 0.5、普攻命中 0.3，再依素材 RMS（dBFS）只補不減地正規化（最多 +9 dB，結果夾在 1 以下） | 已完成（`wave216`） |
| 2026-12-08 | 普攻命中要維持比技能小，讓技能聽得出來 | 原作普攻與技能命中多為同級音量；新版普攻固定 0.3，技能命中至少 0.5 | 已完成（`wave216`） |

- 音量規則實作在 `pages/battle/model/battle-skill-audio.ts`（`skillCastVolume()`／`skillHitVolume()`／
  `BASIC_HIT_VOLUME`），RMS 由 `ffmpeg volumedetect` 對 `assets/sounds/*.wav` 量測後寫成表。
- 怪物、介面、拾取音效不受影響（`emitRangedSound` 等怪物音效維持原音量）。
