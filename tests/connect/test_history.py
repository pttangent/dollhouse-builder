import base64
import copy
import tempfile
import unittest
from server import houses, tools


class History(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.db = houses.Store(directory.name)
        self.plan = tools.worker.call('normalize', plan=dict(
            rooms=[dict(id='den', poly=[[0,0],[4,0],[4,4],[0,4]])],
            points=[dict(id='tap', room='den', kind='water', at=[1,1,1], by='human')]))
        self.key = self.db.commit(self.plan)['id']

    def test_protect_point(self):
        change = dict(self.plan, points=[])
        with self.assertRaises(houses.Error) as error:
            self.db.commit(change, key=self.key, expected=1)
        self.assertEqual(error.exception.status, 409)
        proposed = self.db.commit(change, key=self.key, expected=1, propose=True)
        self.assertEqual(proposed['proposal']['protected'], ['tap'])

    def test_restore_exact_snapshot(self):
        change = copy.deepcopy(self.plan)
        change['rooms'][0]['name'] = 'Updated'
        row = self.db.commit(change, key=self.key, expected=1, human=True)
        self.assertEqual(row['plan']['rooms'][0]['by'], 'human')
        restored = self.db.commit(key=self.key, expected=2, undo=True, human=True)
        self.assertEqual(restored['plan'], self.plan)

    def test_noop_does_not_hide_previous_edit(self):
        changed = dict(self.plan, name='Changed')
        row = self.db.commit(changed, key=self.key, expected=1)
        same = self.db.commit(changed, key=self.key, expected=2)
        self.assertEqual(row, same)
        self.assertEqual(self.db.commit(key=self.key, expected=2, undo=True, human=True)['plan'], self.plan)

    def test_import_requires_plan(self):
        with self.assertRaises(houses.Error):
            tools.worker.call('normalize', plan=dict(error='wrong file'))

    def test_live_exports_include_restricted_surfaces(self):
        plan = dict(self.plan, outside=dict(ground='fs-lawn'))
        self.assertFalse(tools.rights(plan)['commercial'])
        for action in ('preview','glb'):
            payload = tools.worker.call(action, plan=plan)
            self.assertIn(b'Formosa Sports',base64.b64decode(payload))

    def test_finish_is_not_furniture(self):
        with self.assertRaises(houses.Error):
            self.db.commit(dict(self.plan,items=[dict(id='thing',asset='fs-lawn',at=[2,0,2])]))

    def test_bad_room_data_is_a_validation_error(self):
        for fields in (dict(walls=['oak']),dict(floor=[]),dict(use={}),dict(name=42)):
            room = dict(self.plan['rooms'][0],**fields)
            with self.assertRaises(houses.Error):
                tools.worker.call('normalize',plan=dict(rooms=[room]))
