import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TAG = '<script type="module" src="/came-from.mjs"></script>'
# Business pages with email links. resume.html is a personal page and is left as it is.
PAGES = (
    "47-audit.html", "atlas.html", "callback-preview.html", "catch-up-radar.html", "checklist.html",
    "contractors.html", "crm-safeguard.html", "dfw-trades.html", "diagnostic.html", "get-paid-tracker.html",
    "index.html", "lead-catch.html", "lien-notices.html", "missed-calls.html", "overview.html",
    "re-review.html", "services.html", "sprint-497.html", "store.html",
)


class CameFromContract(unittest.TestCase):
    def test_business_pages_load_the_module_once_in_the_head(self):
        for name in PAGES:
            with self.subTest(page=name):
                html = (ROOT / name).read_text(encoding="utf-8")
                self.assertEqual(html.count('src="/came-from.mjs"'), 1)
                self.assertIn(TAG, html.split("</head>", 1)[0])

    def test_resume_is_left_alone(self):
        self.assertNotIn("came-from", (ROOT / "resume.html").read_text(encoding="utf-8"))

    def test_module_sends_nothing_and_keeps_nothing_past_the_tab(self):
        js = (ROOT / "came-from.mjs").read_text(encoding="utf-8")
        for forbidden in ("fetch(", "XMLHttpRequest", "sendBeacon", "WebSocket", "EventSource", "new Image",
                          "import(", "importScripts", "localStorage", "document.cookie", "http://", "https://"):
            self.assertNotIn(forbidden, js)
        self.assertIn("sessionStorage", js)

    def test_both_composers_take_the_shared_line(self):
        self.assertIn("window.garcarCameFrom", (ROOT / "dfw-trades.html").read_text(encoding="utf-8"))
        self.assertIn("globalThis.garcarCameFrom", (ROOT / "diagnostic-intake.mjs").read_text(encoding="utf-8"))

    def test_owner_notes_exist(self):
        notes = (ROOT / "docs" / "came-from.md").read_text(encoding="utf-8")
        for phrase in ("utm_source", "utm_campaign", "Came from:"):
            self.assertIn(phrase, notes)


if __name__ == "__main__":
    unittest.main()
