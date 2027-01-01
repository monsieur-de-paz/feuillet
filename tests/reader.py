#!/usr/bin/env python3
"""Public polling tokens, gallery presentation and access revocation in an isolated install."""
import importlib.util,pathlib,unittest
HERE=pathlib.Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location('reader_harness',HERE/'smoke.py');h=importlib.util.module_from_spec(spec);spec.loader.exec_module(h)
class Reader(unittest.TestCase):
 @classmethod
 def setUpClass(cls):h.Integration.setUpClass();cls.admin=h.Integration.admin;cls.visitor=h.Integration.visitor
 @classmethod
 def tearDownClass(cls):h.Integration.tearDownClass()
 def ok(self,r,status=200):self.assertEqual(r[0],status,r[1]);return r[1]
 def page(self,title,content=None):return self.ok(self.admin.api('save',{'title':title,'content':{'type':'doc','content':content or [{'type':'paragraph'}]}}))['page']
 def publish(self,p):return self.ok(self.admin.api('publish',{'id':p['id'],'version':p['version']}))['page']
 def state(self,p,token='',client=None):return self.ok((client or self.visitor).request('reader-state.php?page='+p['id']+'&token='+token))
 def test_header_width_uses_global_settings_despite_page_override(self):
  p=self.page('Largeur personnalisée')
  p=self.ok(self.admin.api('save',{**p,'appearance':{'width':'wide'}}))['page'];p=self.publish(p)
  for width,pixels in [('normal','780px'),('wide','1200px'),('normal','780px')]:
   self.ok(self.admin.api('settings',{'appearance':{'width':width}}))
   html=self.ok(self.visitor.request('index.php?page='+p['id']+'&read=1')).decode()
   self.assertIn('--reader-header-width:'+pixels,html)
   self.assertIn('--reader-header-width:'+pixels,self.state(p)['appearance'])
   self.assertIn('max-width:1200px',self.state(p)['html'])
 def test_published_tables_respect_pinned_axes_and_header_default(self):
  def cell(label, kind='tableCell'):
   return {'type':kind,'content':[{'type':'paragraph','content':[{'type':'text','text':label}]}]}
  rows=[
   {'type':'tableRow','content':[cell('Titre A','tableHeader'),cell('Titre B','tableHeader')]},
   {'type':'tableRow','content':[cell('Donnée A'),cell('Donnée B')]},
  ]
  cases=[
   ({}, 2, 0, False),
   ({'pinRow':1,'pinColumn':1}, 2, 2, True),
   ({'pinRow':-1,'pinColumn':0}, 0, 2, False),
  ]
  for attrs,row_count,column_count,intersection in cases:
   with self.subTest(attrs=attrs):
    p=self.publish(self.page('Tableau', [{'type':'table','attrs':attrs,'content':rows}]))
    html=self.state(p)['html']
    self.assertEqual(html.count('data-feuillet-pin-row'),row_count)
    self.assertEqual(html.count('data-feuillet-pin-column'),column_count)
    self.assertEqual('data-feuillet-pin-row data-feuillet-pin-column' in html,intersection)
    self.assertIn('<p>Donnée B</p></td>',html)
 def test_01_snapshot_and_token_no_unchanged_html(self):
  p=self.publish(self.page('PAGE_VISIBLE'));state=self.state(p);self.assertIn('PAGE_VISIBLE',state['html']);self.assertEqual(len(state['token']),64)
  unchanged=self.state(p,state['token']);self.assertEqual(unchanged,{'token':state['token']})
  p['title']='BROUILLON_NON_PUBLIE';self.ok(self.admin.api('save',p));state2=self.state(p,state['token']);self.assertEqual(state2,{'token':state['token']})
  state3=self.state(p,client=self.admin);self.assertNotIn('BROUILLON_NON_PUBLIE',state3['html']);self.assertIn('PAGE_VISIBLE',state3['html'])
 def test_02_auto_changes_and_private_revocation(self):
  self.ok(self.admin.api('settings',{'notebook':{'auto_publish':True}}));p=self.publish(self.page('AVANT_AUTO'));state=self.state(p)
  p=self.ok(self.admin.api('save',{**p,'title':'APRES_AUTO'}))['page'];changed=self.state(p,state['token']);self.assertNotEqual(changed['token'],state['token']);self.assertIn('APRES_AUTO',changed['html'])
  self.ok(self.admin.api('visibility',{'id':p['id'],'version':p['version'],'visibility':'private'}));hidden=self.state(p,changed['token'],self.admin);self.assertTrue(hidden['unavailable']);self.assertNotIn('APRES_AUTO',hidden['html']);self.assertIn('Page indisponible',hidden['html'])
  self.ok(self.admin.api('settings',{'notebook':{'auto_publish':False}}))
 def test_03_gallery_same_classes_ratio_order_and_more(self):
  a=self.publish(self.page('CARTE_PREMIERE'));b=self.publish(self.page('CARTE_DEUXIEME'));secret=self.page('CARTE_PRIVEE')
  p=self.publish(self.page('Galerie',[{'type':'gallery','attrs':{'manual':True,'pageIds':[b['id'],secret['id'],a['id']],'columns':1,'rows':1,'aspect':'3/4','title':'Portraits'}}]));
  for card in [a,b]:self.ok(self.admin.api('move',{'id':card['id'],'version':card['version'],'parent_id':p['id']}))
  state=self.state(p);html=state['html']
  self.assertIn('gallery-block gallery-v2 layout-grid',html);self.assertIn('gallery-card-main',html);self.assertIn('gallery-placeholder',html);self.assertIn('--gallery-aspect:3/4',html);self.assertIn('--gallery-columns:1',html);self.assertLess(html.index('CARTE_DEUXIEME'),html.index('CARTE_PREMIERE'));self.assertNotIn('CARTE_PRIVEE',html);self.assertIn('data-gallery-toggle',html);self.assertIn('hidden data-gallery-extra',html)
  self.ok(self.admin.api('settings',{'notebook':{'auto_publish':True}}));a=self.ok(self.admin.api('page',query='&id='+a['id']))['page'];a=self.ok(self.admin.api('save',{**a,'title':'CARTE_RENOMMEE'}))['page'];updated=self.state(p,state['token']);self.assertIn('CARTE_RENOMMEE',updated['html'])
 def test_04_database_visible_changes_but_private_answers_no_token(self):
  db=self.ok(self.admin.api('db_save',{'name':'Base publique','visibility':'public'}))['database'];prop=self.ok(self.admin.api('property_save',{'db_id':db['id'],'name':'Nom','type':'title'}))['property'];row=self.ok(self.admin.api('row_save',{'db_id':db['id'],'values':{prop['id']:'FICHE_INITIALE'}}))['row'];zero=self.ok(self.admin.api('property_save',{'db_id':db['id'],'name':'Zéro','type':'number'}))['property'];row=self.ok(self.admin.api('row_patch',{'id':row['id'],'property_id':zero['id'],'version':row['version'],'value':0}))['row'];p=self.publish(self.page('Une base',[{'type':'databaseView','attrs':{'dbId':db['id']}},{'type':'databaseView','attrs':{'dbId':db['id'],'viewConfig':{'layout':'gallery'}}}]));state=self.state(p);self.assertIn('<strong>Zéro</strong><p>0</p>',state['html'])
  self.ok(self.admin.api('row_patch',{'id':row['id'],'property_id':prop['id'],'version':row['version'],'value':'FICHE_MODIFIEE'}));changed=self.state(p,state['token']);self.assertIn('FICHE_MODIFIEE',changed['html'])
  self.ok(self.admin.api('row_save',{'db_id':db['id'],'visibility':'private','values':{prop['id']:'REPONSE_PRIVEE_SECRETE'}}));same=self.state(p,changed['token']);self.assertEqual(same,{'token':changed['token']})
 def test_06_page_links_follow_published_titles_not_creation_labels(self):
  self.ok(self.admin.api('settings',{'notebook':{'auto_publish':False}}))
  root=self.page('Ressources');child=self.page('Sans titre');child=self.ok(self.admin.api('move',{'id':child['id'],'version':child['version'],'parent_id':root['id']}))['page']
  link={'type':'pageLink','attrs':{'pageId':child['id'],'label':'Sans titre','icon':'📄'}}
  root=self.ok(self.admin.api('save',{**root,'content':{'type':'doc','content':[{'type':'columns','content':[{'type':'column','content':[link]}]}]}}))['page']
  child=self.ok(self.admin.api('save',{**child,'title':'4eme & découvertes'}))['page'];root=self.publish(root)
  html=self.ok(self.visitor.request('index.php?page='+root['id']+'&read=1&root='+root['id'])).decode();self.assertIn('4eme &amp; découvertes</strong>',html);self.assertNotIn('Sans titre',html)
  state=self.state(root);self.assertIn('4eme &amp; découvertes</strong>',state['html'])
  child=self.ok(self.admin.api('page',query='&id='+child['id']))['page'];child=self.ok(self.admin.api('save',{**child,'title':'TITRE_BROUILLON_SECRET'}))['page'];unchanged=self.state(root,state['token']);self.assertEqual(unchanged,{'token':state['token']})
  html=self.ok(self.admin.request('index.php?page='+root['id']+'&read=1&root='+root['id'])).decode();self.assertNotIn('TITRE_BROUILLON_SECRET',html);self.assertIn('4eme &amp; découvertes</strong>',html)
  self.publish(child);updated=self.state(root,state['token']);self.assertIn('TITRE_BROUILLON_SECRET</strong>',updated['html']);self.assertNotEqual(updated['token'],state['token'])
  self.assertEqual(self.ok(self.admin.api('page',query='&id='+root['id']))['page']['content']['content'][0]['content'][0]['content'][0]['attrs']['label'],'Sans titre')
 def test_05_empty_home_brand_and_theme_controls(self):
  n=self.ok(self.admin.api('settings'))['notebook'];self.ok(self.admin.api('settings',{'notebook':{**n,'icon':'lucide:book-open:#2563EB'}}));state=self.ok(self.visitor.request('reader-state.php'));self.assertIn('icons.svg#book-open',state['breadcrumbs']);self.assertIn('#2563EB',state['breadcrumbs']);html=self.ok(self.visitor.request('index.php?read=1&page='+self.publish(self.page('Page publique'))['id'])).decode();self.assertIn('theme-toggle.css',html);self.assertIn('theme.js',html);self.assertIn('data-reader-theme',html);self.assertIn('data-reader-mobile',html);self.assertIn('aria-label="Installer Feuillet"',html);self.assertNotIn('reader-command-dialog',html)
  self.ok(self.visitor.request('reader-state.php',{},method='POST'),405)
 def test_07_many_readers_on_same_ip_can_follow_public_subpages(self):
  from concurrent.futures import ThreadPoolExecutor
  parent=self.page('Classe de lecteurs');child=self.page('Leçon pour tous')
  child=self.ok(self.admin.api('move',{'id':child['id'],'version':child['version'],'parent_id':parent['id']}))['page'];self.publish(parent)
  def follow(_):
   visitor=h.Client(self.admin.base)
   first=visitor.request('index.php?read=1&page='+parent['id'])
   second=visitor.request('reader-state.php?page='+child['id']+'&root='+parent['id'])
   return first[0],second[0],second[1].get('html','')
  with ThreadPoolExecutor(max_workers=8) as pool:results=list(pool.map(follow,range(32)))
  self.assertEqual(len(results),32)
  for first,second,html in results:self.assertEqual((first,second),(200,200));self.assertIn('Leçon pour tous',html)
 def test_08_direct_recovery_still_enforces_public_permissions(self):
  private=self.page('SECRET_DIRECT_RECOVERY')
  for client in [self.admin,self.visitor]:
   html=self.ok(client.request('index.php?page='+private['id']+'&read=1&edit=0&reader-direct=1'),404).decode()
   self.assertNotIn('SECRET_DIRECT_RECOVERY',html)
  public=self.publish(self.page('PUBLIC_DIRECT_RECOVERY'))
  for client in [self.admin,self.visitor]:
   html=self.ok(client.request('index.php?page='+public['id']+'&read=1&edit=0&reader-direct=1')).decode()
   self.assertIn('PUBLIC_DIRECT_RECOVERY',html);self.assertNotIn('assets/app.js',html)
 def test_09_pedagogy_block_uses_only_published_labels(self):
  self.ok(self.admin.api('settings', {'notebook':{'auto_publish':False}}))
  block = {
   'type':'pedagogyCompetencies',
   'attrs':{'labels':['  Observer\n un objet <technique> ', 'Observer un objet <technique>', None], 'className':'CLASSE_PRIVEE', 'status':'TERMINE'},
   'content':[{'type':'paragraph','content':[{'type':'text','text':'DONNEES_PRIVÉES'}]}],
  }
  page = self.page('Compétences du TP', [block, {'type':'pedagogyCompetencies'}])
  stored = page['content']['content']
  self.assertEqual(stored[0], {'type':'pedagogyCompetencies','attrs':{'labels':['Observer un objet <technique>']}})
  self.assertEqual(stored[1]['attrs'], {'labels':[]})
  page = self.publish(page)
  state = self.state(page)
  self.assertEqual(state['html'].count('data-feuillet-competencies'), 1)
  self.assertIn('<li>Observer un objet &lt;technique&gt;</li>', state['html'])
  for private in ['CLASSE_PRIVEE', 'TERMINE', 'DONNEES_PRIVÉES']:
   self.assertNotIn(private, state['html'])
  exported = self.ok(self.admin.request('api.php?action=export_markdown&id='+page['id'])).decode()
  self.assertIn('### Compétences travaillées\n\n- Observer un objet &lt;technique&gt;', exported)
  block['attrs'] = {'labels':['Comparer plusieurs objets']}
  page = self.ok(self.admin.api('save', {**page, 'content':{'type':'doc','content':[block]}}))['page']
  self.assertEqual(self.state(page, state['token']), {'token':state['token']})
  page = self.publish(page)
  changed = self.state(page, state['token'])
  self.assertNotEqual(changed['token'], state['token'])
  self.assertIn('<li>Comparer plusieurs objets</li>', changed['html'])
 def test_scoped_search_includes_only_published_text_and_associated_file_descriptions(self):
  self.ok(self.admin.api('settings', {'notebook':{'auto_publish':False,'auto_publish_children':False}}))
  upload=lambda name: self.ok(self.admin.upload('upload',name,b'Document de test','text/plain'))['file']
  visible=upload('avant.txt'); private=upload('prive.txt'); foreign=upload('ailleurs.txt'); draft=upload('brouillon.txt')
  for file,description in [(visible,'Procédure d’étalonnage azimutal'),(private,'Recherche privee inedite'),(foreign,'Recherche hors partage'),(draft,'Recherche brouillon')]:
   self.ok(self.admin.api('rename_file',{'id':file['id'],'description':description}))
  rename=self.ok(self.admin.api('rename_file',{'id':visible['id'],'name':'instrumentation'}))['file']
  self.assertEqual(rename['name'],'instrumentation.txt');self.assertEqual(rename['description'],'Procédure d’étalonnage azimutal')
  self.ok(self.visitor.api('rename_file',{'id':visible['id'],'description':'intrus'}),401)
  text=lambda label:{'type':'paragraph','content':[{'type':'text','text':label}]}
  attachment=lambda file:{'type':'fileBlock','attrs':{'fileId':file['id'],'name':file['name'],'mime':'text/plain'}}
  root=self.publish(self.page('Racine instrumentation',[text('Sommaire')]))
  child=self.ok(self.admin.api('save',{'parent_id':root['id'],'title':'Un capteur','content':{'type':'doc','content':[text('Le signal du gyroscope est étalonné.'),attachment(visible)]}}))['page']
  child=self.publish(child)
  self.ok(self.admin.api('save',{**child,'content':{'type':'doc','content':[text('Texte absent du partage'),attachment(draft)]}}))
  self.ok(self.admin.api('save',{'parent_id':root['id'],'title':'Branche privée','content':{'type':'doc','content':[attachment(private)]}}))
  elsewhere=self.publish(self.page('Autre racine',[attachment(foreign)]))
  def search(client,query,scope=root['id'],page=child['id']):
   from urllib.parse import urlencode
   return self.ok(client.request('api.php?'+urlencode({'action':'reader_search','page':page,'root':scope,'q':query})))['results']
  for client in (self.visitor,self.admin):
   self.assertEqual([item['id'] for item in search(client,'gyroscope etalonne')],[child['id']])
   hit=search(client,'etalonnage azimutal')[0]
   self.assertEqual((hit['id'],hit['page_id'],hit['title']),(visible['id'],child['id'],'instrumentation.txt'))
   self.assertIn('root='+root['id'],hit['url'])
   for query in ('privee inedite','hors partage','recherche brouillon','texte absent du partage'):
    self.assertEqual(search(client,query),[])
   self.ok(client.request('api.php?action=reader_search&page='+child['id']+'&root='+elsewhere['id']),404)
  self.assertEqual(self.ok(self.admin.api('workspace_search',query='&q=azimutal&type=file'))['results'][0]['file_id'],visible['id'])
  self.assertNotIn('description',self.ok(self.visitor.api('file_info',query='&id='+visible['id']))['file'])
  self.assertIn(b'data-reader-search',self.ok(self.visitor.request('index.php?read=1&page='+child['id']+'&root='+root['id'])))
 def test_search_does_not_follow_links_or_include_siblings_of_the_displayed_page(self):
  from urllib.parse import urlencode
  self.ok(self.admin.api('settings', {'notebook':{'auto_publish':False,'auto_publish_children':False}}))
  distant=self.publish(self.page('Catalogue externe', [{'type':'paragraph','content':[{'type':'text','text':'PROJET_EXTERNE'}]}]))
  home=self.publish(self.page('Accueil partagé',[{'type':'gallery','attrs':{'manual':True,'pageIds':[distant['id']]}}]))
  self.ok(self.admin.api('public_home',{'page_id':home['id']}))
  self.addCleanup(lambda:self.ok(self.admin.api('public_home',{'page_id':None})))
  def under(title,parent):
   return self.publish(self.ok(self.admin.api('save',{'parent_id':parent['id'],'title':title}))['page'])
  branch=under('Branche principale',home)
  sibling=under('PROJET_VOISIN',home)
  deep=under('PROJET_PROFOND',under('Sous-page intermédiaire',branch))
  self.ok(self.admin.api('save_share_path',{'id':branch['id'],'path':'branche-principale'}))
  def search(client,page,term):
   return self.ok(client.request('api.php?'+urlencode({'action':'reader_search','page':page['id'],'root':home['id'],'q':term})))['results']
  for client in (self.visitor,self.admin):
   self.assertEqual({row['id'] for row in search(client,home,'PROJET')},{sibling['id'],deep['id']})
   self.assertEqual([row['id'] for row in search(client,branch,'PROJET')],[deep['id']])
   self.assertEqual(search(client,branch,'Accueil partagé'),[])
if __name__=='__main__':unittest.main(argv=[__file__,*h.REMAINING],verbosity=2)
