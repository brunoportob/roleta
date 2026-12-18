// Efeitos: partículas em canvas (confete / chuva) e sons sintetizados via WebAudio (sem arquivos externos)

// ---------- Partículas ----------
const CONFETTI_COLORS = ['#ff5d73','#ffb627','#3ddc97','#4cc9f0','#7b61ff','#f72585','#ffd166','#ffffff'];
let canvas, ctx, particles = [], rafId = null;

function ensureCanvas(){
  if(canvas) return true;
  canvas = document.getElementById('fx-canvas'); if(!canvas) return false;
  ctx = canvas.getContext('2d');
  const resize = ()=>{ const dpr = window.devicePixelRatio||1; canvas.width = innerWidth*dpr; canvas.height = innerHeight*dpr; ctx.setTransform(dpr,0,0,dpr,0,0); };
  resize(); addEventListener('resize', resize);
  return true;
}

let lastT = 0;
function loop(now){
  // dt em "frames de 60 Hz": mantém a mesma velocidade em qualquer taxa de atualização
  const dt = lastT ? Math.min(3, (now-lastT)/16.667) : 1; lastT = now;
  ctx.clearRect(0,0,innerWidth,innerHeight);
  particles = particles.filter(p=>p.life>0 && p.y < innerHeight+40);
  for(const p of particles){
    const drag = Math.pow(p.drag, dt);
    p.vx *= drag; p.vy = p.vy*drag + p.g*dt;
    p.x += p.vx*dt; p.y += p.vy*dt; p.rot += p.vr*dt; p.life -= dt;
    p.tilt += 0.1*dt;
    const alpha = Math.min(1, p.life/40);
    ctx.save(); ctx.globalAlpha = alpha; ctx.translate(p.x,p.y); ctx.rotate(p.rot);
    if(p.kind==='rain'){
      ctx.strokeStyle = p.color; ctx.lineWidth = 2; ctx.lineCap='round';
      ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(0,p.size); ctx.stroke();
    } else if(p.kind==='circle'){
      ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(0,0,p.size/2,0,Math.PI*2); ctx.fill();
    } else {
      ctx.fillStyle = p.color; ctx.fillRect(-p.size/2, -p.size/4, p.size, p.size/2*Math.abs(Math.cos(p.tilt))+1);
    }
    ctx.restore();
  }
  if(particles.length) rafId = requestAnimationFrame(loop);
  else { rafId = null; lastT = 0; ctx.clearRect(0,0,innerWidth,innerHeight); }
}
function start(){ if(!rafId){ lastT = 0; rafId = requestAnimationFrame(loop); } }

function burst(x, y, count, spread, power, angle){
  for(let i=0;i<count;i++){
    const a = angle + (Math.random()-0.5)*spread;
    const v = power*(0.45+Math.random()*0.75);
    particles.push({
      x, y, vx: Math.cos(a)*v, vy: Math.sin(a)*v, g: 0.22, drag: 0.985,
      rot: Math.random()*Math.PI, vr: (Math.random()-0.5)*0.35, tilt: Math.random()*6,
      size: 7+Math.random()*8, life: 160+Math.random()*80,
      color: CONFETTI_COLORS[(Math.random()*CONFETTI_COLORS.length)|0],
      kind: Math.random()<0.25 ? 'circle' : 'rect',
    });
  }
}

export function confetti(){
  if(!ensureCanvas()) return;
  const w = innerWidth, h = innerHeight;
  burst(w*0.5, h*0.55, 120, Math.PI*0.9, 17, -Math.PI/2);          // centro, para cima
  burst(-10, h*0.75, 70, Math.PI*0.35, 20, -Math.PI/3);            // canhão esquerdo
  burst(w+10, h*0.75, 70, Math.PI*0.35, 20, -Math.PI*2/3);         // canhão direito
  // chuva de confete caindo do topo, espalhada pela largura
  setTimeout(()=>{ for(let i=0;i<90;i++) burst(Math.random()*w, -20-Math.random()*120, 1, Math.PI*0.5, 3, Math.PI/2); }, 300);
  start();
}

export function rain(){
  if(!ensureCanvas()) return;
  for(let i=0;i<140;i++){
    particles.push({
      x: Math.random()*innerWidth*1.1, y: -Math.random()*innerHeight*0.6, vx: -1.2, vy: 9+Math.random()*6, g: 0.05, drag: 1,
      rot: 0.12, vr: 0, tilt: 0, size: 12+Math.random()*14, life: 120+Math.random()*40,
      color: 'rgba(170,190,230,0.75)', kind: 'rain',
    });
  }
  start();
}

// ---------- Som ----------
let audioCtx = null;
let muted = localStorage.getItem('roletaMuted') === '1';
export function isMuted(){ return muted; }
export function setMuted(m){ muted = !!m; localStorage.setItem('roletaMuted', muted ? '1' : '0'); }

function ac(){
  if(muted) return null;
  try { audioCtx = audioCtx || new (window.AudioContext||window.webkitAudioContext)(); } catch { return null; }
  if(audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}
function tone(freq, start, dur, type='triangle', vol=0.18, slideTo=null){
  const a = ac(); if(!a) return;
  const t0 = a.currentTime + start;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t0);
  if(slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0+dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0+0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0+dur);
  o.connect(g).connect(a.destination); o.start(t0); o.stop(t0+dur+0.02);
}

export const sound = {
  tick(){ tone(1500 + Math.random()*200, 0, 0.035, 'square', 0.05); },
  spinStart(){ tone(300, 0, 0.25, 'sawtooth', 0.06, 900); },
  win(){ [523.25, 659.25, 783.99, 1046.5].forEach((f,i)=> tone(f, i*0.11, 0.35, 'triangle', 0.2)); tone(1318.5, 0.45, 0.6, 'sine', 0.15); },
  lose(){ tone(392, 0, 0.32, 'sawtooth', 0.08, 370); tone(370, 0.32, 0.32, 'sawtooth', 0.08, 349); tone(349, 0.64, 0.7, 'sawtooth', 0.08, 300); },
  pop(){ tone(660, 0, 0.08, 'sine', 0.1, 990); },
};
