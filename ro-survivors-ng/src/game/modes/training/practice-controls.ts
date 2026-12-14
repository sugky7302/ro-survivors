import type { BattleDebugCommand } from '../../runtime/debug-command';
import type { BattleSimulator } from '../../runtime/simulator';
import { DEFAULT_DUMMY_SETUP, PracticeTarget, type TrainingIntent } from './training-tools';

export const PRACTICE_COMMANDS: readonly BattleDebugCommand['kind'][] = [
  'stat', 'lv', 'skill', 'hp', 'god', 'kill', 'time', 'speed', 'zeny', 'crit', 'double',
];

/** 只對訓練局套用不涉及結算、選卡與永久物品的指令。回傳可翻譯的結果。 */
export function practiceCommand(simulator: BattleSimulator, command: BattleDebugCommand): string {
  if (!simulator.training || !PRACTICE_COMMANDS.includes(command.kind)) return 'training.status.unavailable';
  return simulator.applyCheat(command) ?? 'training.status.applied';
}

/** 接受已通過表單驗證的操作。靶位在下一個模擬步更新，未實作的設定整筆拒絕。 */
export function practiceIntent(simulator: BattleSimulator, intent: TrainingIntent): string {
  const targets = simulator.training;
  if (!targets) return 'training.status.unavailable';
  switch (intent.type) {
    case 'setLevel': return practiceCommand(simulator, { kind: 'lv', amount: intent.level });
    case 'setStat': return practiceCommand(simulator, { kind: 'stat', stat: intent.stat, amount: intent.value });
    case 'setSkill': return practiceCommand(simulator, { kind: 'skill', id: intent.skillId, level: intent.level });
    case 'challengeMaya':
      targets.replace(1, DEFAULT_DUMMY_SETUP.hp, PracticeTarget.Maya);
      return 'training.maya.queued';
    case 'clearDummies':
      targets.replace(0, DEFAULT_DUMMY_SETUP.hp);
      return 'training.status.queued';
    case 'replaceDummies':
    case 'updateDummies': {
      const { hp, defense, magicDefense, element, race, size } = intent.setup;
      if (defense || magicDefense || element !== DEFAULT_DUMMY_SETUP.element ||
          race !== DEFAULT_DUMMY_SETUP.race || size !== DEFAULT_DUMMY_SETUP.size) return 'training.status.targets';
      const count = intent.type === 'replaceDummies' ? intent.count : targets.requestedCount;
      return count && targets.replace(count, hp) ? 'training.status.queued' : 'training.errors.dummyCount';
    }
    default: return 'training.status.unavailable';
  }
}
