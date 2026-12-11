import type { BattleSceneDamageNumberOptions } from '@widgets/battle-arena';
import { BattleDamageNumbers } from './battle-damage-numbers';
import { damageNumberColor } from './critical-number-style';

/** 將正式頁的浮字實作接到戰場場景。場景負責釋放建立的實例。 */
export const pageDamageNumberOptions: BattleSceneDamageNumberOptions = {
  create: (scene, manifest, heightAt, criticalOnOverlay, batches) =>
    new BattleDamageNumbers(scene, manifest, heightAt, criticalOnOverlay, batches),
  color: damageNumberColor,
};
