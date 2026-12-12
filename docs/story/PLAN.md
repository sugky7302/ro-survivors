# 故事關卡（`story`）

## 1. 目標

管理故事模式的關卡序列、任務目標、劇情對話、故事 Boss 與跳過故事。

## 2. 範圍

- **包含**：故事關卡進度、進場對話、任務目標（擊敗指定 Boss／啟動裝置）、跳過已破故事、`stages-seen` 標記。
- **不包含**：關卡選擇 UI（`stage-select`）、難度滑桿（`difficulty`）、Boss 戰機制（`boss`）。

## 3. 原作行為

| 行為 | 證據 |
|---|---|
| 故事關卡帶 `(historia)` 標記 | `build/soul_linker-JI7_ZzFw.js`：`"{stage} (historia)"`、`"Historia superada":"Story cleared"` |
| 關卡序列（Prontera→Geffen→Payon→沈船…） | `build/soul_linker-JI7_ZzFw.js`：`"Campos de Prontera"`、`"Campos de Geffen"`、`"Bosque de Payon"`、`"Cueva de Payon"`、`"Alcantarillas de Prontera"`、`"Barco hundido 1F/2F"`、`"Templo de Byalan"`、`"Castillo de Prontera"`、`"Sala del trono"`、`"Louyang"` |
| 沈船故事（Drake 主線） | `build/soul_linker-JI7_ZzFw.js`：`"Explora el barco con Lain"`、`"Baja a la bodega por la escalera"`、`"Busca a Haru en la bodega"`、`"Entra en la sala de Drake"`、`"Derrota a Drake"` |
| 任務目標：擊敗故事 Boss | `build/soul_linker-JI7_ZzFw.js`：`"Derrota a Drake"`、`"Derrota a Ghostring"`、`"Vence a {mvp}":"Defeat {mvp}"` |
| 機制解謎（啟動三裝置開屏障） | `build/soul_linker-JI7_ZzFw.js`：`"Parece un mecanismo de cerraduras. Tiene tres activadores..."`、`"Si los activamos los tres, la barrera debería caer."` |
| 可跳過已破故事（無 EXP） | `build/soul_linker-JI7_ZzFw.js`：`"Saltar historia":"Skip story"`、`"Supera antes la historia"`、`"Ya la ha superado otro personaje de tu cuenta..."`、`"pero sin EXP"` |
| 跳過需進度已清 | `build/soul_linker-JI7_ZzFw.js`：`"No se puede saltar la historia ahora mismo."` |

## 4. FSD 結構

沿用 `my-ro-survivors` 慣例：故事模型在 `pages/expedition/model/story`，跳過資格共用於選角與出征之間，獨立為 `features/skip-story`。

src/pages/expedition/model/story/
├── story-controller.ts   # 對話節點、條件推進
├── story-data.ts         # 故事關卡與對話資料
├── story-warps.ts        # 傳送點
└── types.ts

src/features/skip-story/
├── ui/                   # 跳過資格與獎勵選擇
└── (轉職選擇亦在此)

- **公開 API**：`storyAction(...)`、`STORY_ASSET_IDS`（經 `pages/expedition`）；`skipStoryEligibility(...)`（經 `features/skip-story`）。

## 5. 資料模型

```ts
interface StoryStage {
  id: string;
  order: number;
  mapId: string;
  objectives: StoryObjective[];
}

type StoryObjective =
  | { kind: 'defeat'; target: string }
  | { kind: 'activate'; count: number };

interface StoryProgress {
  cleared: string[];
  seen: string[];
}
```

對應 localStorage：`ro-survivors.characters.v1[].stagesCleared`、`ro-survivors.stages-seen.v1.<charId>`。

## 5.1 與 my-ro-survivors 對照

| 項目 | 內容 |
|---|---|
| 現有位置 | `src/pages/expedition/model/story/`（story-controller、story-data、story-warps、types）、`src/features/skip-story/`（跳過資格、獎勵、轉職選擇） |
| 已完成 | 故事控制器、對話推進、傳送點、沈船 Drake 主線、跳過故事資格（同帳戶其他角色通關後）與轉職選擇 |
| 與原作的差異 | my-ro-survivors 支援一至六周故事與特殊關；原作盤點只確認故事序列與跳過機制。跳過入口位置一致 |
| 後端依賴 | `server/characters`（故事進度與跳過授獎）——單機版改由本機角色 repository 寫入 `stagesCleared` |
| 可參考的部分 | 可移植 `story-controller.ts`、`story-data.ts`、`story-warps.ts` 與 `skip-story` 的跳過資格／轉職選擇；移植時把跳過授獎改本機寫入 `stagesCleared`，以原作故事序列校正資料 |

## 6. 相依

- **依賴**：`maps`（進場地圖）、`boss`（故事 Boss）、`stage-select`（入口）、`jobs`（轉職關卡）。
- **被依賴**：`battle`（任務框顯示）、`endless-tower`（解鎖條件）。

## 7. 遷移步驟

1. 以 Angular CLI 建立新專案。
2. 建立 `src/pages/expedition/model/story/` 與 `src/features/skip-story/` 目錄。
3. 參考 `my-ro-survivors` 的 `story-controller.ts` 與 `story-data.ts`，移植對話推進與故事資料。
4. 參考 `skip-story` 移植資格與轉職選擇。
5. 以原作故事關卡序列校正 `story-data.ts`。
6. 跳過授獎改本機寫入 `stagesCleared`。

## 8. 驗收條件

- [ ] 故事關卡依序解鎖，未清前無法進入下一關。
- [ ] 任務目標（擊敗 Drake／啟動裝置）在 HUD 顯示並可完成。
- [ ] 已破故事可跳過，跳過不給 EXP。
- [ ] 沈船三裝置解謎流程可完整推進。

## 9. 未解問題

- 完整的故事關卡清單與對話腳本尚未全量還原。
- 跳過故事的 EXP 結算細節未確認。

## 10. 第 429 批沉船修正

| 使用者需求 | 驗收行為 |
| --- | --- |
| 傳送陣只有藍色圓圈 | 以 `tex_ring_blue` 繪製雙層動畫。傳送入口開放後才顯示。 |
| 玩家無法下到 2F | 點擊移動可規劃過門與跨樓層的路線。擊敗 Ghostring 並確認對話後，樓梯通往 2F。 |
| 缺少引導 NPC | 在劇情中以原來的角色外觀呈現 Lain。沿用介紹、被擄與救援對話。 |
| 沉船對話說話者顯示羅馬字 | 繁中與日文名稱採用對話內文的譯名。五種語系沿用既有說話者鍵。 |
