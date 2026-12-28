import base64
from concurrent.futures import ThreadPoolExecutor
import contextlib
from io import BytesIO, StringIO
import json
from pathlib import Path
import re
from tempfile import TemporaryDirectory
from types import SimpleNamespace
import unittest
from unittest.mock import Mock, patch

import dh
import serve
from server import houses, mcp, tools

ROOT = tools.ROOT
PNG = b'\x89PNG\r\n\x1a\n'


def example():
    return json.loads(re.search(r'```json\n(\{"version".*?)\n```', (ROOT/'AGENTS.md').read_text(),re.S)[1])


def rpc(method, **params):
    return dict(jsonrpc='2.0',id=42,method=method,params=params)


class Connect(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.db = houses.Store(self.root/'houses')

    def http(self, method, path, data=None, headers=''):
        h = serve.Handler.__new__(serve.Handler)
        h.connection = Mock()
        h.server = SimpleNamespace(server_port=5190,web=ROOT/'web',houses=self.db,queue=None)
        raw = b'' if data is None else houses.encode(data)
        h.rfile = BytesIO((f'{method} {path} HTTP/1.1\r\nHost: 127.0.0.1:5190\r\n{headers}'
                           f'Content-Type: application/json\r\nContent-Length: {len(raw)}\r\n\r\n').encode()+raw)
        h.wfile = BytesIO()
        h.handle_one_request()
        head,raw = h.wfile.getvalue().split(b'\r\n\r\n',1)
        return int(head.split()[1]),json.loads(raw) if b'application/json' in head and raw else raw

    def tool(self,name,**args):
        result = mcp.rpc(rpc('tools/call',name=name,arguments=args),self.db)['result']
        self.assertFalse(result.get('isError'),str(result)[:300])
        return result['structuredContent'],result['content'][1:]

    def test_draft_to_house(self):
        homes = self.tool('show_houses')[0]['houses']
        self.assertEqual(len(homes),10)
        self.assertGreaterEqual(sum(h['courtyard'] for h in homes),4)
        draft = self.tool('show_houses',house='pocket-court')[0]['draft']
        made = self.tool('build_house',draft=draft)[0]
        self.assertEqual(made['unplaced'],[])
        self.assertFalse([p for p in made['problems'] if p['level']=='error'])
        # A second build replaces the first, until a person has touched it
        again = self.tool('build_house',draft=draft,id=made['id'],revision=made['revision'])[0]
        self.assertEqual(again['id'],made['id'])
        row = self.db.get(made['id'])
        slip = next(i for i in row['plan']['items'] if i['asset']=='mk-loveseat')
        slip['at'][0] -= .05
        row['plan']['items'][0]['by'] = 'human'
        saved = self.db.commit(row['plan'],key=made['id'],expected=row['revision'])
        mended = self.tool('mend_house',id=made['id'],revision=saved['revision'])[0]
        self.assertEqual([m['id'] for m in mended['moved']],[slip['id']])
        with self.assertRaisesRegex(Exception,'A person has placed'):
            self.tool('build_house',draft=draft,id=made['id'],revision=mended['revision'])

    def test_incomplete_copy_names_the_file(self):
        worker = tools.Worker(tools.ROOT/'examples/node/not-here.mjs')
        with self.assertRaisesRegex(Exception,r'Missing: examples/node/not-here\.mjs'):
            worker.call('normalize',plan=dict(rooms=[]))

    def test_transport(self):
        for version in (*mcp.VERSIONS,'unknown'):
            status, msg = self.http('POST','/mcp',rpc('initialize',protocolVersion=version))
            self.assertEqual(status,200)
            self.assertEqual(msg['result']['protocolVersion'],version if version in mcp.VERSIONS else mcp.VERSIONS[0])
        note = dict(jsonrpc='2.0',method='notifications/initialized')
        self.assertEqual(self.http('POST','/mcp',note),(202,b''))
        self.assertEqual(self.http('GET','/mcp')[0],405)
        self.assertEqual(self.http('POST','/mcp',rpc('ping'),'Origin: https://example.org\r\n')[0],403)
        self.assertEqual(self.http('POST','/mcp',rpc('ping'),'MCP-Protocol-Version: 0\r\n')[0],400)
        self.assertEqual(self.http('POST','/mcp',rpc('tools/list'))[1]['result']['tools'],list(tools.SCHEMAS.values()))
        stream = BytesIO(b'{\n'+houses.encode(note)+b'\n'+houses.encode(rpc('ping'))+b'\n')
        sink = BytesIO()
        mcp.stdio(stream,sink)
        error,pong = map(json.loads,sink.getvalue().splitlines())
        self.assertEqual(error['error']['code'],-32700)
        self.assertEqual(pong['result'],{})
        for args in [dict(id='x'),dict(id='a'*20,revision=True,commands=[]), dict(id='a'*20,revision=1,commands=[{'cmd':'bad'}])]:
            self.assertTrue(mcp.rpc(rpc('tools/call',name='edit_house',arguments=args))['result']['isError'])
        self.assertIn(b'live.js',self.http('GET','/')[1])
        self.assertIn('mcp',self.http('GET','/.well-known/mcp.json')[1]['url'])

    def test_shared_house(self):
        status,row = self.http('POST','/api/houses',dict(plan=example()))
        self.assertEqual(status,201)
        key = row['id']
        path = '/api/houses/'+key
        move = [dict(cmd='move',id='seat',at=[2.5,0,1.2])]
        status,row = self.http('POST',path,dict(commands=move,revision=1,by='human'))
        self.assertEqual(status,200)
        self.assertEqual(row['plan']['items'][0]['by'],'human')
        self.assertEqual(self.http('POST',path,dict(revision=1,plan=example()))[0],409)
        with self.assertRaises(houses.Error):
            tools.call('edit_house',dict(id=key,revision=2,commands=[dict(cmd='remove',id='seat')]),self.db)
        change = [dict(cmd='move',id='seat',at=[1.8,0,1])]
        result,_ = self.tool('suggest',id=key,revision=2,commands=change)
        self.assertEqual(result['protected'],['seat'])
        self.assertEqual(self.db.get(key)['plan'],row['plan'])
        self.assertEqual(self.http('POST',path+'/discard',dict(revision=3))[1]['revision'],4)
        self.tool('edit_house',id=key,revision=4,commands=change,propose=True)
        self.assertEqual(self.http('POST',path+'/accept',dict(revision=3))[0],409)
        saved = self.http('POST',path+'/accept',dict(revision=5))[1]
        self.assertEqual(saved['plan']['items'][0]['at'],[1.8,0,1])
        self.assertEqual(self.http('POST',path+'/undo',dict(revision=6,by='human'))[1]['plan'],row['plan'])
        with patch.object(houses.time,'sleep',side_effect=BrokenPipeError):
            status,stream = self.http('GET',path+'/events')
        self.assertEqual(status,200)
        self.assertIn(b'id: 7\nevent: house',stream)
        self.assertEqual(self.http('GET',path+'/plan.json')[1],row['plan'])
        self.assertTrue(self.http('GET',path+'/house.glb')[1].startswith(b'glTF'))

    def test_person_edits_during_proposal(self):
        status, row = self.http('POST','/api/houses',dict(plan=example(),by='human'))
        self.assertEqual(status,201)
        key, path = row['id'], '/api/houses/'+row['id']
        self.assertEqual(row['plan']['items'][0]['by'],'human')
        remove = [dict(cmd='remove',id='seat')]
        args = dict(id=key,revision=1,commands=remove)
        self.assertEqual(self.http('POST',path,args)[0],409)
        action = rpc('tools/call', name='suggest',arguments=args)
        proposed = self.http('POST','/mcp',action)[1]['result']['structuredContent']
        self.assertEqual(proposed['protected'],['seat'])
        self.assertEqual(proposed['revision'],2)
        self.assertEqual(self.http('POST',path,dict(revision=2,commands=remove,propose=True))[0],409)
        move = [dict(cmd='move',id='seat',at=[2.6,0,1])]
        status, moved = self.http('POST',path,dict(revision=2,by='human',commands=move))
        self.assertEqual(status,200)
        self.assertNotIn('proposal',moved)
        for decision in ('accept','discard'):
            status, err = self.http('POST',path+'/'+decision,dict(revision=2))
            self.assertEqual((status,err['revision']),(409,3))
        latest,_ = self.tool('check_house',id=key,include_plan=True)
        self.assertEqual(latest['plan']['items'][0]['at'],[2.6,0,1])
        self.assertEqual(latest['revision'],3)
        self.assertEqual(self.http('POST',path+'/undo',dict(revision=3))[0],409)
        self.assertEqual(self.http('POST',path+'/undo',dict(revision=3,by='human'))[1]['plan'],row['plan'])

    def test_only_one_decision_wins(self):
        key = self.tool('start_house',plan=example())[0]['id']
        self.tool('suggest',id=key,revision=1,commands=[dict(cmd='remove',id='seat')])
        def decide(action):
            return self.http('POST','/api/houses/'+key+'/'+action,dict(revision=2))[0]
        with ThreadPoolExecutor(2) as pool:
            accept,discard = pool.map(decide,['accept','discard'])
        self.assertEqual(sorted([accept,discard]),[200,409])
        row = self.db.get(key)
        self.assertEqual(row['revision'],3)
        self.assertNotIn('proposal',row)
        self.assertEqual(len(row['plan']['items']),int(discard==200))
        self.assertEqual(len(self.db._read(key)['history']),int(accept==200))

    def test_racing_writes(self):
        key = self.tool('start_house',plan=example())[0]['id']
        def write(i):
            try:
                self.db.commit(dict(example(),name=str(i)),key=key,expected=1)
                return 200
            except houses.Error as e:
                return e.status
        with ThreadPoolExecutor(4) as pool:
            self.assertEqual(sorted(pool.map(write,range(4))),[200,409,409,409])

    def test_checks_and_images(self):
        self.assertEqual(tools.short_catalogue(),(ROOT/'web/catalogue-short.txt').read_text())
        items = self.tool('search_things',function='sofa',style='classic',size=[2,1,1],licence='CC0')[0]['items']
        self.assertIn('ph-sofa-02',[a['id'] for a in items])
        self.assertEqual(self.tool('search_things',set='no-such-set')[0]['items'],[])
        key = self.tool('start_house',plan=example())[0]['id']
        self.assertEqual(self.tool('check_house',id=key)[0]['problems'],[])
        views,images = self.tool('look_at_house',id=key,views=['dollhouse','den'])
        self.assertEqual(views['views'],['top','dollhouse','den'])
        self.assertEqual(len(images),3)
        for img in images:
            self.assertTrue(base64.b64decode(img['data']).startswith(PNG))
        self.assertEqual(self.tool('photo',id=key,strip=True)[1][0]['mimeType'],'image/png')
        self.assertIn('rooms',self.tool('light',id=key,hours=[8,18])[0])
        self.assertEqual(self.tool('light',id=key,revision=1,hour=12)[0]['revision'],2)
        self.assertIn('glb',self.tool('export',id=key)[0])
        plan = example()
        plan['items'] = []
        key = self.tool('start_house',plan=plan)[0]['id']
        self.assertTrue(self.tool('fill_room',id=key,revision=1,room='den')[0]['pending'])
        self.assertEqual(self.db.get(key)['plan']['items'],[])

    def test_design(self):
        brief = self.tool('interview',words='Two people and a dog working from home')[0]['brief']
        result,images = self.tool('design_house',brief=brief)
        self.assertEqual(len(images),1)
        a,b,c = result['options']
        self.assertEqual([x['option'] for x in (a,b,c)],['A','B','C'])
        self.assertEqual(self.tool('choose_option',liked=b['id'],revision=1,disliked=c['id'],
                                   because='I prefer sunlight')[0]['revision'],2)
        self.assertEqual(self.db.get(a['id'])['revision'],1)

    def test_handbook(self):
        for entry in json.loads((tools.HANDBOOK/'answers.json').read_bytes())['answers']:
            result,pics = self.tool('answer_person',question=entry['ask'][0])
            hit = result['answers'][0]
            self.assertEqual(hit['id'],entry['id'])
            self.assertTrue(hit['answer'] and hit['offer'])
            if entry.get('picture'):
                self.assertEqual(base64.b64decode(pics[0]['data']),(tools.HANDBOOK/entry['picture']).read_bytes())
        self.assertEqual(len(self.tool('answer_person',question='planetarium')[0]['nearest']),3)
        with contextlib.redirect_stdout(StringIO()) as output:
            self.assertEqual(dh.cli(['answer','why bake','--json']),0)
        self.assertTrue(json.loads(output.getvalue())['images'])

    def test_cli_round_trip(self):
        path = self.root/'home.json'
        with patch.object(houses,'store',self.db), patch.object(dh,'ensure_server') as start, \
                patch.object(dh.webbrowser,'open') as browser, contextlib.redirect_stdout(StringIO()) as output:
            self.assertEqual(dh.cli(['new','A home for one person','--out',str(path)]),0)
            self.assertEqual(dh.cli(['check',str(path)]),0)
            self.assertEqual(dh.cli(['render',str(path)]),0)
            self.assertTrue(path.with_suffix('.png').read_bytes().startswith(PNG))
            self.assertEqual(dh.cli(['open',str(path)]),0)
            start.assert_called_once()
            browser.assert_called_once()
            key = output.getvalue().strip().split('house=')[-1]
            plan = self.db.get(key)['plan']
            plan['light']['hour'] = 9
            self.db.commit(plan,key=key,expected=1,human=True)
            self.assertEqual(dh.cli(['read',str(path)]),0)
            self.assertEqual(json.loads(path.read_bytes())['light']['hour'],9)
            path.write_text('{}')
            self.assertEqual(dh.cli(['read',str(path),'--json']),2)
            self.assertEqual(path.read_text(),'{}')
