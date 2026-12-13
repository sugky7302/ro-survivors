import type { StagePresentation as StageModule } from '../stage-view';
import type { bindCastleEliteFightView } from './castle-elite-fight-view';

/** 綁定關卡演出的畫面依賴。各場景分別建立及釋放實例。 */
export function bindPrtCastleView(layers: ReturnType<typeof bindCastleEliteFightView>) {
  const { CastleEliteFightView } = layers;

  /** 由場景建立關卡演出，劇情進度由單局持有。 */
  const castleView: NonNullable<StageModule['view']> = ({ scene, manifest, loadPaperdoll, heightAt }) =>
    new CastleEliteFightView(scene, manifest, loadPaperdoll, heightAt);

  return { castleView };
}
