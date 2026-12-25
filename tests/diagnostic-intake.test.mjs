import {test} from 'node:test';
import assert from 'node:assert/strict';
import {composeInquiry, RECIPIENT, SUBJECT} from '../diagnostic-intake.mjs';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const sample={business:'Example & Co',industry:'Contractor',workflow:'Callback ownership',details:'Aggregate notes: 1–25'};
test('prepares a single correctly encoded customer-controlled mailto draft',()=>{
  const {message,href}=composeInquiry(sample);
  const url=new URL(href);
  assert.equal(url.protocol,'mailto:');
  assert.equal(url.pathname,RECIPIENT);
  assert.equal(url.searchParams.get('subject'),SUBJECT);
  assert.equal(url.searchParams.get('body'),message);
  assert.match(message,/Example & Co/);
  assert.match(message,/free initial workflow diagnostic/);
});
test('rejects blank names, oversize values, and invalid options',()=>{
  for(const change of [{business:' '},{business:'x'.repeat(121)},{details:'x'.repeat(401)},{industry:'Unknown'},{workflow:'Unknown'}]){
    assert.throws(()=>composeInquiry({...sample,...change}));
  }
});
test('optional context may be empty',()=>{
  assert.match(composeInquiry({...sample,details:''}).message,/Additional context: Not provided/);
});
test('draft creation, invalidation and clipboard fallback do not open email automatically',async()=>{
  const js=readFileSync(new URL('../diagnostic-intake.mjs',import.meta.url),'utf8').replace(/^export /gm,'');
  const elements={};
  for(const id of ['diagnostic-request','draft-output','draft-text','status','business','industry','workflow','details','open-email','copy-draft']){
    elements[id]={value:sample[id]??'',hidden:id==='draft-output',handlers:{},addEventListener(name,fn){this.handlers[name]=fn},reportValidity(){return true},setCustomValidity(){},focus(){this.focused=true},select(){this.selected=true}};
  }
  const document={getElementById:id=>elements[id]};
  runInNewContext(js,{document,navigator:{clipboard:{writeText:async()=>{throw Error('clipboard denied')}}},encodeURIComponent});
  let prevented=false;
  elements['diagnostic-request'].handlers.submit({preventDefault(){prevented=true}});
  assert.equal(prevented,true);
  assert.equal(elements['draft-output'].hidden,false);
  assert.match(elements['status'].textContent,/Nothing has been sent/);
  assert.equal(new URL(elements['open-email'].href).pathname,RECIPIENT);
  await elements['copy-draft'].handlers.click();
  assert.equal(elements['draft-text'].selected,true);
  elements['diagnostic-request'].handlers.input();
  assert.equal(elements['draft-output'].hidden,true);
  assert.equal(elements['draft-text'].value,'');
});
