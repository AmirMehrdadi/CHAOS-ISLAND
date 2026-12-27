// Run only with R15_CAPTURE and a private loopback room service.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

export async function follow(browser,page,url,folder){
  await mkdir(folder,{recursive:true});
  async function shot(id){
    await page.screenshot({path:join(folder,id+'.png')});
    console.log(id,await page.textContent('#clock'),await page.textContent('#phase'));
  }
  await page.click('#mute',{timeout:3500});
  assert.equal(await page.evaluate(()=>document.activeElement.id),'game');
  await page.keyboard.down('w');
  await page.waitForTimeout(245);
  await page.keyboard.up('w');
  await page.keyboard.press('e');
  await page.waitForFunction(()=>/^\d+\.\d+s$/.test(document.querySelector('#shove').textContent),null,{timeout:3500});
  await page.keyboard.press('Space');
  for(const [width,height] of [[390,844],[844,390],[1280,800]]){
    await page.setViewportSize({width,height});
    await page.waitForTimeout(255);
    const sizes=await page.evaluate(()=>{
      const canvas=document.querySelector('canvas'),box=canvas.getBoundingClientRect();
      return [box.width,box.height,canvas.width,canvas.height];
    });
    const [w,h,bw,bh]=sizes;
    assert.ok(Math.abs(w/h-bw/bh)<1.1*(1+w/h)/bh);
    console.log({width,height,sizes});
    await shot('arena-'+width);
  }
  await page.waitForFunction(()=>document.querySelector('#phase').textContent.includes('RIFT')||
    document.querySelector('#clock').textContent<='01:30',null,{timeout:8500});
  await shot('crack');
  await page.waitForTimeout(4000);
  await shot('banks');
  await page.waitForFunction(()=>document.querySelector('#phase').textContent.includes('BAR')||
    document.querySelector('#clock').textContent<='01:11',null,{timeout:52000});
  await shot('sweep');
  await page.waitForTimeout(1150);
  await shot('strike');
  await page.keyboard.down('s');
  await page.waitForFunction(()=>['retry','result'].some(id=>document.getElementById(id).getClientRects().length),null,{timeout:70000});
  await page.keyboard.up('s');
  await shot('retry');
  const menuDepth=await page.evaluate(()=>history.length);
  await page.click(await page.isVisible('#retry')?'#retry':'#again');
  await page.waitForSelector('#count',{timeout:3500});
  assert.equal(await page.evaluate(()=>history.length),menuDepth);
  await page.waitForSelector('#controls:not(.hidden)',{state:'attached',timeout:4500});
  await shot('restart');
  await page.click('#leave');await page.waitForSelector('#friends');
  await page.click('#quick');
  await page.waitForSelector('#count');
  assert.equal(await page.evaluate(()=>history.length),menuDepth);
  await multiplayer(browser,url,folder);
}

async function multiplayer(browser,url,folder){
  const guest=await browser.newPage({viewport:{width:800,height:600}});
  const host=await browser.newPage({viewport:{width:800,height:600}});
  const errors=[];
  for(const p of [host,guest]){
    p.setDefaultTimeout(18000);
    p.on('pageerror',err=>errors.push(err.message));
    await p.goto(url);
    await p.fill('#name','AMIR');
    await p.click('#friends');
  }
  await host.click('#host');
  await host.waitForSelector('#waiting');
  const invite=await host.textContent('#code');
  await guest.fill('#roomcode',invite);await guest.click('#join');
  await guest.click('#ready');await host.click('#start');
  await Promise.all([host,guest].map(p=>p.waitForSelector('#controls:not(.hidden)',{state:'attached'})));
  await guest.keyboard.down('s');
  await Promise.all([host,guest].map(p=>p.waitForSelector('#result',{timeout:24000})));
  await guest.keyboard.up('s');
  const rows=[];
  for(const p of [host,guest]){
    const mine=p.locator('#standings .my-row');
    assert.equal(await mine.count(),1);
    const name=await mine.innerText();
    assert.match(name,/YOU/);
    rows.push(name);
  }
  assert.notEqual(rows[0],rows[1]);
  assert.equal(await host.textContent('#standings').then(t=>t.replace(' · YOU','')),
    await guest.textContent('#standings').then(t=>t.replace(' · YOU','')));
  await host.screenshot({path:join(folder,'podium.png')});
  console.log('Private result',rows);
  await guest.click('#again');await host.click('#again');
  await host.waitForSelector('#count');
  await guest.click('#leave');await host.click('#leave');
  await host.close();await guest.close();
  assert.deepEqual(errors,[]);
}
