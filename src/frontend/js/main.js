import { ItemsStore } from './itemsStore.js';
import { Wheel } from './wheel.js';
import { hydrateIcons, setIcon, icon } from './icons.js';
import { confetti, rain, sound, isMuted, setMuted } from './fx.js';

// --- Estado de UI ---
const ENV = window.electronAPI ? 'electron' : 'web';
const store = new ItemsStore(ENV);
const wheel = new Wheel(store);
let resultsHistory = [];
const MAX_HISTORY = 20;
let fullscreenActive = false;
let fullOverlayEl, fullWheelSlotEl, spinButtonFullEl;
let originalWheelParent = null;
let wheelContainerNextSibling = null;
let lastRenderedNames = new Set();

// ---------- Util -------------
function $(sel){ return document.querySelector(sel); }
function clamp(v,min,max){ return Math.min(max, Math.max(min,v)); }
const isPlaceholder = n => n.startsWith('Nenhum item');

// ---------- Boot ------------
store.onStatus = (texto, erro=false)=>{ const el=$('#save-status'); if(el){ el.textContent=texto; el.classList.toggle('erro', erro); } };

(async function init(){
  await store.load();
  loadHistory();
  hydrateIcons();
  cacheDom();
  bindBaseEvents();
  if(ENV==='web') bindConta();
  bindWheelFx();
  updateSoundButton();
  updateInterface();
  // Flush imediato ao fechar/atualizar janela
  window.addEventListener('beforeunload', ()=>{ if(store.saveTimeout){ clearTimeout(store.saveTimeout); store.persist(); } });
})();

function cacheDom(){
  fullOverlayEl = $('#wheel-full-overlay');
  fullWheelSlotEl = $('#full-wheel-slot');
  spinButtonFullEl = $('#spin-button-full');
  const wc = $('#wheel-container');
  if(wc){ originalWheelParent = wc.parentElement; wheelContainerNextSibling = wc.nextElementSibling; }
  // Mostra o logo central só se a imagem local carregar (funciona também em file://)
  const logoImg = $('#center-logo'), expandBtn = $('#expand-wheel');
  if(logoImg && expandBtn){
    const showLogo = ()=>{ logoImg.style.display='block'; expandBtn.classList.add('with-logo'); updateCenterButtonMode(); };
    if(logoImg.complete && logoImg.naturalWidth) showLogo();
    else logoImg.addEventListener('load', showLogo, { once:true });
  }
}

// ---------- Só na versão web: conta e download ---------
function bindConta(){
  document.querySelectorAll('.so-web').forEach(el=>{ el.hidden=false; });
  const ov=$('#conta-overlay'), form=$('#conta-form'), erro=$('#conta-erro'), botao=$('#conta-entrar');
  const pintar = ()=>{
    const s = store.env==='nuvem' ? store.nuvem.sessao() : null;
    form.hidden = !!s; $('#conta-dentro').hidden = !s;
    $('#conta-email-atual').textContent = s?.email ?? '';
    $('#open-conta').title = s ? 'Sua conta' : 'Entrar';
    $('#open-conta').classList.toggle('ligado', !!s);
  };
  const redesenhar = ()=>{ loadHistory(); updateInterface(); if(historyPanelOpen()) renderHistoryPanel(); pintar(); };
  const fechar = ()=>{ ov.style.display='none'; };
  $('#open-conta').addEventListener('click', ()=>{ if(wheel.wheelSpinning) return; erro.textContent=''; pintar(); ov.style.display='flex'; if(!form.hidden) $('#conta-email').focus(); });
  document.querySelectorAll('.conta-fechar').forEach(b=>b.addEventListener('click', fechar));
  form.addEventListener('submit', async e=>{
    e.preventDefault();
    if(botao.disabled) return;
    erro.textContent=''; botao.disabled=true;
    try {
      await store.entrar($('#conta-email').value.trim(), $('#conta-senha').value);
      $('#conta-senha').value='';
      fechar(); redesenhar();
    } catch(err){ erro.textContent = err.message; }
    botao.disabled=false;
  });
  $('#conta-sair').addEventListener('click', async()=>{
    if(store.pendente && !confirm('As últimas mudanças ainda não foram salvas. Sair mesmo assim?')) return;
    await store.sair(); fechar(); redesenhar();
  });
  // Ao voltar para a aba, traz o que mudou em outro aparelho; ao voltar a internet, grava o que faltou
  document.addEventListener('visibilitychange', async()=>{
    if(document.hidden || wheel.wheelSpinning) return;
    try { if(await store.atualizar() && !wheel.wheelSpinning) redesenhar(); } catch{}
  });
  window.addEventListener('online', ()=>{ if(store.env==='nuvem' && store.pendente) store.persist(); });
  pintar();
}

// ---------- Efeitos da roleta ---------
function bindWheelFx(){
  const ptr = $('#wheel-pointer svg');
  wheel.onTick = ()=>{
    sound.tick();
    ptr?.animate([{ transform:'rotate(-24deg)' }, { transform:'rotate(0deg)' }], { duration:160, easing:'cubic-bezier(.2,.9,.3,1.4)' });
  };
  wheel.onSpinStart = ()=>{
    sound.spinStart();
    $('#wheel-container')?.classList.add('is-spinning');
    document.body.classList.add('spinning');
    syncSpinButtons();
  };
}

function startSpin(){
  if(wheel.wheelSpinning || $('#spin-button').disabled) return;
  closeResult();
  wheel.spin(handlePrizeResult);
  syncSpinButtons();
}

// Efeito "ripple" nos botões
function ripple(e){
  const btn = e.currentTarget; const rect = btn.getBoundingClientRect();
  const s = document.createElement('span'); s.className='ripple';
  const d = Math.max(rect.width, rect.height);
  s.style.width = s.style.height = d+'px';
  s.style.left = (e.clientX-rect.left-d/2)+'px'; s.style.top = (e.clientY-rect.top-d/2)+'px';
  btn.appendChild(s); setTimeout(()=>s.remove(), 600);
}

// ---------- Interface Principal ---------
function bindBaseEvents(){
  document.querySelectorAll('.spin-button, .add-button, .primary-button, .placeholder-add-btn').forEach(b=>b.addEventListener('pointerdown', ripple));
  $('#add-item-inline').addEventListener('click', handleAddItem);
  ['#new-item-name','#new-item-quantity'].forEach(s=>$(s).addEventListener('keydown',e=>{ if(e.key==='Enter') handleAddItem(); }));
  $('#add-placeholder').addEventListener('click', ()=>{ store.addPlaceholder(); sound.pop(); updateInterface(); });
  $('#spin-button').addEventListener('click', startSpin);
  spinButtonFullEl?.addEventListener('click', startSpin);
  $('#open-history')?.addEventListener('click', openHistoryPanel);
  $('#history-close')?.addEventListener('click', closeHistoryPanel);
  $('#history-clear')?.addEventListener('click', ()=>{ if(confirm('Limpar histórico?')){ resultsHistory=[]; persistHistory(); renderHistoryPanel(); }});
  $('#toggle-sound')?.addEventListener('click', ()=>{ setMuted(!isMuted()); updateSoundButton(); if(!isMuted()) sound.pop(); });

  const range = $('#prob-item-range');
  const paintRange = ()=>{
    const val = parseInt(range.value)||0;
    $('#prob-item-display').textContent = val;
    $('#prob-none-display').textContent = (100-val);
    $('#prob-bar-item').style.width = val+'%';
    range.style.setProperty('--val', val+'%');
  };
  range?.addEventListener('input', paintRange);
  $('#open-prob-panel')?.addEventListener('click', ()=>{ $('#prob-overlay').style.display='flex'; paintRange(); });
  $('#close-prob')?.addEventListener('click', ()=>{ const val=parseInt(range.value)||0; store.updateItemChancePercent(clamp(val,0,100)); $('#prob-overlay').style.display='none'; updateInterface(); });

  // Clique no fundo escuro fecha os painéis
  document.querySelectorAll('.modal-overlay').forEach(ov=>ov.addEventListener('click', e=>{ if(e.target===ov) ov.style.display='none'; }));

  // Botão central: fora do fullscreen expande; dentro do fullscreen gira a roleta
  $('.wheel-center')?.addEventListener('click', ()=>{ fullscreenActive ? startSpin() : enterFullscreen(); });
  $('#close-full')?.addEventListener('click', exitFullscreen);
  // Clique fora da roleta (overlay) fecha fullscreen
  fullOverlayEl?.addEventListener('click', (e)=>{
    if(!fullscreenActive || wheel.wheelSpinning) return;
    const wc = $('#wheel-container');
    if(wc && !wc.contains(e.target) && !e.target.closest('button')) exitFullscreen();
  });

  // Resultado
  $('#result-close')?.addEventListener('click', closeResult);
  $('#result-again')?.addEventListener('click', startSpin);
  $('#result-overlay')?.addEventListener('click', e=>{ if(e.target.id==='result-overlay') closeResult(); });

  // Atalhos de teclado: Espaço gira, Esc fecha
  document.addEventListener('keydown', e=>{
    const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName||'');
    if(e.code==='Space' && !typing){ e.preventDefault(); startSpin(); }
    if(e.key==='Escape'){
      if($('#result-overlay').style.display==='flex') closeResult();
      else if(document.querySelector('.modal-overlay[style*="flex"]')) document.querySelectorAll('.modal-overlay').forEach(o=>o.style.display='none');
      else if(fullscreenActive && !wheel.wheelSpinning) exitFullscreen();
    }
  });
}

function shake(el){ el?.animate([{transform:'translateX(0)'},{transform:'translateX(-8px)'},{transform:'translateX(8px)'},{transform:'translateX(-5px)'},{transform:'translateX(0)'}], { duration:320 }); }

function handleAddItem(){
  const nameEl = $('#new-item-name'), qtyEl = $('#new-item-quantity');
  const name = nameEl.value.trim();
  const qty = parseInt(qtyEl.value.trim() || '1');
  if(!name){ shake(nameEl); nameEl.focus(); return; }
  if(isNaN(qty) || qty<=0){ shake(qtyEl); qtyEl.focus(); return; }
  store.addItem(name, qty);
  sound.pop();
  nameEl.value=''; qtyEl.value=''; nameEl.focus();
  updateInterface();
}

function updateInterface(){
  const has = Object.keys(store.items).length>0;
  const wc = $('#wheel-container');
  if(has){
    wheel.render(); createItemsEditList(); $('#spin-button').disabled=false;
    wc?.classList.remove('empty');
  } else {
    $('#wheel-segments').innerHTML=''; $('#spin-button').disabled=true;
    $('#items-edit-list').innerHTML = `<div class="empty-state">${icon('gift', 40)}<p>Nenhum item para sortear.</p><span>Adicione um prêmio acima para montar a roleta.</span></div>`;
    wc?.classList.add('empty');
    lastRenderedNames = new Set();
  }
  const pct = store.meta.itemChancePercent ?? 50;
  const range = $('#prob-item-range'); if(range){ range.value = pct; range.style.setProperty('--val', pct+'%'); }
  $('#prob-item-display').textContent = pct;
  $('#prob-none-display').textContent = 100 - pct;
  $('#prob-bar-item').style.width = pct+'%';
  checkGameStatus();
  syncSpinButtons();
  updatePlaceholderButton();
  updateStats();
}

function updateStats(){
  const real = Object.entries(store.items).filter(([n])=>!isPlaceholder(n));
  const total = real.reduce((a,[,q])=>a+(q||0),0);
  const chip = $('#items-stats'); if(!chip) return;
  chip.textContent = real.length ? `${real.length} ${real.length===1?'item':'itens'} · ${total} ${total===1?'prêmio':'prêmios'}` : 'vazio';
}

function syncSpinButtons(){
  const disabled = $('#spin-button').disabled || wheel.wheelSpinning;
  $('#spin-button').classList.toggle('busy', wheel.wheelSpinning);
  if(spinButtonFullEl) spinButtonFullEl.disabled = disabled;
  const again = $('#result-again'); if(again) again.disabled = $('#spin-button').disabled;
}
function updatePlaceholderButton(){
  const label = $('#placeholder-add-label'); if(!label) return;
  const count = Object.keys(store.items).filter(isPlaceholder).length;
  label.textContent = count ? `Não foi dessa vez (+) · ${count}` : 'Não foi dessa vez (+)';
}
function updateSoundButton(){
  const b = $('#toggle-sound'); if(!b) return;
  setIcon(b.querySelector('[data-icon]'), isMuted() ? 'volume-x' : 'volume-2');
  b.title = isMuted() ? 'Som desligado' : 'Som ligado';
  b.classList.toggle('off', isMuted());
}

function checkGameStatus(){
  const positives = Object.entries(store.items).filter(([n,q])=>!isPlaceholder(n) && q>0);
  if(positives.length===0){ $('#spin-button').disabled=true; }
  else if(!wheel.wheelSpinning) $('#spin-button').disabled=false;
}

// ---------- Lista de Itens ----------
function createItemsEditList(){
  const el = $('#items-edit-list'); el.innerHTML='';
  const names = Object.keys(store.items);
  names.forEach((name, i)=>{
    const placeholder = isPlaceholder(name);
    const qty = store.items[name];
    const div=document.createElement('div');
    div.className='item-edit' + (placeholder?' is-placeholder':'') + (!placeholder && qty<=0?' is-empty':'');
    if(!lastRenderedNames.has(name)) { div.classList.add('enter'); div.style.animationDelay = (lastRenderedNames.size? 0 : i*35)+'ms'; }
    div.style.setProperty('--seg', wheel.colorFor(name));
    if(placeholder){
      div.innerHTML = `<span class="seg-dot"></span><span class="ph-label">Não foi dessa vez</span>
        <button class="icon-button sm danger" data-act="del" title="Excluir">${icon('trash-2',16)}</button>`;
      div.querySelector('[data-act="del"]').onclick=()=>removeRow(div, name);
    } else {
      div.innerHTML=`<span class="seg-dot"></span>
        <input type="text" class="item-name-edit" maxlength="100" value="${escapeHtml(name)}" title="Clique para renomear">
        <div class="stepper">
          <button data-act="dec" title="Diminuir">${icon('minus',14)}</button>
          <input type="number" class="item-quantity-edit" value="${qty}" min="0">
          <button data-act="inc" title="Aumentar">${icon('plus',14)}</button>
        </div>
        <button class="icon-button sm danger" data-act="del" title="Excluir">${icon('trash-2',16)}</button>`;
      const nameIn = div.querySelector('.item-name-edit'), qtyIn = div.querySelector('.item-quantity-edit');
      const commit = ()=>{
        const newName = nameIn.value.trim();
        const q = parseInt(qtyIn.value)||0;
        if(!newName){ nameIn.value = name; shake(nameIn); return; }
        if(newName===name && q===store.items[name]) return;
        if(newName!==name) delete store.items[name];
        if(q>0) store.items[newName]=q; else delete store.items[newName];
        store.scheduleSave();
        updateInterface();
      };
      nameIn.addEventListener('keydown', e=>{ if(e.key==='Enter') nameIn.blur(); if(e.key==='Escape'){ nameIn.value=name; nameIn.blur(); } });
      nameIn.addEventListener('change', commit);
      qtyIn.addEventListener('change', commit);
      div.querySelector('[data-act="dec"]').onclick=()=>{
        if((parseInt(qtyIn.value)||0)<=1){ removeRow(div, name, true); return; }
        qtyIn.value = (parseInt(qtyIn.value)||0)-1; commit();
      };
      div.querySelector('[data-act="inc"]').onclick=()=>{ qtyIn.value = (parseInt(qtyIn.value)||0)+1; commit(); };
      div.querySelector('[data-act="del"]').onclick=()=>removeRow(div, name, true);
    }
    el.appendChild(div);
  });
  lastRenderedNames = new Set(names);
}

// Exclusão em dois cliques (o botão vira "Confirmar?") com animação de saída
function removeRow(div, name, ask){
  const btn = div.querySelector('[data-act="del"]');
  if(ask && !btn.classList.contains('confirm')){
    btn.classList.add('confirm'); btn.innerHTML = 'Excluir?';
    setTimeout(()=>{ if(btn.isConnected){ btn.classList.remove('confirm'); btn.innerHTML = icon('trash-2',16); } }, 2500);
    return;
  }
  div.classList.add('leave');
  setTimeout(()=>{ store.delete(name); updateInterface(); }, 260);
}

// ---------- Resultado / Histórico / Destaque ----------
function handlePrizeResult(name, idx){
  const isNone = isPlaceholder(name);
  $('#wheel-container')?.classList.remove('is-spinning');
  document.body.classList.remove('spinning');
  let remaining = null;
  if(isNone){ rain(); sound.lose(); shake($('#wheel-container')); }
  else if(store.items[name]>0){ store.decrement(name); remaining = store.items[name] ?? 0; confetti(); sound.win(); }
  pushHistory(isNone? 'Não foi dessa vez': name, isNone);
  updateInterface();
  highlightSegment(idx);
  showResult(isNone, name, remaining);
}

function showResult(isNone, name, remaining){
  const ov = $('#result-overlay'); if(!ov) return;
  ov.classList.toggle('lose', isNone); ov.classList.toggle('win', !isNone);
  $('#result-icon').innerHTML = icon(isNone ? 'cloud-rain' : 'gift', 54);
  $('#result-kicker').textContent = isNone ? 'Que pena…' : 'Parabéns! Você ganhou';
  $('#result-name').textContent = isNone ? 'Não foi dessa vez' : name;
  $('#result-sub').textContent = isNone ? 'Tente novamente na próxima rodada.' : (remaining>0 ? `Restam ${remaining} unidade(s) deste prêmio.` : 'Este foi o último deste prêmio!');
  ov.style.display='flex';
  syncSpinButtons();
  setTimeout(()=>$('#result-again')?.focus(), 50);
}
function closeResult(){ const ov=$('#result-overlay'); if(ov) ov.style.display='none'; }

function highlightSegment(index){
  const seg = document.querySelector(`#wheel-segments [data-seg-index="${index}"]`); if(!seg) return;
  seg.classList.add('winner-highlight'); setTimeout(()=>seg.classList.remove('winner-highlight'), 3200);
}
function pushHistory(label, isNone){
  resultsHistory.unshift({ label, isNone, time: new Date().toLocaleTimeString() });
  if(resultsHistory.length>MAX_HISTORY) resultsHistory.pop();
  persistHistory();
  if(historyPanelOpen()) renderHistoryPanel();
}
function persistHistory(){ store.persistHistory(resultsHistory); }
function loadHistory(){ resultsHistory = store.loadHistory().slice(0, MAX_HISTORY); }
function escapeHtml(s){ return String(s).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }

function historyPanelOpen(){ return $('#history-overlay')?.style.display==='flex'; }
function openHistoryPanel(){ const ov=$('#history-overlay'); if(!ov) return; ov.style.display='flex'; renderHistoryPanel(); }
function closeHistoryPanel(){ const ov=$('#history-overlay'); if(ov) ov.style.display='none'; }
function renderHistoryPanel(){
  const list=$('#history-list'); if(!list) return; list.innerHTML='';
  if(!resultsHistory.length){ list.innerHTML='<li class="empty">Nenhum sorteio ainda</li>'; return; }
  resultsHistory.forEach((r,i)=>{
    const li=document.createElement('li'); li.style.animationDelay = (i*30)+'ms';
    li.innerHTML=`<span class="h-icon ${r.isNone?'none':'win'}">${icon(r.isNone?'cloud-rain':'gift',14)}</span><span class="h-label ${r.isNone?'none':''}">${escapeHtml(r.label)}</span><span class="h-time">${escapeHtml(r.time)}</span>`;
    list.appendChild(li);
  });
}

// ---------- Fullscreen ----------
function enterFullscreen(){
  if(fullscreenActive) return;
  fullscreenActive=true;
  if(fullOverlayEl){ fullOverlayEl.style.display='flex'; fullOverlayEl.classList.add('showing'); }
  const container=$('#wheel-container'); if(fullWheelSlotEl && container){ fullWheelSlotEl.appendChild(container); }
  // Usa o botão central para girar
  if(spinButtonFullEl){ spinButtonFullEl.style.display='none'; }
  $('#spin-button')?.classList.add('hidden-during-full');
  updateInterface();
  updateCenterButtonMode();
}
function exitFullscreen(){
  if(!fullscreenActive) return;
  fullscreenActive=false;
  if(fullOverlayEl){ fullOverlayEl.style.display='none'; fullOverlayEl.classList.remove('showing'); }
  const container=$('#wheel-container');
  if(originalWheelParent && container){
    if(wheelContainerNextSibling && wheelContainerNextSibling.parentElement===originalWheelParent) originalWheelParent.insertBefore(container, wheelContainerNextSibling);
    else originalWheelParent.appendChild(container);
  }
  if(spinButtonFullEl){ spinButtonFullEl.style.display=''; }
  $('#spin-button')?.classList.remove('hidden-during-full');
  updateInterface();
  updateCenterButtonMode();
}

// Atualiza aparência e função do botão central dependendo do modo
function updateCenterButtonMode(){
  const btn=$('#expand-wheel'); if(!btn) return;
  const iconSpan = btn.querySelector('.center-icon');
  btn.classList.toggle('spin-mode', fullscreenActive);
  setIcon(iconSpan, fullscreenActive ? 'rotate-cw' : 'maximize-2');
  if(iconSpan) iconSpan.style.display = btn.classList.contains('with-logo') ? 'none' : '';
  btn.title = fullscreenActive ? 'Girar roleta' : 'Expandir roleta';
}

// Expor para debug opcional
window.__roletaDebug = { store, wheel, getHistory:()=>resultsHistory };
