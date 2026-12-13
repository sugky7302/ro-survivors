import { damageNumberColor } from './critical-number-style';
import type { BattleSceneDamageNumberOptions } from '../scene/battle-scene-damage-numbers';
import type { bindBattleDamageNumbers } from './battle-damage-numbers';

/** 綁定浮字工廠的畫面依賴。各場景分別建立及釋放實例。 */
export function bindPageDamageNumberOptions(layers: ReturnType<typeof bindBattleDamageNumbers>) {
  const { BattleDamageNumbers } = layers;

  /** 將正式頁的浮字實作接到戰場場景。場景負責釋放建立的實例。 */
  const pageDamageNumberOptions: BattleSceneDamageNumberOptions = {
    create: (scene, manifest, heightAt, criticalOnOverlay, batches) =>
      new BattleDamageNumbers(scene, manifest, heightAt, criticalOnOverlay, batches),
    color: damageNumberColor,
  };

  return { pageDamageNumberOptions };
}
