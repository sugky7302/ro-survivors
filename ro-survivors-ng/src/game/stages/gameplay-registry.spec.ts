import { describe, expect, it } from 'vitest';
import { gameplayStages, stageRegistry } from './gameplay-registry';
import { listStages } from './stage.rules';
import { SPECIAL_STAGES } from './stages.catalog';

describe('單局關卡註冊', () => {
  it('一般、擴充與特殊入口都能解析，別名沿用同一份規則', () => {
    const ids = new Set([...listStages(true).map(stage => stage.id), ...Object.keys(SPECIAL_STAGES)]);
    expect(new Set(gameplayStages.flatMap(stage => [stage.id, ...stage.aliases ?? []]))).toEqual(ids);
    for (const id of ids) expect(stageRegistry.resolve(id), id).toBeDefined();
    expect(stageRegistry.resolve('sunken_story')).toBe(stageRegistry.resolve('sunken'));
    expect(stageRegistry.resolve('alb2trea')).toBeUndefined();
  });

  it('只有金字塔接手獨立圖騰脈衝，其他場地保留共用排程', () => {
    expect(gameplayStages.filter(stage => stage.spawning?.tickTotems).map(stage => stage.id)).toEqual(['pyramid']);
  });
});
