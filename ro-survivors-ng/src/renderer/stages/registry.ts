import type { BattleRenderServices } from '../scene/battle-render-services';
import type { StagePresentation } from './stage-view';
import { bindCastleEliteFightView } from './prt_castle/castle-elite-fight-view';
import { bindStoryView } from './sunken/story-view';
import { GlastRescueView } from './glast_heim/rescue-view';
import { bindPrtCastleView } from './prt_castle';
import { bindSunkenView } from './sunken';

/** 以正式關卡 ID 查詢演出。只共用素材設定與工廠，每局獨立建立場景資源。 */
export function bindStagePresentation(services: BattleRenderServices) {
  const { castleView } = bindPrtCastleView(bindCastleEliteFightView(services));
  const { sunkenView } = bindSunkenView(bindStoryView(services));
  const stages = new Map<string, StagePresentation>([
    ['prt_castle', { view: castleView }],
    ['glast_heim', { view: host => new GlastRescueView(host, services) }],
    ['sunken', { view: sunkenView }],
    ['ant_nest', { bossEffectSprites: ['maya', 'maya_enraged', 'ant_egg', 'soldier_andre'] }],
    ['pyramid', { mapFirePoints: true, bossEffectSprites: [services.PYRAMID_BOSS_IMPACT_SPRITE] }],
  ]);
  return { stageArt: (id: string) => stages.get(id) };
}
