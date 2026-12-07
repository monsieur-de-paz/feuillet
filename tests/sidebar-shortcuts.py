#!/usr/bin/env python3
"""Exercise private shortcut preferences, page creation and reader favicons."""
import importlib.util
import pathlib
import unittest
import uuid
from urllib.parse import quote

here = pathlib.Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('shortcut_harness', here / 'smoke.py')
harness = importlib.util.module_from_spec(spec)
spec.loader.exec_module(harness)


class Shortcuts(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        harness.Integration.setUpClass()
        cls.admin = harness.Integration.admin
        cls.guest = harness.Integration.visitor

    @classmethod
    def tearDownClass(cls):
        harness.Integration.tearDownClass()

    def ok(self, response, status=200):
        self.assertEqual(response[0], status, response[1])
        return response[1]

    def test_account_preferences_and_stale_update(self):
        scope = self.ok(self.admin.api('spaces'))['spaces'][0]['id']
        items = [
            {'id': str(uuid.uuid4()), 'label': 'Compte rendu', 'kind': 'newPage',
             'space': scope, 'showIn': scope, 'title': 'Séance', 'open': 'side', 'template': 'tp'},
            {'id': str(uuid.uuid4()), 'label': 'Horloge', 'kind': 'tool', 'target': 'clock'},
        ]
        self.ok(self.guest.api('sidebar_shortcuts'), 401)
        self.ok(self.admin.api('sidebar_shortcuts', {'version': 0, 'items': items}, authenticated=False), 403)
        items[0]['open'] = 'other'
        self.ok(self.admin.api('sidebar_shortcuts', {'version': 0, 'items': items}), 400)
        items[0]['open'] = 'side'
        saved = self.ok(self.admin.api('sidebar_shortcuts', {'version': 0, 'items': items}))
        self.assertEqual(saved, self.ok(self.admin.api('sidebar_shortcuts')))
        self.assertEqual(saved['items'][0]['template'], 'tp')
        self.ok(self.admin.api('sidebar_shortcuts', {'version': 0, 'items': []}), 409)
        updated = self.ok(self.admin.api('sidebar_shortcuts', {'version': 1, 'items': saved['items'][::-1]}))
        self.assertEqual([item['label'] for item in updated['items']], ['Horloge', 'Compte rendu'])

    def test_atomic_creation_with_template(self):
        parent = self.ok(self.admin.api('save', {'title': 'Séances'}))['page']
        payload = {'template_id': 'tp', 'page': {'parent_id': parent['id'], 'title': 'Compte rendu du jour'}}
        result = self.ok(self.admin.api('create_from_template', payload))['page']
        self.assertEqual(result['parent_id'], parent['id'])
        self.assertEqual(result['title'], 'Compte rendu du jour')
        self.assertEqual(result['content']['content'][0]['content'][0]['text'], 'Objectif')
        self.ok(self.guest.request('index.php?edit=1&quick_edit=1&page=' + result['id']), 403)
        self.ok(self.admin.api('create_from_template', {**payload, 'template_id': 'template-deleted'}), 404)
        count = sum(page['parent_id'] == parent['id'] for page in self.ok(self.admin.api('pages'))['pages'])
        self.assertEqual(count, 1)

    def test_reader_favicon_uses_only_published_icon(self):
        blank = self.ok(self.admin.api('save', {'title': 'Sans icône'}))['page']
        page = self.ok(self.admin.api('save', {'title': 'Avec étoile', 'icon': 'lucide:star:#B05634'}))['page']
        default = self.ok(self.admin.request('index.php?page=' + blank['id'])).decode()
        self.assertIn('data-feuillet-favicon href="favicon.svg"', default)
        self.ok(self.admin.api('publish', {key: page[key] for key in ('id', 'version')}))
        self.ok(self.admin.api('save', {**page, 'icon': '💡'}))
        params = 'page=' + page['id']
        state = self.ok(self.guest.request('reader-state.php?' + params))
        self.assertIn('lucide%3Astar', state['favicon'])
        self.assertIn(state['favicon'].split('&')[0], self.ok(self.guest.request('index.php?read=1&' + params)).decode())
        self.assertIn(b'#B05634', self.ok(self.guest.request(state['favicon'])))
        self.assertIn(b'<path', self.ok(self.guest.request('page-icon.php?icon=' + quote('💡'))))
        fallback = self.ok(self.guest.request('page-icon.php?icon=lucide:inexistent'))
        self.assertEqual(fallback, self.ok(self.guest.request('favicon.svg')))


if __name__ == '__main__':
    unittest.main(argv=[__file__] + harness.REMAINING, verbosity=2)
