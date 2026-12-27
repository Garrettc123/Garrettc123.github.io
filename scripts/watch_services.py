#!/usr/bin/env python3
"""Check that the customer-facing Railway services answer.

This runs on GitHub, not on Railway, because a check hosted there stops along
with everything else when Railway stops the account. Each service is tried 3
times, 20 seconds apart, so one slow response does not raise an alert.

Writes a Markdown report to REPORT_PATH and sets the `failed` output. Exits 0
when a service is down: the workflow turns that into one GitHub issue.
"""
import json
import os
import sys
import time
import urllib.error
import urllib.request

# (name, address, JSON field that must be true, or None)
SERVICES = [
    ("Payment receiver", "https://garcar-emergency-payments-production.up.railway.app/ready", "ready"),
    ("Lead capture", "https://garcar-customer-acquisition-production.up.railway.app/health", "ready"),
    ("Revenue app", "https://garcar-revenue-app-production.up.railway.app/", None),
]
ATTEMPTS = 3
WAIT_SECONDS = 20


def check_once(url, field):
    """Return None when healthy, otherwise a short reason."""
    request = urllib.request.Request(url, headers={"User-Agent": "garcar-service-watch"})
    try:
        with urllib.request.urlopen(request, timeout=25) as response:
            body = response.read()
    except urllib.error.HTTPError as error:
        if error.headers.get("x-railway-fallback") == "true":
            return "Railway says nothing is running at this address"
        return f"answered HTTP {error.code}"
    except Exception as error:  # network error, timeout, TLS
        return f"did not answer ({type(error).__name__})"
    if field is None:
        return None
    try:
        healthy = json.loads(body).get(field) is True
    except (ValueError, AttributeError):
        return "answered with something other than its health report"
    return None if healthy else "is running but says it is not ready"


def check(url, field):
    for attempt in range(ATTEMPTS):
        problem = check_once(url, field)
        if problem is None:
            return None
        if attempt < ATTEMPTS - 1:
            time.sleep(WAIT_SECONDS)
    return problem


def build_report(results):
    down = [(name, problem) for name, problem in results if problem]
    lines = []
    if down:
        lines += [f"These Railway services failed {ATTEMPTS} checks in a row:", ""]
        lines += [f"- **{name}**: {problem}" for name, problem in down]
        if len(down) == len(results):
            lines += ["", "Every service is down, so check the [Railway plan and billing](https://railway.com/workspace/plans) first."]
        lines.append("")
    lines.append("Working: " + (", ".join(name for name, problem in results if not problem) or "none"))
    return bool(down), "\n".join(lines)


def main():
    results = [(name, check(url, field)) for name, url, field in SERVICES]
    failed, report = build_report(results)
    print(report)
    with open(os.environ.get("REPORT_PATH", "report.md"), "w") as handle:
        handle.write(report + "\n")
    for variable, text in (("GITHUB_OUTPUT", f"failed={'true' if failed else 'false'}\n"),
                           ("GITHUB_STEP_SUMMARY", "## Railway service watch\n\n" + report + "\n")):
        if variable in os.environ:
            with open(os.environ[variable], "a") as handle:
                handle.write(text)
    return 0


if __name__ == "__main__":
    sys.exit(main())
