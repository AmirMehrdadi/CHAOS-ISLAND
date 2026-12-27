import {join as joinPath} from 'node:path';
import { ROUND } from '../src/round.js';
import {preview} from 'vite';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright');
const app=await preview({preview:{host:'127.0.0.1',port:0}});
let browser;
try{
  browser=await chromium.launch({channel:process.env.QA_CHROME||'chrome',args:['--enable-unsafe-swiftshader']});
  const p=await browser.newPage((process.env.R14_CAPTURE||process.env.R15_CAPTURE)?{viewport:{width:1280,height:800},hasTouch:true}:{});
  const errors=[],external=[];
  p.on('pageerror',e=>{
    errors.push(e.message);
    console.error(e.message);
  });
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
  const capture=process.env.R14_CAPTURE;
  const evidence=capture?await import('./r14-capture.mjs'):null;
  if(evidence)await evidence.prepare(p);
  await p.goto(url,{waitUntil:'domcontentloaded'});
  await p.waitForSelector('#chooseSolo',{timeout:15000});
  await p.waitForFunction(()=>document.querySelector("canvas")&&!document.querySelector("#chooseSolo").disabled);
  const first=await p.evaluate(()=>performance.now());
  if(process.env.R15_CAPTURE){
    const {mkdir}=await import('node:fs/promises');
    await mkdir(process.env.R15_CAPTURE,{recursive:true});
    await p.screenshot({path:joinPath(process.env.R15_CAPTURE,'intro.png')});
  }
  if(evidence)await evidence.hero(p,capture);
  await p.click('#chooseSolo');
  await p.click('#solo');
  await p.waitForSelector('#count',{timeout:10000});
  await p.waitForFunction(seconds=>{
    const [min,sec]=document.querySelector('#clock').textContent.split(':').map(Number);
    return document.querySelector('#count').classList.contains('hidden') &&
      min*60+sec<seconds && min*60+sec>=seconds-2;
  },ROUND.centerGone,{timeout:10000});
  const firstClock=await p.textContent('#clock');
  await p.waitForFunction(previous=>document.querySelector('#clock').textContent<previous,
    firstClock,{timeout:3000});
  await p.waitForFunction(()=>/LEAVE CRACKS · SINKING IN [1-4]/.test(document.querySelector('#phase').textContent+document.querySelector('#seconds').textContent),
    null,{timeout:5000});
  console.log({menuMs:first,playMs:await p.evaluate(()=>performance.now()),external,errors});
  if(evidence)await evidence.follow(p,capture);
  if(process.env.R15_CAPTURE){
    const {follow}=await import('./r15-browser.mjs');
    await follow(browser,p,url,process.env.R15_CAPTURE);
  }
  await p.click('#leave');await p.waitForSelector('#friends');
  assert.deepEqual(errors,[]);
  assert.deepEqual(external,[]);
}finally{
  await browser?.close();
  await app.close();
}

