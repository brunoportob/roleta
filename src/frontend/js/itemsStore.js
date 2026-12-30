// Responsável por carregar, salvar e normalizar items/meta
// Agora usamos um único controle percentual: itemChancePercent (0..100)
// probItem/probNone internos são derivados quando necessário.
export const DEFAULT_META = { itemChancePercent: 50 };

function clamp(v, min, max){ return Math.min(max, Math.max(min, v)); }

export function normalizeMeta(m){
  if(!m) return { ...DEFAULT_META };
  // Compat retro: se vier probItem/probNone antigos, converte média proporcional
  if(m.itemChancePercent !== undefined){
    return { itemChancePercent: clamp(m.itemChancePercent, 0, 100) };
  }
  if(m.probItem !== undefined && m.probNone !== undefined){
    // converte pesos antigos em proporção: itemChancePercent = (pesoItem) / (pesoItem + pesoNone) * 100
    const pi = clamp(m.probItem,1,10000);
    const pn = clamp(m.probNone,1,10000);
    return { itemChancePercent: Math.round(pi/(pi+pn)*100) };
  }
  if(m.prob !== undefined){
    // formato muito antigo - assume equilíbrio 50/50
    return { itemChancePercent: 50 };
  }
  return { ...DEFAULT_META };
}

const MAX_HISTORY = 20;

export class ItemsStore {
  constructor(env){
    this.env = env; // 'electron' | 'web' (navegador, sem conta) | 'nuvem' (navegador, com conta)
    this.nuvem = null; // módulo nuvem.js, só na versão web
    this.fila = Promise.resolve(); // gravações na conta, uma de cada vez e na ordem
    this.pendente = false; // há mudança que ainda não chegou à conta
    this.onStatus = () => {}; // (texto, erro) => void
    this.items = {}; // nome -> quantidade (placeholders = 0)
  this.meta = { ...DEFAULT_META };
    this.saveTimeout = null;
    this.history = [];
  }
  loadLocal(){
    const saved = localStorage.getItem('roletaItems');
    if(saved){
      try { const parsed = JSON.parse(saved); if(parsed.items) this.items = parsed.items; if(parsed.meta) this.meta = normalizeMeta(parsed.meta); } catch{}
    }
  }
  // Electron (app desktop): lê o arquivo JSON local com itens, meta e histórico.
  // Navegador: usa o localStorage ou, para quem entrou, a conta no Yggdrasil.
  async load(){
    if(this.env==='electron'){
      try {
        const res = await window.electronAPI.readData();
        if(res && res.ok){
          this.items = res.items || {};
          this.meta = normalizeMeta(res.meta);
          this.history = Array.isArray(res.history) ? res.history : [];
          this.dataFile = res.dataFile;
          this.migrateFromLocalStorage();
          this.onStatus('Salvo neste computador');
          return { loaded:true, source:'arquivo-local' };
        }
      } catch(e){ console.warn('[STORE] falha ao ler arquivo local', e); }
      this.env = 'web'; // sem acesso ao arquivo: segue só com localStorage
    }
    this.loadLocal();
    if(!window.electronAPI){
      this.nuvem = await import('./nuvem.js');
      if(this.nuvem.sessao()){
        try { await this.abrirConta(); return { loaded:true, source:'nuvem' }; }
        catch(e){ this.onStatus(`Não foi possível abrir a sua conta: ${e.message} Usando os itens deste navegador.`, true); return { loaded:true, source:'localStorage' }; }
      }
    }
    this.onStatus(window.electronAPI ? 'Salvo neste computador' : 'Salvo neste navegador');
    return { loaded:true, source:'localStorage' };
  }

  // ---------- Conta (versão web) ----------
  // A conta manda: o que está nela substitui a tela. Se ela ainda estiver vazia,
  // recebe o que já estava neste navegador.
  async abrirConta(){
    const c = await this.nuvem.carregar(MAX_HISTORY);
    const nova = !c.meta;
    this.env = 'nuvem';
    this.pendente = false;
    if(!nova){ this.items = c.items; this.meta = normalizeMeta(c.meta); }
    this.history = c.history;
    if(nova) await this.persist(); else this.onStatus('Salvo na sua conta');
  }
  async entrar(email, senha){
    await this.nuvem.entrar(email, senha);
    await this.abrirConta();
  }
  // Volta para os itens deste navegador, sem levar os da conta.
  async sair(){
    if(this.saveTimeout){ clearTimeout(this.saveTimeout); this.persist(); }
    await this.fila;
    await this.nuvem.sair();
    this.env = 'web'; this.pendente = false;
    this.items = {}; this.meta = { ...DEFAULT_META };
    this.loadLocal();
    this.onStatus('Salvo neste navegador');
  }
  // Traz o que mudou em outro aparelho. Não mexe em nada se houver mudança daqui a gravar.
  async atualizar(){
    if(this.env!=='nuvem' || this.saveTimeout || this.pendente) return false;
    const c = await this.nuvem.carregar(MAX_HISTORY);
    if(!c.meta || this.env!=='nuvem' || this.saveTimeout || this.pendente) return false;
    this.items = c.items; this.meta = normalizeMeta(c.meta); this.history = c.history;
    return true;
  }
  gravarNaConta(){
    this.pendente = true;
    const copia = { items: { ...this.items }, meta: { ...this.meta } };
    this.ultima = copia;
    this.fila = this.fila.then(async()=>{
      if(this.ultima!==copia) return; // já há uma gravação mais nova na fila
      this.onStatus('Salvando…');
      try {
        await this.nuvem.salvar(copia.items, copia.meta);
        if(this.ultima===copia){ this.pendente = false; this.onStatus('Salvo na sua conta'); }
      } catch(e){ this.onStatus(`As últimas mudanças ainda não foram salvas. ${e.message}`, true); }
    });
    return this.fila;
  }
  // Versões antigas gravavam no localStorage da janela. Leva esses dados para o
  // arquivo uma única vez (se o arquivo estiver vazio) e limpa o localStorage.
  migrateFromLocalStorage(){
    try {
      const raw = localStorage.getItem('roletaItems');
      if(raw && Object.keys(this.items).length===0){
        const parsed = JSON.parse(raw);
        if(parsed.items && Object.keys(parsed.items).length){
          this.items = parsed.items;
          if(parsed.meta) this.meta = normalizeMeta(parsed.meta);
          this.persist();
        }
      }
      const rawHist = localStorage.getItem('roletaHistory');
      if(rawHist && this.history.length===0){
        const arr = JSON.parse(rawHist);
        if(Array.isArray(arr) && arr.length){ this.history = arr; this.persistHistory(arr); }
      }
    } catch{}
    localStorage.removeItem('roletaItems');
    localStorage.removeItem('roletaHistory');
  }
  scheduleSave(){
    if(this.saveTimeout) clearTimeout(this.saveTimeout);
    this.saveTimeout = setTimeout(()=>this.persist(), 400);
  }
  async persist(){
    this.saveTimeout = null;
    if(this.env==='nuvem') return this.gravarNaConta();
    const payload = { items: this.items, meta: this.meta };
    if(this.env==='electron'){
      try {
        const r = await window.electronAPI.writeItems(payload);
        if(r && r.ok) return;
        console.warn('Falha ao salvar arquivo local', r && r.error);
      } catch(e){ console.warn(e); }
    }
    try { localStorage.setItem('roletaItems', JSON.stringify(payload)); } catch{}
  }
  loadHistory(){
    if(this.env!=='web') return Array.isArray(this.history) ? this.history : [];
    try { const arr = JSON.parse(localStorage.getItem('roletaHistory')||'[]'); return Array.isArray(arr) ? arr : []; } catch{ return []; }
  }
  async persistHistory(history){
    this.history = history;
    if(this.env==='nuvem'){
      try { await (history.length ? this.nuvem.registrarSorteio(history[0]) : this.nuvem.limparSorteios()); }
      catch(e){ this.onStatus(`O histórico não foi salvo. ${e.message}`, true); }
      return;
    }
    if(this.env==='electron'){
      try { const r = await window.electronAPI.writeHistory(history); if(r && r.ok) return; } catch(e){ console.warn(e); }
    }
    try { localStorage.setItem('roletaHistory', JSON.stringify(history)); } catch{}
  }
  addItem(name, qty){
    if(!name) return;
    if(this.items[name]) this.items[name]+=qty; else this.items[name]=qty;
    this.scheduleSave();
  }
  addPlaceholder(){
    const base='Nenhum item'; let idx=1; let candidate=base;
    while(this.items[candidate]!==undefined){ idx++; candidate = base + ' ' + idx; }
    this.items[candidate]=0; this.scheduleSave();
  }
  decrement(name){ if(this.items[name]>0){ this.items[name]--; this.scheduleSave(); } }
  delete(name){ delete this.items[name]; this.scheduleSave(); }
  // Define diretamente o percentual para itens (0..100). Placeholders ficam com o restante.
  updateItemChancePercent(p){ this.meta.itemChancePercent = clamp(p,0,100); this.scheduleSave(); }

  // Fornece pesos efetivos (derivados) usados no spin: retorna { wItem, wNone }
  derivedWeights(){
    // Estratégia simples: atribui peso base 1 por segmento, multiplicado pela proporção global.
    // Para manter sem frações extremas, usamos 100 como base comum.
    const pct = this.meta.itemChancePercent ?? 50;
    const wItem = pct;           // soma total desejada para itens
    const wNone = 100 - pct;     // soma total desejada para placeholders
    return { wItem, wNone };
  }
}
