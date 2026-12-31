# Doom Runner

Jogo de corrida em corredor, em terceira pessoa, com visual de FPS dos anos 90. Feito com
[Phaser](https://phaser.io) e TypeScript, roda só no navegador, sem backend.

**Jogar:** https://welyngton.github.io/doom-runner/

## Como se joga

| Ação | Computador | Celular e tablet |
| --- | --- | --- |
| Andar para os lados e virar nas esquinas | `←` `→` ou `A` `D` | deslizar ou arrastar para o lado |
| Pular | `↑` ou `W` | deslizar para cima |
| Abaixar | `↓` ou `S` | deslizar para baixo |
| Atirar (segure) | `Espaço` | segurar FOGO |
| Pausa / som | `P` ou `Esc` / `M` | botão no canto |

- Há um caminho só. Obstáculo baixo se pula, obstáculo alto se passa abaixado, monstro se derruba a tiro.
- Nas placas de seta é preciso virar; quem não vira bate na parede.
- No primeiro esbarrão o monstro cola no jogador por 10 segundos. Outro esbarrão nesse tempo reinicia a fase.
- Quando está perto, o monstro aparece na parte de baixo da tela, debruçado sobre o jogador.
- São 10 fases. A primeira é o tutorial, e há chefes no fim das fases 3, 6, 9 e 10.

O progresso fica salvo no navegador. Para liberar todas as fases e testar, abra a página com `?fases=todas`.

## Desenvolvimento

```sh
npm install
npm run dev      # servidor local
npm test         # regras do jogo; um robô termina as 10 fases
npm run build    # gera index.html e assets/ na raiz
```

| Pasta | Conteúdo |
| --- | --- |
| `src/core` | regras, fases, armas, monstros e chefes, sem depender de tela |
| `src/render` | renderizador do corredor, texturas, sprites e fonte, tudo gerado por código |
| `src/scenes` | cenas do Phaser: menu, jogo, barra de status e controles |
| `web` | HTML de origem |

As dificuldades estão em `src/core/levels.ts` (fases) e `src/core/catalog.ts` (armas, monstros e chefes).

## Publicação

O GitHub Pages publica a raiz da branch `main`. Por isso `index.html` e `assets/` são gerados pelo build e
versionados: rode `npm run build` antes de enviar uma mudança.
