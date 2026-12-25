import unittest
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
class PreviewPageContract(unittest.TestCase):
    def test_private_browser_only_and_free_path(self):
        page=(ROOT/"callback-preview.html").read_text()
        self.assertIn('type="file"',page)
        self.assertIn('id="preview-form"',page)
        self.assertIn('callback-preview-core.mjs',page)
        self.assertIn('/dfw-trades.html#request',page)
        self.assertIn('No lead rows, analysis results, customer names, or credentials are sent',page)
        self.assertNotIn('garcar-customer-acquisition-production.up.railway.app',page)
        self.assertNotIn('utm_campaign=callback_review_497',page)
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

    def test_contractor_scope_is_free_and_no_customer_upload(self):
        page=(ROOT/"dfw-trades.html").read_text()
        self.assertIn("Free initial diagnostic — $0",page)
        self.assertIn("Do not include customer lead records",page)
        self.assertNotIn("buy.stripe.com",page)
        self.assertNotIn("up to 500 records",page)

    def test_existing_offer_links_to_preview(self):
        page=(ROOT/"dfw-trades.html").read_text()
        self.assertIn('/callback-preview.html',page)
if __name__=="__main__":
    unittest.main()
