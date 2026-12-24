import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const html=fs.readFileSync(new URL('../dfw-trades.html',import.meta.url),'utf8');
const code=html.match(/<script>([\s\S]*?)<\/script>/)[1];
function simulate(valid) {
  let cb, prevented=false;
  const values={company:'Test fixture & Co',crm:'Spreadsheet',source:'Website',volume:'1–25',fields:'Owner / status'};
  const form={addEventListener:(event,fn)=>{assert.equal(event,'submit');cb=fn},reportValidity:()=>valid};
  const window={location:{href:''}};
  const document={getElementById:id=>id==='scope-request'?form:{value:values[id]}};
  vm.runInNewContext(code,{window,document,encodeURIComponent});
  cb({preventDefault:()=>{prevented=true}});
  assert.equal(prevented,true);
  return window.location.href;
}
const href=simulate(true);
const target=new URL(href);
assert.equal(target.protocol,'mailto:');
assert.equal(target.pathname,'gwc2780@gmail.com');
assert.equal(target.searchParams.get('subject'),'Garcar free diagnostic request');
assert.match(target.searchParams.get('body'),/Test fixture & Co/);
assert.doesNotMatch(target.searchParams.get('body'),/\$497|payment instructions/);
assert.equal(simulate(false),'');
console.log('PASS: valid form composes a correctly encoded, free-diagnostic email');
console.log('PASS: invalid form prevents opening the email client');
console.log('No test message sent. Fixture exists only in this test.');
