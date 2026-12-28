import io
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
import unittest
from unittest.mock import Mock, patch

from fixture import fixture
from serve import Handler
from server import houses
from server.package import prepare


class LocalService(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        root = Path(temp.name)
        self.assets, self.body = fixture(root)
        self.db = houses.Store(root / 'store')
        self.key = self.db.commit(dict(name='Home', rooms=[]))['id']

    def http(self, verb, path, headers='', body=b'{}'):
        handler = Handler.__new__(Handler)
        handler.connection = Mock()
        handler.server = SimpleNamespace(server_port=5190, web=self.assets.parent,
                                         houses=self.db, queue=Mock())
        handler.rfile = io.BytesIO((f'{verb} {path} HTTP/1.1\r\nHost: localhost:5190\r\n'
            f'Content-Type: application/json\r\n{headers}\r\n').encode() + body)
        handler.wfile = io.BytesIO()
        handler.handle_one_request()
        header, raw = handler.wfile.getvalue().split(b'\r\n\r\n',1)
        return int(header.split()[1]), raw

    def test_api_sources(self):
        for route in ('/api/houses','/api/health','/api/catalogue','/api/bakes'):
            for headers in ('Origin: null\r\n','Origin: https://example.test\r\n',
                            'Sec-Fetch-Site: same-origin\r\nSec-Fetch-Site: cross-site\r\n'):
                with self.subTest(route=route,headers=headers):
                    self.assertEqual(self.http('GET',route,headers)[0],403)
        self.assertEqual(self.http('GET','/api/houses','Origin: http://localhost:5190\r\n')[0],200)

    def test_request_bounds(self):
        for route in ('/api/houses','/mcp','/api/check'):
            for fields, status in [('Content-Length: 9000000',413),('Content-Length: 3',400),
                    ('Content-Length: 2\r\nTransfer-Encoding: chunked',400),
                    ('Content-Length: 2\r\nContent-Length: 2',400),
                    ('Content-Length: 2\r\nContent-Type: text/plain',415)]:
                with self.subTest(route=route,fields=fields):
                    self.assertEqual(self.http('POST',route,fields+'\r\n')[0],status)

    def test_bake_asset_directory_must_stay_inside_public(self):
        meshes = self.assets/'items'
        other = self.assets.parent/'other'
        meshes.rename(other)
        meshes.symlink_to(other, target_is_directory=True)
        with self.assertRaises(ValueError):
            prepare(self.body,self.assets)

    def test_inbox_cancel_timeout_and_stale_delivery(self):
        token = '12345678-1234-1234-1234-123456789abc'
        data = dict(token=token,revision=1,text='A chair',selected={})
        poll = lambda: self.db.message(self.key,'next_request',{})['request']
        def ask():
            self.db.message(self.key,'ask',data)
        with self.assertRaises(houses.Error):
            ask()
        self.assertIsNone(poll())
        ask()
        self.assertEqual(poll()['text'],data['text'])
        self.db.message(self.key,'ask',dict(token=token,cancel=True))
        with self.assertRaises(houses.Error):
            self.db.message(self.key,'reply_request',data)
        ask()
        with patch.object(houses.time,'time',return_value=houses.time.time()+121):
            self.assertIsNone(poll())
        ask()
        self.db.message(self.key,'reply_request',dict(data,text='A reply'))
        self.db.commit(dict(name='New',rooms=[]),key=self.key,expected=1)
        with patch.object(houses.time,'sleep',side_effect=BrokenPipeError):
            code, events = self.http('GET','/api/houses/'+self.key+'/events')
        self.assertEqual(code,200)
        self.assertNotIn(b'event: reply', events)
        self.assertIsNone(poll())

    def test_plan_download_and_credit_file(self):
        row = self.db.commit(dict(name='Lawn', rooms=[], outside=dict(ground='fs-lawn')))
        url = '/api/houses/'+row['id']+'/'
        for download in ['credits.txt','plan.json','plan.json?credits=1']:
            status,body = self.http('GET',url+download)
            self.assertEqual(status,200)
            for word in (b'fs-lawn', b'CC BY-NC', b'Formosa Sports'):
                self.assertIn(word,body)
