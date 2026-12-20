#!/usr/bin/env python3
"""Slå upp AoE2 DE-värden (kostnad, tid, hälsa, skada …) i aoe2techtree.net:s öppna data.

Användning:
  python3 -I lookup.py "chain mail"        # sök på namn (engelska, del av namnet räcker)
  python3 -I lookup.py --id Tech 76        # en post direkt
  python3 -I lookup.py --civ Britons       # vad en civilisation har (ID-listor)

Datan hämtas från GitHub (SiegeEngineers/aoe2techtree) till en cachemapp och läses bara som data.
"""
import json, os, re, sys, urllib.request

BASE = 'https://raw.githubusercontent.com/SiegeEngineers/aoe2techtree/master/data/'
CACHE = os.environ.get('AOE2_CACHE', '/tmp/aoe2techtree-cache')


def load(name):
    os.makedirs(CACHE, exist_ok=True)
    path = os.path.join(CACHE, name.replace('/', '_'))
    if not os.path.exists(path):
        urllib.request.urlretrieve(BASE + name, path)
    with open(path, encoding='utf-8') as f:
        return json.load(f)


def display_name(entry, strings):
    """Engelskt visningsnamn: namnsträngen, annars den fetstilta delen av hjälptexten (id + 21000)."""
    lid = entry.get('LanguageNameId')
    if lid is not None:
        if str(lid) in strings and strings[str(lid)]:
            return strings[str(lid)]
        help_text = strings.get(str(lid + 21000), '')
        m = re.search(r'<b>(.*?)</b>', help_text)
        if m:
            return re.sub(r'^(Create|Build|Research)\s+', '', m.group(1))
    return entry.get('internal_name', '?')


FIELDS = ['Cost', 'ResearchTime', 'TrainTime', 'HP', 'Attack', 'MeleeArmor', 'PierceArmor',
          'Range', 'ReloadTime', 'Speed', 'LineOfSight', 'GarrisonCapacity']


def show(cat, entry, strings):
    vals = {k: entry[k] for k in FIELDS if k in entry}
    print(f"{cat:8} {entry['ID']:>5}  {display_name(entry, strings)}  [{entry.get('internal_name')}]")
    print('          ' + json.dumps(vals, ensure_ascii=False))
    if entry.get('Attacks'):
        print('          Attacks (bonus per armor-klass): ' + json.dumps(entry['Attacks']))


def main(argv):
    data = load('data.json')
    strings = load('locales/en/strings.json')
    d = data['data']
    if argv[:1] == ['--id']:
        show(argv[1], d[argv[1]][argv[2]], strings)
        return
    if argv[:1] == ['--civ']:
        civ = data['civs'][argv[1]]
        for cat in ('Building', 'Unit', 'Tech'):
            print(cat, ', '.join(display_name(d[cat][str(i)], strings) for i in civ[cat] if str(i) in d[cat]))
        return
    q = ' '.join(argv).lower()
    for cat in ('Unit', 'Building', 'Tech'):
        for e in d[cat].values():
            if q in display_name(e, strings).lower() or q in e.get('internal_name', '').lower():
                show(cat, e, strings)
    for uid, e in d['unit_upgrades'].items():
        if q in e.get('internal_name', '').lower():
            print(f"Upgrade  {e['ID']:>5}  {e['internal_name']} (uppgraderar till enhet {uid})")
            print('          ' + json.dumps({k: e[k] for k in FIELDS if k in e}))


if __name__ == '__main__':
    main(sys.argv[1:] or ['town center'])
