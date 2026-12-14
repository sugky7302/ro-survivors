import {
  StrAssetLoader, sampleStrAnimation, sampleStrLayer, strAnimationDuration, type AssetManifest,
  type StrAnimationData, type StrLayer,
} from '@web/adapters/assets';

const SAMPLE_LAYER: StrLayer = {
  tex: ['t0.png', 't1.png', 't2.png'],
  keys: [
    {
      f: 0,
      t: 0,
      pos: [320, 320],
      xy: [-20, 20, -20, 20, -10, -10, 10, 10],
      a: 0,
      c: [255, 128, 64, 255],
      af: 0,
      add: true,
    },
    {
      f: 0,
      t: 1,
      pos: [2, -1],
      xy: [0, 0, 0, 0, 0, 0, 0, 0],
      a: 18,
      c: [0, 0, 0, -25.5],
      ani: 3,
      d: 0.5,
    },
    {
      f: 10,
      t: 0,
      pos: [340, 310],
      xy: [-20, 20, -20, 20, -10, -10, 10, 10],
      a: 180,
      c: [255, 128, 64, 0],
      af: 0,
    },
  ],
};

const SAMPLE_STR: StrAnimationData = {
  fps: 60,
  maxKey: 10,
  layers: [SAMPLE_LAYER],
};

const SAMPLE_MANIFEST: AssetManifest = {
  sprites: {},
  icons: {},
  sounds: {},
  bgm: {},
  maps: {},
  characters: { bodies: {}, heads: { m: {}, f: {} } },
  items: {},
  cards: {},
  equipment: { headgear: {}, weapons: {}, shields: {}, dual: {} },
  carts: [],
  str: { str_meteor1: 'str/str_meteor1/str.json' },
  fxTextures: {},
};

describe('assets/str-animation', () => {
  it('依基準影格與增量影格取樣位置、旋轉、透明度與循環貼圖索引', () => {
    const poseAt4 = sampleStrLayer(SAMPLE_LAYER, 4);
    expect(poseAt4).not.toBeNull();
    expect(poseAt4?.x).toBeCloseTo(8);
    expect(poseAt4?.y).toBeCloseTo(-4);
    expect(poseAt4?.width).toBe(40);
    expect(poseAt4?.height).toBe(20);
    expect(poseAt4?.texture).toBe(2); // 4 * 0.5 = 2
    expect(poseAt4?.additive).toBe(true);
    expect(poseAt4?.visible).toBe(true);

    // 超過最後基準影格（無增量）回傳 null
    expect(sampleStrLayer(SAMPLE_LAYER, 12)).toBeNull();
  });

  it('計算 STR 總播放時間與依秒數取樣全部圖層', () => {
    expect(strAnimationDuration(SAMPLE_STR)).toBeCloseTo(10 / 60);
    const poses = sampleStrAnimation(SAMPLE_STR, 4 / 60);
    expect(poses).toHaveLength(1);
    expect(poses[0]?.texture).toBe(2);
  });

  it('預載 str.json 時不下載貼圖，按需載入時對併發請求與重複貼圖去重', async () => {
    let fetchCount = 0;
    const loadedUrls: string[] = [];

    const loader = new StrAssetLoader(
      async () => {
        fetchCount++;
        return { ok: true, status: 200, json: async () => SAMPLE_STR };
      },
      async (url) => {
        loadedUrls.push(url);
        return { src: url } as HTMLImageElement;
      },
    );

    const meta = await loader.preloadMetadata(SAMPLE_MANIFEST, 'str_meteor1');
    expect(fetchCount).toBe(1);
    expect(loadedUrls).toHaveLength(0);
    expect(meta.textureUrls[0]).toEqual([
      'assets/str/str_meteor1/t0.png',
      'assets/str/str_meteor1/t1.png',
      'assets/str/str_meteor1/t2.png',
    ]);

    const [anim1, anim2] = await Promise.all([
      loader.loadAnimation(SAMPLE_MANIFEST, 'str_meteor1'),
      loader.loadAnimation(SAMPLE_MANIFEST, 'str_meteor1'),
    ]);
    expect(anim1).toBe(anim2);
    expect(fetchCount).toBe(1);
    expect(loadedUrls).toEqual([
      'assets/str/str_meteor1/t0.png',
      'assets/str/str_meteor1/t1.png',
      'assets/str/str_meteor1/t2.png',
    ]);
  });

  it('播放未載入的 STR 特效時按需載入貼圖，重複觸發不產生重複網路請求', async () => {
    let fetchCount = 0;
    let imageLoads = 0;
    const loader = new StrAssetLoader(
      async () => {
        fetchCount++;
        return { ok: true, status: 200, json: async () => SAMPLE_STR };
      },
      async (url) => {
        imageLoads++;
        return { src: url } as HTMLImageElement;
      },
    );

    // 第一次：按需載入 str.json 與貼圖。
    await loader.loadAnimation(SAMPLE_MANIFEST, 'str_meteor1');
    expect(fetchCount).toBe(1);
    expect(imageLoads).toBe(3);

    // 第二次：同一特效重複觸發，命中快取，不發起任何新請求。
    await loader.loadAnimation(SAMPLE_MANIFEST, 'str_meteor1');
    await loader.loadAnimation(SAMPLE_MANIFEST, 'str_meteor1');
    expect(fetchCount).toBe(1);
    expect(imageLoads).toBe(3);
  });
});
