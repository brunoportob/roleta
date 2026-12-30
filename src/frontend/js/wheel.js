// Responsável pela criação e animação da roleta
const SVG_NS = 'http://www.w3.org/2000/svg';
// Cor do segmento -> cor do texto sobre ela
const PALETTE = {
  '#d9432b':'#fff', '#f5b53f':'#14202b', '#14806f':'#fff', '#2f74c8':'#fff', '#f28c38':'#14202b',
  '#7d52b8':'#fff', '#7cc46a':'#14202b', '#c93a78':'#fff', '#f2d06b':'#14202b', '#4658bd':'#fff',
};
export const SEGMENT_COLORS = Object.keys(PALETTE);
export const PLACEHOLDER_COLOR = '#2b4960';
export const inkFor = cor => PALETTE[cor] ?? '#fff';
const isPlaceholder = n => n.startsWith('Nenhum item');
const labelOf = n => { const l = isPlaceholder(n) ? 'Não foi dessa vez' : n; return l.length>24 ? l.slice(0,23)+'…' : l; };
// Largura aproximada do texto em "em": maiúsculas ocupam mais
const larguraEm = s => [...s].reduce((t,c)=> t + (/\p{Lu}/u.test(c) ? 0.74 : 0.55), 0);
const easeOut = t => 1 - Math.pow(1 - t, 4);

export class Wheel {
  constructor(store){
    this.store = store;
    this.wheelSpinning = false;
    this.currentRotation = 0; // normalizado 0..359
    this.visualRotation = 0; // acumulado
    this.duration = 6000;
    this.onTick = null;      // chamado a cada divisória que passa pelo ponteiro
    this.onSpinStart = null;
    this.r = 249;            // raio dos segmentos (quase todo o viewBox de 500)
  }
  getOrderedNames(){
    const { items } = this.store;
    const real = Object.keys(items).filter(n=>!isPlaceholder(n));
    const none = Object.keys(items).filter(isPlaceholder);
    const ordered=[]; let iR=0,iN=0; while(iR<real.length || iN<none.length){ if(iR<real.length) ordered.push(real[iR++]); if(iN<none.length) ordered.push(none[iN++]); }
    return ordered;
  }
  // Cor do segmento de um item (usada também na lista lateral)
  colorFor(name){
    if(isPlaceholder(name)) return PLACEHOLDER_COLOR;
    const real = this.getOrderedNames().filter(n=>!isPlaceholder(n));
    const i = Math.max(0, real.indexOf(name)), total = SEGMENT_COLORS.length;
    // A roleta é circular: evita que o último item repita a cor do primeiro
    if(i>0 && i===real.length-1 && i%total===0) return SEGMENT_COLORS[total/2];
    return SEGMENT_COLORS[i % total];
  }
  render(){
    const cont=document.getElementById('wheel-segments'); if(!cont) return; cont.innerHTML='';
    const names=this.getOrderedNames(), r=this.r, cx=250, cy=250;
    const svg = (tag, attrs)=>{ const e=document.createElementNS(SVG_NS, tag); for(const k in attrs) e.setAttribute(k, attrs[k]); return e; };
    const slice = (i, angle)=>{
      if(angle===360) return svg('circle', { cx, cy, r });
      const start=(i*angle-90)*Math.PI/180, end=((i+1)*angle-90)*Math.PI/180;
      return svg('path', { d:`M ${cx} ${cy} L ${cx+r*Math.cos(start)} ${cy+r*Math.sin(start)} A ${r} ${r} 0 ${angle>180?1:0} 1 ${cx+r*Math.cos(end)} ${cy+r*Math.sin(end)} Z` });
    };
    // Sem itens: roleta neutra, só para mostrar o lugar dela
    if(!names.length){
      for(let i=0;i<8;i++){ const g=slice(i,45); g.setAttribute('class', 'segment ghost'+(i%2?' alt':'')); cont.appendChild(g); }
      return;
    }
    const angle=360/names.length;
    const base = names.length>32?12: names.length>24?14: names.length>18?16: names.length>12?18: names.length>8?20:23;
    const labels = [];
    names.forEach((n,i)=>{
      const none=isPlaceholder(n), cor=this.colorFor(n);
      const seg=slice(i, angle);
      seg.setAttribute('fill', cor);
      seg.setAttribute('class', 'segment' + (none?' placeholder':'') + ((this.store.items[n]||0)<=0 && !none ? ' depleted':''));
      seg.dataset.segIndex=i;
      const title=svg('title', {}); title.textContent = none?'Não foi dessa vez':`${n}: ${this.store.items[n]} restante(s)`; seg.appendChild(title);
      cont.appendChild(seg);

      // Texto ao longo do raio, encostado na borda; nomes longos diminuem para não invadir o centro
      const label=labelOf(n), x=cx+r-34; // 34: livra a ponta do ponteiro
      const text=svg('text', { x, y:cy, class:'wheel-text', fill:none?'#c6d5e0':inkFor(cor), 'font-size':Math.min(base, 152/larguraEm(label)), transform:`rotate(${angle===360 ? -90 : (i+.5)*angle-90} ${cx} ${cy})` });
      text.textContent = label;
      labels.push(text);
    });
    labels.forEach(l=>cont.appendChild(l));
  }
  spin(onResult){
    if(this.wheelSpinning) return; this.wheelSpinning=true; const ordered=this.getOrderedNames(); if(!ordered.length){ this.wheelSpinning=false; return; }
    // Distribuição baseada no percentual global itemChancePercent
    const { wItem, wNone } = this.store.derivedWeights();
    const activeReal = ordered.filter(n=>!isPlaceholder(n) && (this.store.items[n]||0) > 0); // apenas itens com quantidade >0 podem ser sorteados
    const totalNone = ordered.filter(isPlaceholder).length;
    const perItem = activeReal.length>0? wItem / activeReal.length : 0;
    const perNone = totalNone>0? wNone / totalNone : 0;
    const weights = ordered.map(n=> isPlaceholder(n) ? perNone : ((this.store.items[n]||0)<=0 ? 0 : perItem));
    if(!weights.some(w=>w>0)) { this.wheelSpinning=false; return; }
    const totalW = weights.reduce((a,b)=>a+b,0); let rnd=Math.random()*totalW; let chosenIndex=0; for(let i=0;i<weights.length;i++){ rnd-=weights[i]; if(rnd<=0){ chosenIndex=i; break; } }

    const angle=360/ordered.length, halfAngle=angle/2, marginDeg=Math.min(8, halfAngle*0.55), maxOffset=halfAngle-marginDeg;
    const interiorOffset = maxOffset>0 ? (Math.random()*2-1)*maxOffset : 0;
    const chosenInterior=chosenIndex*angle+halfAngle+interiorOffset;
    const extra=7+Math.floor(Math.random()*3);
    const targetBase=(360-(chosenInterior%360)+360)%360;
    const delta=((targetBase-this.currentRotation+360)%360)+extra*360;

    const wheelEl=document.getElementById('wheel');
    const from=this.visualRotation, to=from+delta, t0=performance.now();
    const segAt = rot => Math.floor((((360 - rot%360) % 360)) / angle);
    let lastSeg = segAt(from);
    wheelEl.classList.add('spinning');
    this.onSpinStart?.();
    const frame = now=>{
      const t = Math.min(1, (now-t0)/this.duration);
      const rot = from + delta*easeOut(t);
      wheelEl.style.transform = `rotate(${rot}deg)`;
      const seg = segAt(rot);
      if(seg!==lastSeg){ lastSeg=seg; this.onTick?.(); }
      if(t<1){ requestAnimationFrame(frame); return; }
      this.visualRotation = to; this.currentRotation = targetBase;
      wheelEl.classList.remove('spinning');
      let landedIndex=Math.floor(((360-targetBase)%360)/angle);
      landedIndex = Math.max(0, Math.min(ordered.length-1, landedIndex));
      this.wheelSpinning=false;
      onResult(ordered[landedIndex], landedIndex);
    };
    requestAnimationFrame(frame);
  }
}
