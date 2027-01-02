# Came from: which ad brought an inquiry

The site adds one line to the emails visitors draft from it, naming the ad or tagged link that brought them:

    Came from: google / dfw-diagnostic

The visitor sees the line in the draft and can delete it before sending. The site sends nothing itself: no
analytics, no cookies, no outside scripts. The tag is kept only for the visitor's browser tab
(`sessionStorage`, cleared when the tab closes), and a visit without a tag changes nothing.

## Tag a link

Add `utm_source` (where the ad runs) and `utm_campaign` (which campaign) to the address the ad points at.
Add `utm_content` to tell two versions of one ad apart.

    https://garrettc123.github.io/dfw-trades.html?utm_source=google&utm_campaign=dfw-diagnostic
    https://garrettc123.github.io/diagnostic.html?utm_source=facebook&utm_campaign=spring&utm_content=video-b

- Google Ads: put the tags in the ad's final URL, or in the "Final URL suffix" (without the `?`).
- Meta Ads Manager: the ad's "URL parameters" field.
- TikTok Ads Manager: add them to the ad's website URL.

An ad without tags still names its platform when the platform adds its own click id:
`google ads (no campaign tag)`, `microsoft ads`, `tiktok ads`, or `facebook or instagram`. Meta adds its
id to ordinary shared links too, so that last one is not always an ad.

## Count the inquiries

Search the inbox for the line, for example `"Came from" google`. Judge a tagged ad after about 30 days,
not a week. If the inquiry becomes a HubSpot contact, set the contact's source to match.

## Limits

- Only an email opened from a link or form on this site carries the line. One typed from scratch does not.
- The visitor can edit or delete the line, and anyone can type a tagged address: treat it as a strong hint,
  not proof.
- The latest tagged link in a tab wins. A tagged address that is copied and shared carries its tag.
- Tag values keep letters, digits, spaces, `.`, `-` and `_`, up to 60 characters each. Anything else is
  dropped.

## Where it lives

- `came-from.mjs`: the shared script, loaded by every business page with an email link (not `resume.html`).
- `dfw-trades.html` and `diagnostic-intake.mjs`: the two forms that write the email add the line themselves.
- Tests: `tests/came-from.test.mjs`, `tests/test_came_from_page.py`.
