import io
import json
import os
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch
import zipfile

from PIL import Image
import dh
from fixture import fixture
from server.bake.glb import unpack
from server.export import export
from server.jobs import Queue


class Exports(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        public,self.body = fixture(self.root)
        path = public/'catalogue.json'
        data = json.loads(path.read_bytes())
        data['items'][0].update(source='Collection',credit='Sculptor',licence='CC BY-NC 4.0')
        path.write_text(json.dumps(data))
        path = public/'finishes.json'
        data = json.loads(path.read_bytes())
        data['finishes'][0].update(source='Wall',credit='Painter',licence='CC0')
        path.write_text(json.dumps(data))
        self.queue = Queue(self.root/'jobs',public)
        self.body['target'] = 'fake'
        fake = patch.dict(os.environ,DOLLHOUSE_FAKE_BAKE='1')
        fake.start()
        self.addCleanup(fake.stop)

    def test_baked_and_photo_credits(self):
        for photo in (False, True):
            jid = self.queue.enqueue(self.body,render=photo)
            self.queue.run_one('local')
            out = self.queue.out/jid
            with Image.open(out/('photo.webp' if photo else 'preview.webp')) as im:
                for token in (b'Sculptor',b'Painter',b'CC BY-NC'):
                    self.assertIn(token,im.info.get('xmp',b''))
            if not photo:
                export(self.queue,jid,self.root/'viewer')
                with zipfile.ZipFile(self.root/'viewer.zip') as z:
                    base = 'public/bakes/'+jid+'/'
                    self.assertIn(b'credits.txt',z.read('index.html'))
                    self.assertIn(b'Sculptor',z.read(base+'credits.txt'))
                    self.assertIn(b'Painter',z.read(base+'plan.json'))
                    doc,_ = unpack(z.read(base+'house.glb'))
                    self.assertIn('Sculptor',str(doc['asset']))
                    self.assertFalse(doc['asset']['extras']['commercial'])

    def test_photo_cannot_replace_input(self):
        plan = self.root/'source.zip'
        with zipfile.ZipFile(plan,'w') as z:
            z.writestr('request.json',json.dumps(self.body))
        before = plan.read_bytes()
        with patch('dh.Queue',return_value=self.queue),patch('sys.stdout',new_callable=io.StringIO):
            self.assertEqual(dh.cli(['photo',str(plan),'--out',str(plan),'--room','r','--json']),2)
        self.assertEqual(plan.read_bytes(),before)

    def test_viewer_can_resolve_its_imports_offline(self):
        import re
        jid = self.queue.enqueue(self.body)
        self.queue.run_one('local')
        folder = self.root/'site'
        export(self.queue,jid,folder)
        missing = set()
        for module in folder.rglob('*.js'):
            for ref in re.findall(r"""\bfrom\s*['"](\.[^'"]+\.js)['"]""",module.read_text()):
                if not (module.parent/ref).is_file():
                    missing.add(ref)
        self.assertFalse(missing,missing)
        for name in ('LICENSE','NOTICE','LICENSE-ASSETS.md','vendor/LICENSE-three','vendor/LICENSE-draco'):
            self.assertTrue((folder/name).is_file(),name)
