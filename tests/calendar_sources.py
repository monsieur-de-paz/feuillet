#!/usr/bin/env python3
"""Calendar subscriptions, PDF source permission boundaries and backup round trips."""
import importlib.util
import pathlib
import unittest
import uuid

import smoke

spec=importlib.util.spec_from_file_location('pdf_fixture',pathlib.Path(__file__).with_name('pdf-fixture.py'))
pdf_fixture=importlib.util.module_from_spec(spec)
spec.loader.exec_module(pdf_fixture)

class CalendarSources(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        smoke.Integration.setUpClass()
        cls.admin=smoke.Integration.admin
        cls.guest=smoke.Integration.visitor

    @classmethod
    def tearDownClass(cls):
        smoke.Integration.tearDownClass()

    def expect(self,result,status=200):
        self.assertEqual(result[0],status,result[1])
        return result[1]

    def test_calendar_access_subscription_and_backup(self):
        self.expect(self.guest.api('calendar_list'),401)
        self.expect(self.guest.api('calendar_save',{}),401)
        self.expect(self.admin.api('calendar_save',{},authenticated=False),403)
        event={'title':'Évaluation, mardi; technologie','allDay':True,'start':'2027-01-19','end':'2027-01-20',
               'kind':'assessment','description':'Épreuve : ' + 'é文'*80+'\nBEGIN:VEVENT', 'public':True}
        saved=self.expect(self.admin.api('calendar_save',event),201)['event']
        private=self.expect(self.admin.api('calendar_save',{'title':'Rendez-vous privé','allDay':False,
            'start':'2027-01-19T13:15:00Z','end':'2027-01-19T14:00:00Z'}),201)['event']
        self.expect(self.admin.api('calendar_save',{**event,'start':'2027-02-31'}),400)
        self.expect(self.admin.api('calendar_save',{**event,'end':'2027-01-19'}),400)
        self.expect(self.admin.api('settings',{'notebook':{'visitor_tools':{'calendar':'menu'}}}))
        self.expect(self.guest.api('calendar_list'),401)
        self.expect(self.guest.api('calendar_subscription_status'),401)
        self.assertNotIn('calendar',self.expect(self.guest.api('settings'))['notebook']['visitor_tools'])
        self.assertNotIn(b'data-feuillet-tool="calendar"',self.expect(self.guest.request('index.php?tool=calendar')))
        self.expect(self.guest.request('calendar-ical.php'),404)
        sub=self.expect(self.admin.api('calendar_subscription',{'enabled':True,'scope':'public'}))['subscription']
        path='calendar-ical.php?token='+sub['token']
        public=self.expect(self.guest.request(path))
        self.assertIn(b'DTSTART;VALUE=DATE:20270119\r\nDTEND;VALUE=DATE:20270120\r\n',public)
        self.assertIn('SUMMARY:Évaluation\\, mardi\\; technologie'.encode(),public)
        self.assertNotIn('Rendez-vous privé'.encode(),public)
        self.assertEqual(public.split(b'\r\n').count(b'BEGIN:VEVENT'),1)
        self.assertTrue(all(len(line)<=75 for line in public.split(b'\r\n')))
        for line in public.split(b'\r\n'): line.decode('utf-8')
        changed=self.expect(self.admin.api('calendar_save',{**saved,'title':'Contrôle corrigé'}))['event']
        self.expect(self.admin.api('calendar_save',saved),409)
        updated=self.expect(self.guest.request(path))
        self.assertIn(('UID:'+saved['id']+'@feuillet.invalid').encode(),updated)
        self.assertIn(b'SEQUENCE:1',updated)
        replacement=self.expect(self.admin.api('calendar_subscription',{'enabled':True,'scope':'all'}))['subscription']
        self.expect(self.guest.request(path),404)
        second='calendar-ical.php?token='+replacement['token']
        self.assertIn(b'DTSTART:20270119T131500Z',self.expect(self.guest.request(second)))
        self.expect(self.guest.request('calendar-ical.php?download=1'),401)
        self.expect(self.admin.api('calendar_subscription',{'enabled':False}))
        self.expect(self.guest.request(second),404)
        archive=self.expect(self.admin.api('export'))
        self.expect(self.admin.upload('import','backup-calendar.zip',archive,'application/zip'))
        all_events=self.expect(self.admin.api('calendar_list'))['events']
        copied=next(e for e in all_events if e['id'] not in [saved['id'],private['id']] and e['title']==changed['title'])
        self.assertFalse(copied['public'])
        self.expect(self.admin.api('calendar_delete',changed))
        self.assertNotIn(saved['id'],[e['id'] for e in self.expect(self.admin.api('calendar_list'))['events']])

    def test_calendar_recurrence_occurrences_and_ical(self):
        draft={'title':'Cours récurrent','kind':'lesson','allDay':False,'start':'2027-03-19T08:00:00Z','end':'2027-03-19T09:00:00Z','public':True,
               'recurrence':{'frequency':'weekly','interval':1,'weekdays':[5],'until':None,'count':4,'timeZone':'Europe/Paris'}}
        self.expect(self.admin.api('calendar_save',{**draft,'recurrence':{**draft['recurrence'],'interval':0}}),400)
        series=self.expect(self.admin.api('calendar_save',draft),201)['event']
        self.assertEqual(series['recurrence'],draft['recurrence'])
        self.expect(self.guest.api('calendar_occurrence_delete',{'id':series['id'],'revision':1,'occurrenceDay':'2027-03-26'}),401)
        self.expect(self.admin.api('calendar_occurrence_delete',{'id':series['id'],'revision':1,'occurrenceDay':'2027-03-27'}),409)
        moved=self.expect(self.admin.api('calendar_occurrence_save',{**series,'occurrenceDay':'2027-03-26','start':'2027-03-27T13:00:00Z','end':'2027-03-27T14:00:00Z'}))
        self.assertEqual(moved['series']['excluded'],['2027-03-26'])
        self.assertIsNone(moved['event']['recurrence'])
        self.assertNotEqual(moved['event']['id'],series['id'])
        self.expect(self.admin.api('calendar_occurrence_delete',{'id':series['id'],'revision':1,'occurrenceDay':'2027-04-02'}),409)
        latest=self.expect(self.admin.api('calendar_occurrence_delete',{'id':series['id'],'revision':2,'occurrenceDay':'2027-04-02'}))['series']
        self.assertEqual(latest['excluded'],['2027-03-26','2027-04-02'])
        feed=self.expect(self.admin.request('calendar-ical.php?download=1'))
        for entry in ['TZID:Europe/Paris','DTSTART;TZID=Europe/Paris:20270319T090000','RRULE:FREQ=WEEKLY;INTERVAL=1;BYDAY=FR;WKST=MO;COUNT=4','EXDATE;TZID=Europe/Paris:20270326T090000','DTSTART:20270327T130000Z']:
            self.assertIn(entry.encode(),feed)
        archive=self.expect(self.admin.api('export'))
        self.expect(self.admin.upload('import','backup-calendar-series.zip',archive,'application/zip'))
        records=self.expect(self.admin.api('calendar_list'))['events']
        copy=next(item for item in records if item['title']==latest['title'] and item.get('recurrence') and item['id']!=latest['id'])
        self.assertEqual(copy['recurrence'],latest['recurrence'])
        self.assertEqual(copy['excluded'],latest['excluded'])
        self.assertFalse(copy['public'])

    def test_calendar_custom_types_classes_and_resources(self):
        kind=self.expect(self.admin.api('calendar_type_save',{'label':'Sortie pédagogique','color':'#A855F7'}),201)['type']
        self.assertEqual(kind['color'],'#a855f7')
        self.expect(self.guest.api('calendar_type_save',{'label':'Intrusion','color':'#ffffff'}),401)
        self.expect(self.admin.api('calendar_type_save',{'label':'Invalide','color':'url(javascript:bad)'}),400)
        self.expect(self.admin.api('calendar_type_save',{**kind,'revision':0}),409)
        changed=self.expect(self.admin.api('calendar_type_save',{**kind,'color':'#fa5b36'}))['type']
        self.assertEqual(changed['revision'],2)
        self.assertIn(changed,self.expect(self.admin.api('calendar_list'))['types'])
        self.expect(self.admin.api('pedagogy_toggle',{'enabled':True}))
        classroom=self.expect(self.admin.api('pedagogy_save_class',{'label':'4e3','school':'Collège','school_year':2026,'program_id':'college-4e-technologie-2024'}))['class']
        page=self.expect(self.admin.api('save',{'title':'Page associée privée'}))['page']
        file=self.expect(self.admin.upload('upload','Sujet.pdf',pdf_fixture.pdf_bytes(),'application/pdf'))['file']
        draft={'title':'Événement lié','kind':kind['id'],'allDay':True,'start':'2027-01-19','end':'2027-01-20',
               'location':'4 rue des Écoles','pageIds':[page['id']],'classIds':[classroom['id']],'fileIds':[file['id']],
               'links':[{'label':'Ressources','url':'https://example.org/cours'}],'public':True}
        self.expect(self.admin.api('calendar_save',{**draft,'pageIds':[str(uuid.uuid4())]}),400)
        self.expect(self.admin.api('calendar_save',{**draft,'fileIds':[str(uuid.uuid4())]}),400)
        self.expect(self.admin.api('calendar_save',{**draft,'classIds':[str(uuid.uuid4())]}),400)
        self.expect(self.admin.api('calendar_save',{**draft,'links':[{'url':'javascript:alert(1)'}]}),400)
        event=self.expect(self.admin.api('calendar_save',draft),201)['event']
        catalog=self.expect(self.admin.api('calendar_list'))
        self.assertTrue(catalog['schoolEnabled'])
        self.assertIn('4e3',[item['label'] for item in catalog['classes']])
        self.assertIn(event,catalog['events'])
        self.assertEqual(event['pageIds'],[page['id']])
        self.assertEqual(event['classIds'],[classroom['id']])
        self.assertEqual(event['fileIds'],[file['id']])
        self.expect(self.admin.api('pedagogy_toggle',{'enabled':False}))
        self.assertEqual(self.expect(self.admin.api('calendar_list'))['classes'],[])
        event=self.expect(self.admin.api('calendar_save',{**event,'classIds':[]}))['event']
        self.assertEqual(event['classIds'],[classroom['id']])
        self.expect(self.admin.api('pedagogy_toggle',{'enabled':True}))
        sub=self.expect(self.admin.api('calendar_subscription',{'enabled':True,'scope':'public'}))['subscription']
        self.assertEqual(self.expect(self.admin.api('calendar_subscription_status'))['subscription'],sub)
        feed=self.expect(self.guest.request('calendar-ical.php?token='+sub['token']))
        self.assertIn('CATEGORIES:Sortie pédagogique'.encode(),feed)
        self.assertIn(b'https://example.org/cours',feed)
        self.assertNotIn(classroom['label'].encode(),feed)
        self.assertNotIn(page['id'].encode(),feed)
        self.assertNotIn(file['id'].encode(),feed)
        sub=self.expect(self.admin.api('calendar_subscription',{'enabled':True,'scope':'all'}))['subscription']
        self.assertIn(b'4e3',self.expect(self.guest.request('calendar-ical.php?token='+sub['token'])))
        archive=self.expect(self.admin.api('export'))
        self.expect(self.admin.upload('import','backup-calendar-resources.zip',archive,'application/zip'))
        result=self.expect(self.admin.api('calendar_list'))
        clone=next(item for item in result['events'] if item['title']==event['title'] and item['id']!=event['id'])
        self.assertFalse(clone['public'])
        for key in ['pageIds','classIds','fileIds']:
            self.assertEqual(len(clone[key]),1)
            self.assertNotEqual(clone[key],event[key])
        self.assertEqual(clone['links'],event['links'])
        self.expect(self.admin.api('calendar_subscription',{'enabled':False}))

    def test_sources_privacy_code_copy_and_restore(self):
        pdf=self.expect(self.admin.upload('upload','Cours.pdf',pdf_fixture.pdf_bytes(),'application/pdf'))['file']
        source=self.expect(self.admin.upload('upload','document.tex',b'\\documentclass{article}\n% Commentaire\n<script>alert(1)</script>','text/plain'))['file']
        md=self.expect(self.admin.upload('upload','notes.md',b'# Titre\n**Important**','text/plain'))['file']
        office=self.expect(self.admin.upload('upload','version.docx',b'original','application/octet-stream'))['file']
        pdf_id=pdf['id']
        for f in [source,md,office]:
            self.expect(self.admin.api('pdf_sources_add',{'pdf':pdf_id,'source':f['id']}))
        self.expect(self.guest.api('pdf_sources_add',{'pdf':pdf_id,'source':source['id']}),401)
        self.expect(self.admin.api('pdf_sources_add',{'pdf':pdf_id,'source':source['id']},authenticated=False),403)
        self.expect(self.admin.api('pdf_sources_add',{'pdf':pdf_id,'source':pdf_id}),400)
        relation=lambda file:'id='+file['id']+'&pdf_source='+pdf_id
        self.expect(self.guest.request('pdf-sources.php?id='+pdf_id),404)
        latex=self.expect(self.admin.request('file-preview.php?'+relation(source)))
        self.assertIn(b'class="code-command"',latex)
        self.assertIn(b'&lt;script&gt;',latex)
        self.assertNotIn(b'<script>alert',latex)
        self.assertIn(b'class="code-heading"',self.expect(self.admin.request('file-preview.php?id='+md['id'])))
        doc={'type':'doc','content':[{'type':'fileBlock','attrs':{'fileId':pdf_id,'name':pdf['name'],'mime':pdf['mime'],'size':pdf['size'],'mode':'download'}}]}
        page=self.expect(self.admin.api('save',{'title':'Cours sources','content':doc}))['page']
        page=self.expect(self.admin.api('publish',{'id':page['id'],'version':page['version']}))['page']
        public_page='pdf-sources.php?id='+pdf_id
        self.assertNotIn(b'document.tex',self.expect(self.guest.request(public_page)))
        self.assertNotIn(b'pdf-source-link',self.expect(self.guest.request('pdf-viewer.php?id='+pdf_id)))
        for f in [source,md,office]:
            self.expect(self.guest.request('media.php?'+relation(f)),404)
        self.expect(self.admin.api('pdf_sources_visibility',{'pdf':pdf_id,'source':source['id'],'public':True}))
        self.expect(self.admin.api('pdf_sources_add',{'pdf':pdf_id,'source':source['id']}))
        panel=self.expect(self.guest.request(public_page))
        self.assertIn(b'document.tex',panel)
        self.assertNotIn(b'notes.md',panel)
        self.assertNotIn(b'version.docx',panel)
        self.assertIn(b'pdf-source-link',self.expect(self.guest.request('pdf-viewer.php?id='+pdf_id)))
        self.assertIn(b'class="code-comment"',self.expect(self.guest.request('file-preview.php?'+relation(source))))
        self.assertIn(b'\\documentclass',self.expect(self.guest.request('media.php?'+relation(source)+'&download=1')))
        self.expect(self.guest.request('media.php?id='+source['id']),404)
        self.expect(self.guest.request('media.php?id='+md['id']+'&pdf_source='+pdf_id),404)
        self.expect(self.admin.api('pdf_sources_remove',{'pdf':pdf_id,'source':office['id']}))
        self.expect(self.admin.request('media.php?id='+office['id']))
        archive=self.expect(self.admin.api('export'))
        self.expect(self.admin.upload('import','backup-sources.zip',archive,'application/zip'))
        files=self.expect(self.admin.api('files'))['files']
        new_pdf=next(f for f in files if f['name']=='Cours.pdf' and f['id']!=pdf_id)
        links=self.expect(self.admin.api('pdf_sources_list',query='&id='+new_pdf['id']))['sources']
        self.assertEqual({f['name']:f['public'] for f in links},{'document.tex':True,'notes.md':False})
        self.assertNotIn(source['id'],[f['id'] for f in links])
        self.expect(self.guest.request('pdf-sources.php?id='+new_pdf['id']),404)
        target=self.expect(self.admin.api('save',{'title':'Copie indépendante'}))['page']
        copied=self.expect(self.admin.api('blocks_copy',{'id':target['id'],'version':target['version'],'content':doc,'paths':[[0]]}))['page']
        copied_pdf=next(block['attrs']['fileId'] for block in copied['content']['content'] if block['type']=='fileBlock')
        copy_links=self.expect(self.admin.api('pdf_sources_list',query='&id='+copied_pdf))['sources']
        self.assertEqual({f['name']:f['public'] for f in copy_links},{'document.tex':True,'notes.md':False})
        self.assertNotIn(source['id'],[f['id'] for f in copy_links])
        self.expect(self.admin.api('pdf_sources_visibility',{'pdf':pdf_id,'source':source['id'],'public':False}))
        self.expect(self.guest.request('file-preview.php?'+relation(source)),404)
        self.expect(self.guest.request('media.php?'+relation(source)),404)
        self.expect(self.admin.api('pdf_sources_visibility',{'pdf':pdf_id,'source':source['id'],'public':True}))
        self.expect(self.admin.api('visibility',{'id':page['id'],'version':page['version'],'visibility':'private'}))
        self.expect(self.guest.request('media.php?'+relation(source)),404)

if __name__=='__main__':
    unittest.main(argv=[__file__,*smoke.REMAINING],verbosity=2)
