#!/usr/bin/env python3
"""HTTP tests for private library upload, transferable downloads and guest tools."""
import importlib.util
import pathlib
import re
import sqlite3
import unittest
import urllib.parse

spec = importlib.util.spec_from_file_location("smoke", pathlib.Path(__file__).with_name("smoke.py"))
harness = importlib.util.module_from_spec(spec)
spec.loader.exec_module(harness)


class FileTransfers(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        harness.Integration.setUpClass()
        cls.admin = harness.Integration.admin
        cls.guest = harness.Integration.visitor

    @classmethod
    def tearDownClass(cls):
        harness.Integration.tearDownClass()

    def expect(self, response, status=200):
        self.assertEqual(response[0], status, response[1])
        return response[1]

    def form(self, url, fields):
        return self.guest.request(
            url, urllib.parse.urlencode(fields).encode(),
            {"Content-Type": "application/x-www-form-urlencoded"},
        )

    def upload(self):
        return self.expect(self.admin.upload(
            "upload", "original.txt", b"Texte synthetique.", "text/plain", {"name": "Note révisée"}
        ))["file"]

    def test_upload_and_dedicated_install(self):
        file = self.upload()
        self.assertEqual(file["name"], "Note révisée.txt")
        self.assertIn(file["id"], [item["id"] for item in self.expect(self.admin.api("files"))["files"]])
        self.assertNotIn(b'data-feuillet-tool="files"', self.expect(self.guest.request("index.php?tool=files")))
        deposit = self.admin.request("index.php?tool=files")
        self.assertIn(b'file-drop.webmanifest', self.expect(deposit))
        self.assertIn(b'assets/file-drop.js', deposit[1])
        self.assertNotIn(b'assets/app.js', deposit[1])
        self.assertIn("no-store", deposit[2]["Cache-Control"])
        manifest = self.expect(self.admin.request("file-drop.webmanifest"))
        self.assertEqual(manifest["start_url"], "./index.php?tool=files")
        self.expect(self.guest.upload("upload", "test.txt", b"test"), 401)
        self.expect(self.admin.upload("upload", "test.txt", b"test", fields={"name": "../bad.txt"}), 400)
        self.expect(self.admin.upload("upload", "test.txt", b"test", fields={"name": "test\\bad.txt"}), 400)

    def test_transfer_code_limit_expiration_and_revocation(self):
        file = self.upload()
        options = {"file_id": file["id"], "hours": 24, "download_limit": 1, "code": "Essai-2026", "message": "Une note"}
        self.expect(self.guest.api("transfer_create", options), 401)
        self.expect(self.guest.api("transfer_list"), 401)
        self.expect(self.admin.api("transfer_create", options, authenticated=False), 403)
        self.expect(self.admin.api("transfer_create", options | {"hours": 721}), 400)
        self.expect(self.admin.api("transfer_create", options | {"code": "123"}), 400)
        self.expect(self.admin.api("transfer_create", options | {"download_limit": 0}), 400)
        created = self.expect(self.admin.api("transfer_create", options), 201)
        token = created["token"]
        self.assertRegex(token, r"^[a-f0-9]{64}$")
        self.assertNotIn("access_hash", created["transfers"][0])
        self.assertNotIn("Essai-2026", str(created))
        url = "transfer.php?key=" + token
        receipt = self.guest.request(url)
        body = self.expect(receipt)
        self.assertIn("Téléchargement protégé".encode(), body)
        self.assertNotIn("Note révisée".encode(), body)
        self.assertEqual(receipt[2]["Referrer-Policy"], "no-referrer")
        self.assertIn("no-store", receipt[2]["Cache-Control"])
        csrf = re.search(rb'name="csrf" value="([^"]+)', body).group(1).decode()
        self.expect(self.form(url, {"intent": "unlock", "code": "Essai-2026"}), 403)
        self.expect(self.form(url, {"csrf": csrf, "intent": "unlock", "code": "Mauvais"}), 403)
        self.expect(self.guest.request(file["url"]), 404)
        self.expect(self.form(url, {"csrf": csrf, "intent": "download"}), 403)
        unlocked = self.expect(self.form(url, {"csrf": csrf, "intent": "unlock", "code": "Essai-2026"}))
        self.assertIn(b"Une note", unlocked)
        self.assertIn("Note révisée.txt".encode(), unlocked)
        download = self.form(url, {"csrf": csrf, "intent": "download"})
        self.assertEqual(self.expect(download), b"Texte synthetique.")
        self.assertIn("attachment;", download[2]["Content-Disposition"])
        self.assertEqual(download[2]["Content-Type"], "application/octet-stream")
        self.expect(self.form(url, {"csrf": csrf, "intent": "download"}), 404)
        listed = self.expect(self.admin.api("transfer_list"))["transfers"]
        record = next(item for item in listed if item["token"] == token)
        self.assertEqual((record["downloads"], record["status"]), (1, "exhausted"))

        options |= {"code": "", "download_limit": None, "message": "<b>À lire</b>"}
        public = self.expect(self.admin.api("transfer_create", options), 201)["token"]
        public_url = "transfer.php?key=" + public
        self.assertIn(b"&lt;b&gt;", self.expect(self.guest.request(public_url)))
        self.expect(self.guest.request(public_url, method="HEAD"))
        self.expect(self.admin.api("transfer_revoke", {"token": public}))
        self.expect(self.guest.request(public_url), 404)
        self.expect(self.admin.request(file["url"]))
        if not harness.ARGS.mysql:
            expired = self.expect(self.admin.api("transfer_create", options), 201)["token"]
            with sqlite3.connect(harness.Integration.install / "storage" / "feuillet.sqlite") as db:
                db.execute("UPDATE file_transfers SET expires_at=1 WHERE token=?", (expired,))
            self.expect(self.guest.request("transfer.php?key=" + expired), 404)

    def test_guest_visibility_and_portable_map_route(self):
        self.expect(self.guest.request("index.php?tool=draw"), 404)
        self.expect(self.guest.request("index.php?tool=visitors"), 404)
        def page(title):
            return self.expect(self.admin.api("save", {"title": title}))["page"]
        public = page("Carte publique")
        self.expect(self.admin.api("publish", {"id": public["id"], "version": public["version"]}))
        private = page("Titre confidentiel")
        visitor_tools = {
            "clock": "link", "draw": "menu", "public-maps": "menu", "notes": "menu", "map_pages": [public["id"], private["id"]]
        }
        self.expect(self.guest.api("settings", {"notebook": {"visitor_tools": visitor_tools}}), 401)
        self.expect(self.admin.api("settings", {"notebook": {"visitor_tools": visitor_tools}}))
        reader = self.expect(self.guest.request("index.php?read=1&page=" + public["id"]))
        self.assertIn(b'?tool=visitors', reader)
        self.assertIn(b'data-visitor-launcher-template', reader)
        self.assertIn(b'class="tool-launcher-dialog visitor-tools-dialog" aria-label="Outils"', reader)
        menu = self.expect(self.guest.request("index.php?tool=visitors"))
        self.assertIn(b'?tool=draw', menu)
        self.assertIn(b'?tool=public-maps', menu)
        self.assertIn(b'?tool=notes', menu)
        notes = self.expect(self.guest.request("index.php?tool=notes"))
        self.assertIn(b'data-feuillet-tool="notes"', notes)
        self.assertNotIn(b'feedback.js', notes)
        self.expect(self.guest.upload("upload", "notes.txt", b"Texte local", "text/plain"), 401)
        self.assertNotIn(b'?tool=clock', menu)
        self.assertNotIn(b'?tool=clock', reader)
        self.assertNotIn(b'?tool=files', reader)
        self.assertIn(b'class="tool-launcher visitor-tool-grid"', menu)
        sprite = (harness.ROOT / "public" / "icons.svg").read_bytes()
        for icon in re.findall(rb'icons.svg#([-a-z0-9]+)', menu):
            self.assertIn(b'id="' + icon + b'"', sprite)
        self.assertIn(b'target="_blank"', menu)
        self.assertIn(b'data-feuillet-tool="clock"', self.expect(self.guest.request("index.php?tool=clock")))
        self.assertIn(b'data-feuillet-tool="draw"', self.expect(self.guest.request("index.php?tool=draw")))
        maps = self.expect(self.guest.request("index.php?tool=public-maps"))
        self.assertIn(b'data-feuillet-tool="public-maps"', maps)
        self.assertIn(b'assets/app.js', maps)
        self.assertNotIn(b"Carte publique", maps)
        self.assertNotIn(b"Titre confidentiel", maps)
        page = self.expect(self.guest.request("index.php?read=1&page=" + public["id"]))
        self.assertIn(b"Carte publique", page)
        guest_settings = self.expect(self.guest.api("settings"))["notebook"]["visitor_tools"]
        self.assertNotIn("map_pages", guest_settings)
        self.expect(self.guest.api("files"), 401)
        self.expect(self.guest.api("wheel_workspace"), 401)
        self.expect(self.guest.api("db_list"), 401)
        self.expect(self.admin.api("settings", {"notebook": {"visitor_tools": {}}}))
        self.expect(self.guest.request("index.php?tool=draw"), 404)
        self.expect(self.guest.request("index.php?tool=public-maps"), 404)
        self.expect(self.guest.request("index.php?tool=notes"), 404)
        self.assertIn(b'data-feuillet-tool="notes"', self.expect(self.admin.request("index.php?tool=notes")))
        self.assertNotIn(b'?tool=visitors', self.expect(self.guest.request("index.php?read=1&page=" + public["id"])))


if __name__ == "__main__":
    unittest.main(argv=[__file__] + harness.REMAINING, verbosity=2)
