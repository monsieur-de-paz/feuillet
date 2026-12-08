#!/usr/bin/env python3
"""Class progression, curriculum editions, private state and backup remapping."""
import unittest
import uuid

import smoke


class Pedagogy(unittest.TestCase):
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

    def call(self, action, data=None, **kwargs):
        return self.admin.api('pedagogy_' + action, data, **kwargs)

    def test_class_progress_copy_and_backup(self):
        self.assertFalse(self.admin.session()['pedagogy_enabled'])
        self.assertEqual(self.expect(self.call('workspace'))['classes'], [])
        self.expect(self.call('toggle', {'enabled': True}, authenticated=False), 403)
        self.expect(self.call('toggle'), 405)
        self.expect(self.guest.api('pedagogy_workspace'), 401)
        self.expect(self.call('toggle', {'enabled': True}))
        self.assertTrue(self.admin.session()['pedagogy_enabled'])
        self.assertFalse(self.guest.session()['pedagogy_enabled'])

        profiles = self.expect(self.call('workspace'))['programs']
        self.assertFalse(any(row['level'] == '6e' and row['subject'] == 'Technologie' for row in profiles))
        programme_id = 'college-4e-technologie-2024'
        self.expect(self.call('save_class', {'label': '4e', 'school_year': 2024, 'program_id': programme_id}), 400)
        programme = self.expect(self.call('program', query='&id=' + programme_id))['program']
        official = programme['sections'][0]['items'][0]
        custom = {'id': str(uuid.uuid4()), 'label': 'Tester un montage en binôme'}
        sections = [{'id': str(uuid.uuid4()), 'label': 'Atelier', 'items': [custom]}]
        classroom = self.expect(self.call('save_class', {
            'label': '4e2 — parcours de vérification', 'school': 'Établissement de démonstration',
            'school_year': 2026, 'program_id': programme_id, 'custom_sections': sections,
        }))['class']
        private_page = self.expect(self.admin.api('save', {'title': 'Mise en pratique privée'}))['page']
        public_page = self.expect(self.admin.api('save', {'title': 'Activité de démonstration'}))['page']
        self.expect(self.admin.api('publish', {key: public_page[key] for key in ('id', 'version')}))
        workspace = self.expect(self.call('workspace'))
        self.assertEqual(sorted(row['id'] for row in workspace['pages']), sorted([public_page['id'], private_page['id']]))
        session_draft = {
            'title': 'Analyser et vérifier un montage', 'date': '2026-10-07', 'notes': 'Préparer deux postes.',
            'page_ids': [private_page['id'], public_page['id']], 'competency_ids': [official['id'], custom['id']],
        }
        write = {'class_id': classroom['id'], 'revision': classroom['revision'], 'session': session_draft}
        self.expect(self.call('save_session', {**write, 'session': {**session_draft, 'date': '2026-02-31'}}), 400)
        self.expect(self.call('save_session', {**write, 'session': {**session_draft, 'competency_ids': ['introuvable']}}), 400)
        planned = self.expect(self.call('save_session', write))['class']
        self.assertEqual(planned['sessions'][0]['status'], 'planned')
        self.expect(self.call('save_session', write), 409)
        completed = self.expect(self.call('save_session', {
            'class_id': planned['id'], 'revision': planned['revision'],
            'session': {'id': planned['sessions'][0]['id'], 'status': 'completed'},
        }))['class']
        self.assertEqual(completed['sessions'][0]['page_ids'], session_draft['page_ids'])
        self.assertIsNotNone(completed['sessions'][0]['completed_at'])
        self.expect(self.call('save_class', {'id': completed['id'], 'revision': completed['revision'], 'custom_sections': []}), 409)
        self.expect(self.call('save_class', {'id': completed['id'], 'revision': completed['revision'], 'school_year': 2027}), 400)

        duplicated = self.expect(self.call('duplicate_class', {
            'id': completed['id'], 'revision': completed['revision'], 'label': '4e3 — progression copiée', 'school_year': 2027,
        }))['class']
        self.assertEqual(duplicated['custom_sections'], sections)
        self.assertEqual(duplicated['sessions'][0]['status'], 'planned')
        self.assertIsNone(duplicated['sessions'][0]['date'])
        self.assertIsNone(duplicated['sessions'][0]['completed_at'])
        self.assertNotEqual(duplicated['sessions'][0]['id'], completed['sessions'][0]['id'])
        page_summary = self.expect(self.call('page', query='&id=' + public_page['id']))
        self.assertCountEqual([row['label'] for row in page_summary['competencies']], [official['label'], custom['label']])
        self.assertEqual({key for row in page_summary['competencies'] for key in row}, {'id', 'label', 'source_url', 'source_label', 'program_id'})
        self.expect(self.guest.api('pedagogy_page', query='&id=' + public_page['id']), 401)
        self.assertNotIn(b'progression copi', self.expect(self.guest.request('index.php?read=1&page=' + public_page['id'])))

        self.expect(self.call('delete_session', {'class_id': duplicated['id'], 'revision': duplicated['revision'], 'id': duplicated['sessions'][0]['id']}))
        archive = self.expect(self.admin.api('export'))
        check = self.expect(self.admin.upload('backup_verify', 'progressions.zip', archive, 'application/zip'))
        self.assertEqual(check['pedagogy_classes'], 2)
        self.assertEqual(len(self.expect(self.call('workspace'))['classes']), 2)
        self.expect(self.call('toggle', {'enabled': False}))
        self.assertFalse(self.expect(self.call('status'))['enabled'])
        self.expect(self.call('program', query='&id=' + programme_id), 409)
        imported = self.expect(self.admin.upload('import', 'progressions.zip', archive, 'application/zip', fields={'apply_settings': '1'}))
        self.assertEqual(imported['pedagogy_classes'], 2)
        restored_workspace = self.expect(self.call('workspace'))
        self.assertTrue(restored_workspace['enabled'])
        self.assertEqual(len(restored_workspace['classes']), 4)
        restored = next(item for item in restored_workspace['classes'] if item['id'] != completed['id'] and item['label'] == completed['label'])
        self.assertEqual(restored['sessions'][0]['completed_at'], completed['sessions'][0]['completed_at'])
        self.assertFalse(set(session_draft['page_ids']) & set(restored['sessions'][0]['page_ids']))
        self.assertEqual(len(restored['sessions'][0]['page_ids']), 2)
        self.assertTrue(set(restored['sessions'][0]['page_ids']) <= {row['id'] for row in restored_workspace['pages']})

    def test_duplicate_after_official_curriculum_change(self):
        self.expect(self.call('toggle', {'enabled': True}))
        former = 'college-3e-technologie-2020'
        official = self.expect(self.call('program', query='&id=' + former))['program']['sections'][0]['items'][0]
        old = self.expect(self.call('save_class', {'label': '3e', 'school_year': 2025, 'program_id': former}))['class']
        old = self.expect(self.call('save_session', {'class_id': old['id'], 'revision': old['revision'],
            'session': {'title': 'Du programme précédent', 'competency_ids': [official['id']]}}))['class']
        copied = self.expect(self.call('duplicate_class', {'id': old['id'], 'revision': old['revision'], 'label': '3e', 'school_year': 2026}))
        self.assertEqual(copied['class']['program_id'], 'college-3e-technologie-2024')
        self.assertTrue(copied['program_changed'])
        self.assertEqual(copied['removed_competency_links'], 1)
        self.assertEqual(copied['class']['sessions'][0]['competency_ids'], [])
        self.expect(self.call('delete_class', {'id': old['id'], 'revision': old['revision']}))


if __name__ == '__main__':
    unittest.main(argv=[__file__] + smoke.REMAINING, verbosity=2)
