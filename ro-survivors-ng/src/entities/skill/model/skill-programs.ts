import { validateActionTree } from '@shared/lib/combat-action';
import source from '../data/skill-programs.data.json';
import type { SkillProgram } from './skill-programs.schema';

/** 新局使用的技能原子規則版本。舊資料以自己保存的版本查表。 */
export const LATEST_SKILL_ATOMS_RULES = 4;

const programs = new Map<string, SkillProgram>();
// 建置前由資料驗證器執行 Zod schema，執行時只建立查詢表。
for (const program of source.programs as readonly SkillProgram[]) {
  if (programs.has(program.id)) throw new Error(`技能程式重複：${program.id}`);
  validateActionTree(program.root);
  programs.set(program.id, program);
}

/** 只讀取該場次版本已遷移的技能程式。 */
export function getSkillProgram(id: string, rules: number): SkillProgram | undefined {
  const program = programs.get(id);
  return program && (program.since ?? 1) <= rules ? program : undefined;
}
