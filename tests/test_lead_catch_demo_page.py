import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PAGE = ROOT / "lead-catch-demo.html"
HOOK = "https://hooks.zapier.com/hooks/catch/25123048/4OMRVIkpzhzexCdE/"


class LeadCatchDemoContract(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.content = PAGE.read_text(encoding="utf-8")

    def test_posts_only_to_demo_hook(self):
        self.assertEqual(self.content.count(HOOK), 1)
        self.assertEqual(re.findall(r"https://hooks\.zapier\.com/[^\"']+", self.content), [HOOK])
        self.assertNotIn("XMLHttpRequest", self.content)

    def test_sends_fields_the_workflow_reads(self):
        for key in ["name", "email", "phone", "zip", "issue", "ref", "hp", "t"]:
            self.assertIn(f'body.set("{key}"', self.content)

    def test_issue_values_match_workflow(self):
        values = set(re.findall(r'<option value="([a-z]+)"', self.content))
        self.assertEqual(values, {"leak", "hail", "inspection", "replacement", "heat", "ac", "other"})

    def test_spam_guards_present(self):
        self.assertIn('id="hp"', self.content)
        self.assertIn('tabindex="-1"', self.content)
        self.assertIn("Date.now() - loadedAt", self.content)
        self.assertNotIn('type="file"', self.content)

    def test_linked_from_offer_page_and_sitemap(self):
        self.assertIn('href="/lead-catch-demo.html"', (ROOT / "lead-catch.html").read_text(encoding="utf-8"))
        self.assertIn("lead-catch-demo.html", (ROOT / "sitemap.xml").read_text(encoding="utf-8"))


if __name__ == "__main__":
    unittest.main()
