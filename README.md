<div align="center">

# 🎡 Roleta de Itens

Roleta animada para **sorteio de brindes** e dinâmicas de equipe.<br/>
No navegador, com os itens salvos na sua conta, ou em um app para Windows que funciona **100% offline**.

![Electron](https://img.shields.io/badge/Electron-30-47848F?style=for-the-badge&logo=electron&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-ES_Modules-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)
![HTML5](https://img.shields.io/badge/HTML5-E34F26?style=for-the-badge&logo=html5&logoColor=white)
![CSS3](https://img.shields.io/badge/CSS3-1572B6?style=for-the-badge&logo=css&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-%E2%89%A518-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)

![electron-builder](https://img.shields.io/badge/electron--builder-24-2B2E3A?style=flat-square&logo=electron&logoColor=white)
![Web Audio API](https://img.shields.io/badge/Web_Audio_API-sons-FF6F00?style=flat-square)
![Lucide](https://img.shields.io/badge/ícones-Lucide-F56565?style=flat-square&logo=lucide&logoColor=white)
![Windows](https://img.shields.io/badge/plataforma-Windows-0078D6?style=flat-square&logo=windows&logoColor=white)
![Offline](https://img.shields.io/badge/100%25-offline-3DDC97?style=flat-square)
![Versão](https://img.shields.io/badge/versão-1.3.0-7B61FF?style=flat-square)

</div>

## Funcionalidades

- Cadastro de itens com quantidade (cada sorteio desconta 1 do item sorteado)
- Itens "Nenhum item" (placeholders) para dar chance de não ganhar nada
- Controle da porcentagem de chance entre itens e placeholders
- Animação de giro com sons, confete e modal de resultado
- Histórico de sorteios e modo tela cheia para projetar
- Atalhos: `Espaço` gira a roleta, `Esc` fecha modal/tela cheia

### Modo tela cheia

![Tela cheia](docs/img/tela-fullscreen.png)

## Tecnologias

| | Tecnologia | Uso |
|:-:|------------|-----|
| <img src="https://cdn.jsdelivr.net/gh/devicons/devicon/icons/electron/electron-original.svg" width="32"/> | **Electron** | App desktop (janela e arquivo de dados) |
| <img src="https://cdn.jsdelivr.net/gh/devicons/devicon/icons/javascript/javascript-original.svg" width="32"/> | **JavaScript** (sem framework) | Lógica da roleta, sorteio e efeitos |
| <img src="https://cdn.jsdelivr.net/gh/devicons/devicon/icons/html5/html5-original.svg" width="32"/> | **HTML5 + Canvas** | Interface e desenho da roleta |
| <img src="https://cdn.jsdelivr.net/gh/devicons/devicon/icons/css3/css3-original.svg" width="32"/> | **CSS3** | Visual e animações |
| <img src="https://cdn.jsdelivr.net/gh/devicons/devicon/icons/nodejs/nodejs-original.svg" width="32"/> | **Node.js / npm** | Ambiente de desenvolvimento |
| 📦 | **electron-builder** | Geração do executável para Windows |
| 🔊 | **Web Audio API** | Sons do giro e do resultado, sem arquivos externos |
| 🔤 | **Outfit e Lucide** | Fonte e ícones embutidos (sem internet) |

## Duas versões

| | Navegador | Windows |
|---|---|---|
| Internet | Precisa | Não precisa |
| Onde ficam os dados | No navegador ou, para quem entra, na conta (Supabase) | No computador |
| Como abrir | Pelo link | Pelo botão **Baixar para Windows** do site |

O código da tela é o mesmo. As duas versões não trocam dados entre si, e o app de Windows bloqueia qualquer acesso à internet.

### Conta e banco

- Banco: projeto Supabase **Yggdrasil**, schema `roleta` (`supabase/migrations/0001_roleta.sql`, com `roleta` em *Data API > Exposed schemas*).
- O login é o mesmo dos outros apps do Yggdrasil, e o cadastro aberto está desligado: contas novas são criadas no painel do Supabase, com o metadado `aplicacao: roleta`.
- Cada pessoa só acessa a própria roleta (RLS). Se ela estiver aberta em dois lugares, vale a última gravação.

### Publicar

- Site: a Vercel publica a `main` (`vercel.json`; nada é compilado).
- App de Windows, a cada versão:
  1. Escreva a nota no `CHANGELOG.md`, em `## [1.3.0] - AAAA-MM-DD`, e mude a versão com `npm version 1.3.0 --no-git-tag-version`.
  2. Faça o commit e o push na `main`: a página de download mostra a nota mais recente.
  3. `git tag v1.3.0 && git push origin v1.3.0`. O GitHub Actions gera o `.exe` e publica em *Releases* com a mesma nota. Sem nota, ou com a versão diferente do `package.json`, ele para com erro.

## Como rodar

Pré-requisito: [Node.js](https://nodejs.org/) 18 ou superior.

```powershell
git clone https://github.com/brunoportob/roleta.git
cd roleta
npm install
npm start
```

## Gerar o executável

```powershell
npm run dist            # pasta roleta/win-unpacked com "Roleta de Itens.exe"
npm run dist:portable   # um único .exe portátil
```

Basta copiar a pasta gerada para outra máquina e abrir o `.exe`, sem instalar nada.

## Onde ficam os dados no Windows

```
%APPDATA%\Roleta de Itens\roleta-dados.json
```

Na primeira execução, se existir um `itens.txt` na pasta do app, ele é importado. Formato:

```
#probItem=100
#probNone=100
Bola:5
Pendrive:14
Nenhum item:0
```

## Estrutura

```
index.html              # tela principal
baixar.html             # página "Baixar para Windows" (só no site)
supabase/migrations/    # tabelas da versão web
src/
  electron/             # processo principal e preload do Electron
  frontend/
    js/                 # main.js, wheel.js, itemsStore.js, nuvem.js (conta), fx.js, icons.js
    css/                # estilos
    fonts/ img/         # recursos embutidos
scripts/notas.mjs       # nota da versão para o Releases
docs/img/               # prints do README
```

## Branches

- `main`: versão estável
- `develop`: desenvolvimento; novas funcionalidades saem de `feature/*` e voltam para cá

## Autor

**Bruno Porto**: [github.com/brunoportob](https://github.com/brunoportob) · [LinkedIn](https://www.linkedin.com/in/brunoportob/)

Veja as mudanças em [CHANGELOG.md](CHANGELOG.md).
