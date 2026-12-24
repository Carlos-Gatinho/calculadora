# Design system

Regras de espaço, tamanho e alinhamento da calculadora. Os valores ficam no começo de `css/style.css`; aqui está quando usar cada um. Medida nova sai desta lista, nunca escrita solta na regra (o teste do projeto confere).

## Princípios

1. **Mesma linha, mesma borda.** Blocos de seções diferentes começam e terminam nas mesmas linhas verticais.
2. **Lado a lado, mesma altura.** Nenhum bloco termina antes do vizinho.
3. **Perto é junto.** O espaço entre seções é sempre o dobro do espaço entre o título e o conteúdo.
4. **Vermelho é escolha ou ação.** Só no que está ativo ou é o botão principal.

## Espaço (múltiplos de 4)

| Medida | Valor | Uso |
|---|---|---|
| `--e-1` | 4 | dentro de um texto de duas linhas |
| `--e-2` | 8 | rótulo e campo, itens colados |
| `--e-3` | 12 | dentro do controle, entre partes de um bloco |
| `--e-4` | 16 | dentro do bloco, margem da tela |
| `--e-5` | 24 | entre colunas |
| `--e-6` | 32 | entre menu e página nas Configurações |

Três medidas mudam com a tela:

| Medida | Celular | Tela larga (980 px ou mais) | Uso |
|---|---|---|---|
| `--calha` | 8 | 12 | entre controles ou blocos lado a lado |
| `--v-titulo` | 8 | 12 | do título ao conteúdo |
| `--v-secao` | 16 | 24 | de uma seção à outra |

## Grade

- **1200 px ou mais:** coluna de trabalho em 6 partes, com calha de 12. Serviço ocupa 1, pacote ocupa 2, cartão de ajuste ocupa 3. O painel do preço tem 400 px fixos, a 24 da coluna.
- **980 a 1199 px:** serviços em 4 partes e cartões de ajuste em uma coluna.
- **Abaixo de 980 px:** uma coluna de até 680 px, uma tela por vez.

## Letra (Poppins)

| Medida | Valor | Uso |
|---|---|---|
| `--f-1` | 12 | apoio |
| `--f-2` | 13 | controle e dica |
| `--f-3` | 14 | texto e título de seção |
| `--f-4` | 16 | valor |
| `--f-5` | 20 | título de tela, número de destaque |
| `--f-6` | 28 | preço no rodapé do celular |
| `--f-7` | 48 no celular, 40 em tela larga | preço final |
| `--f-campo` | 16 no celular, 14 em tela larga | campos (abaixo de 16 o iPhone dá zoom) |

Pesos: 400 para texto, 500 para o que está escolhido, 600 para títulos e valores.

## Altura, canto e borda

| O que é | Altura | Canto | Borda | Recuo |
|---|---|---|---|---|
| Controle: botão, campo, opção, pacote | `--h-2` (44) ou mais | `--r-1` (12) | `--line-forte` | 12 |
| Bloco: cartão, lista, painel | a do conteúdo | `--r-2` (16) | `--line` | 16 |
| Linha de lista, botão principal do celular | `--h-3` (56) | o do bloco; botão em pílula | | 16 |
| Link | `--h-1` (32) | | | |
| Folha que sobe | | `--r-3` (24) | | 16 |

## Lembrete

Faixa no topo da tela inicial (`.lembrete`), com `--h-3` de altura mínima e canto `--r-1`: ícone, título, uma linha de apoio e "Lembrar depois". Inteira tocável, leva direto para onde se resolve. Um por vez, sem vermelho; âmbar no ícone só quando algo parou de funcionar.

## Cartão de ajuste

Três partes, sempre nesta ordem: **cabeçalho** (título e, à direita, "Voltar ao padrão"), **controle** e **pé** (`.ajuste-pe`: resultado, opção ou dica), que fica preso embaixo.

- Em pares, têm `--h-bloco` (256) de altura. Se um cresce, o vizinho cresce junto.
- Listas (Vídeos e Adicionais) e um cartão sem par ocupam a largura toda, com a altura do conteúdo.
- **Sem buraco:** entre o controle e o pé, no máximo `--e-6` (32) além do espaço normal na altura padrão. Se sobrar mais, falta informação útil no cartão ou ele deve ocupar menos espaço.
- Quadro escuro (`.linha-valor`) é resultado: o rótulo diz o que é o número ao lado. Referência, como o padrão do serviço, vai sem fundo (`.leve`).
- Cartão novo: use essa estrutura e confira se cabe em 256 antes de aumentar a medida, que vale para todos.
