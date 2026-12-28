"""Run with python3 -B assets/made/rooms/test_rooms.py after both exports."""
import ast
import json
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
PUBLIC = ROOT/'web/public'
ITEMS = json.loads((HERE/'things.json').read_text())


class RoomModels(unittest.TestCase):
    def test_manifest(self):
        catalogue = json.loads((PUBLIC/'catalogue.json').read_text())
        categories = {e['id'] for e in catalogue['categories']}
        functions = {n.name for n in ast.parse((HERE/'make.py').read_text()).body
                     if isinstance(n,ast.FunctionDef)}
        self.assertTrue(0 < len(ITEMS) <= 15)
        for field in ('id','make','en','zh'):
            self.assertEqual(len(ITEMS),len({e[field] for e in ITEMS}))
        for e in ITEMS:
            self.assertRegex(e['id'],r'^mk-[a-z0-9-]+$')
            self.assertIn(e['make'],functions)
            self.assertIn(e['category'],categories)
            self.assertIn(e['mount'],('floor','wall'))
            self.assertEqual(e['mount']=='wall','y' in e)
            self.assertTrue(e['rooms'].split())
            self.assertFalse(any(a['id']!=e['id'] and a['en']==e['en'] for a in catalogue['items']))

    def test_exports(self):
        for e in ITEMS:
            key = e['id']
            with self.subTest(asset=key):
                meta = json.loads((ROOT/'.work/meta'/f'{key}.json').read_text())
                self.assertEqual((PUBLIC/'thumbs'/f'{key}.webp').read_bytes()[8:12],b'WEBP')
                w,h,d = meta['size']
                origin = (-w/2,0,0 if e['mount']=='wall' else -d/2)
                for light in (False,True):
                    path = PUBLIC/'items'/('small' if light else '')/f'{key}.glb'
                    data = path.read_bytes()
                    self.assertEqual(data[:4],b'glTF')
                    self.assertEqual(int.from_bytes(data[8:12],'little'),len(data))
                    g = json.loads(data[20:20+int.from_bytes(data[12:16],'little')])
                    parts = [p for m in g['meshes'] for p in m['primitives']]
                    for p in parts:
                        self.assertTrue({'POSITION','NORMAL','_AO'} <= p['attributes'].keys())
                    pos = [g['accessors'][p['attributes']['POSITION']] for p in parts]
                    tris = sum(g['accessors'][p['indices']]['count']//3 for p in parts)
                    self.assertGreater(tris,0)
                    if light:
                        self.assertLess(len(data)//1024,meta['kb'])
                        self.assertLess(tris,meta['tris'])
                        self.assertLessEqual(tris,6000)
                    else:
                        self.assertEqual(tris,meta['tris'])
                    # Decimation can move a curved edge a few millimetres.
                    for i,lo in enumerate(origin):
                        eps = .003 if light else .0006
                        self.assertAlmostEqual(min(a['min'][i] for a in pos),lo,delta=eps)
                        self.assertAlmostEqual(max(a['max'][i] for a in pos),lo+meta['size'][i],delta=eps)


if __name__=='__main__':
    unittest.main()
