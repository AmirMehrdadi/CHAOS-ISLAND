// Opt-in evidence from the production entry, without a game-state back door.
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import { ROUND } from '../src/round.js';

export async function prepare(page){
  await page.addInitScript(()=>{
    const api=WebGL2RenderingContext.prototype;
    let draws=0,triangles=0,previous=0;
    window.samples=[];
    for(const fn of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']){
      const original=api[fn];
      api[fn]=function(...args){
        draws++;
        if(args[0]===this.TRIANGLES)triangles+=args[fn.includes('Elements')?1:2]*(fn.includes('Instanced')?args.at(-1):1)/3;
        return original.apply(this,args);
      };
    }
    function observe(t){
      if(draws&&previous&&samples.length<4000)samples.push([t-previous,draws,triangles]);
      if(draws)previous=t;
      draws=triangles=0;
      requestAnimationFrame(observe);
    }
    requestAnimationFrame(observe);
  });
}

async function shot(page,folder,name){
  await page.screenshot({path:join(folder,name+'.png'),timeout:15000});
  console.log(name,await page.textContent('#clock'),await page.textContent('#phase'));
}

export async function hero(page,folder){
  await mkdir(folder,{recursive:true});
  await shot(page,folder,'hero');
}

export async function follow(page,folder){
  await shot(page,folder,'opening');
  await page.keyboard.down('a');
  await page.waitForTimeout(330);
  await page.keyboard.up('a');
  await page.keyboard.press('e');
  await page.keyboard.press('Space');
  for(const [width,height,mode] of [[390,844,'low'],[844,390,'high'],[800,600,'auto'],[1280,800,'auto']]){
    await page.locator(`.segment input[value="${mode}"]`).check({force:true});
    await page.setViewportSize({width,height});
    await page.waitForTimeout(380);
    const sizing=await page.evaluate(()=>{
      const canvas=document.querySelector('canvas'),box=canvas.getBoundingClientRect();
      const bounds={};
      for(const id of ['leave','stick','shove','jump','phase']){
        const r=document.getElementById(id).getBoundingClientRect();
        bounds[id]=[r.left,r.top,r.right,r.bottom];
      }
      return {css:[box.width,box.height],buffer:[canvas.width,canvas.height],top:box.top,bounds,
        overflow:document.documentElement.scrollWidth>innerWidth};
    });
    console.log(width,height,mode,sizing);
    const [w,h]=sizing.css,[bw,bh]=sizing.buffer;
    assert.ok(Math.abs(w/h-bw/bh)<1.1*(1+w/h)/bh);
    assert.ok(!sizing.overflow);
    for(const [id,[l,t,r,b]] of Object.entries(sizing.bounds)){
      assert.ok(l>=0&&t>=0&&b<=height&&r<=width&&r>l&&b>t,id);
      if(id==='phase')assert.ok(b<=sizing.top);
    }
    await shot(page,folder,'arena-'+width);
  }
  const clock=async()=>await page.evaluate(()=>{
    const [m,s]=document.querySelector('#clock').textContent.split(':').map(Number);
    return m*60+s;
  });
  const marked=new Set();
  const began=Date.now();
  while(!await page.isVisible('#result')){
    if(Date.now()-began>320000)throw Error('Round did not finish within capture budget');
    const t=ROUND.centerGone-await clock();
    const label=t>=ROUND.power?'showdown':t>=ROUND.island?'island':t>=ROUND.sudden?'pressure':t>=50?'middle':t>=ROUND.cape+ROUND.warning?'collapse':t>=ROUND.cape?'cape':'';
    if(label&&!marked.has(label)){
      marked.add(label);
      await shot(page,folder,label);
    }
    await page.waitForTimeout(420);
  }
  await shot(page,folder,'result');
  console.log(await page.innerText('#standings'));
  console.log(await page.evaluate(()=>{
    const rows=samples.slice(2);
    function quantile(i,q){
      const a=rows.map(row=>row[i]).sort((a,b)=>a-b);
      return a[Math.floor(q*a.length)];
    }
    return {frames:rows.length,medianMs:quantile(0,.5),p95Ms:quantile(0,.95),
      medianDraws:quantile(1,.5),peakDraws:quantile(1,.99999),peakTriangles:quantile(2,.99999)};
  }));
  await page.click('#again');
  await page.waitForSelector('#count',{timeout:10000});
  console.log('rematch countdown reached');
}
