import { validateActionTree } from '@shared/lib/combat-action';
import source from '../data/skill-programs.data.json';
import type { SkillProgram } from './skill-programs.schema';

const programs = new Map<string, SkillProgram>();
// 建置前由資料驗證器執行 Zod schema，執行時只建立查詢表。
for (const program of source.programs as readonly SkillProgram[]) {
  if (programs.has(program.id)) throw new Error(`技能程式重複：${program.id}`);
  validateActionTree(program.root);
  programs.set(program.id, program);
}

/** 讀取版本 1 的已驗證程式。未遷移的技能交由原執行器。 */
export function getSkillProgram(id: string): SkillProgram | undefined {
  return programs.get(id);
}
