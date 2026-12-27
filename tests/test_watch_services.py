import sys
import threading
import unittest
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import watch_services as watch

ANSWERS = {
    "/ready": (200, b'{"ready": true}', {}),
    "/not-ready": (200, b'{"ready": false}', {}),
    "/page": (200, b"<html></html>", {}),
    "/broken": (500, b"", {}),
    "/stopped": (404, b"{}", {"x-railway-fallback": "true"}),
}


class Service(BaseHTTPRequestHandler):
    def do_GET(self):
        status, body, headers = ANSWERS[self.path]
        self.send_response(status)
        for name, value in headers.items():
            self.send_header(name, value)
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *args):
        pass


class WatchTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = HTTPServer(("127.0.0.1", 0), Service)
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()
        cls.base = f"http://127.0.0.1:{cls.server.server_port}"

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()

    def test_healthy_services_pass(self):
        self.assertIsNone(watch.check_once(self.base + "/ready", "ready"))
        self.assertIsNone(watch.check_once(self.base + "/page", None))

    def test_each_kind_of_failure_is_reported(self):
        self.assertIn("nothing is running", watch.check_once(self.base + "/stopped", "ready"))
        self.assertIn("500", watch.check_once(self.base + "/broken", None))
        self.assertIn("not ready", watch.check_once(self.base + "/not-ready", "ready"))
        self.assertIn("other than", watch.check_once(self.base + "/page", "ready"))
        self.assertIn("did not answer", watch.check_once("http://127.0.0.1:1/", None))

    def test_one_slow_answer_is_not_an_outage(self):
        with patch.object(watch, "check_once", side_effect=["down", None]), patch.object(watch.time, "sleep"):
            self.assertIsNone(watch.check("x", None))

    def test_total_outage_points_to_billing(self):
        failed, report = watch.build_report([("A", "down"), ("B", "down")])
        self.assertTrue(failed)
        self.assertIn("billing", report)
        failed, report = watch.build_report([("A", "down"), ("B", None)])
        self.assertTrue(failed)
        self.assertNotIn("billing", report)
        self.assertFalse(watch.build_report([("A", None)])[0])


if __name__ == "__main__":
    unittest.main()
