"""Use the real catalogue so byte AO and compressed attributes reach the importer."""
import json
from pathlib import Path
import subprocess
import tempfile
import unittest
import zipfile

from PIL import Image

import dh
from server.jobs import blender, run_blender
from server.package import ROOT, PUBLIC, package, prepare, plan_hash


def room(hour=16):
    body = dh.request(ROOT/'handbook/pictures/photo.json')
    plan = body['plan']
    plan['light'].update(turn=60,lamps='manual')
    item = next(i for i in plan['items'] if 'lamp' in i['asset'])
    item.update(on_state=True,dim=.25,warm=2200)
    body.update(view=dict(eye=[4.55,1.55,3.75],at=[1.5,.85,.5],fov=58),hour=hour,width=128,height=96)
    return body


def trace(body,folder):
    data,files,_ = prepare(body,render=True)
    package(folder/'input.zip',data,files)
    with zipfile.ZipFile(folder/'input.zip') as z:
        z.extractall(folder)
    p = run_blender(['TEST'],cwd=folder,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,timeout=180)
    if p.returncode:
        raise AssertionError(p.stdout.decode(errors='replace')[-1400:])
    return json.loads((folder/'out/light.json').read_bytes())


class Photo(unittest.TestCase):
    def test_lighting(self):
        body = room()
        data,_,_ = prepare(body,render=True)
        state = data['lighting']
        key = next(i['id'] for i in body['plan']['items'] if 'lamp' in i['asset'])
        self.assertEqual(state['colours'][key],'#ffba75')
        self.assertEqual(state['current']['levels'][key],.25)
        for value,expected in zip(state['current']['sun']['dir'],[-.450236,.603078,.658472]):
            self.assertAlmostEqual(value,expected,5)
        for item in body['plan']['items']:
            item.update(on_state=False)
        self.assertEqual(prepare(body,render=True)[0]['lighting']['current']['levels'][key],0)
        # A look is only drawn. The hour is part of what was traced.
        original = plan_hash(body['plan'])
        body['plan']['render'] = 'toon'
        self.assertEqual(original,plan_hash(body['plan']))
        body['plan']['light']['hour'] = 21
        self.assertNotEqual(original,plan_hash(body['plan']))

    @unittest.skipUnless(blender() and (PUBLIC/'catalogue.json').exists(),'Blender and local catalogue required')
    def test_real_photo(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            body = room()
            meta = trace(body,folder)
            self.assertGreater(meta['sun']['strength'],6)
            with Image.open(folder/'out/photo.png') as image:
                self.assertEqual(image.size,(128,96))
                lo,hi = image.convert('L').getextrema()
                self.assertGreater(hi-lo,60)
