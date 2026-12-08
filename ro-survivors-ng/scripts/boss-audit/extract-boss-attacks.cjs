#!/usr/bin/env node
// Run from ro-survivors-ng. Read bounded byte ranges from local bundles.
const fs = require('node:fs');
const path = require('node:path');
const ts = require(path.resolve('node_modules/typescript'));
const base = path.resolve('../ro-survivors-frontend-2026-12-02/build');
const mName = 'main-B5fPZH1M.js';
const sName = 'soul_linker-JI7_ZzFw.js';

function slice(name, start, end) {
  const fd = fs.openSync(path.join(base, name), 'r');
  const buffer = Buffer.alloc(end - start);
  try {
    if (fs.readSync(fd, buffer, 0, buffer.length, start) !== buffer.length) throw new Error('Short read');
  } finally { fs.closeSync(fd); }
  const source = buffer.toString('utf8');
  return {
    tree: ts.createSourceFile(name, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS),
    offset: (node) => start + Buffer.byteLength(source.slice(0, node.getStart())),
  };
}

function visit(node, fn) {
  fn(node);
  ts.forEachChild(node, (child) => visit(child, fn));
}

const prop = (obj, key) => ts.isObjectLiteralExpression(obj)
  ? obj.properties.find((p) => ts.isPropertyAssignment(p) && p.name.getText().replace(/^["']|["']$/g, '') === key)?.initializer
  : undefined;
const symbol = (node) => ts.isStringLiteralLike(node) ? node.text : node.getText();
const isFn = (node) => ts.isFunctionDeclaration(node) || ts.isFunctionExpression(node)
  || ts.isArrowFunction(node) || ts.isMethodDeclaration(node);
const isObj = (node) => node && ts.isObjectLiteralExpression(node);
const splice = (node) => node.getText().replace(/\s+/g, ' ');
const safeArgs = (node) => node.arguments ?? [];

function variables(tree) {
  const values = new Map();
  for (const statement of tree.statements) {
    if (ts.isVariableStatement(statement)) {
      for (const item of statement.declarationList.declarations) {
        if (ts.isIdentifier(item.name) && item.initializer) values.set(item.name.text, item.initializer);
      }
    } else if (ts.isFunctionDeclaration(statement) && statement.name) values.set(statement.name.text, statement);
  }
  return values;
}

const m = slice(mName, 304410, 673000);
const s = slice(sName, 2668132, 2697800);
const main = variables(m.tree);
const soul = variables(s.tree);
const select = slice(mName, 72290, 73950);
const stageOrder = [];
visit(select.tree, (node) => {
  if (!isObj(node) || !prop(node, 'id') || !prop(node, 'gsMin')) return;
  stageOrder.push(symbol(prop(node, 'id')));
});

const monsters = {};
visit(s.tree, (node) => {
  if (!ts.isCallExpression(node) || node.expression.getText() !== 'Q') return;
  const obj = node.arguments[0];
  if (!isObj(obj) || !prop(obj, 'id')) return;
  const id = symbol(prop(obj, 'id'));
  monsters[id] = { id, offset: s.offset(node) };
  for (const field of ['name', 'boss', 'level', 'hp', 'damage', 'radius', 'group', 'ranged', 'fuse', 't3']) {
    const value = prop(obj, field);
    if (value) monsters[id][field] = symbol(value);
  }
});
const throneClones = soul.get('vP').elements.map(symbol);
for (const id of throneClones) monsters[id + '_t'] = { ...monsters[id], id: id + '_t', derivedFrom: id, offset: s.offset(soul.get('vP')) };

const stages = {};
for (const entry of soul.get('u1').properties) {
  const obj = entry.initializer;
  if (!isObj(obj)) continue;
  const declared = prop(obj, 'bosses');
  const list = declared && ts.isIdentifier(declared) ? soul.get(declared.text) : declared;
  const rare = prop(obj, 'rare');
  stages[symbol(entry.name)] = {
    offset: s.offset(entry),
    bosses: list?.elements?.map((boss) => ({
      id: symbol(prop(boss, 'id')),
      time: symbol(prop(boss, 't')),
      offset: s.offset(boss),
    })) ?? [],
    rare: rare ? { id: symbol(prop(rare, 'id')), data: splice(rare), offset: s.offset(rare) } : null,
  };
}

const shapeKinds = new Set(['circle', 'ring', 'cone', 'line', 'rect']);
const structural = new Set(['ke', 'ei']);
const damageCalls = new Set(['ue', 'ti']);
const motionMethods = new Set(['schedule', 'groundWarning', 'fireWave', 'wave', 'enemyArrow', 'addZone', 'zoneDecal', 'knockback']);
const effectMethods = new Set(['summon','spawnEnemy','spawnMinion','endlessBlast','hurtPlayer','applyStatus','addBuff','onAnnounce']);
const effectFields = /^(hp|guard|guardUntil|onGuardHit|castLockUntil|stunUntil|knock|kx|ky|slowUntil|vulnUntil|hiddenUntil|speedMult|damage|attackCd|enraged|busyUntil)$/u;
const stripQuotes = (text) => text.replace(/^["']|["']$/g, '');

function value(node, env, depth = 0) {
  if (!node) return '?';
  if (depth > 6) return splice(node).slice(0, 110);
  const raw = splice(node);
  if (ts.isIdentifier(node)) {
    const binding = env.get(node.text);
    if (!binding || binding.node === node) return node.text;
    if ('literal' in binding) return String(binding.literal);
    return value(binding.node, binding.env, depth + 1);
  }
  if (ts.isNumericLiteral(node) || ts.isStringLiteralLike(node)) return raw;
  if (isObj(node) || isFn(node)) return isObj(node) ? '{…}' : '回呼';
  if (ts.isArrayLiteralExpression(node)) return '[' + node.elements.map((item) => value(item, env, depth + 1)).join(', ') + ']';
  if (ts.isPropertyAccessExpression(node)) {
    const obj = resolve(node.expression,env,depth + 1);
    const member = obj.node && prop(obj.node,node.name.text);
    if (member) return value(member,obj.env,depth + 1);
    if (raw.length < 45) return raw;
  }
  if (ts.isBinaryExpression(node)) return '(' + value(node.left, env, depth + 1) + ' ' + node.operatorToken.getText() + ' ' + value(node.right, env, depth + 1) + ')';
  if (ts.isPrefixUnaryExpression(node) && raw.length < 30) return raw;
  if (ts.isCallExpression(node)) {
    const name = splice(node.expression);
    if (/^Math\./.test(name)) return name + '(' + node.arguments.map((item) => value(item, env, depth + 1)).join(', ') + ')';
  }
  if (ts.isConditionalExpression(node)) return value(node.whenTrue, env, depth + 1) + ' 或 ' + value(node.whenFalse, env, depth + 1);
  return raw.length <= 100 ? raw : raw.slice(0, 97) + '…';
}

function resolve(node, env, depth = 0) {
  if (!node || depth > 6 || !ts.isIdentifier(node)) return { node, env };
  const binding = env.get(node.text);
  return binding ? resolve(binding.node, binding.env, depth + 1) : { node, env };
}


function constant(node, env, depth = 0) {
  if (!node || depth > 7) return undefined;
  if (ts.isIdentifier(node)) {
    const item = env.get(node.text);
    if (!item) return undefined;
    return 'literal' in item ? item.literal : constant(item.node, item.env, depth + 1);
  }
  if (ts.isNumericLiteral(node)) return Number(node.getText());
  if (ts.isStringLiteralLike(node)) return node.text;
  if (isObj(node)) return true;
  if (node.kind === ts.SyntaxKind.TrueKeyword) return true;
  if (node.kind === ts.SyntaxKind.FalseKeyword) return false;
  if (ts.isParenthesizedExpression(node)) return constant(node.expression,env,depth + 1);
  if (ts.isPrefixUnaryExpression(node)) {
    const result = constant(node.operand,env,depth + 1);
    if (result === undefined) return undefined;
    if (node.operator === ts.SyntaxKind.ExclamationToken) return !result;
    if (node.operator === ts.SyntaxKind.MinusToken && typeof result === 'number') return -result;
  }
  if (ts.isBinaryExpression(node)) {
    const l = constant(node.left,env,depth + 1);
    const r = constant(node.right,env,depth + 1);
    if (node.operatorToken.kind === ts.SyntaxKind.CommaToken) return r;
    if (l === undefined || r === undefined) return undefined;
    if (node.operatorToken.kind === ts.SyntaxKind.EqualsEqualsEqualsToken) return l === r;
    if (node.operatorToken.kind === ts.SyntaxKind.ExclamationEqualsEqualsToken) return l !== r;
    if (node.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken) return l && r;
    if (node.operatorToken.kind === ts.SyntaxKind.BarBarToken) return l || r;
  }
  return undefined;
}

function trace(root) {
  const found = { damage: new Map(), telegraph: new Map(), fx: new Map(), audio: new Map(), shake: new Map(), effects: new Map(), helpers: new Map(), summons: new Map() };
  let count = 0;
  const add = (group, text, node) => {
    if (text !== '' && !found[group].has(text)) found[group].set(text, m.offset(node));
  };
  const fxFactory = main.get('Fe');
  function walkFx(node, env) {
    const args = safeArgs(node);
    const effect = stripQuotes(value(args[1],env));
    const quiet = value(args[5],env);
    add('fx', 'Fe ' + effect, node);
    if (['!0','true'].includes(quiet)) return;
    const fn = new Map(env);
    const params = fxFactory.parameters;
    fn.set(params[4].name.text, {node:args[4], env});
    visit(fxFactory.body, (branch) => {
      if (!ts.isCaseClause(branch) || (!effect.includes(' 或 ') && !/^[a-z]+$/u.test(effect) ? false : !effect.split(' 或 ').map(stripQuotes).includes(symbol(branch.expression)))) return;
      visit(branch, (part) => {
        if (!ts.isCallExpression(part)) return;
        if (part.expression.getText() === 'i') add('audio', stripQuotes(value(part.arguments[0],fn)) + (quiet === '?' || quiet === '!1' ? '' : '（有聲段）'), part);
        if (ts.isPropertyAccessExpression(part.expression) && part.expression.name.text === 'shake') {
          add('shake', part.arguments.map((a) => value(a,fn)).join(', ') + (quiet === '?' || quiet === '!1' ? '' : '（有聲段）'), part);
        }
      });
    });
    if (effect === '?' || !/^[a-z]+( 或 [a-z]+)*$/u.test(effect)) {
      add('audio', 'Fe 分支依特效參數 ' + effect, node);
      add('shake', 'Fe 的 dust／wood／blaze／gold／shaman 分支可能觸發', node);
    }
  }
  function shape(obj, env, node, time) {
    const entry = resolve(obj,env);
    if (entry.node && ts.isConditionalExpression(entry.node)) {
      const condition = constant(entry.node.condition,entry.env);
      if (condition !== false) shape(entry.node.whenTrue,entry.env,node,time);
      if (condition !== true) shape(entry.node.whenFalse,entry.env,node,time);
      return;
    }
    if (!isObj(entry.node)) return;
    const kind = stripQuotes(value(prop(entry.node,'kind'),entry.env));
    if (!shapeKinds.has(kind)) return;
    const details = ['r','r0','len','w','half','floor'].map((key) => {
      const param = prop(entry.node,key);
      return param ? key + '=' + value(param,entry.env) : '';
    }).filter(Boolean);
    if (time) details.push('預警 ' + value(time,env) + ' ms');
    add('telegraph', kind + (details.length ? ' ' + details.join('、') : ''), node);
  }
  function expand(name, args, env, stack) {
    const fun = main.get(name);
    if (!fun || !isFn(fun) || !fun.body || stack.includes(name) || stack.length >= 9) return;
    const locals = new Map();
    fun.parameters.forEach((par,index) => {
      if (ts.isIdentifier(par.name)) {
        const actual = args[index];
        const entry = resolve(actual, env);
        if (actual) locals.set(par.name.text, entry);
        else if (par.initializer) locals.set(par.name.text, {node:par.initializer,env:new Map(locals)});
      }
    });
    add('helpers', name, fun);
    scan(fun.body, locals, [...stack,name]);
  }
  function scan(node, env, stack) {
    if (!node || ++count > 14000) return;
    if (ts.isIfStatement(node) || ts.isConditionalExpression(node)) {
      const conditionNode = node.expression ?? node.condition;
      const condition = constant(conditionNode,env);
      scan(conditionNode,env,stack);
      if (condition === undefined || condition) scan(node.thenStatement ?? node.whenTrue,new Map(env),stack);
      if (!condition) scan(node.elseStatement ?? node.whenFalse,new Map(env),stack);
      return;
    }
    if (ts.isForOfStatement(node) || ts.isForStatement(node) || ts.isForInStatement(node)) {
      const init = node.initializer;
      const decl = init && ts.isVariableDeclarationList(init) ? init.declarations[0] : null;
      const id = decl && ts.isIdentifier(decl.name) ? decl.name.text : null;
      const sequence = ts.isForOfStatement(node) ? resolve(node.expression,env).node : undefined;
      const elements = sequence && ts.isArrayLiteralExpression(sequence) ? sequence.elements : [null];
      for (const item of elements) {
        const loop = new Map(env);
        if (id) {
          if (item) loop.set(id,{node:item,env});
          else loop.delete(id);
        }
        scan(node.statement,loop,stack);
      }
      return;
    }
    if (ts.isBinaryExpression(node)) {
      const op = node.operatorToken.kind;
      const lhs = constant(node.left,env);
      if ((op === ts.SyntaxKind.AmpersandAmpersandToken && lhs !== undefined && !lhs)
        || (op === ts.SyntaxKind.BarBarToken && lhs !== undefined && lhs)) {
        scan(node.left,env,stack);
        return;
      }
    }
    if (ts.isBlock(node)) {
      const locals = new Map(env);
      for (const child of node.statements) {
        scan(child,locals,stack);
        if (ts.isReturnStatement(child)) break;
        if (ts.isIfStatement(child)) {
          const condition = constant(child.expression,locals);
          const branch = condition ? child.thenStatement : child.elseStatement;
          if (condition !== undefined && branch
              && (ts.isReturnStatement(branch) || (ts.isBlock(branch) && branch.statements.length > 0 && ts.isReturnStatement(branch.statements.at(-1))))) break;
        }
      }
      return;
    }
    if (isFn(node)) {
      const locals = new Map(env);
      if (isFn(node)) {
        for (const parameter of node.parameters) {
          if (ts.isIdentifier(parameter.name)) locals.delete(parameter.name.text);
        }
      }
      ts.forEachChild(node, (child) => scan(child,locals,stack));
      return;
    }
    if (ts.isVariableDeclaration(node) && node.initializer) {
      scan(node.initializer,env,stack);
      if (ts.isIdentifier(node.name)) {
        env.set(node.name.text, {node: node.initializer,env:new Map(env)});
      } else if (ts.isObjectBindingPattern(node.name)) {
        const entry = resolve(node.initializer,env);
        if (isObj(entry.node)) {
          for (const element of node.name.elements) {
            if (!ts.isIdentifier(element.name)) continue;
            const field = prop(entry.node,symbol(element.propertyName ?? element.name));
            env.set(element.name.text, field ? {node:field,env:entry.env} : {literal:null});
          }
        }
      }
      return;
    }
    if (ts.isCallExpression(node)) {
      const id = node.expression.getText();
      const args = node.arguments;
      if (id === 'Fe') walkFx(node,env);
      else if (structural.has(id)) shape(args[id === 'ke' ? 2 : 1], env, node, id === 'ke' ? args[3] : undefined);
      else if (damageCalls.has(id)) {
        add('damage', (id === 'ti' ? '玩家最大 HP × ' : '頭目傷害 × ') + value(args[2],env) + (id === 'ti' ? '（真傷）' : ''),node);
      } else if (id === 'Vt') {
        add('summons', stripQuotes(value(args[0],env)) + ' × ' + value(args[1],env), node);
      } else if (ts.isIdentifier(node.expression)) expand(id,args,env,stack);
      if (ts.isPropertyAccessExpression(node.expression)) {
        const method = node.expression.name.text;
        if (method === 'shake') add('shake', args.map((a) => value(a,env)).join(', '),node);
        if (method === 'play' && node.expression.expression.getText() === 'H') add('audio', stripQuotes(value(args[0],env)),node);
        if (effectMethods.has(method)) {
          if (method === 'hurtPlayer') add('damage', value(args[0],env) + (args[2]?.getText() === '!0' ? '（真傷）' : ''), node);
          else add('effects', method + '(' + args.slice(0,4).map((a) => value(a,env)).join(', ') + ')',node);
        }
        if (motionMethods.has(method) && method !== 'schedule') {
          if (method === 'zoneDecal') add('telegraph', stripQuotes(value(args[0],env)) + ' 地面區域',node);
          else if (method === 'groundWarning') add('telegraph', 'circle r=' + value(args[2],env) + '、預警 ' + value(args[3],env) + ' ms',node);
          else add('fx', method,node);
        }
      }
      if (['ze','xt','Oy'].includes(id)) add('fx', stripQuotes(value(args[id === 'Oy' ? 1 : 0],env)),node);
    }
    if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken
        && ts.isPropertyAccessExpression(node.left) && effectFields.test(node.left.name.text)) {
      add('effects', node.left.name.text + '=' + value(node.right,env),node);
    }
    if (isObj(node) && prop(node,'kind') && !(ts.isCallExpression(node.parent)
      && structural.has(node.parent.expression.getText()))) shape(node,env,node);
    ts.forEachChild(node, (child) => scan(child,env,stack));
  }
  scan(root,new Map(),[]);
  if (count > 14000) throw new Error('Call tree traversal truncated at ' + m.offset(root));
  return Object.fromEntries(Object.entries(found).map(([key,terms]) => [key, Array.from(terms,([text,offset]) => ({text,offset}))]));
}

const attacks = [];
for (const registry of ['Ec','QF','ZF','S1']) {
  const named = main.get(registry);
  if (!isObj(named)) throw new Error('Missing registry ' + registry);
  for (const entry of named.properties) {
    const boss = symbol(entry.name);
    for (const [index,entryNode] of entry.initializer.elements.entries()) {
      const node = ts.isIdentifier(entryNode) ? main.get(entryNode.text) : entryNode;
      if (!node) throw new Error('Missing definition: ' + entryNode.getText());
      const phase = registry === 'QF' || registry === 'ZF';
      const expression = phase ? prop(node,'run') : node.arguments[3];
      const action = {
        boss, registry, index: index + 1, offset: m.offset(entryNode), definitionOffset: m.offset(node),
        key: symbol(phase ? prop(node,'name') : node.arguments[0]),
        cd: phase ? null : Number(symbol(node.arguments[1])),
        range: phase ? null : Number(symbol(node.arguments[2])),
        threshold: phase ? Number(symbol(prop(node,'at'))) : null,
        haste: phase && prop(node,'haste') ? Number(symbol(prop(node,'haste'))) : null,
        expression: splice(expression),
        ...trace(expression),
      };
      attacks.push(action);
    }
  }
}
const decorations = main.get('Uy').properties.map((entry) => ({
  boss: symbol(entry.name), offset: m.offset(entry), expression:splice(entry.initializer), ...trace(entry.initializer),
}));
const currentMonsterPath = 'src/entities/monster/data/monsters.data.json';
const currentMonsterSource = fs.readFileSync(currentMonsterPath, 'utf8');
const idLines = new Map(currentMonsterSource.split('\n').flatMap((line, index) => {
  const match = line.match(/^\s*"id": "([^"]+)",/u);
  return match ? [[match[1], index + 1]] : [];
}));
const current = Object.fromEntries(JSON.parse(currentMonsterSource).monsters.map((monster) => [
  monster.id, {
    name: monster.name, tier: monster.tier, source: path.basename(currentMonsterPath), line: idLines.get(monster.id),
    ranged: monster.ranged && JSON.stringify(monster.ranged),
  },
]));
const currentSummons = [];
for (const [i,line] of fs.readFileSync('src/entities/monster/model/monster-behaviors.ts','utf8').split('\n').entries()) {
  const match = line.match(/\bbossId: '([^']+)', skillNameKey: '([^']+)', minionId: '([^']+)', count: (\d+), cooldownSec: (\d+), range: (\d+)/u);
  if (match) currentSummons.push({boss:match[1], key:match[2], minion:match[3], count:+match[4], cd:+match[5], range:+match[6], line:i+1});
}
const extra = Object.fromEntries(['YF','zF','tF','summonRare','endlessBoss','pA','ju'].map((name) => {
  let definition = main.get(name);
  if (!definition) visit(m.tree, (node) => {
    if (ts.isMethodDeclaration(node) && node.name.getText() === name) definition ??= node;
  });
  if (!definition) throw new Error('Missing supplemental routine ' + name);
  return [name,{offset:m.offset(definition),...trace(definition)}];
}));
const towerReach = JSON.parse(fs.readFileSync('src/entities/tower/model/data/tower-catalog.data.ts','utf8')
  .split('export const TOWER_SOURCE_DATA = ')[1].split(/\s+as const/)[0]);
const currentStageFile = ts.createSourceFile('stages.ts',fs.readFileSync('src/entities/stage/model/data/stages.data.ts','utf8'),ts.ScriptTarget.Latest,true);
const currentStageData = variables(currentStageFile);
const stageIds = (obj) => [...(prop(obj,'minis')?.elements ?? []), prop(obj,'mvp')]
  .filter(isObj).map((entry) => symbol(prop(entry,'id')));
const currentStages = Object.fromEntries(currentStageData.get('STAGES').elements.map((stage) => [
  symbol(prop(stage,'id')), stageIds(stage),
]));
for (const stage of currentStageData.get('SPECIAL_STAGES').properties) {
  currentStages[symbol(stage.name)] = stageIds(stage.initializer);
}
const arena = [...new Set(Object.values(stages).flatMap(stage => [...stage.bosses.map(b => b.id),stage.rare?.id]))]
  .filter(id => id && id !== 'goblin_king_t' && monsters[id]?.boss);
const towerDepths = main.get('Tl').elements.map((node)=>({offset:m.offset(node), ...Object.fromEntries(node.properties.map(p=>[symbol(p.name),Number(symbol(p.initializer))]))}));
console.log(JSON.stringify({stageOrder, monsters, stages, attacks, decorations, extra, towerDepths, towerReach:towerReach.blocks, arena, currentStages, current, currentSummons}, null, 2));
