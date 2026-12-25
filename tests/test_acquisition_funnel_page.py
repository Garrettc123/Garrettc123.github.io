import json,re,unittest
from pathlib import Path
from html.parser import HTMLParser
from urllib.parse import urlsplit,parse_qs
ROOT=Path(__file__).resolve().parents[1]
PAGES=("index.html","dfw-trades.html","callback-preview.html","services.html","overview.html")
LEGACY=("re-review.html","47-audit.html","contractors.html","crm-safeguard.html")
class Links(HTMLParser):
 def __init__(self):
  super().__init__();self.links=[];self.ids=set()
 def handle_starttag(self,tag,attrs):
  a=dict(attrs)
  if tag=="a" and "href" in a:self.links.append(a["href"])
  if "id" in a:self.ids.add(a["id"])
def parse(p):
 parser=Links();parser.feed((ROOT/p).read_text());return parser
class AcquisitionContract(unittest.TestCase):
 def test_free_diagnostic_and_no_obsolete_checkout(self):
  for p in PAGES+LEGACY:
   with self.subTest(page=p):
    s=(ROOT/p).read_text()
    self.assertNotRegex(s,r"\$497.{0,20}(?:review|diagnostic|audit)")
    self.assertNotIn("8x2eVddjf0hQ86Tf0f43S2h",s)
    self.assertNotIn("garcar-customer-acquisition-production.up.railway.app",s)
 def test_real_email_only(self):
  for p in PAGES+LEGACY:
   for link in parse(p).links:
    if link.startswith("mailto:"):self.assertEqual(urlsplit(link).path,"gwc2780@gmail.com")
 def test_primary_inquiry_subject(self):
  for p in ("index.html","dfw-trades.html","services.html","overview.html","re-review.html"):
   self.assertTrue(any(parse_qs(urlsplit(link).query).get("subject")==["Garcar free diagnostic request"] for link in parse(p).links if link.startswith("mailto:")),p)
 def test_metadata_and_navigation(self):
  for p in PAGES:
   s=(ROOT/p).read_text()
   for string in ('rel="canonical"','name="description"','property="og:title"','property="og:description"','name="robots"','href="/acquisition.css"','aria-label="Garcar services"'):
    self.assertIn(string,s)
   self.assertIn("main-content",parse(p).ids)
 def test_same_page_anchors(self):
  for p in PAGES:
   for link in parse(p).links:
    if link.startswith("#"):self.assertIn(link[1:],parse(p).ids,p)
 def test_structured_diagnostic_price(self):
  s=(ROOT/"services.html").read_text()
  data=json.loads(re.search(r'<script type="application/ld\+json">(.*?)</script>',s).group(1))
  self.assertEqual([o["offers"]["price"] for o in data["@graph"] if "offers" in o],["0"])
 def test_private_preview_remains_local(self):
  s=(ROOT/"callback-preview.html").read_text()
  self.assertIn('file.text()',s);self.assertNotIn('fetch(',s);self.assertNotIn('localStorage',s)
 def test_paid_services_unchanged_separation(self):
  s=(ROOT/"services.html").read_text()
  self.assertIn("After-Hours Lead Catch setup",s);self.assertIn("$2,500",s);self.assertIn("No initial checkout",s)
 def test_reduced_motion_and_focus(self):
  s=(ROOT/"acquisition.css").read_text()
  self.assertIn("prefers-reduced-motion",s);self.assertIn(":focus-visible",s)
if __name__=="__main__":unittest.main()
