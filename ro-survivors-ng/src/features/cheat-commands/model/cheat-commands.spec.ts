import { expect, it } from 'vitest';
import { CHEAT_USAGE, parseCheatCommand } from './cheat-commands';

it.each([
  ['help', '/help'], ['lv', '/lv 50'], ['exp', '/exp 1000'], ['zeny', '/zeny 10000'],
  ['hp', '/hp'], ['god', '/god'], ['kill', '/kill'], ['spawn', '/spawn poring 3 elite'],
  ['boss', '/boss'], ['skill', '/skill firebolt 5'], ['item', '/item 1104 2'], ['card', '/card 4001'],
  ['stat', '/stat str 50'], ['time', '/time 5:12'], ['speed', '/speed 3x'], ['levelup', '/levelup'],
  ['chest', '/chest'], ['crit', '/crit 250%'], ['double', '/double 300%'],
])('解析指令 %s 並拒絕多餘參數', (name, input) => {
  expect(parseCheatCommand(input, true)).toMatchObject(name === 'help'
    ? { kind: 'help' } : { kind: 'command', command: { kind: name } });
  expect(parseCheatCommand(`${input} extra extra extra`, true)).toEqual({ kind: 'usage', usage: CHEAT_USAGE[name as keyof typeof CHEAT_USAGE] });
  expect(parseCheatCommand(input, false)).toEqual({ kind: 'disabled' });
});

it('處理大小寫、百分比和時間，並拒絕越界或未知的命令', () => {
  expect(parseCheatCommand('/SpAwN poring boss', true)).toEqual({ kind: 'command', command: { kind: 'spawn', id: 'poring', count: 1, variant: 'boss' } });
  expect(parseCheatCommand('/time 5:12', true)).toMatchObject({ command: { amount: 312 } });
  for (const command of ['/spawn poring 301', '/spawn poring elite elite', '/crit 1001%', '/time 1:60', '/lv 0', '/speed 1e3']) {
    expect(parseCheatCommand(command, true).kind).toBe('usage');
  }
  expect(parseCheatCommand('/constructor', true)).toEqual({ kind: 'unknown', name: 'constructor' });
});
