import { GEM_PICKUP_SFX, ZENY_PICKUP_SFX, type BattleEvent } from '@game';
import { resolveManifestSoundUrl, type AssetManifest } from '../../assets';
import type { GameAudio } from '../game-audio';
import { CRITICAL_HIT_SFX, criticalHitSoundUrls, ROOM_ROD_CAST_SFX, ROOM_SWORD_HIT_SOUND, TALENT_IMPACT_SFX } from './battle-audio';
import type { CumulativeHitPitch } from './cumulative-hit-pitch';

/** 一次呈現所需的播放能力。輸入事件保留物件身分，供連擊依施放群組配對。 */
interface BattleAudioFrame {
  readonly player: Pick<GameAudio, 'playSfx' | 'muted'>;
  readonly manifest?: Pick<AssetManifest, 'sounds'> | null;
  readonly pitch: CumulativeHitPitch;
  readonly pitchEnabled: boolean;
  readonly playerImpact: boolean;
  readonly critical: boolean;
  readonly roomTrial?: boolean;
  readonly random?: () => number;
  readonly audibleAtMs?: number;
  readonly impactAtMs?: number;
  readonly allowLateTalentImpact?: boolean;
  readonly maxDurationMs?: number;
  readonly signal?: AbortSignal;
}

/** 從瀏覽器取得音效專用亂數，不消耗模擬或重播的亂數序列。 */
function audioRandom(): number {
  return globalThis.crypto.getRandomValues(new Uint32Array(1))[0]! / 0x100000000;
}

/** 每批只播放一次玩家受擊、暴擊與試玩手杖出手聲。其餘音效依事件順序播放。 */
export function playBattleAudio(events: readonly BattleEvent[], frame: BattleAudioFrame): void {
  const { player, manifest, pitch, pitchEnabled, playerImpact, critical, random = audioRandom } = frame;
  // 靜音時仍累計連擊段數，恢復播放後沿用當局音高。
  const hitRates = pitch.collect(events, pitchEnabled);
  const timing = frame.audibleAtMs === undefined ? undefined : { audibleAtMs: frame.audibleAtMs, maxDurationMs: frame.maxDurationMs, signal: frame.signal };
  if (player.muted) return;
  if (playerImpact) {
    void player.playSfx('battle/player-impact.wav', { volume: 0.45, limit: 1 }).catch(() => undefined);
  }
  if (critical) {
    const urls = criticalHitSoundUrls(manifest);
    void player.playSfx(urls[Math.floor(random() * urls.length)], { ...CRITICAL_HIT_SFX.options, ...timing }).catch(() => undefined);
  }
  // 光球可能在命中前失去目標。依施放事件播放出手聲，命中時仍由遊戲送出撞擊聲。
  if (frame.roomTrial && manifest && events.some(event => event.type === 'skill_cast' && event.skillId === 'atk_rod')) {
    const url = resolveManifestSoundUrl(manifest, ROOM_ROD_CAST_SFX.sound);
    if (url) void player.playSfx(url, ROOM_ROD_CAST_SFX.options).catch(() => undefined);
  }
  // 試玩劍士沿用近戰接觸事件。解碼或裝置輸出延遲時仍讓同一聲起音，保留換局取消與批次去重。
  const roomSwordHit = frame.roomTrial && timing && events.some(event =>
    event.type === 'damage' && !event.isPlayerTarget && event.skillId === 'atk_sword');
  const contactSounds = timing ? new Set<string>() : undefined;
  let gems = 0;
  let coins = 0;
  for (const event of events) {
    if (event.type !== 'sfx') continue;
    const gem = event.sound === GEM_PICKUP_SFX.sound && event.minIntervalMs === GEM_PICKUP_SFX.minIntervalMs;
    const coin = event.sound === ZENY_PICKUP_SFX.sound && event.minIntervalMs === ZENY_PICKUP_SFX.minIntervalMs;
    if ((gem && gems >= GEM_PICKUP_SFX.limit) || (coin && coins >= ZENY_PICKUP_SFX.limit)) continue;
    const impactById: Readonly<Record<string, string | undefined>> = TALENT_IMPACT_SFX;
    const impact = impactById[event.sound];
    const url = impact ?? (manifest && resolveManifestSoundUrl(manifest, event.sound));
    if (!url || contactSounds?.has(url)) continue;
    contactSounds?.add(url);
    if (gem) gems++;
    if (coin) coins++;
    const voiceKey = gem ? 'gem-pickup' : coin ? 'zeny-pickup' : event.voiceKey;
    const playbackRate = hitRates?.get(event);
    // 騎士沿用近戰預留影格，提早送交音訊裝置補償緩衝。其他樣板沿用各自的落點。
    const knight = event.sound === 'talentTridentImpact' || event.sound === 'talentIronwallImpact';
    const impactTiming = impact && frame.impactAtMs !== undefined
      ? { audibleAtMs: knight ? frame.audibleAtMs : frame.impactAtMs, signal: frame.signal,
          ...((knight || frame.allowLateTalentImpact) && { allowLateStart: true }) } : undefined;
    void player.playSfx(url, {
      volume: event.volume ?? 1,
      ...(frame.signal && { signal: frame.signal }),
      ...(impactTiming ?? timing),
      ...(roomSwordHit && event.sound === ROOM_SWORD_HIT_SOUND && { allowLateStart: true }),
      ...(timing && event.afterContactMs !== undefined && { audibleAtMs: timing.audibleAtMs + event.afterContactMs }),
      ...(playbackRate !== undefined ? { playbackRate } : {}),
      ...(voiceKey !== undefined ? { voiceKey } : {}),
      ...(timing ? { limit: Math.min(2, event.limit ?? 2) } : event.limit !== undefined ? { limit: event.limit } : {}),
      ...(event.minIntervalMs !== undefined ? { minIntervalMs: event.minIntervalMs } : {}),
    }).catch(() => undefined);
  }
}
