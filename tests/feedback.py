"""Central feedback reception, owner authorization and selected Markdown exports."""
import base64
import json
import os
import re
import unittest
import uuid
from unittest.mock import patch
from urllib.parse import urlencode

import smoke

ORIGIN = 'https://other.feuillet.example'
JPEG = base64.b64decode(
    "/9j/4AAQSkZJRgABAQEAYABgAAD//gA+Q1JFQVRPUjogZ2QtanBlZyB2MS4wICh1c2luZyBJSkcgSlBFRyB2ODApLCBkZWZhdWx0IHF1YWxpdHkK/9sAQwAIBgYHBgUIBwcHCQkICgwUDQwLCwwZEhMPFB0aHx4dGhwcICQuJyAiLCMcHCg3KSwwMTQ0NB8nOT04MjwuMzQy/9sAQwEJCQkMCwwYDQ0YMiEcITIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIy/8AAEQgABAAEAwEiAAIRAQMRAf/EAB8AAAEFAQEBAQEBAAAAAAAAAAABAgMEBQYHCAkKC//EALUQAAIBAwMCBAMFBQQEAAABfQECAwAEEQUSITFBBhNRYQcicRQygZGhCCNCscEVUtHwJDNicoIJChYXGBkaJSYnKCkqNDU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6g4SFhoeIiYqSk5SVlpeYmZqio6Slpqeoqaqys7S1tre4ubrCw8TFxsfIycrS09TV1tfY2drh4uPk5ebn6Onq8fLz9PX29/j5+v/EAB8BAAMBAQEBAQEBAQEAAAAAAAABAgMEBQYHCAkKC//EALURAAIBAgQEAwQHBQQEAAECdwABAgMRBAUhMQYSQVEHYXETIjKBCBRCkaGxwQkjM1LwFWJy0QoWJDThJfEXGBkaJicoKSo1Njc4OTpDREVGR0hJSlNUVVZXWFlaY2RlZmdoaWpzdHV2d3h5eoKDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uLj5OXm5+jp6vLz9PX29/j5+v/aAAwDAQACEQMRAD8A+f6KKKAP/9k="
)

class Feedback(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with patch.dict(os.environ, {'FEUILLET_FEEDBACK_LOCAL': '1'}):
            smoke.Integration.setUpClass()
        cls.owner = smoke.Integration.admin
        cls.guest = smoke.Integration.visitor

    @classmethod
    def tearDownClass(cls):
        smoke.Integration.tearDownClass()

    def expect(self, result, status=200):
        self.assertEqual(result[0], status, result[1])
        return result[1]

    def submit(self, kind, attachment=None, request_id=None, **options):
        request_id = request_id or str(uuid.uuid4())
        values = {
            'kind': kind, 'title': 'Retour de démonstration',
            'message': 'La page reste vide après l’ouverture.',
            'expected': 'La page devrait s’afficher.',
            'diagnostics': json.dumps({'version': '0.47.0', 'browser': 'Chrome 140', 'secret': 'non consenti'}),
            'request_id': request_id, **options,
        }
        boundary = 'feedback-test-' + uuid.uuid4().hex
        body = b''.join(f'--{boundary}\r\nContent-Disposition: form-data; name="{key}"\r\n\r\n{value}\r\n'.encode() for key,value in values.items())
        if attachment is not None:
            body += f'--{boundary}\r\nContent-Disposition: form-data; name="screenshot"; filename="capture.jpg"\r\nContent-Type: image/jpeg\r\n\r\n'.encode()+attachment+b'\r\n'
        body += f'--{boundary}--\r\n'.encode()
        return self.guest.request('feedback-submit.php', body, {
            'Content-Type': 'multipart/form-data; boundary='+boundary, 'Origin': ORIGIN,
        })

    def action(self, action, data=None, csrf=True):
        return self.owner.request('feedback.php?action='+action,data,{'X-CSRF-Token':self.owner.csrf} if csrf else {})

    def test_browser_cross_origin_and_owner_only_inbox(self):
        installation = self.expect(self.guest.request('index.php?read=1')).decode()
        self.assertIn('data-feedback-endpoint="feedback-submit.php"', installation)
        preflight = self.guest.request('feedback-submit.php', headers={'Origin':ORIGIN},method='OPTIONS')
        self.assertEqual(preflight[0],204)
        self.assertEqual(preflight[2]['Access-Control-Allow-Origin'],'*')
        self.expect(self.guest.request('feedback-submit.php'),405)
        self.expect(self.guest.request('feedback.php?action=list'),403)
        self.expect(self.action('copy', {'numbers':[1]}, csrf=False),403)
        owner_page = self.expect(self.owner.request('feedback.php')).decode()
        self.assertIn('data-feedback-inbox',owner_page)

        values = {'kind':'browser', 'action':'create', 'login':'agent-feedback-test', 'name':'Compte de test', 'csrf':self.owner.csrf}
        html = self.expect(self.owner.request('comptes.php',urlencode(values).encode(),{'Content-Type':'application/x-www-form-urlencoded'})).decode()
        password = re.search(r'<input readonly value="([^"]+)"',html)[1]
        delegated = smoke.Client(self.owner.base)
        delegated.session()
        self.assertTrue(self.expect(delegated.api('login',{'login':values['login'],'password':password}))['authenticated'])
        self.expect(delegated.request('feedback.php?action=list'),403)

    def test_bug_with_private_image_and_idea_without_image(self):
        receipt = self.submit('bug',JPEG,page_url=ORIGIN+'/index.php?page=cours-123&form=private&csrf=private#secret')
        first = self.expect(receipt,201)['number']
        self.assertEqual(receipt[2]['Access-Control-Allow-Origin'],'*')
        self.assertNotIn('Access-Control-Allow-Credentials',receipt[2])
        self.assertNotIn('Set-Cookie',receipt[2])
        image = 'feedback.php?action=capture&number='+str(first)
        self.expect(self.guest.request(image),403)
        private = self.owner.request(image)
        self.assertEqual(self.expect(private),JPEG)
        self.assertEqual(private[2]['Content-Type'],'image/jpeg')
        self.assertIn('no-store',private[2]['Cache-Control'])

        self.expect(self.submit('idea',JPEG),400)
        self.expect(self.submit('bug',b'%PDF lit comme un faux JPEG'),400)
        key = str(uuid.uuid4())
        second = self.expect(self.submit('idea',request_id=key,title='Ajouter une vue'),201)['number']
        self.assertEqual(self.expect(self.submit('idea',request_id=key,title='Réessai'),201)['number'],second)
        items = self.expect(self.action('list&state=new'))['tickets']
        tickets = {item['number']:item for item in items}
        self.assertEqual(tickets[first]['page_url'],ORIGIN+'/index.php?page=cours-123')
        self.assertEqual(tickets[first]['diagnostics'],{'Version de Feuillet':'0.47.0','Navigateur':'Chrome 140'})
        self.assertTrue(tickets[first]['capture'])
        self.assertFalse(tickets[second]['capture'])
        self.assertEqual(tickets[second]['page_url'],'')
        self.assertEqual(tickets[second]['expected'],'')
        self.assertEqual(self.expect(self.action('matching&kind=idea'))['numbers'],[second])
        copied = self.expect(self.action('copy',{'numbers':[first,second,second]}))
        self.assertEqual(copied['count'],2)
        self.assertIn('## #'+str(first),copied['text'])
        self.assertIn('Chrome 140',copied['text'])
        self.assertIn('> La page reste vide après l’ouverture.',copied['text'])
        self.assertNotIn('csrf',copied['text'])
        idea_text, bug_text = copied['text'].split('## #'+str(first),1)
        self.assertNotIn('Chrome 140',idea_text)
        self.assertIn('Chrome 140',bug_text)
        stripped = self.expect(self.action('copy',{'numbers':[first,second],
            'options':{'fields':[],'bug':'none','other':'basic'}}))['text']
        self.assertNotIn('Capture disponible',stripped)
        self.assertNotIn('Reçu le',stripped)
        self.assertNotIn('Résultat attendu',stripped)
        self.assertEqual(stripped.count('Chrome 140'),1)
        self.expect(self.action('state',{'numbers':[first,second],'state':'done'}))
        self.assertCountEqual(self.expect(self.action('matching&state=done'))['numbers'],[first,second])


if __name__ == '__main__':
    unittest.main(argv=[__file__] + smoke.REMAINING,verbosity=2)
