import type { PetId } from './pet-catalog.data';
import type { PetSignatureDefinition } from '../pet-training-config';

// 使用者指定的單機訓練資料。D0 完成後移至 entities/pet/data。
export const PET_SIGNATURES = {
  poring: { name: 'pet.training.signature.poring', icon: 'al_heal', kind: 'heal', value: 0.025, growth: 0.005, cooldown: 20 },
  lunatic: { name: 'pet.training.signature.lunatic', icon: 'tk_run', kind: 'speed', value: 0.06, growth: 0.015, cooldown: 22, duration: 3 },
  drops: { name: 'pet.training.signature.drops', icon: 'mg_firebolt', kind: 'damage', value: 19, growth: 4, cooldown: 19, element: 'fire' },
  picky: { name: 'pet.training.signature.picky', icon: 'sm_bash', kind: 'damage', value: 18, growth: 4, cooldown: 18, element: 'neutral' },
  savage_babe: { name: 'pet.training.signature.savage_babe', icon: 'sm_endure', kind: 'shield', value: 0.035, growth: 0.0075, cooldown: 23 },
  baby_desert_wolf: { name: 'pet.training.signature.baby_desert_wolf', icon: 'tk_run', kind: 'speed', value: 0.07, growth: 0.015, cooldown: 23, duration: 3 },
  rocker: { name: 'pet.training.signature.rocker', icon: 'al_heal', kind: 'heal', value: 0.03, growth: 0.005, cooldown: 22 },
  familiar: { name: 'pet.training.signature.familiar', icon: 'al_decreaseagi', kind: 'slow', value: 0.16, growth: 0.035, cooldown: 22, duration: 2.5 },
  mastering: { name: 'pet.training.signature.mastering', icon: 'al_heal', kind: 'heal', value: 0.035, growth: 0.006, cooldown: 22 },
  whisper: { name: 'pet.training.signature.whisper', icon: 'mg_energycoat', kind: 'shield', value: 0.03, growth: 0.008, cooldown: 21 },
  spore: { name: 'pet.training.signature.spore', icon: 'al_decreaseagi', kind: 'slow', value: 0.19, growth: 0.03, cooldown: 23, duration: 3 },
  poison_spore: { name: 'pet.training.signature.poison_spore', icon: 'as_enchantpoison', kind: 'damage', value: 22, growth: 4, cooldown: 23, element: 'poison' },
  poporing: { name: 'pet.training.signature.poporing', icon: 'mg_napalmbeat', kind: 'damage', value: 21, growth: 4, cooldown: 21, element: 'poison' },
  smokie: { name: 'pet.training.signature.smokie', icon: 'tk_run', kind: 'speed', value: 0.075, growth: 0.0125, cooldown: 24, duration: 3.5 },
  dokebi: { name: 'pet.training.signature.dokebi', icon: 'mg_firebolt', kind: 'damage', value: 23, growth: 4, cooldown: 22, element: 'fire' },
  nine_tail: { name: 'pet.training.signature.nine_tail', icon: 'mg_firebolt', kind: 'damage', value: 26, growth: 5, cooldown: 24, element: 'fire' },
  willow: { name: 'pet.training.signature.willow', icon: 'al_decreaseagi', kind: 'slow', value: 0.2, growth: 0.025, cooldown: 24, duration: 3 },
  angeling: { name: 'pet.training.signature.angeling', icon: 'al_heal', kind: 'heal', value: 0.045, growth: 0.0075, cooldown: 25 },
  munak: { name: 'pet.training.signature.munak', icon: 'mg_energycoat', kind: 'shield', value: 0.0375, growth: 0.0075, cooldown: 24 },
  bon_gun: { name: 'pet.training.signature.bon_gun', icon: 'sm_endure', kind: 'shield', value: 0.04, growth: 0.0075, cooldown: 25 },
  sohee: { name: 'pet.training.signature.sohee', icon: 'al_decreaseagi', kind: 'slow', value: 0.18, growth: 0.035, cooldown: 21, duration: 3 },
  hyegun: { name: 'pet.training.signature.hyegun', icon: 'sm_endure', kind: 'shield', value: 0.045, growth: 0.008, cooldown: 26 },
  cat_o_nine_tail: { name: 'pet.training.signature.cat_o_nine_tail', icon: 'mg_soulstrike', kind: 'damage', value: 28, growth: 5, cooldown: 25, element: 'ghost' },
  moonlight: { name: 'pet.training.signature.moonlight', icon: 'tk_run', kind: 'speed', value: 0.09, growth: 0.015, cooldown: 25, duration: 4 },
  petite: { name: 'pet.training.signature.petite', icon: 'mg_firebolt', kind: 'damage', value: 25, growth: 5, cooldown: 23, element: 'fire' },
  goblin_leader: { name: 'pet.training.signature.goblin_leader', icon: 'mc_loud', kind: 'speed', value: 0.085, growth: 0.015, cooldown: 24, duration: 3.5 },
  dark_snake_lord: { name: 'pet.training.signature.dark_snake_lord', icon: 'al_decreaseagi', kind: 'slow', value: 0.23, growth: 0.035, cooldown: 26, duration: 3 },
} satisfies Record<PetId, PetSignatureDefinition>;
