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

export class ItemsStore {
  constructor(env){
    this.env = env; // 'electron' | 'web'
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
  // Navegador: usa apenas o localStorage. Nenhum caminho depende de rede.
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
          return { loaded:true, source:'arquivo-local' };
        }
      } catch(e){ console.warn('[STORE] falha ao ler arquivo local', e); }
      this.env = 'web'; // sem acesso ao arquivo: segue só com localStorage
    }
    this.loadLocal();
    return { loaded:true, source:'localStorage' };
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
    if(this.env==='electron') return Array.isArray(this.history) ? this.history : [];
    try { const arr = JSON.parse(localStorage.getItem('roletaHistory')||'[]'); return Array.isArray(arr) ? arr : []; } catch{ return []; }
  }
  async persistHistory(history){
    this.history = history;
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
