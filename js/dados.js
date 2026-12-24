/* Dados padrão da calculadora (PRD v1.0, 04/12/2026).
   Tudo aqui é editável; na fase 4 estes valores passam para a tela de Configurações. */

const PADRAO = {
  // Valor da sua hora de fotografia por semestre de 2027 (decisão de 04/12/2026)
  hora: { s1: 80, s2: 100 },
  horaDesign: null,       // sua hora no trabalho principal, só para comparar (defina em Configurações)
  piso: 480,              // nenhum trabalho sai por menos
  trabalhosMes: 4,        // para ratear custos fixos, depreciação e fundo
  imposto: 10,            // % sobre o preço (a confirmar com o contador)
  margem: 25,             // % sobre o custo (como na referência)
  margens: { casamento: 40 },   // margem própria de um serviço; quem não está aqui usa a padrão
  arredondar: '10',       // '10', '50' ou 'final7'
  atendimentoEntrega: 1,  // h fixas por trabalho (atendimento + entrega)

  fixos: [
    { nome: 'Adobe (plano Fotografia)', mensal: 55 },
    { nome: 'Site Wfolio', mensal: 400 / 12 },
    { nome: 'Domínio', mensal: 112 / 36 },
  ],

  // valor null = ainda não informado (fica fora da conta)
  equipamentos: [
    { nome: 'Canon R8', valor: 10054, vidaMeses: 48 },
    { nome: 'Baterias (2)', valor: 890.46, vidaMeses: 24 },
    { nome: 'Lente 24-105 (usada)', valor: 4000, vidaMeses: 72 },
    { nome: 'Cartão Lexar V60 128 GB', valor: 480, vidaMeses: 36 },   // preço de reposição (pago 270 em 2025)
    { nome: 'Luz Colbor 220R', valor: 2049, vidaMeses: 48 },          // comprada em 11/10/2025
  ],

  // Fundo para compras planejadas: valor ÷ meses até a compra
  compras: [
    { nome: 'Tablet Lenovo Tab Pro Gen 2', valor: 3000, meses: 12 },
    { nome: 'SSD 1 TB', valor: 500, meses: 12 },
    { nome: '2º cartão Lexar V60', valor: 480, meses: 6 },
    { nome: 'Rádio flash Godox', valor: 400, meses: 12 },
  ],

  // Uber / 99, calibrado com as corridas de nov–dez/2026. Sempre pior cenário.
  uber: {
    base: 4, porKm: 1.4, porMin: 0.25, minimo: 9,
    comfort: 1.25,         // Comfort = econômico × 1,25; usa a média das duas
    velocidade: 18,        // km/h, trânsito de pico
    noite: 0.2,            // +20% na volta após 22 h
    limiteViagem: 25,      // acima disso, sugere o modo viagem
  },

  fotoExtra: { valor: 20, valorLote: 15, lote: 10 },

  pagamento: {
    pixDesconto: 5,        // %
    sinal: 50,             // %
    // InfinitePay, % de 1x a 12x (informadas em 23/12/2026), repassadas ao cliente
    taxas: [4.2, 6.09, 7.01, 7.91, 8.8, 9.67, 12.59, 13.42, 14.25, 15.06, 15.87, 16.66],
    maxParcelas: 12,
  },

  /* Pacotes com preço fixo. O repositório é público: a tabela nunca entra aqui.
     Ela vem de um arquivo pessoal, importado em Configurações > Backup, e fica só no aparelho.
     Sem ela, o app calcula tudo pelas horas. */
  tabela: null,
};

/* Atalhos de distância (km só de ida, a partir de casa). Pessoais: cadastre em Configurações
   ou importe o seu backup. */
const ATALHOS = [];

// Distância que já vem marcada (só ida): a que chega mais perto do deslocamento previsto nos pacotes
const KM_PADRAO = 10;

/* Serviços.
   tipo 'ensaio': pacotes por quantidade de fotos.
   tipo 'evento': pacotes por horas de cobertura.
   mercado: faixa de foto em Belém (capital do Pará), R$.
   tabela: id do serviço na tabela de pacotes, quando é diferente do daqui.
   curto: nome para espaços pequenos. cliente: como o serviço aparece no texto do WhatsApp.
   grupo: onde aparece na lista de serviços (GRUPOS).
   desc: frase curta que aparece na lista quando o serviço está escolhido. */
const GRUPOS = [['ensaios', 'Ensaios'], ['eventos', 'Eventos'], ['negocios', 'Negócios']];
const SERVICOS = [
  { id: 'gestante', grupo: 'ensaios', nome: 'Gestante', tipo: 'ensaio', mercado: [350, 1100],
    desc: 'Ensaio da gravidez, sozinha, em casal ou com os filhos. Direção leve e afetiva.' },
  { id: 'newborn', grupo: 'ensaios', nome: 'Newborn', tipo: 'ensaio', mercado: [450, 1500], captacao: [2, 2.5, 3], minPorFoto: 4,
    desc: 'Bebê nos primeiros dias de vida. Sessão sem pressa e edição mais cuidadosa.' },
  { id: 'prewedding', grupo: 'ensaios', nome: 'Pre wedding', tipo: 'ensaio', mercado: [400, 1700],
    desc: 'Ensaio do casal antes do casamento, em um lugar que combine com a história dos dois.' },
  { id: 'book', grupo: 'ensaios', nome: 'Moda / Book', tipo: 'ensaio', mercado: [300, 1100],
    desc: 'Ensaio para portfólio de modelo ou artista. Exige mais domínio de iluminação e direção de poses.' },
  { id: 'formatura', grupo: 'ensaios', nome: 'Formatura: ensaio de beca', curto: 'Ensaio de beca', cliente: 'ensaio de beca', tabela: 'formatura-ensaio', tipo: 'ensaio', mercado: [350, 1000],
    desc: 'Ensaio externo de formando, com beca e roupa casual. A cerimônia e a festa ficam em Colação e festa.' },
  { id: 'colacao', grupo: 'eventos', nome: 'Formatura: colação e festa', curto: 'Colação e festa', cliente: 'colação e festa de formatura', tabela: 'formatura-cobertura', tipo: 'evento', mercado: [500, 1800], cobertura: [2, 3, 4],
    desc: 'Cobertura da cerimônia e da festa para um formando e a família, sozinha ou junto com o ensaio de beca.' },
  { id: 'eventos', grupo: 'eventos', nome: 'Eventos e aniversários', curto: 'Eventos', cliente: 'o seu evento', tipo: 'evento', mercado: [500, 1800], cobertura: [2, 3, 4],
    desc: 'Aniversários, festas e comemorações. Cobertura dinâmica e espontânea.' },
  { id: 'corporativo', grupo: 'eventos', nome: 'Corporativo', tipo: 'evento', mercado: [600, 2000], cobertura: [2, 3, 4],
    desc: 'Palestras, inaugurações e festas de empresa. Entrega mais rápida.' },
  { id: 'civil', grupo: 'eventos', nome: 'Casamento civil', tipo: 'evento', mercado: [400, 1500], cobertura: [1, 2, 3],
    desc: 'Cerimônia no cartório ou celebração pequena. Cobertura curta: assinatura, alianças e família.' },
  { id: 'casamento', grupo: 'eventos', nome: 'Casamento tradicional', tipo: 'evento', mercado: [1500, 8500], cobertura: [4, 6, 8], edicaoPorHora: 1.5,
    desc: 'Cobertura longa: preparativos, cerimônia e festa. Exige mais horas de captação e de edição.' },
  { id: 'produto', grupo: 'negocios', nome: 'Consultório, gastronomia e comércio', curto: 'Comércio', cliente: 'o seu negócio', tabela: 'comercial', tipo: 'ensaio', mercado: [400, 2200], captacao: [1.5, 2, 3], minPorFoto: 5,
    desc: 'Consultórios, restaurantes e lojas: espaço, equipe, pratos e produtos para site, cardápio, redes sociais e anúncios. Luz controlada e edição detalhada.' },
];

// Serviços que saíram da lista (2.2.0) e o que entra no lugar em quem os tinha escolhido
const SERVICOS_ANTIGOS = { familia: 'gestante', aniversario: 'eventos' };

/* Pacotes sob medida padrão. Os que você muda ou cria ficam no aparelho (Configurações > Pacotes). */
const PACOTES_ENSAIO = [
  { nome: 'Essencial', fotos: 10, captacao: 1 },
  { nome: 'Clássico', fotos: 20, captacao: 1.5 },
  { nome: 'Completo', fotos: 40, captacao: 1.5 },
];
const PACOTES_EVENTO = ['Essencial', 'Clássico', 'Completo'];
const MIN_POR_FOTO = 3;          // seleção + preset + correções leves (40 fotos = 2 h)
const FOTOS_POR_HORA_EVENTO = 50;

/* Vídeo: horas de edição e faixa de mercado em Belém, por unidade.
   O valor cobrado por unidade (no Pix) é opcional e fica nas Configurações; sem ele, conta pelas horas. */
const VIDEOS = [
  { id: 'reels', nome: 'Reels', plural: 'Reels', edicao: 2, mercado: [300, 1000] },
  { id: 'curto', nome: 'Vídeo curto (3–5 min)', plural: 'Vídeos curtos (3–5 min)', edicao: 8, mercado: [1000, 2500] },
  { id: 'longo', nome: 'Vídeo longo (YouTube)', plural: 'Vídeos longos (YouTube)', edicao: 14, mercado: [1500, 4000] },
];
const MAX_VIDEOS = 20;            // de cada tipo, por trabalho
// Adicional da tabela de pacotes que entrega cada vídeo
const VIDEO_DO_EXTRA = { reels: 'reels', 'video-curto': 'curto', 'video-youtube': 'longo' };
const FOTO_VIDEO_CAPTACAO = 1.5;  // captação × 1,5 quando faz foto e vídeo sozinho
const FOTO_VIDEO_DESCONTO = 0.9;  // faixa de mercado foto + vídeo

/* Estados por região e fatores da régua (estimativa; base Belém = 1,00) */
const REGIOES = [
  { nome: 'Norte', fator: 1.0, estados: [['PA', 'Pará'], ['AM', 'Amazonas'], ['AP', 'Amapá'], ['RR', 'Roraima'], ['RO', 'Rondônia'], ['AC', 'Acre'], ['TO', 'Tocantins']] },
  { nome: 'Nordeste', fator: 0.95, estados: [['BA', 'Bahia'], ['PE', 'Pernambuco'], ['CE', 'Ceará'], ['MA', 'Maranhão'], ['PB', 'Paraíba'], ['RN', 'Rio Grande do Norte'], ['AL', 'Alagoas'], ['SE', 'Sergipe'], ['PI', 'Piauí']] },
  { nome: 'Centro-Oeste', fator: 1.2, estados: [['DF', 'Distrito Federal', 1.35], ['GO', 'Goiás'], ['MT', 'Mato Grosso'], ['MS', 'Mato Grosso do Sul']] },
  { nome: 'Sudeste', fator: 1.35, estados: [['SP', 'São Paulo', 1.45], ['RJ', 'Rio de Janeiro', 1.35], ['MG', 'Minas Gerais'], ['ES', 'Espírito Santo']] },
  { nome: 'Sul', fator: 1.25, estados: [['PR', 'Paraná'], ['SC', 'Santa Catarina'], ['RS', 'Rio Grande do Sul']] },
];
const PORTES = [
  { id: 'capital', nome: 'Capital', fator: 1.0 },
  { id: 'grande', nome: 'Interior grande (+200 mil hab.)', fator: 0.85 },
  { id: 'medio', nome: 'Interior médio (50–200 mil hab.)', fator: 0.75 },
  { id: 'pequeno', nome: 'Interior pequeno (até 50 mil hab.)', fator: 0.65 },
];
