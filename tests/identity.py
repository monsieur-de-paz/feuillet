"""Owner login migration and WebAuthn lifecycle boundaries, disposable install only."""
import unittest
from urllib.parse import urlencode

import smoke


class Identity(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        smoke.Integration.setUpClass()
        cls.admin = smoke.Integration.admin
        cls.password = smoke.Integration.password
        cls.guest = smoke.Integration.visitor

    @classmethod
    def tearDownClass(cls):
        smoke.Integration.tearDownClass()

    def ok(self, response, expected=200):
        self.assertEqual(response[0], expected, response[1])
        return response[1]

    @unittest.skipIf(smoke.ARGS.mysql, 'SQLite migration fixture')
    def test_z_existing_admin_login(self):
        # Simulate an older instance with a delegated account already named admin.
        import sqlite3
        from contextlib import closing
        path = smoke.Integration.install/'storage'/'feuillet.sqlite'
        with closing(sqlite3.connect(path)) as db:
            db.execute("DELETE FROM access_accounts WHERE kind='owner'")
            db.execute("INSERT INTO access_accounts VALUES ('legacy','admin','Legacy','human','','',0,'[]',1,'')")
            db.commit()
        login = self.ok(self.admin.api('identity_settings'))['login']
        self.assertNotEqual(login, 'admin')
        self.assertEqual(self.ok(self.admin.api('identity_settings'))['login'], login)
        client = smoke.Client(self.admin.base)
        client.session()
        self.ok(client.api('login', {'login':'admin','password':self.password}), 401)
        self.assertTrue(self.ok(client.api('login', {'login':login,'password':self.password}))['owner'])

    def test_owner_login(self):
        info = self.ok(self.admin.api('identity_settings'))
        self.assertEqual(info, {'login': 'admin', 'keys': []})
        account = {'action': 'create', 'login': 'admin', 'kind': 'human',
                   'name': 'Test', 'csrf': self.admin.csrf}
        def create():
            return self.admin.request('comptes.php', urlencode(account).encode(),
                                      {'Content-Type': 'application/x-www-form-urlencoded'})
        self.ok(create(), 409)
        account['login'] = 'autre'
        self.ok(create())
        self.ok(self.admin.api('identity_rename', {'login': 'autre', 'password': self.password}), 409)
        self.ok(self.admin.api('identity_rename', {'login': 'cours', 'password': 'wrong'}), 401)
        self.ok(self.admin.api('identity_rename', {'login': 'cours', 'password': self.password}, False), 403)
        self.ok(self.admin.api('identity_rename', {'login': 'cours', 'password': self.password}))
        client = smoke.Client(self.admin.base)
        client.session()
        for login in ['admin', 'autre']:
            self.ok(client.api('login', {'login': login, 'password': self.password}), 401)
        for login in ['COURS', '']:
            session = self.ok(client.api('login', {'login': login, 'password': self.password}))
            self.assertTrue(session['owner'])
            client.session()
            self.ok(client.api('logout', {}))
            client.session()
        self.ok(self.admin.api('identity_rename', {'login': 'admin', 'password': self.password}))

    def test_passkey_requests(self):
        self.ok(self.guest.api('identity_settings'), 403)
        self.ok(self.guest.api('identity_register_options', {}), 403)
        self.ok(self.guest.api('identity_remove', {}), 403)
        self.ok(self.admin.api('identity_register_options', {'password': 'wrong'}), 401)
        self.ok(self.guest.api('identity_sign_options', {}, False), 403)
        self.ok(self.guest.api('identity_sign_options', {}), 403)
        origin = self.admin.base.replace('127.0.0.1', 'localhost')
        client = smoke.Client(origin)
        client.session()
        def send(action, body, site=origin):
            return client.request('api.php?action='+action, body, {'X-CSRF-Token':client.csrf,'Origin':site})
        self.ok(send('identity_sign_options', {}, 'https://other.invalid'), 403)
        self.assertEqual(self.ok(send('identity_sign_options', {'automatic':True})), {'available':False})
        opts = self.ok(send('identity_sign_options', {}))['publicKey']
        self.assertNotIn('allowCredentials', opts)
        self.assertEqual(opts['userVerification'], 'required')
        self.ok(send('identity_sign', {'clientDataJSON':'e30'}), 403)
        self.ok(send('identity_sign', {}), 401)
        self.assertFalse(client.session()['authenticated'])
        self.ok(send('login', {'password': self.password}))
        client.session()
        opts = self.ok(send('identity_register_options', {'password': self.password}))['publicKey']
        self.assertEqual(opts['authenticatorSelection']['residentKey'], 'required')
        self.assertEqual(opts['authenticatorSelection']['userVerification'], 'required')
        self.ok(send('identity_sign', {}), 401)
        self.ok(send('identity_register', {}), 401)
        self.assertEqual(self.ok(client.api('identity_settings'))['keys'], [])


if __name__ == '__main__':
    unittest.main(argv=[__file__, *smoke.REMAINING], verbosity=2)
