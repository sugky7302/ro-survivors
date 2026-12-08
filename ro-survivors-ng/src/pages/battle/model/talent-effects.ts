import source from '../data/talent-effects.data.json';
import type { z } from 'zod';
import type schema from './talent-effects.schema';

export type {
  FinAutoHookSpec, FinEmpowerHookSpec, FinExecuteHookSpec, FinFieldHookSpec, FinLeechHookSpec,
  StepCastBuffHookSpec, TalentEffectDetail, TalentGearStatDetail,
} from './talent-effects.schema';

/** 建置時驗證的天賦效果與鉤子資料。 */
type TalentEffects = z.infer<typeof schema>;

const catalog = source as TalentEffects;

/** 依天賦識別碼查找進階數值與命中效果。 */
export const TALENT_EFFECT_DETAILS = catalog.details;

/** 戰鬥依原作順序判定的各類施放與完成鉤子。 */
export const FIN_AUTO_HOOKS = catalog.finAutoHooks;
export const FIN_FIELD_HOOKS = catalog.finFieldHooks;
export const FIN_CHAIN_SKILLS = catalog.finChainSkills;
export const FIN_EXECUTE_HOOKS = catalog.finExecuteHooks;
export const FIN_REFRESH_SKILLS = catalog.finRefreshSkills;
export const FIN_LEECH_HOOKS = catalog.finLeechHooks;
export const FIN_EMPOWER_HOOKS = catalog.finEmpowerHooks;
export const STEP_CAST_BUFF_HOOKS = catalog.stepCastBuffHooks;
export const ALL_BUNDLE_TALENT_EXT_KEYS = catalog.allBundleTalentExtKeys;
