import { expect, it } from 'vitest';
import { legacyExpedition } from '../../testing/legacy-expedition';
import { decodeRunSnapshot, encodeRunSnapshot } from './snapshot-codec';

it('固定舊檔可重建，保留五格、兩種粉塵、散裝與已鑲嵌寶石及待選事件', () => {
  const a = legacyExpedition();
  const b = legacyExpedition();
  expect(a).toEqual(b);
  expect(a.setup.stash.inventory[0]).not.toBe(b.setup.stash.inventory[0]);
  expect([a.first.job, a.second.job, a.advanced.advancedJob]).toEqual(['swordsman', 'knight', 'lord_knight']);
  expect(a.setup.stash).toMatchObject({
    dust: 250, forgeDust: 17, jewels: { 'g.str.2': 3 },
    inventory: [{ uid: 'armor15', refine: 15, jewels: ['g.str.4'], runes: ['poringGel', 'thiefBugShell'] }],
  });
  const raw = encodeRunSnapshot(a.snapshot);
  expect(raw).toBe(encodeRunSnapshot(b.snapshot));
  const saved = decodeRunSnapshot(raw);
  expect(saved).toMatchObject({ skillDeityPending: 1, pendingLevelUps: 1, runItems: a.snapshot.runItems });
  expect(saved?.slots).toHaveLength(5);
  expect(saved?.affixLoadout?.gear[0]?.['uid']).toBe(a.second.equipped['armor']);
});
