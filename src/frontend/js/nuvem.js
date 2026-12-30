// Conta e dados da versão web no Supabase (projeto Yggdrasil, schema roleta).
// O app de Windows não carrega este módulo: lá tudo fica no computador.
const URL_BASE = 'https://jwegvpwltsvrldzfhrwh.supabase.co';
const CHAVE_PUBLICA = 'sb_publishable_37BU3YPQoPm9oecmntti6A_uOMIVPcE'; // pública: quem protege os dados é o RLS
const GUARDADO = 'roletaSessao';

export class ErroNuvem extends Error {
  constructor(mensagem, status){ super(mensagem); this.status = status; }
}

async function pedir(caminho, { corpo, token, ...opcoes } = {}){
  let r;
  try {
    r = await fetch(URL_BASE + caminho, {
      ...opcoes,
      headers: {
        apikey: CHAVE_PUBLICA,
        'Content-Type': 'application/json',
        'Accept-Profile': 'roleta',
        'Content-Profile': 'roleta',
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: corpo && JSON.stringify(corpo),
    });
  } catch { throw new ErroNuvem('Sem conexão com a internet.', 0); }
  const texto = await r.text();
  let dados = null;
  try { dados = texto ? JSON.parse(texto) : null; } catch{}
  if(!r.ok) throw new ErroNuvem(dados?.message || dados?.msg || `Erro ${r.status}`, r.status);
  return dados;
}

// ---------- Sessão ----------
export function sessao(){
  try { return JSON.parse(localStorage.getItem(GUARDADO)); } catch { return null; }
}
function guardar(d){
  localStorage.setItem(GUARDADO, JSON.stringify({
    acesso: d.access_token, renovacao: d.refresh_token,
    expira: Date.now() + d.expires_in * 1000, email: d.user.email,
  }));
}

export async function entrar(email, senha){
  try {
    guardar(await pedir('/auth/v1/token?grant_type=password', { method: 'POST', corpo: { email, password: senha } }));
  } catch(e){
    if(e.status === 400) throw new ErroNuvem('E-mail ou senha incorretos.', 400);
    if(e.status === 429) throw new ErroNuvem('Muitas tentativas. Espere um pouco e tente de novo.', 429);
    throw e;
  }
}

export async function sair(){
  const s = sessao();
  localStorage.removeItem(GUARDADO);
  // scope=local: sai só daqui, sem derrubar o Clareza nem os outros aparelhos
  if(s) await pedir('/auth/v1/logout?scope=local', { method: 'POST', token: s.acesso }).catch(()=>{});
}

let renovando = null;
function renovar(s){
  renovando ??= pedir('/auth/v1/token?grant_type=refresh_token', { method: 'POST', corpo: { refresh_token: s.renovacao } })
    .then(guardar)
    .catch(e => {
      if(e.status === 400 || e.status === 401 || e.status === 403){
        localStorage.removeItem(GUARDADO);
        throw new ErroNuvem('Sua sessão terminou. Entre de novo.', 401);
      }
      throw e;
    })
    .finally(()=>{ renovando = null; });
  return renovando;
}

async function comToken(caminho, opcoes = {}){
  let s = sessao();
  if(!s) throw new ErroNuvem('Sua sessão terminou. Entre de novo.', 401);
  if(s.expira - Date.now() < 60_000){ await renovar(s); s = sessao(); }
  return pedir(caminho, { ...opcoes, token: s.acesso });
}

// ---------- Dados ----------
// Devolve null em "meta" quando a conta ainda não tem nenhuma roleta gravada.
export async function carregar(limiteHistorico){
  const [config, itens, sorteios] = await Promise.all([
    comToken('/rest/v1/configuracoes?select=chance_itens'),
    comToken('/rest/v1/itens?select=nome,quantidade&order=ordem'),
    comToken(`/rest/v1/sorteios?select=resultado,ganhou,sorteado_em&order=sorteado_em.desc,id.desc&limit=${limiteHistorico}`),
  ]);
  return {
    meta: config.length ? { itemChancePercent: config[0].chance_itens } : null,
    items: Object.fromEntries(itens.map(i => [i.nome, i.quantidade])),
    history: sorteios.map(s => ({ label: s.resultado, isNone: !s.ganhou, time: new Date(s.sorteado_em).toLocaleTimeString() })),
  };
}

export const salvar = (items, meta) => comToken('/rest/v1/rpc/salvar', {
  method: 'POST', keepalive: true,
  corpo: { p_chance: meta.itemChancePercent, p_itens: Object.entries(items).map(([nome, quantidade]) => ({ nome, quantidade })) },
});

export const registrarSorteio = r => comToken('/rest/v1/sorteios', {
  method: 'POST', keepalive: true, corpo: { resultado: r.label, ganhou: !r.isNone },
});

export const limparSorteios = () => comToken('/rest/v1/sorteios?id=gt.0', { method: 'DELETE' });
