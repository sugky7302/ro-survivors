import type { TranslationArgs } from '@shared/lib/i18n';
import { SKILL_WIKI_DESC_KEYS } from './data/skill-wiki-meta.data';
import { getSkill } from './skill-rules';
import type { SkillTag, SkillType } from './skill';

/** 技能提示中的一列數值。呼叫端可先套用語系及數值格式。 */
export interface SkillTooltipRow {
  readonly label: string;
  readonly value: string;
}

/** 靜態或戰鬥中的技能提示。未指定的內容從技能目錄取得。 */
/** 技能提示內容。局內道具可另外提供品質階供標題著色。 */
export interface SkillTooltipData {
  readonly id: string;
  readonly nameKey?: string;
  readonly quality?: number;
  readonly icon?: string;
  readonly level?: number;
  readonly type?: SkillType;
  readonly tags?: readonly SkillTag[];
  readonly descriptionKey?: string;
  readonly descriptionArgs?: TranslationArgs;
  readonly rows?: readonly SkillTooltipRow[];
  readonly upgrades?: readonly string[];
}

/** 原作 soul_linker-JI7_ZzFw.js 的 Eo() 普攻說明。 */
const BASIC_DESCRIPTIONS: Readonly<Record<string, string>> = {
  "atk_bow": "Dispara una flecha al enemigo más cercano.",
  "atk_gun": "Dispara una bala al enemigo más cercano.",
  "atk_shuriken": "Lanza un shuriken que atraviesa a un enemigo.",
  "atk_rod": "Proyectil mágico hacia el enemigo más cercano.",
  "atk_infused": "Proyectil mágico del elemento infusionado (+75% de daño; fuego +1 objetivo, hielo +20% de perforación, rayo +2 proyectiles); con varias infusiones, las combina en un solo disparo con todo y más daño (+150% con dos, +225% con tres).",
  "atk_sword": "Tajo al enemigo más cercano.",
  "atk_twohand": "Tajo lento y muy potente.",
  "atk_axe": "Hachazo pesado que empuja al enemigo.",
  "atk_axe2": "Hachazo lento y brutal que empuja al enemigo.",
  "atk_spear": "Estocada larga al enemigo más cercano.",
  "atk_lance": "Estocada larga y muy potente.",
  "atk_dagger": "Puñaladas muy rápidas al enemigo más cercano.",
  "atk_blunt": "Golpe contundente que empuja.",
  "atk_fist": "Golpes y patadas rápidos a corta distancia.",
  "atk_katar": "Dos cuchillas a la vez: golpes rápidos al enemigo más cercano.",
  "atk_knuckle": "Puñetazos muy rápidos al enemigo más cercano.",
  "atk_book": "Golpe con el libro que empuja al enemigo.",
  "atk_instrument": "Una nota que vuela hasta el enemigo más cercano.",
  "atk_whip": "Latigazo largo al enemigo más cercano."
};

/** 取得原作首級技能說明的語系鍵。 */
export function skillTooltipDescription(skillId: string): string {
  return BASIC_DESCRIPTIONS[skillId] ?? SKILL_WIKI_DESC_KEYS[skillId] ?? getSkill(skillId)?.desc ?? '';
}
