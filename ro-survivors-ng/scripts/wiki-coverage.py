#!/usr/bin/env python3
"""列出原作百科各章的翻譯字串，以及新版 src/widgets/wiki 尚未使用的字串。

用法：python3 -I scripts/wiki-coverage.py <原作 main-*.js> <新版 src/widgets/wiki> [核准清單.json] [章節 id | -v]
核准清單是 {"<西文字串>": "<理由>"}，用於刻意不移植的線上內容。
"""
import json, re, sys
from pathlib import Path

SECTIONS = 'a3,P9,q9,I9,R9,B9,N9,O9,Q9,F9,z9,H9,tK,nK,oK,G9,U9,K9,V9,W9,X9'.split(',')
REMOVED = {'online'}  # 單機版移除的章節

def js_string(raw):
    return json.loads('"' + raw.replace('\\\'', "'") + '"')

def section_ranges(src):
    end = src.find('function D0(')
    found = []
    for name in SECTIONS:
        m = re.search(r'[,; ]' + name + r'=\{id:"([^"]+)"', src)
        if m: found.append((m.start(), m.group(1)))
    found.sort()
    return [(sid, start, found[i + 1][0] if i + 1 < len(found) else end) for i, (start, sid) in enumerate(found)]

CALL = re.compile(r'\b(?:d|S)\("((?:[^"\\]|\\.)*)"')

def main():
    bundle, wiki_dir = sys.argv[1], Path(sys.argv[2])
    default_approved = Path(__file__).with_name('wiki-approved.json')
    if len(sys.argv) > 3 and sys.argv[3].endswith('.json'):
        approved = json.load(open(sys.argv[3], encoding='utf-8'))
    elif default_approved.exists():
        approved = json.load(open(default_approved, encoding='utf-8'))
    else:
        approved = {}
    rest = [a for a in sys.argv[3:] if not a.endswith('.json')]
    verbose = '-v' in rest
    only = next((a for a in rest if a != '-v'), None)
    src = open(bundle, encoding='utf-8').read()
    ours = '\n'.join(p.read_text(encoding='utf-8') for p in wiki_dir.rglob('*') if p.suffix in {'.ts', '.html'} and not p.name.endswith('.spec.ts'))
    total = 0
    for sid, start, end in section_ranges(src):
        if sid in REMOVED or (only and sid != only): continue
        keys = []
        for m in CALL.finditer(src, start, end):
            k = js_string(m.group(1))
            if len(k) > 1 and k not in keys: keys.append(k)
        missing = [k for k in keys if k not in approved and json.dumps(k, ensure_ascii=False)[1:-1] not in ours and k not in ours]
        total += len(missing)
        print(f'{sid:10} {len(keys) - len(missing):4}/{len(keys):<4} 缺 {len(missing)}')
        if verbose or only:
            for k in missing: print('   -', k[:140])
    print('缺少合計', total)

main()
