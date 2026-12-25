#!/usr/bin/env python3
"""Check the live pages that carry Stripe payment links.

For each page: the page must answer 2xx, the exact checkout link must still be
in the page (or in the script that holds it), and the checkout link itself must
answer 2xx. Note: buy.stripe.com serves the same page shell for every link,
active or not, so this proves Stripe Checkout is reachable, not that a link is
still switched on in Stripe. Each check is tried 3 times, 20 seconds apart, before it counts as
a failure, so a single slow response does not raise an alert.

Writes a Markdown report to the file named by REPORT_PATH and sets the
`failed` output for GitHub Actions. Exits 0 either way: the workflow turns a
failure into one GitHub issue instead of a red run, so a long outage sends one
email, not one per hour.
"""
import os
import sys
import time
import urllib.error
import urllib.request

SITE = "https://garrettc123.github.io"

# (name, page URL, URL whose body must contain the checkout link, checkout link)
PAGES = [
    ("Callback Clock ($29)", f"{SITE}/callback-clock/", f"{SITE}/callback-clock/app.js",
     "https://buy.stripe.com/8x27sLa73c0y1IvcS743S2M"),
    ("Catch-Up Radar ($79/mo)", f"{SITE}/catch-up-radar.html", None,
     "https://buy.stripe.com/28EbJ1bb70hQ9aX9FV43S2K"),
    ("Texas Lien Notices ($79)", f"{SITE}/lien-notices.html", None,
     "https://buy.stripe.com/5kQ3cv3IF7Kibj55pF43S2E"),
    ("Get Paid Tracker", f"{SITE}/get-paid-tracker.html", None,
     "https://buy.stripe.com/eVq8wPenj0hQ5YLcS743S2G"),
    ("$497 sprint", f"{SITE}/sprint-497.html", None,
     "https://buy.stripe.com/aFa8wPdjfggO3QDcS743S1F"),
    ("Homepage", f"{SITE}/", None, None),
    ("Store", f"{SITE}/store.html", None, None),
]

UA = ("Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/131.0 Safari/537.36 garcar-live-page-watch")


def fetch(url):
    """Return (status, body text or error string)."""
    sep = "&" if "?" in url else "?"
    target = url if "buy.stripe.com" in url else f"{url}{sep}watch={int(time.time())}"
    req = urllib.request.Request(target, headers={"User-Agent": UA, "Cache-Control": "no-cache"})
    try:
        with urllib.request.urlopen(req, timeout=25) as resp:
            return resp.status, resp.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as e:
        return e.code, f"HTTP {e.code}"
    except Exception as e:  # network error, timeout, TLS
        return 0, f"{type(e).__name__}: {e}"


def check_once(page_url, holder_url, link):
    status, body = fetch(page_url)
    if not 200 <= status < 300:
        return f"page answered {status or body}"
    if link:
        if holder_url:
            hstatus, body = fetch(holder_url)
            if not 200 <= hstatus < 300:
                return f"{holder_url.rsplit('/', 1)[-1]} answered {hstatus or body}"
        if link not in body:
            return "the Stripe checkout link is missing from the page"
        lstatus, lbody = fetch(link)
        if not 200 <= lstatus < 300:
            return f"Stripe checkout answered {lstatus or lbody}"
    return None


def describe(url):
    import re
    status, body = fetch(url)
    title = re.search(r"<title[^>]*>([^<]*)", body or "")
    return f"{status} len={len(body or '')} title={title.group(1).strip() if title else None!r}"


def main():
    if os.environ.get("DIAGNOSE") == "true":
        for _, _, _, link in PAGES:
            if link:
                print("diag", link[-6:], describe(link))
        print("diag bogus", describe("https://buy.stripe.com/00000000000000000000000"))
    pages = list(PAGES)
    if os.environ.get("SIMULATE_FAILURE") == "true":
        pages.append(("Test page (made-up address, to test the alert)",
                      f"{SITE}/live-page-watch-test-does-not-exist.html", None, None))

    failures, passes = [], []
    for name, page_url, holder, link in pages:
        problem = None
        for attempt in range(3):
            problem = check_once(page_url, holder, link)
            if problem is None:
                break
            if attempt < 2:
                time.sleep(20)
        (failures if problem else passes).append((name, page_url, problem))
        print(f"{'FAIL' if problem else 'ok  '} {name}: {problem or 'page and checkout answer'}")

    lines = []
    if failures:
        lines.append("These live pages failed 3 checks in a row:\n")
        for name, url, problem in failures:
            lines.append(f"- **{name}** ({url}): {problem}")
        lines.append("")
    lines.append("Passing: " + (", ".join(n for n, _, _ in passes) or "none"))
    report = "\n".join(lines)

    with open(os.environ.get("REPORT_PATH", "report.md"), "w") as fh:
        fh.write(report + "\n")
    if "GITHUB_OUTPUT" in os.environ:
        with open(os.environ["GITHUB_OUTPUT"], "a") as fh:
            fh.write(f"failed={'true' if failures else 'false'}\n")
    if "GITHUB_STEP_SUMMARY" in os.environ:
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a") as fh:
            fh.write("## Live page watch\n\n" + report + "\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
