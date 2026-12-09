# 職業與轉職（`jobs`）

## 1. 目標

定義九個一轉職業與二轉職業的資料、起始武器攻擊，以及轉職流程。

## 2. 範圍

- **包含**：職業資料（id、名稱、性別名、起始技能、二轉對應、天賦樹關聯）、轉職選擇流程。
- **不包含**：天賦樹內容（`talents`）、技能資料（`skills`）、角色建立（`character-create`）。

## 3. 原作行為

| 行為 | 證據 |
|---|---|
| 九個一轉職業，各有起始武器攻擊 | `build/soul_linker-JI7_ZzFw.js`：`id:"swordsman",start:"bash"`、`mage`→`firebolt`、`archer`→`double_strafe`、`merchant`→`mammonite`、`thief`→`envenom`、`acolyte`→`heal`、`taekwon`→`tornado_kick`、`ninja`→`shuriken`、`gunslinger`→`triple_action` |
| 二轉職業及其一轉來源 | `build/soul_linker-JI7_ZzFw.js`：`knight/base:"swordsman"`、`crusader/base:"swordsman"`、`wizard/base:"mage"`、`sage/base:"mage"`、`hunter/base:"archer"`、`bard/base:"archer"`、`blacksmith/base:"merchant"`、`alchemist/base:"merchant"`、`assassin/base:"thief"`、`rogue/base:"thief"`、`priest/base:"acolyte"`、`monk/base:"acolyte"`、`star_gladiator/base:"taekwon"`、`soul_linker/base:"taekwon"` |
| 性別名稱（Bard 女性名 Dancer） | `build/soul_linker-JI7_ZzFw.js`：`nameF`、`"danceR"`、`"dancer"`、`S(c,"f")` |
| 轉職於 Prontera 城堡觸發，選 2nd job | `build/soul_linker-JI7_ZzFw.js`：`"¡Ascenso de job!":"Job change!"`、`"Elige tu 2nd job":"Choose your 2nd job"`、`"Se abren al subir a 2º job en el Castillo de Prontera"` |
| 二轉保留一轉天賦 50 點，另開 3 樹各 50 點 | `build/talents-C3qgea03.js`：`"Viene de {base}, cuyo árbol conserva (50 puntos). Al subir eliges una sola de estas tres ramas..."` |
| 塔模式僅 2nd job 可進 | `build/soul_linker-JI7_ZzFw.js`：`"Solo los personajes con 2nd job pueden entrar en la torre."` |
| 二轉仍處開發中 | `build/talents-C3qgea03.js`：`"En desarrollo"`、`"2nd job"` |

## 4. FSD 結構

沿用 `my-ro-survivors` 慣例：職業資料放在 `entities/character`，不另建空 `entities/job`。

src/entities/character/model/
├── job-definitions.data.ts  # 職業表（id、rank、base、start、nameF、icon）
├── advancement.ts           # 轉職規則（二轉對應、天賦保留）
└── (經 character/index.ts 公開)

src/features/skip-story/ui/  # 轉職選擇已整合於跳過故事流程（原作同處觸發）

- **公開 API**：`JOBS`、`jobFor(id)`、`advancementOptions(jobId)`（經 `entities/character/index.ts`）。

## 5. 資料模型

```ts
type JobId =
  | 'swordsman' | 'mage' | 'archer' | 'merchant' | 'thief' | 'acolyte'
  | 'taekwon' | 'ninja' | 'gunslinger'
  | 'knight' | 'crusader' | 'wizard' | 'sage' | 'hunter' | 'bard'
  | 'blacksmith' | 'alchemist' | 'assassin' | 'rogue' | 'priest' | 'monk'
  | 'star_gladiator' | 'soul_linker';

interface Job {
  id: JobId;
  rank: 1 | 2;
  base?: JobId;         // 2nd job 才有
  start: string;        // 起始武器技能 id
  nameM: string;
  nameF?: string;       // 女性名（如 Bard→Dancer）
  icon: string;
}
```

對應 localStorage：`ro-survivors.characters.v1[].job`（角色職業）。

## 5.1 與 my-ro-survivors 對照

| 項目 | 內容 |
|---|---|
| 現有位置 | `src/entities/character/model/job-definitions.data.ts`、`advancement.ts`、`talent-catalog.ts`；轉職流程在 `src/features/skip-story/`（轉職選擇） |
| 已完成 | 23 職定義（9 一轉 + 14 二轉）、69 分支、1492 天賦節點、起始技能、二轉保留一轉天賦 |
| 與原作的差異 | my-ro-survivors 天賦資料（1492 節點）比原作盤點更完整；轉職入口綁在 skip-story，原作於 Prontera 城堡故事觸發 |
| 後端依賴 | `server/characters`（角色職業所有權與轉職保存）——單機版改由本機角色 repository 寫入 |
| 可參考的部分 | 可移植 `job-definitions.data.ts`（23 職、起始技能、二轉對應）與 `advancement.ts`（二轉規則、天賦保留）；移植時把轉職流程改為本機寫入 `characters.v1[].job` |

## 6. 相依

- **依賴**：`skills`（起始技能 id）、`talents`（樹關聯）、`i18n`。
- **被依賴**：`character-create`、`character-select`、`story`、`battle`、`endless-tower`。

## 7. 遷移步驟

1. 以 Angular CLI 建立新專案。
2. 建立 `src/entities/character/model/` 目錄與 `index.ts`。
3. 參考 `my-ro-survivors/src/entities/character/model/job-definitions.data.ts`，移植 23 職與起始技能。
4. 參考 `advancement.ts` 移植二轉規則。
5. 建立 `src/features/skip-story/`，把轉職選擇改為本機寫入。
6. 塔模式入口限制 2nd job。

## 8. 驗收條件

- [ ] 9 個一轉職業皆可選，且起始技能正確。
- [ ] 每種一轉可轉到對應二轉，轉職後保留一轉天賦。
- [ ] Bard 顯示女性名 Dancer。
- [ ] 1st job 角色無法進入無盡塔。

## 9. 未解問題

- 二轉解鎖條件（是否需通關特定故事關卡）未從 bundle 完整確認。
- 轉職後是否可退回一轉未見證據。

- 後續新增技能、專精、關卡與裝備的順序及驗收，見[二轉內容擴充](../second-job-expansion/PLAN.md)。

## 10. 使用者決定與偏離原作

| 日期 | 需求 | 和原作差異 | 實作 commit | 狀態 |
| --- | --- | --- | --- | --- |
| 2026-12-08 | 提高後期關卡二轉職業經驗上限。 | 依原作 1.2.0 的門檻。 | [629e9bb](https://github.com/sugky7302/ro-survivors/commit/629e9bb6a9035789715ac9d95234efac3a8a6af5) | 已完成（U6） |
| 2026-12-08 | 城堡二轉後正常取得職業經驗並升級。遷移舊轉職存檔並保留一轉進度。 | 依原作二轉欄位與 Job Lv 上限。舊格式在讀取時轉換。 | [42e8638](https://github.com/sugky7302/ro-survivors/commit/42e8638fe141cd1cc2e91d960d0d962dd593c1c0) | 已完成 |
| 2026-12-08 | 列舉改用常數物件加推導型別。加入 JobId，檢查 SkillType、SkillTag 與適用位置。 | 屬於新版架構選擇。保留存檔、字串值及既有行為。 | [8d7cc15](https://github.com/sugky7302/ro-survivors/commit/8d7cc15443227ed471afd06c886400eafb7c2320) | 已完成 |
| 2026-12-09 | 將職業目錄與角色的職業參照改存 JSON。 | 新版以語言 key 取得名稱和介紹。保留既有職業屬性、初始裝備、起始技能與技能池關聯。 | 待提交 | 已交件（D4、第 253 批） |
| 2026-12-09 | 規劃二轉技能、專精、地圖、裝備及轉職後的成長。 | 新版保留既有轉職流程。候選內容及數值須先完成量測。 | 第 274 批提案 | 待裁決 |
| 2026-12-09 | 正規二轉的升級選卡保留一轉技能，並納入本職已解鎖的天賦技能。 | 依原作由一轉到當前職業查詢同一職系。新局使用修正後的候選，舊快照及舊重播依開局規則續玩。 | 待提交 | 已實作（第 276 批） |
| 2026-12-09 | 第一次選擇二轉職業時加入可跳過的短試煉。 | 城堡通關及跳過故事共用試煉。試煉分支供練習，正式專精由職業分頁選擇。 | 待提交 | 第 279 批 |
| 2026-12-09 | S2 主動技能先在一般出征開放。 | 短試煉維持各專精的原定練習技能。新版一般出征從專精加入新候選。 | 待提交 | 第 283 批 |
| 2026-12-09 | 角色資訊視窗的職業名稱改用語系 key。 | 素質視窗名稱不再沿用英文原名。 | 待提交 | 已交件（第 280 批） |
