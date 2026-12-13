import type { StagePresentation as StageModule } from '../stage-view';
import type { bindStoryView } from './story-view';

/** 綁定關卡演出的畫面依賴。各場景分別建立及釋放實例。 */
export function bindSunkenView(layers: ReturnType<typeof bindStoryView>) {
  const { SunkenStoryView } = layers;

  /** 由場景建立關卡演出，劇情進度由單局持有。 */
  const sunkenView: NonNullable<StageModule['view']> = (host) => new SunkenStoryView(host);

  return { sunkenView };
}
