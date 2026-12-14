import { z } from 'zod';
import { HuntLevel, DifficultyPace, DifficultySliderKey, Tier3ModifierKey } from './difficulty.constants';

const multiplier = z.number().positive();
const slider = z.strictObject({
  key: z.enum(DifficultySliderKey),
  name: z.string().regex(/^settings\.difficulty\.slider\.[a-zA-Z0-9]+$/),
  min: multiplier,
  max: multiplier,
  soloMax: multiplier,
}).refine(({ min, max, soloMax }) => min <= max && max <= soloMax, '滑桿最低值、上限與單機上限必須依序遞增。').readonly();
const modifier = z.strictObject({
  key: z.enum(Tier3ModifierKey),
  bit: z.union([z.literal(1), z.literal(2), z.literal(4), z.literal(8)]),
  name: z.string().regex(/^settings\.difficulty\.modifier\.[a-zA-Z0-9]+\.name$/),
  desc: z.string().regex(/^settings\.difficulty\.modifier\.[a-zA-Z0-9]+\.description$/),
}).readonly();
const preset = z.record(z.enum(DifficultySliderKey), multiplier).readonly();
const pace = z.union([z.literal(DifficultyPace.Normal), z.literal(DifficultyPace.Double), z.literal(DifficultyPace.Triple)]);

/** 難度滑桿的預設顯示 key 及允許的倍率範圍。 */
export type DifficultySliderDefinition = z.infer<typeof slider>;

/** Tier 3 難度詞條、遮罩位元與介面文字 key。 */
export type Tier3ModifierDefinition = z.infer<typeof modifier>;

/** 驗證難度滑桿、Tier 3 詞條、預設值與計算常數。 */
export default z.strictObject({
  $schema: z.literal('./difficulty.schema.json'),
  $source: z.string().min(1),
  huntLevels: z.record(z.enum(Object.values(HuntLevel).filter(id => id !== HuntLevel.Custom)), preset),
  huntCaps: z.strictObject({ exp: multiplier, gear: multiplier, jewel: multiplier, card: multiplier }),
  sliders: z.array(slider).length(Object.keys(DifficultySliderKey).length).readonly(),
  modifiers: z.array(modifier).length(Object.keys(Tier3ModifierKey).length).readonly(),
  settings: z.strictObject({
    defaults: preset,
    easyPreset: preset,
    paceOptions: z.array(pace).readonly(),
    pickRange: z.strictObject({ min: multiplier, max: multiplier }).readonly(),
    maxSoloRewardMult: multiplier,
    tier3StepBonus: multiplier,
    tier3MinStageTier: z.number().int().positive(),
    easyRewardFactor: multiplier,
    bankCap: z.number().int().positive(),
  }).readonly(),
});
