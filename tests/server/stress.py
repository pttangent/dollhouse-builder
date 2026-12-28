"""Print a three-room GPU benchmark derived from CORE's furnished studio."""
from pathlib import Path
import copy
import json
import sys

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT))
from server.core import core


def plan():
    studio = json.loads((ROOT/'web/plans/studio.json').read_bytes())
    result = dict(studio,name='Three studios',rooms=[],openings=[],items=[])
    result['wall'] = dict(studio['wall'],inner=studio['wall']['outer'])
    for i in range(3):
        src = copy.deepcopy(studio)
        room = src['rooms'][0]
        prefix = 'unit'+str(i+1)
        dz = i*max(p[1] for p in room['poly'])
        room.update(id=prefix,name=prefix)
        for pt in room['poly']:
            pt[1] = round(pt[1]+dz,5)
        result['rooms'].append(room)
        for o in src['openings']:
            if i and o['edge']==0 or i==1 and o['kind']=='window':
                continue
            o.update(id=prefix+'-'+o['id'],room=prefix)
            result['openings'].append(o)
        for item in src['items']:
            item.update(id=prefix+'-'+item['id'],room=prefix)
            item['at'][2] = round(item['at'][2]+dz,5)
            if item.get('on') not in (None,'wall','ceiling','floor'):
                item['on'] = prefix+'-'+item['on']
            result['items'].append(item)
    assets = json.loads((ROOT/'web/public/catalogue.json').read_bytes())['items']
    lamps = {a['id'] for a in assets if a.get('lamp')}
    sources = [i for i in result['items'] if i['asset'] in lamps]
    sources.sort(key=lambda it: ('hood' not in it['asset'], 'opal' not in it['id']))
    for item in sources[:-8]:
        result['items'].remove(item)
    return core('normalize',result)


if __name__=='__main__':
    data = plan()
    errors = [p for p in core('check',data) if p['level']=='error']
    if errors:
        raise SystemExit(str(errors[:3]))
    print(json.dumps(data,ensure_ascii=False,indent=2))
