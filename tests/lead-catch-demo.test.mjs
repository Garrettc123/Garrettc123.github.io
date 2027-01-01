import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import assert from 'node:assert/strict';
import { test } from 'node:test';

const page = readFileSync(new URL('../lead-catch-demo.html', import.meta.url), 'utf8');
const script = page.match(/<script>([\s\S]*?)<\/script>/)[1];

function browser(fetchImpl, values = {}) {
  const fields = Object.fromEntries(Object.entries({
    name: 'Demo', email: 'demo@example.com', zip: '76009',
    phone: '', issue: 'inspection', hp: '', ...values
  }).map(([key, value]) => [key, { value, focus() {} }]));
  fields.submit = { disabled: false, textContent: '' };
  fields.status = { hidden: true, className: '', textContent: '' };
  let handler, resets = 0;
  const calls = [];
  fields['demo-form'] = {
    addEventListener(name, fn) { assert.equal(name, 'submit'); handler = fn; },
    reset() { resets++; }
  };
  runInNewContext(script, {
    document: { getElementById: id => fields[id] },
    window: { location: { search: '?ref=demo-test' } },
    URLSearchParams,
    fetch: (_url, options) => {
      calls.push(options);
      return fetchImpl();
    }
  });
  return {
    fields, calls, get resets() { return resets; },
    submit() { handler({ preventDefault() {} }); },
    async flush() { await new Promise(resolve => setImmediate(resolve)); }
  };
}

test('opaque response is an attempt, never a delivery receipt', async () => {
  const b = browser(() => Promise.resolve({ type: 'opaque', status: 0, ok: false }));
  b.submit();
  await b.flush();
  assert.equal(b.calls.length, 1);
  assert.equal(b.calls[0].mode, 'no-cors');
  assert.equal(b.calls[0].body.get('ref'), 'demo-test');
  assert.equal(b.fields.status.className, 'status pending');
  assert.match(b.fields.status.textContent, /delivery is not confirmed/i);
  assert.equal(b.fields.submit.textContent, 'Submitted — unconfirmed');
  assert.equal(b.fields.submit.disabled, true);
  assert.equal(b.resets, 1);
});

test('duplicate submits do not produce extra outbound requests', async () => {
  let resolve;
  const b = browser(() => new Promise(r => { resolve = r; }));
  b.submit();
  b.submit();
  assert.equal(b.calls.length, 1);
  resolve({ type: 'opaque' });
  await b.flush();
  b.submit();
  assert.equal(b.calls.length, 1);
});

test('network error does not claim the backend rejected the request', async () => {
  const b = browser(() => Promise.reject(new Error('network error')));
  b.submit();
  await b.flush();
  assert.equal(b.fields.status.className, 'status err');
  assert.match(b.fields.status.textContent, /could not confirm/i);
  assert.match(b.fields.status.textContent, /before retrying/i);
  assert.equal(b.fields.submit.disabled, false);
  assert.equal(b.resets, 0);
});

test('invalid email or ZIP never initiates a request', () => {
  for (const values of [{email:'bad'}, {zip:'abc'}]) {
    const b = browser(() => { throw new Error('must not send'); }, values);
    b.submit();
    assert.equal(b.calls.length, 0);
    assert.equal(b.fields.status.className, 'status err');
  }
});
