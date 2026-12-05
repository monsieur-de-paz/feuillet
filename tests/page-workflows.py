#!/usr/bin/env python3
"""Public preview, presentation, reusable page templates and backup dry runs."""
import importlib.util
import pathlib
import unittest

here = pathlib.Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('workflow_harness', here / 'smoke.py')
harness = importlib.util.module_from_spec(spec)
spec.loader.exec_module(harness)


def doc(*nodes):
    return {'type': 'doc', 'content': list(nodes)}


def block(text, kind='paragraph'):
    return {'type': kind, 'content': [{'type': 'text', 'text': text}]}


class Workflows(unittest.TestCase):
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

    def test_preview_and_draft_restore(self):
        page = self.ok(self.admin.api('save', {'title': 'Lecteur', 'content': doc(block('Texte publié'))}))['page']
        url = 'index.php?read=1&student=1&page=' + page['id']
        self.ok(self.admin.request(url), 404)
        self.ok(self.admin.api('publish', {key: page[key] for key in ('id', 'version')}))
        page = self.ok(self.admin.api('save', {**page, 'content': doc(block('Brouillon privé'), block('Autre ajout'))}))['page']
        preview = self.ok(self.admin.request(url)).decode()
        self.assertIn('Texte publié', preview)
        self.assertIn('>Connexion<', preview)
        self.assertNotIn('Brouillon privé', preview)
        compare = self.ok(self.admin.api('page_comparison', query='&source=published&id=' + page['id']))
        self.assertEqual(compare['current']['version'], page['version'])
        self.ok(self.guest.api('page_comparison', query='&source=published&id=' + page['id']), 401)
        change = {'id': page['id'], 'version': page['version'], 'source': 'published', 'reference_key': compare['referenceKey'], 'at': 0, 'old': 0, 'remove': True}
        restored = self.ok(self.admin.api('restore_history_change', change))['page']
        self.assertTrue(restored['has_unpublished_changes'])
        self.assertEqual(restored['content']['content'], [block('Texte publié'), block('Autre ajout')])
        self.ok(self.admin.api('restore_history_change', change), 409)
        self.assertNotIn(b'Autre ajout', self.ok(self.guest.request(url)))

    def test_presentation_and_fonts(self):
        self.ok(self.admin.api('settings', {'appearance': {'font': 'source-serif'}}))
        body = doc(block('Intro'), block('Matériel', 'heading'), block('Une pièce'), block('Consignes', 'heading'), block('Assembler'))
        page = self.ok(self.admin.api('save', {'title': 'Présentation', 'content': body}))['page']
        url = 'index.php?present=1&page=' + page['id']
        self.ok(self.guest.request(url), 404)
        html = self.ok(self.admin.request(url)).decode()
        self.assertEqual(html.count('class="presentation-slide"'), 3)
        self.assertIn('Source Serif 4', html)
        self.assertIn('presentation.js', html)
        self.assertIn('data-edit-url', html)
        embedded = 'index.php?edit=1&present_edit=1&page=' + page['id']
        self.ok(self.guest.request(embedded), 403)
        self.ok(self.admin.request(embedded))
        self.ok(self.admin.api('publish', {key: page[key] for key in ('id', 'version')}))
        self.assertNotIn(b'data-edit-url', self.ok(self.guest.request(url)))
        self.assertTrue(self.ok(self.guest.request('fonts/Nunito.woff2')).startswith(b'wOF2'))

    def test_templates_are_snapshots_and_use_separate_databases(self):
        model = self.ok(self.admin.api('save', {'title': 'TP source', 'content': doc(block('Consigne A'))}))['page']
        database = self.ok(self.admin.api('db_save', {'name': 'Remises'}))['database']
        field = self.ok(self.admin.api('property_save', {'db_id': database['id'], 'name': 'Élève', 'type': 'title'}))['property']
        form = self.ok(self.admin.api('form_save', {'db_id': database['id'], 'name': 'Déposer', 'fields': [field['id']], 'public': True}))['form']
        self.ok(self.admin.api('row_save', {'db_id': database['id'], 'values': {field['id']: 'Rendu original'}}))
        child = self.ok(self.admin.api('save', {'title': 'Sous-page source', 'parent_id': model['id'], 'content': doc(block('Ancienne sous-page'))}))['page']
        content = doc(block('Consigne A'), {'type': 'pageLink', 'attrs': {'pageId': child['id']}}, {'type': 'formView', 'attrs': {'formId': form['id']}})
        model = self.ok(self.admin.api('save', {**model, 'content': content}))['page']
        saved = self.ok(self.admin.api('save_page_template', {'page_id': model['id'], 'name': 'Modèle de TP'}))
        model_id = next(item['id'] for item in saved['templates'] if not item['builtin'])
        preview = 'index.php?template_preview=' + model_id
        self.ok(self.guest.request(preview), 401)
        self.ok(self.admin.request('index.php?template_preview=modele-inconnu'), 404)
        self.assertIn('Travaux pratiques', self.ok(self.admin.request('index.php?template_preview=tp')).decode())
        self.ok(self.admin.api('save', {**model, 'content': doc(block('Consigne B'))}))
        rendered = self.ok(self.admin.request(preview)).decode()
        self.assertIn('Consigne A', rendered)
        self.assertIn('Formulaire à configurer', rendered)
        self.assertNotIn('Consigne B', rendered)
        self.assertNotIn('Rendu original', rendered)
        self.ok(self.admin.api('save', {**child, 'content': doc(block('Nouvelle sous-page'))}))
        copies = []
        for _ in range(2):
            target = self.ok(self.admin.api('save', {'title': 'Sans titre'}))['page']
            copy = self.ok(self.admin.api('apply_page_template', {'template_id': model_id, 'page_id': target['id'], 'version': target['version']}))['page']
            nodes = copy['content']['content']
            new_child = self.ok(self.admin.api('page', query='&id=' + nodes[1]['attrs']['pageId']))['page']
            self.assertEqual(nodes[0], block('Consigne A'))
            self.assertEqual(new_child['content']['content'][0], block('Ancienne sous-page'))
            self.assertEqual(new_child['parent_id'], target['id'])
            self.assertNotEqual(nodes[2]['attrs']['formId'], form['id'])
            new_form = self.ok(self.admin.api('form_get', query='&id=' + nodes[2]['attrs']['formId']))['form']
            self.assertFalse(new_form['public'])
            self.assertEqual(self.ok(self.admin.api('db_get', query='&id=' + new_form['db_id']))['rows'], [])
            copies.append(new_form['id'])
        self.assertNotEqual(*copies)
        self.ok(self.admin.api('apply_page_template', {'template_id': 'tp', 'page_id': child['id'], 'version': child['version'] + 1}), 409)
        self.ok(self.guest.api('page_templates'), 401)

        archive = self.ok(self.admin.api('export'))
        report = self.ok(self.admin.upload('backup_verify', 'sauvegarde.zip', archive, 'application/zip'))
        self.assertEqual(report['templates'], 1)
        self.assertEqual(len([item for item in self.ok(self.admin.api('page_templates'))['templates'] if not item['builtin']]), 1)
        self.ok(self.admin.upload('import', 'sauvegarde.zip', archive, 'application/zip'))
        imported = next(item for item in self.ok(self.admin.api('page_templates'))['templates']
                        if not item['builtin'] and item['id'] != model_id)
        destination = self.ok(self.admin.api('save', {'title': 'Sans titre'}))['page']
        result = self.ok(self.admin.api('apply_page_template', {'page_id': destination['id'], 'template_id': imported['id'], 'version': destination['version']}))['page']
        self.assertEqual(result['content']['content'][0], block('Consigne A'))

    def test_backup_verification_does_not_import(self):
        page = self.ok(self.admin.api('save', {'title': 'Une page à sauvegarder'}))['page']
        self.ok(self.guest.api('backup_list'), 401)
        inventory = self.ok(self.admin.api('backup_create', {}))
        archive_id = inventory['archives'][0]['id']
        report = self.ok(self.admin.api('backup_verify', {}, query='&id=' + archive_id))
        self.assertTrue(report['checked'])
        self.assertEqual(report['pages'], 1)
        self.assertEqual(len(self.ok(self.admin.api('pages'))['pages']), 1)
        entry = self.ok(self.admin.api('backup_list'))['archives'][0]
        self.assertTrue(entry['checked_at'])
        archive = self.ok(self.admin.api('backup_download', query='&id=' + archive_id))
        self.assertTrue(archive.startswith(b'PK'))
        self.ok(self.admin.api('backup_restore', {}, query='&id=' + archive_id))
        self.assertEqual(len(self.ok(self.admin.api('pages'))['pages']), 2)
        self.assertEqual(self.ok(self.admin.api('page', query='&id=' + page['id']))['page']['title'], page['title'])
        self.ok(self.admin.api('backup_delete', {}, query='&id=' + archive_id))
        self.ok(self.admin.api('backup_download', query='&id=' + archive_id), 404)


if __name__ == '__main__':
    unittest.main(argv=[__file__] + harness.REMAINING, verbosity=2)
