import { z } from 'zod';
import { JobId } from '../jobs';
import { BgmId } from './music.constants';

const ids = z.array(z.string().min(1)).readonly();
const stageKey = z.string().regex(/^stage(?:\.[a-zA-Z0-9]+)+$/);
const stageTier = z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]);
const wave = z.strictObject({
  from: z.number().nonnegative(),
  to: z.number().nonnegative(),
  pool: ids,
  perSecond: z.number().nonnegative(),
  maxAlive: z.number().int().nonnegative(),
}).refine(({ from, to }) => from < to, '波次結束時間必須晚於開始時間。').readonly();
const boss = z.strictObject({
  id: z.string().min(1),
  t: z.number().nonnegative().optional(),
  stats: z.strictObject({
    level: z.number().positive(),
    hp: z.number().positive(),
    damage: z.number().nonnegative(),
    exp: z.number().nonnegative(),
    speed: z.number().nonnegative().optional(),
    lootRolls: z.number().int().nonnegative().optional(),
  }).readonly().optional(),
}).readonly();
const secret = z.strictObject({ job: z.enum(JobId) }).readonly();
const ramp = z.strictObject({
  hp: z.number().positive(),
  damage: z.number().positive(),
  gems: z.number().positive(),
  full: z.number().positive(),
  early: z.strictObject({
    hp: z.number().positive(),
    until: z.number().positive(),
  }).readonly().optional(),
}).readonly();
const common = z.strictObject({
  id: z.string().min(1),
  name: stageKey,
  map: z.string().min(1).optional(),
  runLength: z.number().positive().optional(),
  jobCap: z.number().int().nonnegative().optional(),
  charExp: z.number().nonnegative().optional(),
  gemExp: z.number().nonnegative().optional(),
  /** 原作關卡的開場倍率及爬升時長。缺少時各倍率為 1。 */
  ramp: ramp.optional(),
  /** 血量時間成長的基準秒數，缺少時使用 240 秒。 */
  hpGrowth: z.number().positive().optional(),
  /** 逐波怪物池模式使用的個別怪物血量倍率。 */
  mobHpBy: z.record(z.string().min(1), z.number().positive()).readonly().optional(),
  /** 原作 `script.mobHp`／`script.mobAtk`／`script.mobDmg`：關卡層級的怪物血量與傷害倍率。 */
  mobHp: z.number().positive().optional(),
  mobAtk: z.number().positive().optional(),
  mobDmg: z.number().positive().optional(),
  /** 原作 `script.climb`／`script.hpClimb`：隨時間爬升的血量與傷害倍率。 */
  climb: z.number().positive().optional(),
  hpClimb: z.number().positive().optional(),
  /** 原作 `script.mobCurve`：沿用其他關卡的難度曲線並乘上倍率。 */
  mobCurve: z.strictObject({
    like: z.string().min(1),
    mult: z.number().positive(),
  }).readonly().optional(),
  reward: z.number().nonnegative().optional(),
  storyOnly: z.boolean().optional(),
  season: z.boolean().optional(),
  monsters: ids,
  minis: z.array(boss).readonly(),
});

/** 驗證一般與擴充關卡的解鎖、遭遇、地圖與波次欄位。 */
export const stageDefinitionSchema = common.extend({
  place: stageKey,
  levels: z.string().min(1),
  tier: stageTier,
  gsMin: z.number().nonnegative(),
  legacyGsMin: z.number().nonnegative().optional(),
  jobLvMin: z.number().int().nonnegative().optional(),
  story: z.string().min(1).optional(),
  secret: secret.optional(),
  expanded: z.literal(true).optional(),
  prerequisiteStageId: z.string().min(1).optional(),
  requiresPromotion: z.literal(true).optional(),
  requirePrerequisiteClear: z.literal(true).optional(),
  eliteMonsterId: z.string().min(1).optional(),
  description: stageKey.optional(),
  bgm: z.enum(BgmId).optional(),
  spawnCell: z.tuple([z.number().int().nonnegative(), z.number().int().nonnegative()]).readonly().optional(),
  mvpCell: z.tuple([z.number().int().nonnegative(), z.number().int().nonnegative()]).readonly().optional(),
  mvpTime: z.number().nonnegative().optional(),
  mobLevels: z.record(z.string(), z.number().int().positive()).readonly().optional(),
  mobLevel: z.number().positive().optional(),
  jobExp: z.number().nonnegative().optional(),
  mvp: boss,
  waves: z.array(wave).readonly().optional(),
  /** 1.4 原作遭遇（獸人村、迷宮）；只有新局以 `nativeEncounterRules` 啟用。 */
  nativeWaves: z.array(wave).readonly().optional(),
  /** 僅更新區域掉落時指定新局版本，避免舊局改變擲骰順序。 */
  huntDropVersion: z.literal(2).optional(),
  /** 新版自由狩獵的區域遭遇。共用魔物的經驗等級只在此入口生效。 */
  huntEncounter: z.strictObject({
    levels: z.string().min(1), mobLevels: z.record(z.string(), z.number().int().positive()).readonly(),
    runLength: z.number().positive(), charExp: z.number().positive(),
    jobExp: z.number().positive(), jobCap: z.number().int().positive(),
    minis: z.array(boss).readonly(), mvp: boss, waves: z.array(wave).min(1).readonly(),
  }).readonly().optional(),
}).readonly();
const specialStage = common.extend({
  tier: stageTier.optional(),
  jobExp: z.number().nonnegative().optional(),
  spawnCell: z.tuple([z.number().int().nonnegative(), z.number().int().nonnegative()]).readonly().optional(),
  mvp: boss.nullable(),
  waves: z.array(wave).readonly(),
  /** 新開特殊副本使用的追加首領。舊快照使用既有登場順序。 */
  arenaChallenges: z.array(boss).readonly().optional(),
}).readonly();

/** 一般與擴充關卡的定義。顯示文字由語系檔解析。 */
export type StageDefinition = z.infer<typeof stageDefinitionSchema>;

/** 劇情和特殊模式的場次設定。這些模式可沒有 MVP。 */
export type SpecialStageDefinition = z.infer<typeof specialStage>;

/** 關卡分類階級，供解鎖規則與難度設定使用。 */
export type StageTier = z.infer<typeof stageTier>;

/** 描述原作關卡的開場倍率及各段爬升時長。 */
export type StageRamp = z.infer<typeof ramp>;

/** 依時間區段指定怪物池及出怪限制。 */
export type StageWaveDefinition = z.infer<typeof wave>;

/** 指定頭目登場時間，並提供關卡專屬數值覆寫。 */
export type StageBossSpawn = z.infer<typeof boss>;

/** 指定可由關卡解鎖的隱藏職業。 */
export type StageSecretUnlock = z.infer<typeof secret>;

/** 驗證原生關卡、特殊關卡與掉落來源對照。 */
export default z.strictObject({
  $schema: z.literal('./stages.schema.json'),
  $source: z.string().min(1),
  stages: z.array(stageDefinitionSchema).min(1).readonly(),
  specials: z.record(z.string().min(1), specialStage).readonly(),
  mvpSubstitutes: z.record(z.string().min(1), ids).readonly(),
  pyramidGearSources: z.record(z.string().min(1), z.string().min(1)).readonly(),
});
