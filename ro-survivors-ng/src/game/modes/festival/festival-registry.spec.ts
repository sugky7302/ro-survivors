import { describe, expect, it } from 'vitest';
import { resolveFestivalActivity } from '../../stages/gameplay-registry';

describe('節慶掛接', () => {
  it('洛陽、競技場和塔共用招式，只有洛陽掛接儀式', () => {
    const louyang = resolveFestivalActivity('louyang');
    const arena = resolveFestivalActivity('mvp_arena');
    expect(louyang?.startBossAtom).toBeTypeOf('function');
    expect(arena?.startBossAtom).toBe(louyang?.startBossAtom);
    expect(resolveFestivalActivity('endless')).toBe(arena);
    expect(louyang?.rare?.initialize(1, true)).toMatchObject({ position: null });
    expect(louyang?.rare?.initialize(1, false)).toBeUndefined();
    expect(arena?.rare).toBeUndefined();
    expect(resolveFestivalActivity('prontera')).toBeUndefined();
    expect(resolveFestivalActivity('festival')).toBeUndefined();
  });
});
