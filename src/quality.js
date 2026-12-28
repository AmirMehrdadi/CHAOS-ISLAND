// Require sustained periods before resizing the WebGL framebuffer.
export class Quality {
  constructor(dpr){
    this.limit=Math.max(.75,Math.min(dpr,1.5));
    this.set('auto');
  }
  set(mode){
    this.mode=mode;
    this.dpr=mode==='low'?.75:this.limit;
    this.over=this.under=0;
  }
  sample(dt){
    if(this.mode!=='auto')return false;
    this.over=dt>.024?this.over+dt:Math.max(0,this.over-dt*2);
    this.under=dt<.018?this.under+dt:Math.max(0,this.under-dt*4);
    const previous=this.dpr;
    if(this.over>=1.2)this.dpr=Math.max(.75,this.dpr-.15);
    else if(this.under>=8)this.dpr=Math.min(this.limit,this.dpr+.15);
    if(previous===this.dpr)return false;
    this.over=this.under=0;
    return true;
  }
}

