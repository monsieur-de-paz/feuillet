"""Integration tests for delegated accounts and the bearer-only Feuillet MCP endpoint."""
import re
import unittest
from urllib.parse import urlencode

import smoke


def body_paragraph(text, marks=None):
    item = {'type': 'text', 'text': text}
    if marks:
        item['marks'] = marks
    return {'type': 'paragraph', 'content': [item]}


class Accounts(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        smoke.Integration.setUpClass()
        cls.admin = smoke.Integration.admin
        cls.guest = smoke.Integration.visitor

    @classmethod
    def tearDownClass(cls):
        smoke.Integration.tearDownClass()

    def ok(self, response, status=200):
        self.assertEqual(response[0], status, response[1])
        return response[1]

    def form(self, client, path, values, csrf=True):
        if csrf:
            values = {**values, 'csrf': client.csrf}
        return client.request(path, urlencode(values).encode(), {'Content-Type': 'application/x-www-form-urlencoded'})

    def create(self, login, kind):
        result = self.ok(self.form(self.admin, 'comptes.php', {
            'action': 'create', 'kind': kind, 'login': login, 'name': login,
        })).decode()
        account = re.search(r'name="account" value="([a-f0-9-]{36})"', result)[1]
        secret = re.search(r'<input readonly value="([^"]+)"', result)[1]
        self.assertNotIn(secret, self.ok(self.admin.request('comptes.php?compte='+account)).decode())
        return account, secret

    def change(self, account, **kwargs):
        path = 'comptes.php?compte='+account
        html = self.ok(self.admin.request(path)).decode()
        version = re.search(r'name="version" value="(\d+)"', html)[1]
        return self.ok(self.form(self.admin, path, {'account': account, 'version': version, **kwargs})).decode()

    def page(self, name, **extra):
        return self.ok(self.admin.api('save', {'title': name, 'content': {'type': 'doc', 'content': [
            body_paragraph('Du texte'), body_paragraph('Texte mis en forme', [{'type': 'bold'}]),
        ]}, **extra}))['page']

    def rpc(self, token, method, params=None, status=200, headers=None, client=None):
        data = {'jsonrpc': '2.0', 'id': 42, 'method': method}
        if params is not None:
            data['params'] = params
        return self.ok((client or self.guest).request('agent.php', data, {
            'Authorization': 'Bearer '+token, **(headers or {}),
        }), status)

    def call(self, token, name, **arguments):
        return self.rpc(token, 'tools/call', {'name': name, 'arguments': arguments})['result']

    def test_scoped_user_permissions_and_revoked_session(self):
        html = self.ok(self.guest.request('comptes.php')).decode()
        self.assertNotIn('Créer un compte', html)
        self.ok(self.form(self.admin, 'comptes.php', {'action': 'create'}, csrf=False), 403)

        target = self.page('Un brouillon réservé')
        child = self.page('Une sous-page cachée', parent_id=target['id'])
        account, password = self.create('lecteur-test', 'human')
        self.change(account, action='grant', page=target['id'], level='read')
        user = smoke.Client(self.admin.base)
        user.session()
        login = self.ok(user.api('login', {'login': 'lecteur-test', 'password': password}))
        self.assertTrue(login['scoped_account'])
        self.assertFalse(user.session()['authenticated'])
        self.assertIn(target['title'], self.ok(user.request('acces.php')).decode())
        self.ok(user.request('acces.php?page='+child['id']), 404)
        self.ok(user.api('page', query='&id='+target['id']), 404)
        self.ok(self.form(user, 'acces.php?page='+target['id'], {'action': 'save', 'version': target['version'], 'title': 'Interdit'}), 403)
        self.change(account, action='grant', page=target['id'], level='edit')
        self.ok(self.form(user, 'acces.php?page='+target['id'], {'action': 'save', 'version': target['version'], 'append': 'Un ajout autorisé'}))
        page = self.ok(self.admin.api('page', query='&id='+target['id']))['page']
        self.assertEqual(page['content']['content'][-1], body_paragraph('Un ajout autorisé'))
        self.assertEqual(page['visibility'], 'private')
        self.change(account, action='revoke')
        self.assertNotIn(target['title'], self.ok(user.request('acces.php')).decode())

    def test_full_browser_agent_and_immediate_revocation(self):
        target = self.page('Contenu privé du propriétaire')
        account, password = self.create('agent-navigateur', 'browser')
        agent = smoke.Client(self.admin.base)
        agent.session()
        login = self.ok(agent.api('login', {'login': 'agent-navigateur', 'password': password}))
        self.assertTrue(login['authenticated'])
        self.assertFalse(agent.session()['owner'])
        self.assertEqual(self.ok(agent.api('page', query='&id='+target['id']))['page']['title'], target['title'])
        page = self.ok(agent.api('save', {'title': 'Page créée par l’agent'}))['page']
        self.ok(agent.api('publish', {'id': page['id'], 'version': page['version']}))
        self.ok(agent.api('trash', {'id': page['id']}))
        self.assertNotIn('Nouveau compte', self.ok(agent.request('comptes.php')).decode())
        self.ok(agent.api('update_status'), 403)
        self.ok(agent.api('identity_settings'), 403)
        self.ok(agent.api('identity_register_options', {}), 403)
        self.ok(agent.api('identity_rename', {'login':'other'}), 403)
        self.rpc(password, 'tools/list', status=401)
        renewed = re.search(r'<input readonly value="([^"]+)"', self.change(account, action='rotate'))[1]
        self.assertFalse(agent.session()['authenticated'])
        self.ok(agent.api('login', {'login': 'agent-navigateur', 'password': password}), 401)
        self.ok(agent.api('login', {'login': 'agent-navigateur', 'password': renewed}))
        self.assertTrue(agent.session()['authenticated'])
        self.change(account, action='revoke')
        self.assertFalse(agent.session()['authenticated'])
        self.ok(agent.api('page', query='&id='+target['id']), 404)

    def test_agent_scope_and_unpublished_revisions(self):
        public = self.page('Version publique')
        self.ok(self.admin.api('publish', {'id': public['id'], 'version': public['version']}))
        public = self.ok(self.admin.api('page', query='&id='+public['id']))['page']
        hidden = self.page('Une page sans autorisation')
        account, token = self.create('agent-essai', 'agent')
        self.assertIn('tools', self.rpc(token, 'initialize', {'protocolVersion': '2025-11-25'})['result']['capabilities'])
        self.assertEqual(self.call(token, 'feuillet_list_pages')['structuredContent']['pages'], [])
        self.rpc(token, 'tools/list', status=403, headers={'Origin': 'https://other.invalid'})
        self.rpc('', 'tools/list', status=401, client=self.admin)
        self.change(account, action='grant', page=public['id'], level='read')
        self.assertNotIn('feuillet_edit_page', [tool['name'] for tool in self.rpc(token,'tools/list')['result']['tools']])
        self.assertTrue(self.call(token, 'feuillet_read_page', id=hidden['id'])['isError'])
        self.assertTrue(self.call(token, 'feuillet_edit_page', id=public['id'], version=public['version'], title='Refusé')['isError'])
        self.change(account, action='grant', page=public['id'], level='edit')
        read = self.call(token, 'feuillet_read_page', id=public['id'])['structuredContent']
        self.assertFalse(read['blocks'][1]['editable'])
        self.assertTrue(self.call(token, 'feuillet_edit_page', id=public['id'], version=read['version'], visibility='public', append='Refusé')['isError'])
        self.assertTrue(self.call(token, 'feuillet_edit_page', id=public['id'], version=read['version'], append='a'+'\n'*12000+'z')['isError'])
        self.assertTrue(self.call(token, 'feuillet_edit_page', id=public['id'], version=read['version'], replace={'index':1,'text':'Interdit'})['isError'])
        result = self.call(token, 'feuillet_edit_page', id=public['id'], version=read['version'], title='Titre brouillon', replace={'index':0,'text':'Modifié'})
        self.assertEqual(result['structuredContent']['title'], 'Titre brouillon')
        self.assertTrue(self.call(token, 'feuillet_edit_page', id=public['id'], version=read['version'], append='Conflit')['isError'])
        visitor = self.ok(self.guest.api('page', query='&id='+public['id']))['page']
        self.assertEqual(visitor['title'], 'Version publique')
        self.change(account, action='grant', page=public['id'], level='none')
        self.assertTrue(self.call(token, 'feuillet_read_page', id=public['id'])['isError'])
        new_token = re.search(r'<input readonly value="([^"]+)"', self.change(account, action='rotate'))[1]
        self.rpc(token, 'tools/list', status=401)
        self.rpc(new_token, 'tools/list')


if __name__ == '__main__':
    unittest.main(argv=[__file__, *smoke.REMAINING], verbosity=2)
