import type { BattleInitConfig, BattleSimulator } from '@game/stages';
import type { BattleState } from '@game';
import type { AssetManifest } from '@web/adapters/assets';
import type { TranslateService, Translator } from '@web/adapters/locale';

/** 組裝當次畫面的讀取介面。計算結果不回寫單局。 */
export interface BattleViewContext {
  readonly translate: Pick<TranslateService, 'locale' | 't' | 'translate'>;
  readonly label: Translator;
  readonly manifest: AssetManifest | null;
  readonly simulator: Pick<BattleSimulator, 'getSkillTooltipStats' | 'getSkillTalents' | 'getSharedSkillUpgrades' | 'statWindowBreakdown' | 'previewPickerChoice'> | null;
  readonly stageId: string;
  readonly state: BattleState | null;
  readonly baseInitConfig: BattleInitConfig | null;
}
