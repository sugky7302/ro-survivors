import data from './data/second-job-skills.data.json';

/** S2 的技能 ID 與固定數值。是否可使用由本局的技能池版本決定。 */
export const SECOND_JOB_SKILLS = data;

/** 確認技能是否需要 S2 技能池。 */
export function isSecondJobSkill(id: string): boolean {
  return id === data.sightrasher.skill.id || id === data.endowQuake.skill.id
    || id === data.psiMantle.skill.id;
}
