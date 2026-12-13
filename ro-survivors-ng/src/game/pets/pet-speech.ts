/** 寵物發言（原作 class JH）。單人遊戲時寵物評論本局。
 * 來源：main-B5fPZH1M.js
 * - 常數：`BH=28, bS=.25, DH=200, NH=90, Zy=3200, vS=300, OH=62, FH=96, zH=18, HH=5, GH=28, UH=45`
 * - `start()`（開局問候，`schedule(1.2, …)`）、`hurt(e,t,s)`（低血）、`kill()`（連續擊殺）、`death()`（倒下）。
 * - `ready(){return this.g.time-this.lastAt>=BH && !this.g.player.dead && this.g.state!=="cutscene"}`。
 * - `say(e,t)` 從陣列隨機取一句，以 `aw(t, x, y, OH, 1600)` 顯示泡泡。
 */

export const PET_SPEECH = {
  /** 原作 BH=28 秒：兩句之間最短間隔。 */
  cooldownMs: 28000,
  /** 原作 bS=.25：低血量門檻。 */
  lowHpFraction: 0.25,
  /** 原作 DH=200：連續擊殺門檻。 */
  killStreakThreshold: 200,
  /** 原作 NH=90 秒：連續擊殺台詞之間最短間隔。 */
  streakCooldownMs: 90000,
  /** 原作 OH=62：泡泡抬升。 */
  bubbleLift: 62,
  /** 原作 aw 的持續時間。 */
  bubbleDurationMs: 1600,
  /** 原作 vS=300：淡出時間。 */
  bubbleFadeMs: 300,
  /** 原作 zH=18 / HH=5 / GH=28 / UH=45：表情索引。 */
  greetingEmote: 18,
  hurtEmote: 5,
  deathEmote: 28,
  streakEmote: 45,
} as const;

/** 原作 VH()：開局問候。 */
export const PET_GREETING_LINES = [
  'battle.petSpeech.hereWeGo',
  'battle.petSpeech.iVeGotYourBackWellILlWatchIt',
  'battle.petSpeech.areThereSnacksAtTheEnd',
  'battle.petSpeech.smellsLikeLootToday',
] as const;

/** 原作 WH()：低血量。 */
export const PET_HURT_LINES = [
  'battle.petSpeech.heyTheyReHittingYou',
  'battle.petSpeech.aPotionMaybe',
  'battle.petSpeech.runRun',
  'battle.petSpeech.donTLeaveMeHereAlone',
] as const;

/** 原作 XH()：倒下。 */
export const PET_DEATH_LINES = [
  'battle.petSpeech.noooWhoSGoingToFeedMeNow',
  'battle.petSpeech.iLlSaveYouASpotInProntera',
  'battle.petSpeech.theNextOneWillGoBetterForSure',
  'battle.petSpeech.wasThatPartOfThePlan',
] as const;

/** 原作 YH()：連續擊殺。 */
export const PET_STREAK_LINES = [
  'battle.petSpeech.unstoppable',
  'battle.petSpeech.thatSItAgain',
  'battle.petSpeech.notAScratchShowOff',
  'battle.petSpeech.youReSoGoodAtThis',
] as const;

/** 原作 KH：各寵物種的 RO 音效（開局問候播放）。 */
export const PET_SPEECH_SOUNDS: Readonly<Record<string, string>> = {
  poring: 'poring_move', drops: 'poring_move', poporing: 'poring_move', angeling: 'poring_move',
  mastering: 'poring_move', lunatic: 'lunatic_attack', picky: 'picky_hop', savage_babe: 'savage_babe_move',
  baby_desert_wolf: 'desert_wolf_b_stand', rocker: 'metaller_step1', whisper: 'whisper_move', spore: 'spore_move1',
  poison_spore: 'spore_move1', dokebi: 'dokebi_move', munak: 'munak_stand', bon_gun: 'bon_gun_stand',
  hyegun: 'bon_gun_stand', sohee: 'sohee_stand', nine_tail: 'nine_tail_move', cat_o_nine_tail: 'moonlight_move',
  moonlight: 'moonlight_move', willow: 'elder_wilow_attack', familiar: 'farmiliar_stand1',
};

export interface PetSpeechState {
  lastAtMs: number;
  lastStreakAtMs: number;
  streak: number;
}

export interface PetSpeechEvent {
  readonly textKey: string;
  readonly emote: number;
  /** 開局問候時播放的寵物 RO 音效（原作 KH[petType]）。 */
  readonly sound?: string;
}

export function createPetSpeechState(): PetSpeechState {
  return { lastAtMs: -1_000_000_000, lastStreakAtMs: -1_000_000_000, streak: 0 };
}

function pickLine(lines: readonly string[], rng: () => number): string {
  return lines[Math.floor(rng() * lines.length)]!;
}

/** 原作 ready()：冷卻已過、玩家活著、非過場。 */
export function petSpeechReady(state: PetSpeechState, nowMs: number, playerDead: boolean, inCutscene: boolean): boolean {
  return nowMs - state.lastAtMs >= PET_SPEECH.cooldownMs && !playerDead && !inCutscene;
}

/** 原作 start()：開局問候（無冷卻限制，僅檢查存活）。 */
export function petSpeechGreeting(
  state: PetSpeechState,
  nowMs: number,
  playerDead: boolean,
  rng: () => number,
  sound?: string,
): PetSpeechEvent | null {
  if (playerDead) return null;
  state.lastAtMs = nowMs;
  return { textKey: pickLine(PET_GREETING_LINES, rng), emote: PET_SPEECH.greetingEmote, ...(sound ? { sound } : {}) };
}

/** 原作 hurt(e,t,s)：血從 ≥25% 掉到 <25%（仍活著）且冷卻已過。 */
export function petSpeechHurt(
  state: PetSpeechState,
  beforeHp: number,
  afterHp: number,
  maxHp: number,
  nowMs: number,
  rng: () => number,
): PetSpeechEvent | null {
  state.streak = 0;
  const threshold = maxHp * PET_SPEECH.lowHpFraction;
  if (afterHp > 0 && afterHp < threshold && beforeHp >= threshold && petSpeechReady(state, nowMs, false, false)) {
    state.lastAtMs = nowMs;
    return { textKey: pickLine(PET_HURT_LINES, rng), emote: PET_SPEECH.hurtEmote };
  }
  return null;
}

/** 原作 kill()：累積 200 擊且冷卻／連續擊殺間隔已過才發言。 */
export function petSpeechKill(state: PetSpeechState, nowMs: number, rng: () => number): PetSpeechEvent | null {
  state.streak += 1;
  if (state.streak < PET_SPEECH.killStreakThreshold) return null;
  if (!petSpeechReady(state, nowMs, false, false)) return null;
  if (nowMs - state.lastStreakAtMs < PET_SPEECH.streakCooldownMs) return null;
  state.streak = 0;
  state.lastStreakAtMs = nowMs;
  state.lastAtMs = nowMs;
  return { textKey: pickLine(PET_STREAK_LINES, rng), emote: PET_SPEECH.streakEmote };
}

/** 原作 death()：倒下時發言（無冷卻限制）。 */
export function petSpeechDeath(state: PetSpeechState, nowMs: number, rng: () => number): PetSpeechEvent {
  state.lastAtMs = nowMs;
  return { textKey: pickLine(PET_DEATH_LINES, rng), emote: PET_SPEECH.deathEmote };
}
