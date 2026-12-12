import unittest
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
class PreviewPageContract(unittest.TestCase):
    def test_private_browser_only_and_paid_path(self):
        page=(ROOT/"callback-preview.html").read_text()
        self.assertIn('type="file"',page)
        self.assertIn('id="preview-form"',page)
        self.assertIn('callback-preview-core.mjs',page)
        self.assertIn('https://garcar-customer-acquisition-production.up.railway.app/?utm_source=free_csv_preview',page)
        self.assertIn('utm_campaign=callback_review_497',page)
        self.assertIn('No lead rows, analysis results, customer names, or credentials are sent',page)
        self.assertNotIn('window.location.href',page)
        self.assertIn('Customer rows are not uploaded',page)
        self.assertNotIn('fetch(',page)
        self.assertNotIn('localStorage',page)
        self.assertNotIn('XMLHttpRequest',page)
    def test_public_homepage_exposes_private_preview(self):
        homepage=(ROOT/"index.html").read_text()
        overview=(ROOT/"overview.html").read_text()
        self.assertIn("/callback-preview.html",homepage)
        self.assertIn("/callback-preview.html",overview)

    def test_contractor_paid_scope_is_not_500_rows(self):
        page=(ROOT/"dfw-trades.html").read_text()
        self.assertIn("up to 50 records.",page)
        self.assertNotIn("up to 500 records",page)

    def test_existing_offer_links_to_preview(self):
        page=(ROOT/"dfw-trades.html").read_text()
        self.assertIn('/callback-preview.html',page)
if __name__=="__main__":
    unittest.main()
