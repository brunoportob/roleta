# 🎡 Roleta de Itens

Roleta animada para **sorteio de brindes** e dinâmicas de equipe. É um app desktop para Windows que funciona **100% offline**: os itens, as probabilidades e o histórico ficam salvos no próprio computador.

![Tela principal](docs/img/tela-principal.png)

## Funcionalidades

- Cadastro de itens com quantidade (cada sorteio desconta 1 do item sorteado)
- Itens "Nenhum item" (placeholders) para dar chance de não ganhar nada
- Controle da porcentagem de chance entre itens e placeholders
- Animação de giro com sons, confete e modal de resultado
- Histórico de sorteios e modo tela cheia para projetar
- Atalhos: `Espaço` gira a roleta, `Esc` fecha modal/tela cheia

## Tecnologias

| Tecnologia | Uso |
|------------|-----|
| **Electron** | App desktop (janela e leitura/gravação do arquivo de dados) |
| **HTML, CSS e JavaScript** (sem framework) | Interface, roleta em canvas e animações |
| **Web Audio API** | Sons do giro e do resultado, sem arquivos externos |
| **electron-builder** | Geração do executável para Windows |
| Fontes Outfit e Lilita One · ícones Lucide | Embutidos no app (sem internet) |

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

## Onde ficam os dados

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
src/
  electron/             # processo principal e preload do Electron
  frontend/
    js/                 # main.js, wheel.js, itemsStore.js, fx.js, icons.js
    css/                # estilos
    fonts/ img/         # recursos embutidos
docs/img/               # prints do README
```

## Branches

- `main`: versão estável
- `develop`: desenvolvimento; novas funcionalidades saem de `feature/*` e voltam para cá

## Autor

**Bruno Porto**: [github.com/brunoportob](https://github.com/brunoportob) · [LinkedIn](https://www.linkedin.com/in/brunoportob/)

Veja as mudanças em [CHANGELOG.md](CHANGELOG.md).
