import test from 'node:test';
import assert from 'node:assert/strict';
test('QA-18 quality drops under sustained overload and restores only after a stable interval',async()=>{
  const {Quality}=await import('../src/quality.js');
  const q=new Quality(2);
  assert.equal(q.dpr,1.5);
  q.sample(.1);
  assert.equal(q.dpr,1.5);
  for(let i=0;i<60;i++)q.sample(.04);
  assert.ok(q.dpr<1.5);
  const low=q.dpr;
  for(let i=0;i<140;i++)q.sample(.016);
  assert.equal(q.dpr,low);
  for(let i=0;i<1500;i++)q.sample(.016);
  assert.equal(q.dpr,1.5);
  q.set('low');
  for(let i=0;i<1000;i++)q.sample(.012);
  assert.equal(q.dpr,.75);
});

