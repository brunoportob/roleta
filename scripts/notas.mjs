// Imprime as notas de uma versão, tiradas do CHANGELOG.md. Uso: node scripts/notas.mjs v1.3.0
// Falha se faltar a nota ou se a tag não bater com o package.json: nenhuma versão sai sem nota.
import { readFileSync } from 'node:fs';
import { lerVersoes } from '../src/frontend/js/notas.js';

const ler = nome => readFileSync(new URL(`../${nome}`, import.meta.url), 'utf8');
const versao = (process.argv[2] ?? '').replace(/^v/, '');
const noPacote = JSON.parse(ler('package.json')).version;
const nota = lerVersoes(ler('CHANGELOG.md')).find(v => v.versao === versao);

const erro = versao !== noPacote ? `A tag pede a versão "${versao}", mas o package.json está em ${noPacote}.`
  : !nota?.texto ? `Falta a nota da versão ${versao} no CHANGELOG.md ("## [${versao}] - AAAA-MM-DD").` : null;
if(erro){ console.error(erro); process.exit(1); }
console.log(nota.texto);
