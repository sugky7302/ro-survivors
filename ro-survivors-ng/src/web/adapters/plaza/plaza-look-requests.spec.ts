import { expect, it, vi } from 'vitest';
import type { PlazaAppearance } from '@renderer';
import { PlazaLookRequests } from './plaza-look-requests';

it('共用相同外觀請求。失敗後可重試，較早的請求和離場後的回應都不得覆寫畫面', async () => {
  const requests = new PlazaLookRequests();
  const appearance = { body: { image: document.createElement('canvas'), data: { frames: [], actions: {} } } };
  const apply = vi.fn();
  let finish!: (value: PlazaAppearance) => void;
  const load = vi.fn<() => Promise<PlazaAppearance | null>>()
    .mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }))
    .mockResolvedValueOnce(null)
    .mockRejectedValueOnce(new Error('素材缺失'))
    .mockResolvedValue(appearance);
  const first = requests.request('mage', load, apply);
  expect(requests.request('mage', load, apply)).toBe(first);
  await requests.request('swordsman', load, apply);
  await requests.request('swordsman', load, apply);
  await requests.request('swordsman', load, apply);
  expect(load).toHaveBeenCalledTimes(4);
  finish(appearance);
  await first;
  expect(apply).toHaveBeenCalledOnce();
  const last = requests.request('mage', load, apply);
  requests.dispose();
  await last;
  await requests.request('swordsman', load, apply);
  expect(apply).toHaveBeenCalledOnce();
  expect(load).toHaveBeenCalledTimes(5);
});
