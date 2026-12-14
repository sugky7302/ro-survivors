import {
  removeGearSafely, type AccountStash, type EquipmentReference, type GearInstance,
} from '../../inventory/account-stash';
import { BASE_LIMITS, isBaseProgress } from '../base-progress';
import { getEquipmentById } from '../equipment.rules';
import type { GearAffix } from '../equipment.types';
import { ForgeQuality } from '../forge.constants';
import { isExaltedAffix, isImprint, type Imprint } from '../imprint';

/** 預覽與提交都使用目前角色與其他穿戴者，防止跨角色消耗。 */
export interface Workshop {
  readonly stash: AccountStash;
  readonly owner: EquipmentReference;
  readonly others: readonly EquipmentReference[];
}

/** 驗證唯一實例、鑑定、保護與持有狀態，舊版裝備不能參與。 */
function eligible({ stash, owner, others }: Workshop, gear: GearInstance): boolean {
  return !!gear.uid && stash.inventory.includes(gear) && stash.inventory.filter(item => item.uid === gear.uid).length === 1 &&
    isBaseProgress(gear.baseProgress) && !gear.unid && !gear.safe && !gear.forge && !gear.qualityUpgrade &&
    !gear.jewels?.some(Boolean) && !!getEquipmentById(gear.itemId) && (!gear.owner || gear.owner === owner.id) &&
    !others.some(ref => ref.id !== owner.id && Object.values(ref.equipped).includes(gear.uid));
}

/** 預覽已卸下且未嫁接的 MVP 崇高紫裝。任一崇高欄無效時不允許部分萃取。 */
export function previewImprints(context: Workshop, gear: GearInstance): Imprint[] {
  if (gear.mvpOrigin !== 'exalted' || gear.quality !== ForgeQuality.Epic || !eligible(context, gear) ||
      Object.values(context.owner.equipped).includes(gear.uid) || gear.baseProgress?.tier !== 3 ||
      context.stash.imprints?.some(mark => mark.sourceUid === gear.uid)) return [];
  const affixes = (gear.affixes ?? []) as readonly GearAffix[];
  if (affixes.length > BASE_LIMITS[3].affixes || affixes.some(affix => !affix || affix.graft ||
      ((affix.tier ?? 1) > 5 && !isExaltedAffix(affix)))) return [];
  const candidates = affixes.flatMap((affix, index) => isExaltedAffix(affix)
    ? [{ id: gear.uid + ':' + index, sourceUid: gear.uid, affix }] : []);
  return candidates.length <= 2 ? candidates : [];
}

/** 每條崇高各發一枚印記，同步退還卡片與符文。任一欄位無效或重送時整筆失敗。 */
export function extractImprints(context: Workshop, gear: GearInstance): AccountStash | undefined {
  const options = previewImprints(context, gear);
  if (!options.length) return;
  const { stash, owner, others } = context;
  const removal = removeGearSafely(stash, gear.uid, owner.id, [owner, ...others]);
  if (!removal.ok) return;
  const runes = { ...stash.runes };
  for (const rune of gear.runes ?? []) {
    if (!rune) continue;
    const amount = (Object.hasOwn(runes, rune) ? runes[rune]! : 0) + 1;
    if (!Number.isSafeInteger(amount)) return;
    Object.defineProperty(runes, rune, { value: amount, writable: true, enumerable: true, configurable: true });
  }
  return { ...removal.stash, runes, imprints: [...(stash.imprints ?? []), ...options] };
}

/** 嫁接只覆蓋既有欄位。列出被覆蓋詞綴、新詞綴與剩餘 FP。 */
export function graftChoices(context: Workshop, gear: GearInstance, mark: Imprint) {
  const base = gear.baseProgress;
  const marks = context.stash.imprints;
  if (base?.tier !== 3 || base.fp < 3 || !eligible(context, gear) || gear.mvpOrigin === 'exalted' ||
      !marks?.includes(mark) || !isImprint(mark) || marks.filter(m => m.id === mark.id).length !== 1 ||
      context.stash.inventory.some(item => item.uid === mark.sourceUid)) return [];
  const affixes = (gear.affixes ?? []) as readonly GearAffix[];
  if (affixes.length > BASE_LIMITS[3].affixes || affixes.some(a => !a || typeof a.stat !== 'string')) return [];
  const after = { ...mark.affix, graft: mark.id };
  return affixes.flatMap((before, index) => {
    if (affixes.some((a, i) => i !== index && (a.graft || a.stat === after.stat))) return [];
    if (!before.graft && (before.tier ?? 1) > 5) return [];
    return [{ before, after, index, fp: base.fp - 3 }];
  });
}

/** 重新核對預覽的裝備和印記。每次扣除三點 FP 與新印記，覆蓋時不退舊印記。 */
export function graftImprint(
  context: Workshop, gear: GearInstance, mark: Imprint, index: number,
): AccountStash | undefined {
  const quote = graftChoices(context, gear, mark).find(entry => entry.index === index);
  if (!quote || !gear.baseProgress) return;
  const affixes = [...(gear.affixes ?? [])];
  affixes[index] = quote.after;
  const updated = { ...gear, affixes, baseProgress: { ...gear.baseProgress, fp: quote.fp } };
  const { stash } = context;
  return { ...stash, inventory: stash.inventory.map(item => item === gear ? updated : item),
    imprints: stash.imprints!.filter(entry => entry !== mark) };
}
