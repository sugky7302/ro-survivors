/** 個人素材獨立於原角色髮型和衣色，移除本機素材後可回復原造型。 */
export interface PersonalCosmeticSelection {
  readonly outfit?: string;
  readonly hair?: string;
  readonly hairColor?: number;
  readonly headwear?: string;
  readonly robe?: string;
}
