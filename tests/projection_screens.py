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
        self.expect(self.guest.api('screen_folder_save', {'name': 'Privé'}), 401)
        self.expect(self.guest.api('screen_move', {}), 401)
        self.expect(self.admin.api('screen_save', {}, authenticated=False), 403)
        self.expect(self.admin.api('screen_folder_save', {'name': 'Privé'}, authenticated=False), 403)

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
        self.assertEqual([(item['completed'], item['remaining'], item['total']) for item in classes], [(1, 1, 2)])
        png = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR1sAAAAASUVORK5CYII=')
        image = self.expect(self.admin.upload('upload', 'Plan.png', png, 'image/png'))['file']
        self.expect(self.admin.api('screen_save', {'widgets': [widget('table', rows=[['a'], ['b','c']])]}), 400)
        screen = self.expect(self.admin.api('screen_save', {
            'name': 'Présentation privée', 'theme': 'lagon',
            'appearance': {'material':'glass','backdrop':{'kind':'image','imageId':image['id'],
                'angle':-28,'x':84,'grain':91,'colors':['#114477','#ffffee','url(https://example.com)'],
                'localImage':'data:image/webp;base64,abc','shade':72}},
            'widgets': [
                widget('text', text='  Consigne\nDeuxième ligne'),
                widget('image', file=image['id'], alt='Plan'),
                widget('sessions', classId=classroom['id'], remaining=0),
            ],
        }), 201)['screen']
        first = self.expect(self.admin.api('screen_read', query='&id=' + screen['id']))['screen']
        self.assertEqual(first, screen)
        self.assertEqual(first['appearance'],{'material':'glass','backdrop':{'kind':'image','imageId':image['id'],
            'angle':0,'x':84,'grain':50,'colors':['#114477','#ffffee'],'shade':72}})
        self.expect(self.guest.api('screen_read', query='&id=' + screen['id']), 401)
        self.expect(self.guest.request('media.php?id=' + image['id']), 404)
        self.assertNotIn('widgets', self.expect(self.admin.api('screen_list'))['screens'][0])

        self.expect(self.admin.api('screen_folder_save', {'name': 'Préparation', 'icon': 'inconnue'}), 400)
        folder = self.expect(self.admin.api('screen_folder_save', {
            'name': 'Préparation', 'description': 'Séances de technologie', 'color': '#34AABE', 'icon': 'class',
        }), 201)['folder']
        self.expect(self.admin.api('screen_move', {**screen, 'folderId': str(uuid.uuid4())}), 404)
        moved = self.expect(self.admin.api('screen_move', {**screen, 'folderId': folder['id']}))['screen']
        self.assertEqual(moved['folderId'], folder['id'])
        self.assertNotIn('widgets', moved)
        folder = self.expect(self.admin.api('screen_folder_save', {**folder, 'name': 'Classe de 4e'}))['folder']
        self.expect(self.admin.api('screen_folder_delete', {**folder, 'revision': 1}), 409)
        updated = self.expect(self.admin.api('screen_save', {
            **screen, 'revision': moved['revision'], 'name': 'Autre titre',
        }))['screen']
        self.assertEqual(updated['folderId'], folder['id'], 'A save from an old editor preserves the folder.')
        self.expect(self.admin.api('screen_save', screen), 409)
        self.expect(self.admin.api('screen_delete', screen), 409)
        archive = self.expect(self.admin.api('export'))
        restored = self.expect(self.admin.upload('import', 'backup.zip', archive, 'application/zip'))
        self.assertEqual(restored['projection_screens'], 1)
        catalog = self.expect(self.admin.api('screen_list'))
        copied_id = next(item['id'] for item in catalog['screens'] if item['id'] != screen['id'])
        copied = self.expect(self.admin.api('screen_read', query='&id=' + copied_id))['screen']
        restored_folder = next(item for item in catalog['folders'] if item['id'] == copied['folderId'])
        self.assertNotEqual(copied['folderId'], folder['id'])
        self.assertEqual({key: restored_folder[key] for key in ('name', 'color', 'icon', 'description')},
                         {'name': 'Classe de 4e', 'color': '#34aabe', 'icon': 'class', 'description': 'Séances de technologie'})
        self.assertNotEqual(copied['widgets'][1]['file'], image['id'])
        self.assertEqual(copied['appearance']['backdrop']['imageId'],copied['widgets'][1]['file'])
        self.assertEqual(copied['appearance']['backdrop']['colors'],first['appearance']['backdrop']['colors'])
        self.assertNotEqual(copied['widgets'][2]['classId'], classroom['id'])
        self.assertEqual(copied['widgets'][0]['text'], '  Consigne\nDeuxième ligne')
        self.expect(self.admin.api('screen_folder_delete', folder))
        unfiled = self.expect(self.admin.api('screen_read', query='&id=' + screen['id']))['screen']
        self.assertNotIn('folderId', unfiled)
        self.assertEqual(unfiled['revision'], updated['revision'])
        self.assertEqual(unfiled['widgets'], updated['widgets'])
        self.expect(self.admin.api('screen_delete', updated))
        self.expect(self.admin.api('screen_read', query='&id=' + screen['id']), 404)

    def test_animated_backdrop_and_card_glass_survive_reload(self):
        card={'id':str(uuid.uuid4()),'kind':'clock',
              'appearance':{'material':'opaque-other','glass':{'opacity':18,'bend':171,'blur':-3,'unknown':34},
                            'opaque':{'opacity':0,'blur':47,'bend':10}}}
        screen=self.expect(self.admin.api('screen_save',{
            'name':'Reflets de test','theme':'saphir',
            'appearance':{'material':'glass','glass':{'opacity':41,'dispersion':300,'shine':51},'opaque':{'opacity':66,'blur':14},
                'backdrop':{'kind':'animated','motion':'reflets','pace':115,'grain':18,'colors':['#9012a3','#2264ff']}},
            'widgets':[card],
        }),201)['screen']
        self.assertEqual(screen['theme'],'saphir')
        self.assertEqual(screen['appearance']['glass'],{'opacity':41,'dispersion':200,'shine':51})
        self.assertEqual(screen['appearance']['backdrop'],{'kind':'animated','motion':'reflets','pace':100,'grain':18,'colors':['#9012a3','#2264ff']})
        self.assertEqual(screen['appearance']['opaque'],{'opacity':66,'blur':14})
        self.assertEqual(screen['widgets'][0]['appearance'],{'glass':{'opacity':18,'bend':171,'blur':0},'opaque':{'opacity':0,'blur':32}})
        self.assertEqual(self.expect(self.admin.api('screen_read',query='&id='+screen['id']))['screen'],screen)
        updated=self.expect(self.admin.api('screen_save',{**screen,'appearance':{
            'material':'solid','backdrop':{'kind':'animated','motion':'<svg onload=alert(1)>','pace':0}
        }}))['screen']
        self.assertEqual(updated['appearance']['backdrop'],{'kind':'animated','pace':0})
        self.expect(self.admin.api('screen_delete',updated))

    def test_widget_geometry_appearance_and_media(self):
        def widget(kind, x, y, w, h, **fields):
            return {'id': str(uuid.uuid4()), 'kind': kind, 'grid': dict(x=x,y=y,w=w,h=h), **fields}

        clip = self.expect(self.admin.upload('upload', 'Démo.mp4', b'\x00\x00\x00\x18ftypmp42' + b'\0' * 24, 'video/mp4'))['file']
        video = widget('video', 0, 0, 7, 5, source='online', file=clip['id'], fileName='Démo.mp4', online={
            'url': 'https://youtu.be/M7lc1UVf-VE', 'src': 'https://invalid.example/fake-player',
        })
        image = widget('image', 7, 0, 5, 5, shape='app', fit='cover', size=72, appearance={'background':'#1a6573','font':'lora','textSize':'large'})
        code = '<iframe src="https://example.com/"></iframe>'
        embed = widget('embed', 0, 5, 12, 4, code=code, auto=False)
        geometry = {'name': 'Bento', 'theme': 'prune', 'appearance': {'background':'#ffffff','accent':'#241860','font':'nunito'}}
        self.expect(self.admin.api('screen_save', {**geometry, 'widgets': [video, {**image, 'grid':video['grid']}]}), 400)
        self.expect(self.admin.api('screen_save', {**geometry, 'widgets': [{**image,'grid':dict(x=11,y=0,w=5,h=5)}]}), 400)
        self.expect(self.admin.api('screen_save', {**geometry, 'widgets': [{**video,'online':{'url':'magnet:?xt=unknown'}}]}), 400)
        self.expect(self.admin.api('screen_save', {**geometry, 'widgets': [{**embed,'code':'é'*17000}]}), 400)
        item = {'id':str(uuid.uuid4()),'text':'Vérifier la liaison','checked':True}
        checklist = widget('list', 0, 9, 6, 3, format='check',items=[item],title='Étapes')
        counter = widget('sessions', 6, 9, 6, 3, completed=3,remaining=7,alignX='end',alignY='start')
        saved = self.expect(self.admin.api('screen_save', {
            **geometry, 'fitProjection':True, 'widgets':[video,image,embed,checklist,counter],
        }), 201)['screen']
        self.assertEqual(saved['appearance'],geometry['appearance'])
        self.assertEqual(saved['widgets'][0]['online']['src'],'https://www.youtube-nocookie.com/embed/M7lc1UVf-VE')
        self.assertEqual(saved['widgets'][1]['grid'],image['grid'])
        self.assertEqual(saved['widgets'][1]['appearance'],image['appearance'])
        self.assertEqual(saved['widgets'][1]['shape'],'app')
        self.assertEqual(saved['widgets'][1]['size'],72)
        self.assertEqual(saved['widgets'][2]['code'],code)
        self.assertFalse(saved['widgets'][2]['auto'])
        self.assertTrue(saved['fitProjection'])
        self.assertEqual(saved['widgets'][3]['items'],[item])
        self.assertEqual(saved['widgets'][4]['alignX'],'end')
        self.assertEqual(saved['widgets'][4]['completed'],3)
        info = next(record for record in self.expect(self.admin.api('screen_list'))['screens'] if record['id']==saved['id'])
        self.assertEqual(info['preview'][3]['grid'],checklist['grid'])
        self.assertEqual(info['preview'][3]['sample'],item['text'])
        self.assertNotIn('code',info['preview'][2])

        archive = self.expect(self.admin.api('export'))
        self.expect(self.admin.upload('import','bento.zip',archive,'application/zip'))
        summaries = self.expect(self.admin.api('screen_list'))['screens']
        copied_id = next(item['id'] for item in summaries if item['name']=='Bento' and item['id']!=saved['id'])
        copied = self.expect(self.admin.api('screen_read',query='&id='+copied_id))['screen']
        self.assertNotEqual(copied['widgets'][0]['file'],clip['id'])
        self.assertEqual(copied['widgets'][0]['online'],saved['widgets'][0]['online'])
        self.assertEqual(copied['widgets'][1]['grid'],image['grid'])
        self.assertEqual(copied['widgets'][2]['code'],code)


if __name__ == '__main__':
    unittest.main(argv=[__file__, *smoke.REMAINING], verbosity=2)
