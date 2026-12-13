import { describe, expect, it } from 'vitest';

import { DEFAULT_CHARACTER_LOOK } from '../characters/character.rules';
import { normalizeAccountStash } from '../inventory/account-stash';
import { JobId } from '../jobs/job.constants';
import { buyCollectionOffer, listCollectionOffers } from './armory.rules';

describe('武器商人收藏商店', () => {
  const knight = { job: JobId.Swordsman, promotion: JobId.Knight, look: DEFAULT_CHARACTER_LOOK };
  const assassin = { job: JobId.Thief, promotion: JobId.Assassin, look: DEFAULT_CHARACTER_LOOK };

  it('依職業顯示拳刃，扣款後放入可交易的第 1 階普通裝備', () => {
    expect(listCollectionOffers(knight, 'gear').some(({ id }) => id === 1252)).toBe(false);
    const offer = listCollectionOffers(assassin, 'gear').find(({ id }) => id === 1252)!;
    const stash = normalizeAccountStash({ kafra: offer.price });
    const purchased = buyCollectionOffer(stash, assassin, offer);
    expect(purchased).toMatchObject({ kafra: 0, inventory: [{ itemId: 1252, tier: 1, quality: 0 }] });
    expect(purchased!.inventory[0].owner).toBeUndefined();
    expect(stash.inventory).toHaveLength(0);
    expect(buyCollectionOffer(stash, knight, offer)).toBeNull();
  });

  it('購買卡片只更新點數與卡片，不接受過期報價', () => {
    const offer = listCollectionOffers(knight, 'card')[0];
    const stash = normalizeAccountStash({ kafra: offer.price, cards: { [offer.id]: 1 } });
    expect(buyCollectionOffer(stash, knight, offer)).toMatchObject({
      kafra: 0, inventory: [], cards: { [offer.id]: 2 },
    });
    expect(buyCollectionOffer(stash, knight, { ...offer, price: offer.price - 1 })).toBeNull();
  });
});
