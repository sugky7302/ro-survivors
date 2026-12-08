#!/usr/bin/env python3
from collections import Counter, defaultdict
import json
from pathlib import Path
import re

folder = Path(__file__).parent
data = json.loads((folder / 'boss-attacks.json').read_text())
attacks = defaultdict(list)
for attack in data['attacks']:
    attacks[attack['boss']].append(attack)
monsters = data['monsters']
bosses = {key for key, monster in monsters.items() if monster.get('boss')}
summons = {(item['boss'], item['key']): item for item in data['currentSummons']}
labels = {
    'prontera': '普隆德拉原野', 'sewer': '普隆德拉下水道', 'sunken': '沉船',
    'sunken_story': '沉船劇情', 'byalan': '柏伊亞嵐島', 'payon': '斐揚森林',
    'payon_cave': '斐揚洞穴', 'prt_castle': '普隆德拉城堡劇情', 'geffen': '吉芬原野',
    'goblin_camp': '哥布林營地', 'goblin_throne': '哥布林王座', 'louyang': '洛陽節慶',
    'pyramid': '莫洛克金字塔',
}

# 程式可辨認一般幾何預警。墨跡、鐘罩與召喚跑者使用不同資料形狀。
manual = {
    'KO': ('曲線／墨帶，多筆獨立預畫', '主筆傷害與殘墨傷害分開結算'),
    'VO': ('多段字形筆畫、分批預畫', '多段字形按筆順落墨'),
    'WO': ('多條波浪曲線、預畫 900 ms', '3–4 條筆畫落地並留下 3 秒殘墨'),
    'XO': ('3 條曲線各預畫 500 ms、描畫 450 ms', '每條末端召喚 1 隻 ink_snake'),
    'QO': ('圓形安全區由 r=760 縮至 380', '持續 15 秒。圈外每 500 ms 受傷，首次檢查延遲 1 秒'),
    'ZO': ('2 條曲線各預畫 600 ms、描畫 700 ms', '每條末端召喚 1 隻 ink_serpent'),
    'eF': ('曲線走廊，預畫 1300 ms', '跟隨移動淨區 7 秒。淨區外每 500 ms 受傷'),
    'hF': ('四向來援，沒有地面傷害圈', '四方向各 3 隻跑者，跑者 40% HP。每隻到達給頭目 5% 常駐防禦，最多 6 層。12 秒結束'),
    'hv': ('半徑 150 的鐘罩安全圈及倒數', '普通鐘外 999 真傷。封印鐘須先殺 Cat o’ Nine Tail（20 秒、175000 HP），封印超時時鐘內也不安全'),
    'pF': ('決鬥柵欄與區域邊界', '封鎖玩家直到頭目死亡'),
    'rF': ('三條相連矩形地面線', '三隻同組頭目存活時連線。接觸為頭目傷害 ×0.9、每 0.6 秒一次，並緩速 45% 0.8 秒'),
}
# 需共享跨招式的位移、區域約束、階段、或持續物件的工廠。
large = set('bO vO wO MO WT oF hF pF KO VO WO XO QO ZO eF gF yF G2 IF W2 BF UF WF XF hv rF YF zF UO O2'.split())
simple = set('aa ba Na Qa Za uO Fy D2 mO yO TO HO IO'.split())
skip_debug = re.compile(r'^(?:busyUntil|castLockUntil|hiddenUntil|hp)=')
stats = Counter()

def cell(text):
    return str(text).replace('|', '&#124;').replace('\n', ' ')

def code(text):
    return '`' + cell(text).replace('`','') + '`'

def combined(values, limit=None, format_text=code):
    unique = list(dict.fromkeys(values))
    truncated = limit is not None and len(unique) > limit
    if truncated:
        unique = unique[:limit]
    shown = '、'.join(map(format_text, unique))
    return (shown + (' 等，見擷取資料' if truncated else '')) if shown else '無'

def offset(pos, file='main'):
    return code(f'{file} @{pos}')

def row(values):
    return '| ' + ' | '.join(cell(value) for value in values) + ' |'

def shown_phase(a):
    reg = a['registry']
    if reg == 'Ec':
        if a['boss'] == 'goblin_king_t':
            return f'王座開放槽 {a["index"]}。CD {a["cd"]:g} s，距離 ≤ {a["range"]:g}'
        return f'常規。CD {a["cd"]:g} s，距離 ≤ {a["range"]:g}'
    if reg == 'S1':
        flag = '，還需同組技閘門 sA 就緒' if a['key'] == 'Asalto combinado' else ''
        return f'Tier 3 頭目{flag}。CD {a["cd"]:g} s，距離 ≤ {a["range"]:g}'
    mode = '塔版' if reg == 'ZF' else '血量'
    haste = f'，後續全域冷卻 ×{a["haste"]:g}' if a['haste'] is not None else ''
    phase = f'{mode} HP ≤ {a["threshold"] * 100:g}%{haste}。依序一次，無獨立 CD'
    if a['boss'] == 'kraken':
        phase += '。塔版沒有明示移除 QF 此項，召喚仍受全域限制'
    if a['boss'] == 'moonlight' and reg == 'QF':
        phase += '。塔版以 ZF 取代'
    return phase

def short_effect(a, factories):
    damage = [x['text'].replace('頭目傷害 × 0', '不直接傷害') if x['text'] == '頭目傷害 × 0' else x['text']
              for x in a['damage']]
    damage = [x.replace('Ql（真傷）','0.30（真傷）').replace('aF（真傷）','999 真傷') for x in damage]
    if monsters[a['boss']].get('t3') == '!0':
        damage = [x.replace('頭目傷害 × ', '玩家最大 HP × ') + '（真傷）' if x.startswith('頭目傷害 × ') else x for x in damage]
    extra = [manual[key][1] for key in manual if key in factories]
    callers = [x['text'] for x in a['effects'] if not skip_debug.search(x['text'])
               and not x['text'].startswith('onAnnounce(') and not (extra and x['text'].startswith(('spawnMinion(', 'summon(')))]
    effects = [*damage, *['召喚 ' + x['text'] for x in a['summons']], *extra, *callers]
    return combined(effects, 8, lambda text: code(text) if re.match(r'^[\w$]+[=(]',text) and ' ' not in text[:8] else cell(text))

def shape_info(a, factories):
    # 同一幾何若已列預警毫秒，只保留帶時長的版本。
    values = [x['text'] for x in a['telegraph']]
    detailed = [x for x in values if '預警' in x]
    values = [x for x in values if '預警' in x or not any(y.startswith(x+'、') for y in detailed)]
    if factories & manual.keys():
        values += [manual[key][0] for key in manual if key in factories]
    if not values and a['summons']:
        return '無傷害預警。出怪以煙霧提示'
    return combined(values, 7, cell)

def status(a, factories):
    match = summons.get((a['boss'], a['key']))
    if match and a['registry'] == 'Ec' and a['summons']:
        exact = a['summons'][0]['text'] == f'{match["minion"]} × {match["count"]}' and a['cd'] == match['cd'] and a['range'] == match['range']
        assert exact, (a,match)
        stats['部分移植'] += 1
        reason = f'中。召喚資料同值。施放競爭、報招與鎖定未接（monster-behaviors L{match["line"]}）'
        if sum(s['boss'] == a['boss'] for s in data['currentSummons']) > 1:
            reason += '。同頭目多個召喚共用第一招冷卻'
        return '部分移植 · ' + reason
    stats['未移植'] += 1
    if a['registry'] == 'QF' and a['boss'] == 'kraken':
        return '未移植 · 中。已有常規召喚。缺 HP 50% 觸發與 5 隻分支'
    if a['registry'] in {'QF','ZF'} or a['boss'] == 'goblin_king_t' or (factories & large):
        return '未移植 · 大。缺專屬階段、複合區域或持續物件'
    if a['registry'] == 'S1':
        return '未移植 · 中。缺 Tier 3 專屬招與真傷結算'
    if a['boss'] == 't3_caster':
        return '未移植 · 中。已有薩滿生成。缺這個施法'
    if a['summons']:
        return '未移植 · 中。現有召喚模型可共用，缺招式登記及施放排程'
    if factories & simple:
        return '未移植 · 中。缺這個招式。可共用下列幾何與排程'
    return '未移植 · 中。缺這個招式及其損益、預警或音效接線'

required = set()
for stage, items in data['stages'].items():
    for item in items['bosses']:
        required.add(item['id'])
    if items['rare']:
        required.add(items['rare']['id'])
assert required <= bosses
assert bosses - set(attacks) == {'high_orc'}
assert set(attacks) - bosses == {'t3_caster'}
assert all(x['boss'] in monsters for x in data['attacks'])
assert set(data['arena']) == set(data['currentStages']['mvp_arena'])
assert len({(a['boss'],a['registry'],a['index']) for a in data['attacks']}) == len(data['attacks'])
assert len(data['attacks']) == 220

stage_sections = ['prontera','sewer','sunken','byalan','payon','payon_cave','prt_castle','geffen','goblin_camp','goblin_throne','louyang','pyramid','其他']
grouped = defaultdict(list)
routes = defaultdict(list)
for stage in stage_sections:
    if stage in data['stages']:
        for item in data['stages'][stage]['bosses']:
            routes[item['id']].append((stage, item['time'], item['offset']))
        rare = data['stages'][stage]['rare']
        if rare:
            routes[rare['id']].append((stage, '稀有排程 ' + rare['data'], rare['offset']))
for item in data['stages']['sunken_story']['bosses']:
    routes[item['id']].append(('sunken_story', '劇情', item['offset']))
for monster in bosses:
    if routes[monster]:
        stage = routes[monster][0][0]
    else:
        stage = {'osiris':'pyramid','gef_dragon_fly':'geffen','goblin_steamrider':'goblin_camp'}.get(monster,'其他')
    grouped[stage].append(monster)
rank = {name: i for i, name in enumerate(monsters)}

print('## 頭目與招式逐項對照')
print()
print('表依首次可遇到的主線關卡排序。同關依原作排程秒數排序。節慶及未找到可玩排程的頭目列在後面。')
print()
for stage in stage_sections:
    print('### ' + labels.get(stage, '未找到常規戰鬥排程的頭目與 Tier 3 支援單位'))
    print()
    stage_bosses = grouped[stage] + (['t3_caster'] if stage == '其他' else [])
    def sort_key(monster):
        time = routes[monster][0][1] if routes[monster] else None
        return (float(time) if time and re.fullmatch(r'\d+(?:\.\d+)?', time) else float('inf'), rank[monster])
    for boss in sorted(stage_bosses, key=sort_key):
        original = monsters[boss]
        current = data['current'].get(boss)
        name = original.get('name',boss)
        tier = {'mini':'Mini','mvp':'MVP'}.get(original.get('boss'),'Tier 3 支援')
        presence = []
        for stage_name, timing, pos in routes[boss]:
            display_time = timing + (' s' if re.fullmatch(r'\d+(?:\.\d+)?',timing) else '')
            presence.append(f'{labels[stage_name]} {display_time}（{offset(pos,"soul")}）')
        if boss in data['arena']:
            presence.append('MVP 競技場 60 s')
        for i, theme in enumerate(data['towerReach']):
            if boss in [theme['mvpId'], *theme['minis']]:
                tower_pos = 'MVP 第 ' + str((i+1)*10) + ' 層' if boss == theme['mvpId'] else 'Mini 依小頭目順位'
                presence.append(f'塔第 {i*10+1}–{(i+1)*10} 層 {tower_pos}')
        if not routes[boss]:
            evidence = {
                'osiris':'金字塔選關條目列為 MVP，該關封閉。未找到 u1 排程（main We）',
                'orc_hero':'城堡過場角色。實戰排程為 High Orc（main I8.wedding、soul u1.prt_castle）',
                'baphomet':'有怪物與 Ec 登記，未找到 u1 排程',
                'gef_dragon_fly':'吉芬變體有怪物與 Ec 登記，未找到 u1 頭目排程',
                'goblin_steamrider':'有怪物與 Ec 登記，未找到 u1 頭目排程',
                't3_caster':'Tier 3 薩滿由 Sz 管理（main Sz @405391）',
            }
            presence.insert(0,evidence[boss])
        current_text = (f'{current.get("source", "monsters.data.ts")} L{current["line"]}'
                        if current else '新版怪物目錄缺少此 ID')
        print(f'#### {name}（{code(boss)}，{tier}）\n')
        print(f'出現位置。{"。".join(presence)}。怪物定義 {offset(original["offset"],"soul")}。新版 {current_text}。\n')
        print('| 名稱鍵 | 招式函式與定義 | 條件、冷卻、距離 | 預警形狀 | 傷害或效果 | 招式音效／震動 | 新版差距與工量 |')
        print('|---|---|---|---|---|---|---|')
        for a in attacks[boss]:
            factories = {x['text'] for x in a['helpers']}
            factories.update(re.findall(r'([\w$]+)\(',a['expression']))
            expression = code(a['expression'])
            location = offset(a['offset'])
            if a['definitionOffset'] != a['offset']:
                location += ' → ' + offset(a['definitionOffset'])
            music = combined([x['text'] for x in a['audio']], format_text=cell)
            shake = combined([x['text'] for x in a['shake']], format_text=cell)
            print(row([code(a['key']), f'{expression}<br>{code(a["registry"])} {location}',shown_phase(a),shape_info(a,factories),
                       short_effect(a,factories),music+'<br>震動 '+shake,status(a,factories)]))
        if boss == 'high_orc':
            print(row(['無名稱鍵（接觸攻擊）','Co.updateEnemies '+offset(607689),
                       '接觸。CD 1.4 s，距離小於怪物半徑 + 16','無',
                       '頭目基礎傷害','精靈 attack 的第一個聲音。無震動',
                       '部分移植 · 中。命中距離與冷卻已移植，缺攻擊音效']))
        if boss == 'penomena':
            print(row(['無名稱鍵（通用遠程攻擊）',code(original['ranged'])+'<br>'+offset(original['offset'],'soul')+'、'+offset(607950),
                       'CD 2.4 s × 0.85–1.15，距離 < 360，需通視',
                       '圓形 r=54，預警 1300 ms，特效後另有 120 ms windup','頭目基礎傷害',
                       '精靈 attack 的第一個聲音。無震動',
                       '部分移植 · 中。ranged 參數相符。缺通視、額外 windup 與攻擊音效']))
        print()
sample = sum(len(attacks[key]) for key in bosses)
assert sample == 217
assert sum(stats.values()) == 220
print('資料表覆蓋 46 個 Mini／MVP 的 217 筆登記，另有 Tier 3 薩滿 3 筆。')
print(f'220 筆中，{stats["部分移植"]} 筆部分移植，{stats["未移植"]} 筆未移植，完整移植 0 筆。')
print('High Orc 接觸攻擊、Penomena 通用遠程攻擊及上方模式特例另計。')
