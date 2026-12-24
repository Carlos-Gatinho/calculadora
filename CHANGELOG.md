# Histórico de versões

Versões no padrão [SemVer](https://semver.org/lang/pt-BR/): `MAIOR.MENOR.CORREÇÃO`.

- **MAIOR**: muda o jeito de usar o app ou deixa de aceitar backups antigos.
- **MENOR**: função nova.
- **CORREÇÃO**: conserto ou ajuste, sem função nova.

Até a 2.1.0 o app usava só um número (v7, v8, v9). As versões equivalentes estão indicadas abaixo.

## 3.2.1 (24/12/2026)
- Sem internet, a página de entrada abre com um aviso e o botão de voltar, em vez da tela de erro do navegador.

## 3.2.0 (24/12/2026)
- Lembrete na tela inicial quando a conta não está conectada: um toque abre a página de entrada. Também avisa quando a sincronização parou, quando há algo para escolher ou quando o app precisa ser atualizado.
- O lembrete pode ser adiado: 7 dias para quem ainda não entrou, 1 dia quando a sincronização parou.
- Sem internet, "Entrar com o Google" avisa em vez de sair do app.

## 3.1.0 (24/12/2026)
- Sincronização entre aparelhos, em Configurações > Sincronização: entre com a conta Google no celular e no PC, e o que muda nas Configurações em um aparece no outro. Opcional: sem entrar, tudo continua como antes. O orçamento aberto e o nome do cliente não saem do aparelho.
- Mudanças feitas em aparelhos diferentes se somam; no mesmo item, vale a mais recente. Sem internet, a mudança espera e vai depois.
- Histórico com as 30 versões mais recentes, para voltar atrás. Importar, restaurar padrões e trocar de versão guardam antes como estava.
- Hora de design e atalhos de distância podem ficar fora da nuvem.
- Duas janelas do app abertas no mesmo aparelho não desfazem mais a mudança uma da outra.
- O aviso de que falta a duração do ensaio acompanha os pacotes: diz quais ainda estão sem e some quando todos têm.

## 3.0.3 (24/12/2026)
- Tela Mensagem não passa mais da largura em celulares muito estreitos (320 px).

## 3.0.2 (24/12/2026)
- Tela larga realinhada: serviços, mídia, pacotes e ajustes começam e terminam nas mesmas linhas, e os quatro cartões de ajuste têm o mesmo tamanho.
- Premissas em duas linhas de campos. Em tela larga, "Pela data" aparece como "Auto" e os múltiplos como "10" e "50".
- Tempo mostra o total de horas, e Margem de lucro mostra o lucro em R$ separado do padrão do serviço.
- Vídeos e Adicionais em duas colunas na tela larga.
- Um só conjunto de medidas para espaço, letra, altura e canto no app todo, descrito em DESIGN.md e conferido nos testes.
- A tela de editar o texto passa a se chamar "Mensagem". O cálculo e os dados salvos continuam iguais.

## 3.0.1 (24/12/2026)
- Backup: um arquivo com dados estragados não derruba mais o app. O que não serve é trocado pelo padrão e, se o arquivo não puder ser usado, nada muda no aparelho. Antes, ele era gravado mesmo com a mensagem de erro.
- Verificação automática a cada mudança: cálculo, uso, segurança, versão e dados pessoais.

## 3.0.0 (23/12/2026)
- Nova tela Orçar: serviço, mídia, pacote e ajustes juntos, com o preço, o mercado e o que você recebe sempre no rodapé. As abas saíram.
- Serviços em uma lista só, separada em Ensaios, Eventos e Negócios.
- Tempo, Deslocamento, Margem, Premissas, Vídeos e Adicionais viram linhas com o valor atual. Cada uma abre uma folha que mostra na hora quanto o preço mudou, com atalho para voltar ao padrão.
- Preço: Pix e cartão lado a lado, custos resumidos em até 5 partes e "Ver cada custo" com a explicação de cada um. A localização passou para cá, junto da régua que ela muda.
- Enviar: mensagem inteira à vista e "Abrir no WhatsApp" direto, sem precisar copiar antes.
- Em tela larga, ajustes à esquerda e preço, cliente e envio à direita, sempre à vista.
- Ícone de Configurações próprio.
- O cálculo, os dados salvos e os backups continuam iguais.

## 2.7.0 (23/12/2026)
- Configurações reorganizadas em menu por categoria (Pacotes e serviços, Preço e pagamento, Custos do negócio, Deslocamento, Aplicativo), com uma página para cada assunto e busca. Em tela larga, menu e página ficam lado a lado.
- Pacotes: nova página por serviço para mudar nome, fotos, duração, vídeos, looks, locais, álbum, itens inclusos e preços. O texto do pacote e as horas de trabalho acompanham os números, e a página mostra quanto sobra.
- Novo pacote, em branco ou copiado de outro, com preço fixo ou sob medida. Aparece na aba Trabalho e no texto do WhatsApp. Funciona também sem a tabela importada.
- Adicionais editáveis, com opção de criar e remover.
- Importar de novo o arquivo da tabela mantém os pacotes criados no aparelho e avisa antes de trocar os que foram mudados.
- O aviso de versão mais nova aparece já no menu das Configurações.
- Faixas de mercado de sete serviços revistas com a pesquisa de 23/12/2026.

## 2.6.0 (23/12/2026)
- Gestante e Moda / Book passam a aceitar pacotes com preço fixo, cada um com a sua tabela. É preciso importar o arquivo pessoal atualizado em cada aparelho; sem ele, os dois continuam pelas horas.
- "Eventos" passa a "Eventos e aniversários", e "Comércio/Gastronomia" a "Consultório, gastronomia e comércio".
- Descrição de Moda / Book: portfólio de modelo ou artista.
- O texto do WhatsApp não promete mais prazo de entrega. O prazo do álbum digital continua.

## 2.5.0 (23/12/2026)
- Pacotes com preço fixo por serviço, com dois preços: cartão em até 3x e Pix ou dinheiro. A tabela não fica no site: vem de um arquivo pessoal, importado em Configurações > Backup, e vale só no aparelho. Sem ela, o app calcula pelas horas.
- Em cada serviço com tabela, escolha entre "Preço fixo" e "Sob medida" (pelas horas).
- Adicionais, em um bloco que começa fechado: vídeos, álbum e convite digitais, foto extra e hora extra. O que já vem no pacote não é somado de novo.
- Aba Preço mostra o que sobra em cada pacote e avisa quando o deslocamento passa do previsto.
- Sinal calculado sobre o preço da forma de pagamento: um valor para o Pix, outro para o cartão.
- Cartão em até 12x, com a taxa de cada parcela da InfinitePay (editável). Nos pacotes, até 3x vale o preço da tabela; acima disso, a taxa é repassada.
- A distância já vem marcada em 10 km, a mais próxima do deslocamento previsto nos pacotes.
- Texto de cobertura não cita mais a quantidade de fotos.
- Formatura vira dois serviços: ensaio de beca, e colação e festa. "Gastronomia / Produto" passa a "Comércio/Gastronomia".
- Valor de cada vídeo nas Configurações passa a ser o do Pix. Imposto padrão de 10%.
- Backups antigos continuam funcionando e não apagam a tabela.

## 2.4.0 (23/12/2026)
- Animações: tópicos, listas e blocos abrem e fecham com movimento; telas e abas trocam suavemente; o preço corre até o novo valor; a folha de localização sobe e desce.
- Efeitos ao passar o mouse e ao tocar em botões, pacotes e controles.
- Quem pede menos movimento no aparelho não vê animações.

## 2.3.0 (23/12/2026)
- Quantidade de cada vídeo: quantos Reels, vídeos curtos e longos.
- Valor de cada vídeo nas Configurações (opcional; em branco, conta pelas horas de edição).
- Margem por serviço nas Configurações. Casamento tradicional começa em 40%; os demais seguem a padrão.
- Configurações em tópicos que abrem e fecham no lugar.
- Descrição do serviço com o itálico próprio da Poppins, menos inclinado.

## 2.2.0 (23/12/2026)
- Descrição curta do serviço escolhido, abaixo da lista.
- "Aniversário" e "Eventos" viram um serviço só: Eventos.
- "Pré-wedding / Casal" passa a se chamar "Pre wedding".
- Saem o serviço Família e a entrega de vídeo Teaser. Backups antigos continuam funcionando.

## 2.1.1 (22/12/2026)
- Numeração no padrão SemVer.

## 2.1.0 (22/12/2026, antiga v9)
- Versão do app no rodapé e em Configurações, com aviso de versão mais nova.

## 2.0.1 (22/12/2026, antiga v8)
- Texto do cliente com a duração real em foto + vídeo.
- Padrões das Configurações passam a valer na hora.
- Custos de viagem reaparecem nos campos ao reabrir.
- Texto editado à mão é preservado ao mudar os dados do cliente.
- Preço mínimo respeita o piso depois do desconto do Pix.
- Campos vazios ou inválidos não quebram o cálculo.

## 2.0.0 (04/12/2026, antiga v7)
- Versão mobile: abas Trabalho, Preço e Orçamento.

## 1.0.0 (04/12/2026)
- Primeira versão: cálculo, faixa de mercado, pagamento, texto do WhatsApp, Configurações, backup e uso offline.
