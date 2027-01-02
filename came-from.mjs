// Came from: names the ad or tagged link that brought a visitor, inside the emails this site drafts.
//
// On arrival it reads a tag from the page address: utm_source, with utm_campaign and utm_content
// when they are there, or else the click id an ad platform adds (gclid, msclkid, ttclid, fbclid).
// It keeps only that short label, for this browser tab (sessionStorage, gone when the tab closes),
// and adds one line such as "Came from: google / dfw-diagnostic" to the email a visitor opens from
// this site. Nothing is sent anywhere: the line sits in the draft the visitor reads, can delete,
// and chooses to send. A visit without a tag changes nothing. See docs/came-from.md.

export const PREFIX = 'Came from: ';
export const STORAGE_KEY = 'garcar-came-from';

const PART_MAX = 60;
const CLICK_IDS = [
  ['gclid', 'google ads'],
  ['gbraid', 'google ads'],
  ['wbraid', 'google ads'],
  ['msclkid', 'microsoft ads'],
  ['ttclid', 'tiktok ads'],
  // Meta adds fbclid to ad clicks and to ordinary links shared on Facebook or Instagram alike.
  ['fbclid', 'facebook or instagram'],
];
const LABEL = /^[\p{L}\p{N} ._()/-]{1,200}$/u;
const LINE = /^Came from: [\p{L}\p{N} ._()/-]{1,200}$/u;
const HAS_LINE = /(^|\n)Came from: /;

/** One part of a tag, cut to letters, digits, spaces, dots, dashes and underscores, 60 at most. */
export function cleanPart(value) {
  const text = String(value ?? '').replace(/[^\p{L}\p{N} ._-]+/gu, ' ').replace(/\s+/g, ' ').trim();
  return Array.from(text).slice(0, PART_MAX).join('').trim();
}

/** The label for a page address's query string, or '' when the address carries no tag. */
export function labelFrom(search) {
  const params = new URLSearchParams(search);
  const source = cleanPart(params.get('utm_source'));
  if (source) {
    return [source, cleanPart(params.get('utm_campaign')), cleanPart(params.get('utm_content'))]
      .filter(Boolean)
      .join(' / ');
  }
  const click = CLICK_IDS.find(([key]) => params.get(key));
  return click ? click[1] + ' (no campaign tag)' : '';
}

/** True for a whole line as this script writes it, such as "Came from: google / spring". */
export function isLine(value) {
  return typeof value === 'string' && LINE.test(value);
}

/** A mailto: link with the line added at the end of its body, once; anything else unchanged. */
export function tagMailto(href, line) {
  if (!isLine(line) || typeof href !== 'string' || !/^mailto:/i.test(href) || href.includes('#')) return href;
  const q = href.indexOf('?');
  const address = q < 0 ? href : href.slice(0, q);
  const params = q < 0 ? [] : href.slice(q + 1).split('&').filter(Boolean);
  const added = encodeURIComponent('\n\n' + line);
  const i = params.findIndex(param => /^body=/i.test(param));
  if (i < 0) {
    params.push('body=' + added);
  } else {
    let body;
    try {
      body = decodeURIComponent(params[i].slice(5));
    } catch {
      return href;
    }
    if (HAS_LINE.test(body)) return href;
    params[i] += added;
  }
  return address + '?' + params.join('&');
}

/** Works out the line for this visit, shares it as window.garcarCameFrom, and tags email links. */
export function start(win) {
  const fromAddress = labelFrom(win.location.search);
  let label = fromAddress;
  try {
    if (fromAddress) win.sessionStorage.setItem(STORAGE_KEY, fromAddress);
    else label = win.sessionStorage.getItem(STORAGE_KEY) || '';
  } catch {
    // Storage can be turned off (some private modes); the tag then holds for this page only.
  }
  const line = LABEL.test(label) ? PREFIX + label : '';
  win.garcarCameFrom = line;
  if (line) {
    // Tag a link as it is opened, so links the page adds later are covered too.
    const tag = event => {
      const target = event.target;
      const link = target && typeof target.closest === 'function' ? target.closest('a[href]') : null;
      if (!link) return;
      const href = link.getAttribute('href');
      const tagged = tagMailto(href, line);
      if (tagged !== href) link.setAttribute('href', tagged);
    };
    win.document.addEventListener('click', tag, true);
    win.document.addEventListener('auxclick', tag, true);
  }
  return line;
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') start(window);
