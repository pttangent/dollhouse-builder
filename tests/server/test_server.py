import base64
import copy
import io
import json
import os
from pathlib import Path
import random
import shutil
import struct
import subprocess
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch
import zipfile

import dh
from serve import Handler
from server.export import export
from server.gpu import clean_tail
from server.bake.glb import unpack
from server.bake.charts import Cleanup, encode, shelves
from server.bake.pack import publish
from server.jobs import Queue, blender, lock, unpack_result, write, run_blender, failure_note
from server.package import LIMIT, SCRIPTS, package, parse, plan_hash, prepare
from fixture import fixture


class Case(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory(dir=Path(__file__).parent)
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.public,self.body = fixture(self.root)
        self.queue = Queue(self.root/'jobs', self.public)
        env = patch.dict(os.environ, DOLLHOUSE_FAKE_BAKE='1')
        env.start()
        self.addCleanup(env.stop)
        self.body['target'] = 'fake'


class Packaging(Case):
    def test_package(self):
        data,files,_ = prepare(self.body,self.public)
        z = self.root/'input.zip'
        package(z,data,files)
        with zipfile.ZipFile(z) as archive:
            self.assertEqual(set(archive.namelist()), {*SCRIPTS,'scene.json','data/0.glb'})
            self.assertEqual(archive.read('job.py'),Path('server/bake/job.py').read_bytes())
            self.assertEqual(archive.read('data/0.glb'),(self.public/'items/cube.glb').read_bytes())
            self.assertEqual(set(parse(archive.read('scene.json'))['items']),{'cube'})

    def test_data_only(self):
        z = self.root/'bake.zip'
        with zipfile.ZipFile(z,'w') as archive:
            archive.writestr('request.json',json.dumps(self.body))
            archive.writestr('../job.py','bad')
            archive.writestr('data/0.glb','bad')
        self.assertEqual(dh.request(z),self.body)
        unpack_result(z,self.root)
        self.assertFalse((self.root/'job.py').exists())
        self.assertFalse((self.root/'data').exists())

    def test_invalid(self):
        for obj,key,value in [
            ('item','asset','../cube'),('item','asset','nope'),('item','at',[0,float('inf'),0]),
            ('item','yaw',True),('part','positions','not base64'),('part','uvs','aaaa'),
            ('part','indices',base64.b64encode(struct.pack('<3I',1,2,100)).decode()),
            ('part','normals',base64.b64encode(struct.pack('<f',float('nan'))*72).decode()),
            ('part','side',{'normal':[1]}),('body','target','command'),('body','quality','TEST')]:
            with self.subTest(field=key):
                b = copy.deepcopy(self.body)
                {'part':b['shell'][0],'item':b['plan']['items'][0],'body':b}[obj][key] = value
                with self.assertRaises(ValueError):
                    prepare(b,self.public)
        with patch.dict(os.environ,DOLLHOUSE_FAKE_BAKE='0'), self.assertRaises(ValueError):
            prepare(self.body,self.public)
        with self.assertRaises(ValueError):
            parse('{"bad":NaN}')

    @unittest.skipUnless(shutil.which('node'),'Node required')
    def test_hash_and_core(self):
        plan = self.body['plan']
        plan.update(name='屋',extra=[1e-7,1e-6,-0.,1e20,1e21,1.23456,{'名字':'卧室'}])
        plan = dh.core('normalize',plan)
        self.assertEqual(plan_hash(plan),dh.core('hash',plan))
        h = plan_hash(plan)
        plan['items'][0]['on_state'] = False
        plan['rooms'][0]['name'] = 'study'
        self.assertEqual(h,plan_hash(plan))
        plan['items'][0]['yaw'] += 1
        self.assertNotEqual(h,plan_hash(plan))
        self.assertTrue(dh.core('shell',plan)[0]['indices'])

    def test_light(self):
        a = [0,.0001,.1,.25,.5,1,4,8,16,100]
        recovered = 16*(encode(a)/255)**4
        for src,dst in zip(a,recovered):
            self.assertAlmostEqual(min(src,16),dst,delta=min(src,16)*.025+.00001)
        sky = [[[1.]*4 for _ in range(8)] for _ in range(8)]
        sky[2][2] = [0,0,0,1]
        clean = Cleanup(sky,[[0,0,4,8],[4,0,4,8]],1,None)
        lamp = copy.deepcopy(sky)
        lamp[4][2] = [0,0,0,1]
        for row in lamp:
            row[4:] = [[7,7,7,1]]*4
        result = clean.clean(lamp)
        self.assertTrue((result[2,2]==1).all())
        self.assertTrue((result[4,2]==0).all())
        self.assertTrue((result[:,:4]<=1).all())

    def test_layout(self):
        rng = random.Random(7)
        rects,pad = shelves([[rng.random(),rng.random()] for _ in range(700)],512)
        used = set()
        for x,y,w,h in rects.tolist():
            points = {j*512+i for j in range(y,y+h) for i in range(x,x+w)}
            self.assertTrue(used.isdisjoint(points))
            self.assertTrue(w > 2*pad and h > 2*pad and x+w <= 512 and y+h <= 512)
            used.update(points)


class QueueTest(Case):
    def test_export(self):
        q = self.queue
        jid = q.enqueue(self.body)
        q.run_one('local')
        folder = self.root/'site'
        export(q,jid,folder)
        with zipfile.ZipFile(self.root/'site.zip') as z:
            self.assertTrue(z.testzip() is None)
            self.assertEqual(set(z.namelist()),{f.relative_to(folder).as_posix()
                                               for f in folder.rglob('*') if f.is_file()})
            self.assertTrue(any(f.endswith('draco_decoder.wasm') for f in z.namelist()))
            base = 'public/bakes/'+jid+'/'
            self.assertEqual(json.loads(z.read(base+'plan.json')),self.body['plan'])
            self.assertIn(base+'preview-night.webp',z.namelist())
            self.assertNotIn('public/catalogue.json',z.namelist())
            self.assertIn(jid,z.read('index.html').decode())
        with self.assertRaises(ValueError):
            export(q,jid,folder)

    def test_cli_photo(self):
        z = self.root/'bake.zip'
        with zipfile.ZipFile(z,'w') as archive:
            archive.writestr('request.json',json.dumps(self.body))
        dst = self.root/'photo.webp'
        with patch('dh.Queue',return_value=self.queue),patch('sys.stdout',new_callable=io.StringIO) as out:
            self.assertEqual(dh.cli(['photo',str(z),'--room','r','--out',str(dst),'--json']),0)
            state = json.loads(out.getvalue())
            self.assertEqual(state['out'],str(dst))
            self.assertEqual(state['kind'],'render')
            self.assertEqual(dst.read_bytes()[8:12],b'WEBP')

    def test_failure_privacy(self):
        log = ('## phase charts 3.5\nAuthorization: Bearer sample\n'
               'File "C:\\Users\\private\\scene.py", line 45\n'
               'path /Users/private/work/foo\nsecret=private\n'
               'bad sample-value\nRuntimeError: CUDA out of memory')
        tail = clean_tail(log,'sample-value')
        self.assertNotIn('private',tail)
        self.assertNotIn('sample',tail)
        self.assertIn('scene.py',tail)
        (self.root/'log.txt').write_text(tail)
        self.assertIn('memory',failure_note(self.root))

    def test_cli(self):
        z = self.root/'bake.zip'
        with zipfile.ZipFile(z,'w') as archive:
            archive.writestr('request.json',json.dumps(self.body))
        with patch('dh.Queue',return_value=self.queue),patch('sys.stdout',new_callable=io.StringIO) as out:
            self.assertEqual(dh.cli(['bake',str(z),'--wait','--json']),0)
            state = json.loads(out.getvalue())
            self.assertEqual(state['state'],'done')
            self.assertEqual(dh.cli(['status',state['id']]),0)

    def test_resume_and_delete(self):
        jid = self.queue.enqueue(self.body)
        q = Queue(self.root/'jobs', self.public)
        self.assertEqual(q.get(jid)['state'],'queued')
        with lock(q.root/'.local'):
            self.assertFalse(q.run_one('local'))
        self.assertTrue(q.run_one('local'))
        state = self.queue.get(jid)
        self.assertEqual(state['state'],'done',state)
        folder = q.out / jid
        result = json.loads((folder/'bake.json').read_bytes())
        self.assertEqual(result,state['result'])
        self.assertEqual(result['previews'],{'day':'preview.webp','night':'preview-night.webp'})
        self.assertTrue({'package','webp','meshPack'} <= result['phases'].keys())
        self.assertTrue((self.public.parent/state['thumbnail']).is_file())
        self.assertEqual(parse((self.public.parent/state['plan']).read_bytes()),self.body['plan'])
        self.assertEqual(result['lamps'][0]['items'],['a','b'])
        self.assertEqual(result['plan_hash'],plan_hash(self.body['plan']))
        doc,_ = unpack((folder/'house.glb').read_bytes())
        self.assertIn('TEXCOORD_1',doc['meshes'][0]['primitives'][0]['attributes'])
        self.assertEqual((folder/'day.webp').read_bytes()[8:12],b'WEBP')
        self.assertTrue(q.delete(jid))
        self.assertFalse(folder.exists())
        self.assertFalse(q.delete(jid))

    def test_remote_resume(self):
        self.body['target'] = '5090'
        q = self.queue
        jid = q.enqueue(self.body)
        job = q._read(jid)
        job.update(remote='1234',state='baking')
        write(q.root/jid/'state.json',job)
        with patch('server.jobs.gpu',return_value='failed') as runner:
            q.run_one('5090')
            runner.assert_called_once()
            self.assertEqual(runner.call_args.args,('poll','1234'))
        self.assertNotIn('remote',q.get(jid))
        self.assertEqual(q.get(jid)['state'],'failed')

    def test_resume_interrupted_submission(self):
        self.body['target'] = '5090'
        q = self.queue
        jid = q.enqueue(self.body)
        write(q.root/jid/'state.json',dict(q._read(jid),uploading=True,state='sending'))
        (q.root/jid/'receipt').write_text('abc123')
        with patch('server.jobs.gpu',return_value='failed') as runner:
            q.run_one('5090')
            runner.assert_called_once_with('poll','abc123',cwd=q.root/jid,timeout=65)


class HTTP(Case):
    def send(self, method, route, body=b'', host='127.0.0.1:5190', extra='', length=None,
             mime='application/json'):
        req = (f'{method} {route} HTTP/1.1\r\nHost: {host}\r\nContent-Type: {mime}\r\n'
               f'Content-Length: {len(body) if length is None else length}\r\n{extra}\r\n').encode()+body
        data = io.BytesIO()
        sock = SimpleNamespace(makefile=lambda *args:io.BytesIO(req),sendall=data.write,
                               settimeout=lambda n:None)
        server = SimpleNamespace(server_port=5190,queue=self.queue,web=self.public.parent)
        Handler(sock,('127.0.0.1',5000),server)
        head,_,raw = data.getvalue().partition(b'\r\n\r\n')
        self.head = head.decode()
        return int(head.split()[1]),raw

    def test_security(self):
        for method in ('POST','DELETE'):
            for headers in [dict(host='attacker:5190'),dict(host='127.0.0.1:1'),
                            dict(extra='Origin: null\r\n'),dict(extra='Origin: http://evil.org\r\n'),
                            dict(extra='Host: attacker\r\n'),dict(extra='Sec-Fetch-Site: cross-site\r\n')]:
                self.assertEqual(self.send(method,'/api/bake',**headers)[0],403)
        for route in ('/api/bake/../../jobs','/api/bake/%2e%2e','/api/bake/123','/../server/jobs.py',
                      '/%2e%2e/dh.py','/public/%2fetc%2fpasswd'):
            self.assertEqual(self.send('GET',route)[0],404)
        (self.queue.root/'secret').write_text('private')
        (self.public/'escape').symlink_to(self.queue.root)
        self.assertEqual(self.send('GET','/public/escape/secret')[0],404)
        for kwargs,expected in [(dict(length=LIMIT+1),413),(dict(length=-1),400),
                                (dict(extra='Content-Length: 20\r\n'),400),
                                (dict(mime='text/plain'),415),(dict(body=b'{'),400)]:
            self.assertEqual(self.send('POST','/api/bake',**kwargs)[0],expected)
        self.assertEqual(self.queue.list(),[])

    def test_health_and_static(self):
        with patch('server.jobs.online',return_value=False):
            code,raw = self.send('GET','/api/health')
        self.assertEqual(code,200)
        self.assertIn('fake',json.loads(raw)['targets'])
        for ext,mime in [('js','text/javascript'),('wasm','application/wasm'),('webp','image/webp')]:
            (self.public/('asset.'+ext)).write_bytes(b'content')
            self.assertEqual(self.send('GET','/public/asset.'+ext+'?v=2'),(200,b'content'))
            self.assertIn(mime,self.head)

    def test_agents(self):
        code,raw = self.send('GET','/api/')
        self.assertEqual(code,200)
        self.assertIn('text/plain',self.head)
        self.assertIn(b'api/render',raw)
        self.assertEqual(json.loads(self.send('GET','/api/catalogue?q=cube')[1])['total'],1)
        self.assertEqual(self.send('GET','/api/catalogue?limit=-1')[0],400)
        self.assertEqual(self.send('POST','/api/check',length=4*1024**2+1)[0],413)
        for route in ('render','suggest','describe','resolve','check'):
            self.assertEqual(self.send('POST','/api/'+route,b'{}',extra='Origin: null\r\n')[0],403)

    @unittest.skipUnless(shutil.which('node'),'Node required')
    def test_core_api(self):
        plan = dict(rooms=[dict(id='living',use='living',poly=[[0,0],[5,0],[5,4],[0,4]])])
        for route,key in [('check','problems'),('describe','description'),('resolve','items')]:
            code,raw = self.send('POST','/api/'+route,json.dumps(plan).encode())
            self.assertEqual(code,200,raw)
            self.assertIn(key,json.loads(raw))
        req = dict(plan=plan,room='living',budget=2)
        code,raw = self.send('POST','/api/suggest',json.dumps(req).encode())
        self.assertEqual(code,200,raw)
        self.assertTrue({'commands','reason'} & json.loads(raw).keys())
        for bad in [dict(people=True),dict(budget=9999),dict(room='../abc')]:
            self.assertEqual(self.send('POST','/api/suggest',json.dumps({**req,**bad}).encode())[0],400)
        with patch('server.core.subprocess.run',side_effect=subprocess.TimeoutExpired('node',12)):
            self.assertEqual(self.send('POST','/api/resolve',json.dumps(plan).encode())[0],400)

    def test_render(self):
        body = dict(self.body,width=320,height=200,hour=20,view='r')
        for bad in [dict(width=-1),dict(height=True),dict(width=4096,height=4096),
                    dict(hour=25),dict(view='other'),dict(view={'eye':[2,0,0],'at':[2,0,0]})]:
            self.assertEqual(self.send('POST','/api/render',json.dumps({**body,**bad}).encode())[0],400)
        for view in ['r','dollhouse',dict(eye=[1,1.5,1],at=[2,1,3],fov=60)]:
            code,raw = self.send('POST','/api/render',json.dumps(dict(body,view=view)).encode())
            self.assertEqual(code,202,raw)
            jid = json.loads(raw)['id']
            self.queue.run_one('local')
            state = json.loads(self.send('GET','/api/bake/'+jid)[1])
            self.assertEqual(state['kind'],'render')
            self.assertEqual(state['state'],'done',state)
            self.assertEqual(self.send('GET','/'+state['result']['image'])[1][8:12],b'WEBP')
            self.assertIn('image/webp',self.head)
            self.assertEqual(self.send('GET','/'+state['thumbnail'])[0],200)
            self.assertFalse((self.queue.out/jid/'house.glb').exists())

    def test_roundtrip(self):
        code,raw = self.send('POST','/api/bake',json.dumps(self.body).encode(),
                             extra='Origin: http://127.0.0.1:5190\r\n')
        self.assertEqual(code,202,raw)
        jid = json.loads(raw)['id']
        self.assertEqual(json.loads(self.send('GET','/api/bakes')[1])[0]['id'],jid)
        self.queue.run_one('local')
        url = '/api/bake/'+jid
        self.assertEqual(json.loads(self.send('GET',url)[1])['state'],'done')
        self.assertEqual(self.send('GET',f'/public/bakes/{jid}/house.glb')[0],200)
        self.assertIn('model/gltf-binary',self.head)
        self.assertIn('no-cache',self.head)
        self.assertEqual(self.send('DELETE',url)[0],200)
        self.assertEqual(self.send('GET',url)[0],404)


@unittest.skipUnless(os.environ.get('DOLLHOUSE_TEST_BLENDER')=='1' and blender(),'opt-in Blender smoke')
class Blender(Case):
    def test_cpu(self):
        image = self.public/'finishes/wood.webp'
        image.write_bytes(base64.b64decode(
            'UklGRjYAAABXRUJQVlA4ICoAAACwAQCdASoIAAgAAUAmJZgCdLoABSEAAP7Lt/+AunujFv+4OXLiCfYAAAA='))
        path = self.public/'finishes.json'
        f = parse(path.read_bytes())
        f['finishes'][1]['map'] = 'finishes/wood.webp'
        path.write_text(json.dumps(f))
        data,files,_ = prepare(self.body,self.public)
        package(self.root/'input.zip',data,files)
        with zipfile.ZipFile(self.root/'input.zip') as z:
            z.extractall(self.root)
        run_blender(['TEST'],cwd=self.root,check=True,timeout=180)
        raw = self.root/'out'
        job = dict(id='f'*20,plan_hash=plan_hash(data['plan']),quality='draft',target='local')
        result = publish(raw,self.root,job,lambda:1.)
        self.assertGreater(result['rooms']['r']['unit'],.01)
        self.assertIn('meter',result['phases'])
        doc,_ = unpack((self.root/'house.glb').read_bytes())
        self.assertEqual({n['name'] for n in doc['nodes']},{p['name'] for p in data['shell']}|{'a','b'})
        self.assertIn('terracotta',{m['name'] for m in doc['materials']})
        glass = next(m for m in doc['materials'] if m['name']=='@glass')
        self.assertEqual(glass['alphaMode'],'BLEND')
        self.assertLess(glass['pbrMetallicRoughness']['baseColorFactor'][3],.1)
        self.assertEqual(doc['images'][0]['mimeType'],'image/webp')
        self.assertIn('EXT_texture_webp',doc['extensionsRequired'])
        for k in ('lamps0','day','preview','preview-night','thumb'):
            self.assertEqual((self.root/(k+'.webp')).read_bytes()[8:12],b'WEBP')


if __name__ == '__main__':
    unittest.main()
