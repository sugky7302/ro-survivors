/** 遠征地圖特殊區域的規則、獎品與首領出場資料。 */

import { MonsterTier } from '../../monsters/monster.constants';
import { getMonster } from '../../monsters/monsters.rules';
import { getSpecialStageById, listSpecialStageBosses } from '../stage.rules';
import type { SpecialStageDefinition } from '../stages.schema';

/** 單一特殊副本的顯示資料。 */
export interface SpecialDungeonEntry {
  /** 選單使用的副本識別碼（對齊原作 `ms008`）。 */
  readonly id: string;
  /** 實際進入的單機場次 ID。 */
  readonly stageId: string;
  /** 橫幅使用的關卡圖（原作 `arena.theme ?? 'prontera'`）。 */
  readonly bannerStageId: string;
  /** 清單與詳情都顯示這位首領，獨立於登場順序。 */
  readonly previewBossId: string;
  /** 副本名稱與副標的翻譯 key。 */
  readonly nameKey: string;
  readonly subtitleKey: string;
  /** 規則條列的翻譯 key，依原作順序顯示。 */
  readonly ruleKeys: readonly string[];
  /** 獎品卡 ID（Baphomet Card）與其說明翻譯 key。 */
  readonly prizeCardId?: number;
  readonly prizeKey?: string;
  readonly prizeClaimedKey?: string;
}

/** 每個頭目在副本中的登場資訊；`mvp` 區分 MVP 與 Mini。 */
export interface SpecialDungeonBoss {
  readonly id: string;
  readonly t: number;
  readonly mvp: boolean;
}

/** 特殊副本的寶箱固定價格（原作 `arena.arena?.chestCost ?? 1`）。 */
export const SPECIAL_DUNGEON_CHEST_COST = 1;

/** 遠征地圖依關卡識別碼查詢特殊規則，僅有獎品的區域顯示領取狀態。 */
export const SPECIAL_DUNGEONS: readonly SpecialDungeonEntry[] = [
  {
    id: 'ms008',
    stageId: 'mvp_arena',
    bannerStageId: 'prontera',
    previewBossId: 'baphomet',
    nameKey: 'stage.special.ms008.name',
    subtitleKey: 'stage.special.ms008.subtitle',
    ruleKeys: [
      'stage.special.ms008.rule1',
      'stage.special.ms008.rule2',
      'stage.special.ms008.rule3',
      'stage.special.ms008.rule4',
    ],
    prizeCardId: 94147,
    prizeKey: 'stage.special.ms008.prize',
    prizeClaimedKey: 'stage.special.ms008.prizeClaimed',
  },
  {
    id: 'ant_nest', stageId: 'ant_nest', bannerStageId: 'ant_hell', previewBossId: 'maya',
    nameKey: 'stage.antNest.name', subtitleKey: 'stage.antNest.subtitle',
    ruleKeys: ['stage.antNest.rule1', 'stage.antNest.rule2', 'stage.antNest.rule3'],
  },
];

/** 依副本識別碼查詢選單資料。 */
export function getSpecialDungeon(id: string): SpecialDungeonEntry | undefined {
  return SPECIAL_DUNGEONS.find((entry) => entry.id === id);
}

/** 取得副本的場次定義；缺少定義時回傳 undefined。 */
export function getSpecialDungeonStage(entry: SpecialDungeonEntry): SpecialStageDefinition | undefined {
  return getSpecialStageById(entry.stageId);
}

/**
 * 依新局登場順序列出所有挑戰首領。首領階級取自怪物定義。
 * 缺少副本定義時回傳空陣列，讓選單顯示「尚未公布」。
 */
export function listSpecialDungeonBosses(entry: SpecialDungeonEntry): readonly SpecialDungeonBoss[] {
  const stage = getSpecialDungeonStage(entry);
  if (!stage) return [];
  return listSpecialStageBosses(stage, { arenaChallengeRules: true }).map((boss) => ({
    id: boss.id,
    t: boss.t ?? (boss === stage.mvp ? stage.runLength ?? 0 : 0),
    mvp: getMonster(boss.id)?.tier === MonsterTier.Mvp,
  }));
}

/** 依是否已領取獎品決定清單卡片狀態（對齊原作 `cleared` / `open`）。 */
export function specialDungeonState(claimed: boolean): 'cleared' | 'open' {
  return claimed ? 'cleared' : 'open';
}
