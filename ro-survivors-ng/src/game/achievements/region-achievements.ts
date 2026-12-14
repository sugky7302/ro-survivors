import type { AchievementDefinition } from './achievement.types';

/** 僅正式洛陽場次累計區域擊殺，不讓塔樓或競技場同名首領解鎖限定造型。 */
export const REGION_ACHIEVEMENTS = [
  { id: 'lantern_watch', category: 'bosses', points: 2, goal: 1, reward: 2206,
    name: 'achievement.lantern.watch', description: 'achievement.lantern.watchGoal', vars: {},
    measure: { kind: 'kills', ids: ['louyang:bacsojin'] } },
  { id: 'lantern_snake', category: 'bosses', points: 2, goal: 1, reward: 5312,
    name: 'achievement.lantern.snake', description: 'achievement.lantern.snakeGoal', vars: {},
    measure: { kind: 'kills', ids: ['louyang:dark_snake_lord'] } },
] as const satisfies readonly AchievementDefinition[];
