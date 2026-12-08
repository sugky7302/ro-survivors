import registry from '../data/skill-registry.data.json';
import type { SkillRegistryEntry } from './skill-registry.schema';

/** 以技能識別碼查找原作註冊位置與專用行為參數。 */
export const SKILL_REGISTRY = registry.entries as Readonly<Record<string, SkillRegistryEntry>>;
