#!/usr/bin/env python3
"""Projection screens, private access, and restoration of widget references."""
import base64
import unittest
import uuid

import smoke


class ProjectionScreens(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        smoke.Integration.setUpClass()
        cls.admin = smoke.Integration.admin
        cls.guest = smoke.Integration.visitor

    @classmethod
    def tearDownClass(cls):
        smoke.Integration.tearDownClass()

    def expect(self, response, status=200):
        self.assertEqual(response[0], status, response[1])
        return response[1]

    def test_screens_and_widget_links_survive_backup(self):
        def widget(kind, **fields):
            return {'id': str(uuid.uuid4()), 'kind': kind, **fields}

        self.assertNotIn(b'data-feuillet-tool="screens"', self.expect(self.guest.request('index.php?tool=screens')))
        self.expect(self.admin.api('settings', {'notebook': {'visitor_tools': {'screens': 'menu'}}}))
        guest_tool = self.expect(self.guest.request('index.php?tool=screens'))
        self.assertIn(b'data-tool-admin="0"', guest_tool)
        self.assertIn(b'layout-dashboard', guest_tool)
        self.expect(self.guest.api('screen_list'), 401)
        self.expect(self.guest.api('screen_counts'), 401)
        self.expect(self.guest.api('screen_save', {}), 401)
        self.expect(self.admin.api('screen_save', {}, authenticated=False), 403)

        self.expect(self.admin.api('pedagogy_toggle', {'enabled': True}))
        classroom = self.expect(self.admin.api('pedagogy_save_class', {
            'label': 'Classe témoin', 'school_year': 2026, 'program_id': 'college-4e-technologie-2024',
        }))['class']
        for label, status in [('Première séance', 'completed'), ('Deuxième séance', 'planned')]:
            classroom = self.expect(self.admin.api('pedagogy_save_session', {
                'class_id': classroom['id'], 'revision': classroom['revision'],
                'session': {'title': label, 'status': status},
            }))['class']
        classes = self.expect(self.admin.api('screen_counts'))['classes']
        self.assertEqual([(item['remaining'], item['total']) for item in classes], [(1, 2)])
        png = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR1sAAAAASUVORK5CYII=')
        image = self.expect(self.admin.upload('upload', 'Plan.png', png, 'image/png'))['file']
        self.expect(self.admin.api('screen_save', {'widgets': [widget('table', rows=[['a'], ['b','c']])]}), 400)
        screen = self.expect(self.admin.api('screen_save', {
            'name': 'Présentation privée', 'theme': 'lagon',
            'widgets': [
                widget('text', text='  Consigne\nDeuxième ligne'),
                widget('image', file=image['id'], alt='Plan'),
                widget('sessions', classId=classroom['id'], remaining=0),
            ],
        }), 201)['screen']
        first = self.expect(self.admin.api('screen_read', query='&id=' + screen['id']))['screen']
        self.assertEqual(first, screen)
        self.expect(self.guest.api('screen_read', query='&id=' + screen['id']), 401)
        self.expect(self.guest.request('media.php?id=' + image['id']), 404)
        self.assertNotIn('widgets', self.expect(self.admin.api('screen_list'))['screens'][0])
        updated = self.expect(self.admin.api('screen_save', {**screen, 'name': 'Autre titre'}))['screen']
        self.expect(self.admin.api('screen_save', screen), 409)
        self.expect(self.admin.api('screen_delete', screen), 409)
        archive = self.expect(self.admin.api('export'))
        restored = self.expect(self.admin.upload('import', 'backup.zip', archive, 'application/zip'))
        self.assertEqual(restored['projection_screens'], 1)
        listing = self.expect(self.admin.api('screen_list'))['screens']
        copied_id = next(item['id'] for item in listing if item['id'] != screen['id'])
        copied = self.expect(self.admin.api('screen_read', query='&id=' + copied_id))['screen']
        self.assertNotEqual(copied['widgets'][1]['file'], image['id'])
        self.assertNotEqual(copied['widgets'][2]['classId'], classroom['id'])
        self.assertEqual(copied['widgets'][0]['text'], '  Consigne\nDeuxième ligne')
        self.expect(self.admin.api('screen_delete', updated))
        self.expect(self.admin.api('screen_read', query='&id=' + screen['id']), 404)


if __name__ == '__main__':
    unittest.main(argv=[__file__, *smoke.REMAINING], verbosity=2)
