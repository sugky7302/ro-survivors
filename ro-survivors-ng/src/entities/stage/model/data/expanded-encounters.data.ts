import type { StageEncounterDetails } from './stage-encounters.data';

/**
 * 擴充關卡頭目在原作 `STAGE_ENCOUNTERS` 中缺漏的掉寶顯示資料。
 * 每筆皆對應實戰掉落（原作 `battle-tables.data.ts` 或擴充 `EXPANDED_CARD_DROPS`，不虛構不存在的掉落）：
 * - `osiris`（4144）、`vagabond_wolf`（2248／4183）、`dragon_fly`（2607, 2245／4179）已收錄於原作 `STAGE_ENCOUNTERS`。
 * - `ancient_mummy`、`high_orc`、`baby_hatii` 在實戰掉寶表皆無專屬裝備或卡片，故不額外列出。
 * - `baphomet`（4147）與 `orc_hero`（4143）在實戰 `MONSTER_CARD_DROPS` 有卡片掉落，但原作 `STAGE_ENCOUNTERS` 未收錄。
 * - `hatii`（4324 Garm Card）與 `stormy_knight`（4318 Stormy Knight Card）於擴充開啟時由 `EXPANDED_CARD_DROPS` 掉落。
 */
export const EXPANDED_STAGE_ENCOUNTERS: Readonly<Partial<Record<string, StageEncounterDetails>>> = {
  baphomet: { gear: [], card: 4147 },
  orc_hero: { gear: [], card: 4143 },
  hatii: { gear: [], card: 4324 },
  stormy_knight: { gear: [], card: 4318 },
};
