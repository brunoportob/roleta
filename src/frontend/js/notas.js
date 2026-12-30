// Notas de versão: o CHANGELOG.md é a única fonte, usada aqui (página de download) e em scripts/notas.mjs (Releases).

// Só seções com número e data ("## [1.3.0] - 2026-12-30") contam como versão lançada.
export function lerVersoes(md){
  return md.replace(/\r\n/g, '\n').split(/^## /m).slice(1).flatMap(secao => {
    const m = secao.match(/^\[(\d+\.\d+\.\d+)\] - (\d{4}-\d{2}-\d{2})\n([\s\S]*)$/);
    return m ? [{ versao: m[1], data: m[2], texto: m[3].trim() }] : [];
  });
}

function comCodigo(el, texto){
  texto.split('`').forEach((parte, i) => {
    if(i % 2){ const c = document.createElement('code'); c.textContent = parte; el.append(c); }
    else el.append(parte);
  });
}

function desenhar({ versao, data, texto }, alvo){
  document.getElementById('versao-atual').textContent = `Versão ${versao}. `;
  const quando = new Date(data + 'T12:00').toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' });
  const titulo = document.createElement('p'); titulo.className = 'detalhe'; titulo.textContent = `Versão ${versao}, de ${quando}`;
  alvo.replaceChildren(titulo);
  let lista = null;
  for(const linha of texto.split('\n')){
    if(linha.startsWith('### ')){
      const h = document.createElement('h3'); h.textContent = linha.slice(4); alvo.append(h); lista = null;
    } else if(linha.startsWith('- ')){
      if(!lista){ lista = document.createElement('ul'); alvo.append(lista); }
      const li = document.createElement('li'); comCodigo(li, linha.slice(2)); lista.append(li);
    }
  }
}

const alvo = globalThis.document?.getElementById('notas');
if(alvo){
  // Se falhar, fica o texto que já está na página, com o link para o GitHub
  try {
    const r = await fetch('./CHANGELOG.md');
    const ultima = r.ok && lerVersoes(await r.text())[0];
    if(ultima) desenhar(ultima, alvo);
  } catch{}
}
