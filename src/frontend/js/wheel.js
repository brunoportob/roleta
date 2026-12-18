// Responsável pela criação e animação da roleta
const SVG_NS = 'http://www.w3.org/2000/svg';
// Paleta vibrante (inspirada em Coolors / Color Hunt)
export const SEGMENT_COLORS = ['#ff5d73','#ffb627','#3ddc97','#4cc9f0','#7b61ff','#ff8c42','#f72585','#06d6a0','#4361ee','#ffd166'];
export const PLACEHOLDER_COLOR = '#3b3f5c';
const isPlaceholder = n => n.startsWith('Nenhum item');
const labelOf = n => { const l = isPlaceholder(n) ? 'Não foi dessa vez' : n; return l.length>18 ? l.slice(0,18)+'…' : l; };
const easeOut = t => 1 - Math.pow(1 - t, 4);

export class Wheel {
  constructor(store){
    this.store = store;
    this.wheelSpinning = false;
    this.currentRotation = 0; // normalizado 0..359
    this.visualRotation = 0; // acumulado
    this.duration = 6000;
    // textMode:
    //  - 'radial': texto alinhado ao raio (com flip para não ficar de cabeça para baixo)
    //  - 'radial-uniform': texto alinhado ao raio SEM flip (todas apontam mesma direção)
    //  - 'upright': texto horizontal (sem rotação)
    this.textMode = 'radial-uniform';
    this.onTick = null;      // chamado a cada divisória que passa pelo ponteiro
    this.onSpinStart = null;
    this.r = 212;            // raio dos segmentos (o aro dourado ocupa o resto)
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
    const i = this.getOrderedNames().indexOf(name);
    return SEGMENT_COLORS[(i<0?0:i) % SEGMENT_COLORS.length];
  }
  // Lâmpadas do aro (estáticas, piscam via CSS)
  renderRim(count = 24){
    const g = document.getElementById('rim-bulbs'); if(!g || g.childElementCount) return;
    for(let i=0;i<count;i++){
      const a = (i/count)*Math.PI*2;
      const c = document.createElementNS(SVG_NS,'circle');
      c.setAttribute('cx', 250 + 230*Math.cos(a)); c.setAttribute('cy', 250 + 230*Math.sin(a)); c.setAttribute('r', 6);
      c.setAttribute('class', 'bulb ' + (i%2 ? 'odd' : 'even'));
      c.style.setProperty('--i', i);
      g.appendChild(c);
    }
  }
  render(){
    this.renderRim();
    const cont=document.getElementById('wheel-segments'); if(!cont) return; cont.innerHTML='';
    const names=this.getOrderedNames(); if(!names.length) return;
    const angle=360/names.length; const r=this.r, cx=250, cy=250;
    const fs = names.length>32?11: names.length>24?12: names.length>18?13: names.length>14?14: names.length>8?16:18;

    const shade = ()=>{ const s=document.createElementNS(SVG_NS,'circle'); s.setAttribute('cx',cx); s.setAttribute('cy',cy); s.setAttribute('r',r); s.setAttribute('fill','url(#segShade)'); s.setAttribute('class','seg-shade'); return s; };

    // Caso especial: apenas 1 item real e nenhum placeholder => roda inteira com a cor do item
    if(names.length===1 && !isPlaceholder(names[0])){
      const c=document.createElementNS(SVG_NS,'circle');
      c.setAttribute('cx',cx); c.setAttribute('cy',cy); c.setAttribute('r',r);
      c.setAttribute('fill', SEGMENT_COLORS[0]); c.setAttribute('class','segment'); c.dataset.segIndex=0;
      cont.appendChild(c); cont.appendChild(shade());
      const text=document.createElementNS(SVG_NS,'text');
      text.setAttribute('x', cx); text.setAttribute('y', cy-90); text.setAttribute('class','wheel-text'); text.setAttribute('font-size', 22);
      text.textContent = labelOf(names[0]);
      cont.appendChild(text);
      return;
    }
    const labels = [];
    names.forEach((n,i)=>{
      const start=(i*angle-90)*Math.PI/180, end=((i+1)*angle-90)*Math.PI/180, mid=(start+end)/2;
      const x1=cx+r*Math.cos(start), y1=cy+r*Math.sin(start), x2=cx+r*Math.cos(end), y2=cy+r*Math.sin(end);
      const path=document.createElementNS(SVG_NS,'path');
      path.setAttribute('d',`M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${angle>180?1:0} 1 ${x2} ${y2} Z`);
      path.setAttribute('fill', isPlaceholder(n)? PLACEHOLDER_COLOR : SEGMENT_COLORS[i%SEGMENT_COLORS.length]);
      path.setAttribute('class', 'segment' + (isPlaceholder(n)?' placeholder':'') + ((this.store.items[n]||0)<=0 && !isPlaceholder(n) ? ' depleted':''));
      path.dataset.segIndex=i;
      const title=document.createElementNS(SVG_NS,'title'); title.textContent = isPlaceholder(n)?'Não foi dessa vez':`${n} — ${this.store.items[n]} restante(s)`; path.appendChild(title);
      cont.appendChild(path);

      // Pino na divisória
      const peg=document.createElementNS(SVG_NS,'circle');
      peg.setAttribute('cx', cx+(r-7)*Math.cos(start)); peg.setAttribute('cy', cy+(r-7)*Math.sin(start)); peg.setAttribute('r', 3.5); peg.setAttribute('class','peg');
      labels.push(peg);

      const text = document.createElementNS(SVG_NS,'text');
      text.setAttribute('class','wheel-text'); text.setAttribute('font-size', fs);
      text.textContent = labelOf(n);
      let deg = (mid*180/Math.PI + 360) % 360, rad = r*0.64;
      if(this.textMode==='radial' && deg>90 && deg<270){ deg=(deg+180)%360; rad=r*0.6; }
      const tx = cx + rad*Math.cos(mid), ty = cy + rad*Math.sin(mid);
      text.setAttribute('x', tx); text.setAttribute('y', ty);
      if(this.textMode!=='upright') text.setAttribute('transform', `rotate(${deg} ${tx} ${ty})`);
      labels.push(text);
    });
    cont.appendChild(shade());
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
