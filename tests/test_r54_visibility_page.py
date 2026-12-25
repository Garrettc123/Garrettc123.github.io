import json
import re
import struct
import unittest
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit
from xml.etree import ElementTree

ROOT=Path(__file__).resolve().parents[1]
BASE="https://garrettc123.github.io"
PAGES=("index.html","dfw-trades.html","callback-preview.html","services.html","overview.html","diagnostic.html")
class Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.tags=[]
    def handle_starttag(self,tag,attrs):
        self.tags.append((tag,dict(attrs)))
    def tag(self,name):
        return [attrs for tag,attrs in self.tags if tag==name]

def page(name):
    p=Page()
    p.feed((ROOT/name).read_text())
    return p

class VisibilityContract(unittest.TestCase):
    def test_primary_pages_have_unique_canonical_and_h1(self):
        for name in PAGES:
            with self.subTest(page=name):
                parsed=page(name)
                canonical=[a["href"] for a in parsed.tag("link") if a.get("rel")=="canonical"]
                self.assertEqual(canonical,[BASE+("/" if name=="index.html" else "/"+name)])
                self.assertEqual(len(parsed.tag("h1")),1)
                self.assertEqual(len([x for x in parsed.tag("meta") if x.get("name")=="description"]),1)
    def test_all_primary_pages_link_to_new_intake(self):
        for name in PAGES:
            self.assertTrue(any(a.get("href")=="/diagnostic.html" for a in page(name).tag("a")),name)
    def test_social_card_exists_and_dimensions_match(self):
        f=ROOT/"assets/garcar-acquisition-card.png"
        raw=f.read_bytes()
        self.assertEqual(raw[:8],b"\x89PNG\r\n\x1a\n")
        self.assertEqual(struct.unpack(">II",raw[16:24]),(1200,630))
        self.assertLess(len(raw),200_000)
        for name in PAGES:
            meta={a.get("property") or a.get("name"):a.get("content") for a in page(name).tag("meta")}
            self.assertEqual(meta["og:image"],BASE+"/assets/garcar-acquisition-card.png")
            self.assertEqual(meta["twitter:card"],"summary_large_image")
            self.assertEqual(meta["og:image:width"],"1200")
            self.assertEqual(meta["og:image:height"],"630")
    def test_new_intake_is_in_sitemap(self):
        tree=ElementTree.parse(ROOT/"sitemap.xml")
        locs=[x.text for x in tree.findall('.//{http://www.sitemaps.org/schemas/sitemap/0.9}loc')]
        self.assertEqual(len(locs),len(set(locs)))
        self.assertIn(BASE+"/diagnostic.html",locs)
        for name in PAGES:
            self.assertIn(BASE+("/" if name=="index.html" else "/"+name),locs)
    def test_intake_does_not_submit_or_persist_fields(self):
        p=page("diagnostic.html")
        self.assertEqual(p.tag("form")[0]["action"],"#request-title")
        self.assertTrue(all("name" not in field for tag in ("input","select","textarea") for field in p.tag(tag)))
        self.assertTrue(all(x.get("type")!="file" for x in p.tag("input")))
        self.assertTrue(all(x.get("src","").startswith("/") for x in p.tag("script")))
        js=(ROOT/"diagnostic-intake.mjs").read_text()
        for forbidden in ("fetch(", "XMLHttpRequest", "sendBeacon", "localStorage", "sessionStorage", "window.location"):
            self.assertNotIn(forbidden,js)
        self.assertIn("navigator.clipboard.writeText",js)
        self.assertIn("event.preventDefault()",js)
    def test_home_structured_data_matches_free_offer(self):
        html=(ROOT/"index.html").read_text()
        data=json.loads(re.search(r'<script type="application/ld\+json">(.*?)</script>',html).group(1))
        service=next(x for x in data["@graph"] if x["@type"]=="Service")
        self.assertEqual(service["offers"]["price"],"0")
        self.assertEqual(service["offers"]["url"],BASE+"/diagnostic.html")
        self.assertIn("Example workflow",html)
        self.assertNotIn("buy.stripe.com",html)
    def test_home_and_intake_local_dependencies_exist(self):
        for name in ("index.html","diagnostic.html"):
            for tag,attr in page(name).tags:
                url=attr.get("href") if tag in ("a","link") else attr.get("src")
                if not url or not url.startswith("/"):continue
                path=urlsplit(url).path
                self.assertTrue((ROOT/(path.lstrip("/") or "index.html")).is_file(),(name,url))
    def test_home_and_intake_have_no_external_runtime_dependencies(self):
        for name in ("index.html","diagnostic.html"):
            p=page(name)
            self.assertTrue(all(not a.get("src","").startswith("http") for a in p.tag("script")+p.tag("img")))
            self.assertTrue(all(not a.get("href","").startswith("http") for a in p.tag("link") if a.get("rel")=="stylesheet"))
        self.assertNotIn("@import",(ROOT/"acquisition.css").read_text())
if __name__=="__main__":unittest.main()
