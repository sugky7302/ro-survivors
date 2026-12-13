import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { compileFunction } from 'node:vm';
import ts from 'typescript';

/** 載入工具端的 TypeScript 資料與 schema，沿用專案的路徑別名。 */
export function createStaticModuleLoader(root) {
  const configPath = path.join(root, 'tsconfig.json');
  const config = ts.readConfigFile(configPath, ts.sys.readFile);
  if (config.error) throw new Error('無法讀取 TypeScript 設定。');
  const { options } = ts.parseJsonConfigFileContent(config.config, ts.sys, root);
  const modules = new Map();

  /** 對同一模組共用匯出值，並委由 Node 載入外部套件。 */
  function load(relative) {
    const file = path.resolve(root, relative);
    if (modules.has(file)) return modules.get(file).exports;
    const module = { exports: {} };
    modules.set(file, module);
    const input = fs.readFileSync(file, 'utf8');
    if (file.endsWith('.json')) {
      module.exports = JSON.parse(input);
      return module.exports;
    }
    const { outputText } = ts.transpileModule(input, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
      fileName: file,
    });
    const evaluate = compileFunction(outputText, ['require', 'module', 'exports'], { filename: file });
    const requirePackage = createRequire(file);
    evaluate((specifier) => {
      const target = ts.resolveModuleName(specifier, file, options, ts.sys).resolvedModule;
      if (target && !target.isExternalLibraryImport && target.resolvedFileName.startsWith(root + path.sep)) {
        return load(target.resolvedFileName);
      }
      // 本機別名不得回退到同名套件，否則過期路徑可能載入其他實作。
      if (/^@(engine|game|renderer|web|app|pages|widgets|features|entities|shared)(\/|$)/.test(specifier)) {
        throw new Error(`無法解析本機模組：${specifier}（${relative}）。`);
      }
      return requirePackage(specifier);
    }, module, module.exports);
    return module.exports;
  }

  return load;
}
