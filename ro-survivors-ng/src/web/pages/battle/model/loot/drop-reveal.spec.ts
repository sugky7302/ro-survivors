import { describe, expect, it } from 'vitest';
import { localeFixtureTranslator, useLocaleFixtures } from '@web/adapters/locale/testing';
import { buildDropRevealItemView } from './drop-reveal';
import { MOCK_MANIFEST } from '@web/ui/arena-panels/testing';

useLocaleFixtures();

describe('掉落揭曉', () => {
  it('buildDropRevealItemView 正確組裝 gear / card / egg 三種揭曉檢視', () => {
    const gearView = buildDropRevealItemView(
      {
        type: 'drop_reveal',
        id: 'drop_1',
        kind: 'gear',
        itemId: 1104,
        quality: 4,
        tier: 1,
        affixes: [{ stat: 'str', value: 3 }, { stat: 'crit', value: 0.0005 }],
      },
      MOCK_MANIFEST,
      localeFixtureTranslator('es'),
    );
    expect(gearView).toMatchObject({
      id: 'drop_1',
      nameKey: 'equipment.1104.name',
      name: 'Falchion of Strength',
      kind: 'gear',
      quality: 4,
    });
    expect(gearView.gearTooltip?.body?.gearItemId).toBe(1104);
    expect(gearView.gearTooltip?.body?.lines).toContain('◇ +3 STR');
    expect(gearView.gearTooltip?.body?.detailFooter?.rows.filter(({ shape }) => shape === 'card').length).toBeGreaterThan(0);

    const cardView = buildDropRevealItemView(
      { type: 'drop_reveal', id: 'card_1', kind: 'card', itemId: 4001, quality: 2 },
      MOCK_MANIFEST,
    );
    expect(cardView).toMatchObject({
      id: 'card_1',
      nameKey: 'card.4001.name',
      kind: 'card',
      quality: 2,
      artUrl: 'assets/cards/4001.png',
      iconUrl: 'assets/icons/card.png',
    });
    expect((cardView.details?.length ?? 0) > 0).toBe(true);

    const eggView = buildDropRevealItemView(
      { type: 'drop_reveal', id: 'egg_1', kind: 'egg', itemId: 9001, quality: 3 },
      MOCK_MANIFEST,
    );
    expect(eggView).toMatchObject({
      id: 'egg_1',
      nameKey: 'Poring Egg',
      kind: 'egg',
      quality: 3,
      iconUrl: 'assets/items/9001.png',
    });
  });
});
