import {preview} from 'vite';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright');
const app=await preview({preview:{host:'127.0.0.1',port:0}});
let browser;
try{
  browser=await chromium.launch({channel:process.env.QA_CHROME||'chrome',args:['--enable-unsafe-swiftshader']});
  const p=await browser.newPage();
  const errors=[],external=[];
  p.on('pageerror',e=>errors.push(e.message));
  const url=app.resolvedUrls.local[0];
  await p.route('**/*',route=>{
    if(new URL(route.request().url()).origin===new URL(url).origin)return route.continue();
    external.push(route.request().url());
    return route.abort();
  });
  const session=await p.context().newCDPSession(p);
  await session.send('Network.enable');
  await session.send('Network.emulateNetworkConditions',{
    offline:false,latency:50,downloadThroughput:1250000,uploadThroughput:1250000
  });
  await p.goto(url,{waitUntil:'domcontentloaded'});
  await p.waitForSelector('#chooseSolo',{timeout:15000});
  await p.waitForFunction(()=>document.querySelector("canvas")&&!document.querySelector("#chooseSolo").disabled);
  const first=await p.evaluate(()=>performance.now());
  await p.click('#chooseSolo');
  await p.click('#solo');
  await p.waitForSelector('#count',{timeout:10000});
  // The round clock starts at 04:00 and only advances during play.
  await p.waitForFunction(()=>document.querySelector('#count').classList.contains('hidden') &&
    /^03:5[89]$/.test(document.querySelector('#clock').textContent),null,{timeout:10000});
  const firstClock=await p.textContent('#clock');
  await p.waitForFunction(previous=>document.querySelector('#clock').textContent<previous,
    firstClock,{timeout:3000});
  await p.waitForFunction(()=>/LEAVE CRACKS · SINKING IN [1-4]/.test(document.querySelector('#phase').textContent),
    null,{timeout:5000});
  console.log({menuMs:first,playMs:await p.evaluate(()=>performance.now()),external,errors});
  await p.click('#leave');await p.waitForSelector('#friends');
  assert.deepEqual(errors,[]);
  assert.deepEqual(external,[]);
}finally{
  await browser?.close();
  await app.close();
}

