import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {cleanPart, isLine, labelFrom, start, tagMailto, STORAGE_KEY} from '../came-from.mjs';

const LINE = 'Came from: google / dfw-diagnostic';
const bodyOf = href => decodeURIComponent((href.split('?')[1] || '').split('&').find(p => /^body=/i.test(p))?.slice(5) ?? '');

test('reads the campaign tag from the landing address', () => {
  assert.equal(labelFrom('?utm_source=google&utm_campaign=dfw-diagnostic'), 'google / dfw-diagnostic');
  assert.equal(labelFrom('?utm_source=google&utm_campaign=dfw-diagnostic&utm_content=headline-b'), 'google / dfw-diagnostic / headline-b');
  assert.equal(labelFrom('?utm_source=facebook&utm_content=video-1'), 'facebook / video-1');
  assert.equal(labelFrom('utm_source=newsletter'), 'newsletter');
  assert.equal(labelFrom('?utm_source=Spring+Sale'), 'Spring Sale');
  assert.equal(labelFrom('?utm_source=google&utm_campaign=campa%C3%B1a'), 'google / campaña');
});

test('names the ad platform from its click id when the link has no tag', () => {
  assert.equal(labelFrom('?gclid=abc123'), 'google ads (no campaign tag)');
  assert.equal(labelFrom('?gbraid=abc'), 'google ads (no campaign tag)');
  assert.equal(labelFrom('?msclkid=abc'), 'microsoft ads (no campaign tag)');
  assert.equal(labelFrom('?ttclid=abc'), 'tiktok ads (no campaign tag)');
  assert.equal(labelFrom('?fbclid=abc'), 'facebook or instagram (no campaign tag)');
  assert.equal(labelFrom('?gclid=abc&utm_source=google&utm_campaign=spring'), 'google / spring', 'an explicit tag wins');
});

test('an address without a tag gives no label', () => {
  for (const search of ['', '?', '?ref=tracker', '?utm_source=', '?utm_campaign=spring', '?gclid=', '?k=abc#paid']) {
    assert.equal(labelFrom(search), '', search);
  }
});

test('tag text is cut to a short, single, plain line', () => {
  assert.equal(labelFrom('?utm_source=goo%0Agle%0D%0ABcc%3A%20x'), 'goo gle Bcc x');
  assert.equal(labelFrom('?utm_source=a/b&utm_campaign=%3Cscript%3E'), 'a b / script');
  assert.equal(labelFrom('?utm_source=%E2%80%AE%E2%80%8B'), '', 'direction overrides and zero-width marks are dropped');
  assert.equal(cleanPart('x'.repeat(80)), 'x'.repeat(60));
  assert.equal(Array.from(cleanPart('\u{20000}'.repeat(70))).length, 60, 'cut by character, not by code unit');
  assert.equal(cleanPart(null), '');
  assert.equal(cleanPart(undefined), '');
  const longest = labelFrom('?utm_source=' + 's'.repeat(99) + '&utm_campaign=' + 'c'.repeat(99) + '&utm_content=' + 'v'.repeat(99));
  assert.ok(isLine('Came from: ' + longest), 'three full parts still make a valid line');
});

test('recognises only whole lines in its own format', () => {
  assert.equal(isLine(LINE), true);
  assert.equal(isLine('Came from: google ads (no campaign tag)'), true);
  assert.equal(isLine('google / spring'), false);
  assert.equal(isLine('Came from: google\nBcc: x'), false);
  assert.equal(isLine('Came from: '), false);
  assert.equal(isLine(42), false);
});

test('adds the line to an email link, keeping its address, subject and body', () => {
  assert.equal(tagMailto('mailto:owner@example.com', LINE), 'mailto:owner@example.com?body=%0A%0ACame%20from%3A%20google%20%2F%20dfw-diagnostic');
  const withSubject = tagMailto('mailto:owner@example.com?subject=Garcar%20free%20diagnostic%20request', LINE);
  assert.ok(withSubject.startsWith('mailto:owner@example.com?subject=Garcar%20free%20diagnostic%20request&body='));
  assert.equal(bodyOf(withSubject), '\n\n' + LINE);
  const original = 'mailto:owner@example.com?subject=Check%20my%20missed%20calls&body=Hi%2C%20please%20check.%0A%0ABusiness%20name%3A%20';
  const withBody = tagMailto(original, LINE);
  assert.ok(withBody.startsWith(original), 'the existing body is kept byte for byte');
  assert.equal(bodyOf(withBody), 'Hi, please check.\n\nBusiness name: \n\n' + LINE);
  assert.equal(bodyOf(tagMailto('MAILTO:owner@example.com?Body=Hello', LINE)), 'Hello\n\n' + LINE);
});

test('never adds the line twice and leaves other links alone', () => {
  const once = tagMailto('mailto:owner@example.com?subject=Hi', LINE);
  assert.equal(tagMailto(once, LINE), once);
  assert.equal(tagMailto(once, 'Came from: tiktok ads (no campaign tag)'), once, 'the first line stays');
  for (const href of ['https://garrettc123.github.io/diagnostic.html', '/services.html', '#request', 'tel:5550100', 'mailto:owner@example.com?body=%E0%A4%A', 'mailto:owner@example.com#x']) {
    assert.equal(tagMailto(href, LINE), href, href);
  }
  assert.equal(tagMailto('mailto:owner@example.com', 'google / spring'), 'mailto:owner@example.com', 'only a whole line is added');
  assert.equal(tagMailto(null, LINE), null);
});

function fakeWindow({search = '', stored, storage} = {}) {
  const items = new Map(stored === undefined ? [] : [[STORAGE_KEY, stored]]);
  const handlers = {};
  return {
    location: {search},
    sessionStorage: storage ?? {getItem: key => items.get(key) ?? null, setItem: (key, value) => items.set(key, String(value))},
    document: {addEventListener(type, fn, capture) { (handlers[type] ??= []).push({fn, capture}); }},
    items,
    handlers,
  };
}

function fakeLink(href) {
  const link = {
    attrs: {href},
    getAttribute(name) { return this.attrs[name] ?? null; },
    setAttribute(name, value) { this.attrs[name] = value; },
  };
  link.closest = selector => (selector === 'a[href]' ? link : null);
  return link;
}

test('remembers the tag for the tab and tags an email link when it is clicked', () => {
  const landing = fakeWindow({search: '?utm_source=google&utm_campaign=dfw-diagnostic'});
  assert.equal(start(landing), LINE);
  assert.equal(landing.garcarCameFrom, LINE);
  assert.equal(landing.items.get(STORAGE_KEY), 'google / dfw-diagnostic');
  assert.deepEqual(landing.handlers.click.map(h => h.capture), [true]);
  assert.ok(landing.handlers.auxclick.length === 1);

  const email = fakeLink('mailto:owner@example.com?subject=Hi');
  const inner = {closest: selector => email.closest(selector)};
  landing.handlers.click[0].fn({target: inner});
  assert.equal(bodyOf(email.getAttribute('href')), '\n\n' + LINE);
  landing.handlers.click[0].fn({target: inner});
  assert.equal(bodyOf(email.getAttribute('href')), '\n\n' + LINE, 'a second click adds nothing');

  const page = fakeLink('/services.html');
  landing.handlers.auxclick[0].fn({target: page});
  assert.equal(page.getAttribute('href'), '/services.html');
  assert.doesNotThrow(() => landing.handlers.click[0].fn({target: {}}));
  assert.doesNotThrow(() => landing.handlers.click[0].fn({target: null}));

  const nextPage = fakeWindow({stored: landing.items.get(STORAGE_KEY)});
  assert.equal(start(nextPage), LINE, 'a later page in the same tab keeps the tag');
  const newAd = fakeWindow({search: '?utm_source=tiktok&utm_campaign=winter', stored: 'google / dfw-diagnostic'});
  assert.equal(start(newAd), 'Came from: tiktok / winter', 'a newer tagged link replaces the old tag');
  assert.equal(newAd.items.get(STORAGE_KEY), 'tiktok / winter');
});

test('an untagged visit changes nothing', () => {
  const visit = fakeWindow();
  assert.equal(start(visit), '');
  assert.equal(visit.garcarCameFrom, '');
  assert.deepEqual(visit.handlers, {});
  assert.equal(visit.items.size, 0);
});

test('a stored value that is not a label is ignored', () => {
  for (const stored of ['google\nBcc: x', '<img src=x>', 'x'.repeat(201)]) {
    const visit = fakeWindow({stored});
    assert.equal(start(visit), '', JSON.stringify(stored));
    assert.deepEqual(visit.handlers, {});
  }
});

test('with storage turned off the tag still holds for the landing page', () => {
  const blocked = {getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); }};
  assert.equal(start(fakeWindow({search: '?fbclid=abc', storage: blocked})), 'Came from: facebook or instagram (no campaign tag)');
  assert.equal(start(fakeWindow({storage: blocked})), '');
});

function runDfwComposer(cameFrom) {
  const page = readFileSync(new URL('../dfw-trades.html', import.meta.url), 'utf8');
  const js = page.match(/<script>([\s\S]*?)<\/script>/)[1];
  const values = {company: 'Example Roofing', crm: '', source: 'Website requests', volume: '1–25', fields: ''};
  let submit;
  const form = {addEventListener(type, fn) { if (type === 'submit') submit = fn; }, reportValidity: () => true};
  const document = {getElementById: id => (id === 'scope-request' ? form : {value: values[id]})};
  const window = {location: {}, garcarCameFrom: cameFrom};
  runInNewContext(js, {document, window, encodeURIComponent});
  submit({preventDefault() {}});
  return new URL(window.location.href);
}

test('the DFW scope request carries the line at the end of its email', () => {
  const url = runDfwComposer(LINE);
  assert.equal(url.protocol, 'mailto:');
  assert.equal(url.searchParams.get('subject'), 'Garcar free diagnostic request');
  const body = url.searchParams.get('body');
  assert.match(body, /^Hello Garcar Enterprise,/);
  assert.ok(body.endsWith('arrangements if additional information is needed.\n\n' + LINE), body);
});

test('the DFW scope request is unchanged without a tag', () => {
  for (const cameFrom of [undefined, '', 'Came from: google\nBcc: x', 'google / spring']) {
    const body = runDfwComposer(cameFrom).searchParams.get('body');
    assert.doesNotMatch(body, /Came from/, String(cameFrom));
    assert.ok(body.endsWith('if additional information is needed.'));
  }
});
