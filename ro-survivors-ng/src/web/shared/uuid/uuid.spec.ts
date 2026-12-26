import { afterEach, describe, expect, it, vi } from 'vitest';
import { createUuidV4 } from './index';

afterEach(() => vi.unstubAllGlobals());

describe('createUuidV4', () => {
  it('優先使用瀏覽器的 randomUUID', () => {
    const id = '00000000-0000-4000-8000-000000000000';
    const randomUUID = vi.fn(() => id);
    const getRandomValues = vi.fn();
    vi.stubGlobal('crypto', { randomUUID, getRandomValues });

    expect(createUuidV4()).toBe(id);
    expect(randomUUID).toHaveBeenCalledOnce();
    expect(getRandomValues).not.toHaveBeenCalled();
  });

  it('缺少 randomUUID 時仍產生格式正確且不重複的 UUID v4', () => {
    vi.stubGlobal('crypto', { getRandomValues: crypto.getRandomValues.bind(crypto) });

    const ids = Array.from({ length: 128 }, () => createUuidV4());

    for (const id of ids) {
      expect(id).toMatch(/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/);
    }
    expect(new Set(ids).size).toBe(ids.length);
  });
});
