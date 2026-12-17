import { expect, it } from 'vitest';
import { BattlePickerChoiceKind } from '../progression/picker-state';
import { applySkillUpgrade, createRuntimeSkillSlot } from '../skills/skill-executor';
import { psiMantleShield } from '../skills/casts/mage/psi-mantle';
import { legacyExpedition } from '../testing/legacy-expedition';
import { DefaultBattleSimulator } from './battle-simulator';

it('能量外套技能資訊列出實際護盾量與固定 20 秒持續時間，不顯示持續時間百分比', () => {
  const { first, setup } = legacyExpedition();
  const sim = new DefaultBattleSimulator();
  sim.init({ ...setup, character: { ...first, job: 'mage' as const }, stageId: 'prontera', phasedSkills: true,
    overflowRules: true, training: true, skillAtomsRules: 4, rng: () => 0.05 });
  const slot = createRuntimeSkillSlot('psi_mantle', false);
  sim.skills.push(slot);
  const base = sim.getSkillTooltipStats('psi_mantle')!.detail;
  applySkillUpgrade(slot, { aspect: 'duration', rarity: 0, amount: 1.25 });
  const info = sim.getSkillTooltipStats('psi_mantle')!.detail;
  expect(info).toContainEqual({ labelKey: 'skill.tooltip.duration', value: 20, format: 'seconds' });
  expect(info.some(row => row.labelKey === 'skill.tooltip.duration' && 'format' in row && row.format === 'modifier')).toBe(false);
  const shield = (rows: typeof info) => rows.find(row => row.labelKey === 'skill.tooltip.shieldAmount') as { value: number };
  expect(shield(info).value).toBeGreaterThan(shield(base).value);
  const host = sim.buildSkillHost(sim.getBuffSnapshot());
  expect(shield(info).value).toBe(psiMantleShield(host, 2.25));
});

it('升級卡預覽也列護盾量與固定 20 秒，不出現持續時間百分比', () => {
  const { first, setup } = legacyExpedition();
  const sim = new DefaultBattleSimulator();
  sim.init({ ...setup, character: { ...first, job: 'mage' as const }, stageId: 'prontera', phasedSkills: true,
    overflowRules: true, training: true, skillAtomsRules: 4, rng: () => 0.05 });
  sim.skills.push(createRuntimeSkillSlot('psi_mantle', false));
  const preview = sim.previewPickerChoice({ kind: BattlePickerChoiceKind.UpgradeSkill, targetId: 'psi_mantle',
    aspect: 'duration', amount: 5, rarity: 0 } as never)!;
  const row = (detail: readonly { labelKey: string }[], key: string) => detail.find(r => r.labelKey === key) as unknown as { value: number; format?: string };
  expect(row(preview.skill!.after.detail, 'skill.tooltip.duration')).toMatchObject({ value: 20, format: 'seconds' });
  expect(row(preview.skill!.after.detail, 'skill.tooltip.shieldAmount').value)
    .toBeGreaterThan(row(preview.skill!.before!.detail, 'skill.tooltip.shieldAmount').value);
});
