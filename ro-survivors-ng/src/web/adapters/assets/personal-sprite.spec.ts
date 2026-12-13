import { compilePersonalSprite, type PersonalSpriteSource } from './personal-sprite';

describe('個人造型圖集', () => {
  it('保留方向、鏡射、旋轉、中心點、頭部錨點以及空影格', () => {
    const pose = {
      delay: 4,
      frames: [
        { anchor: [3, -60], layers: [[-2, -64, 0, 1, 255, 255, 255, 255, 1, 1, 90]] },
        { anchor: [4, -62], layers: [[-2, -64, 0, 1, 255, 255, 255, 255, 1, 1, 90]] },
        { layers: [] },
      ],
    } as const;
    const source: PersonalSpriteSource = {
      sheet: 'example.png',
      frames: [[12, 20, 8, 14]],
      actions: Array.from({ length: 8 }, () => pose),
    };
    const { data, tiles } = compilePersonalSprite(source);
    expect(tiles).toHaveLength(1);
    expect(tiles[0]).toMatchObject({ width: 14, height: 8, mirror: true, rotation: Math.PI / 2 });
    expect(data.frames).toEqual([[0, 0, 14, 8, 9, 68]]);
    expect(data.actions['idle']).toMatchObject({
      delay: 100,
      dirs: Array.from({ length: 8 }, () => [[0, 3, -60], [0, 4, -62], -1]),
    });
  });
});
