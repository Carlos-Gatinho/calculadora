/* Configurações: valores editáveis, salvos no aparelho, com backup em arquivo.
   Os padrões vêm de dados.js; o que você muda fica por cima deles. */
// Formatos usados nas telas de Configurações. esc: todo texto digitado ou importado passa por aqui antes do HTML.
const Texto = {
  brl: (v) => 'R$\u00a0' + Math.round(v).toLocaleString('pt-BR'),
  esc: (t) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'),
};

const Config = (() => {
  'use strict';
  const CHAVE = 'calc-cg-config-v1';
  const clone = (o) => JSON.parse(JSON.stringify(o));

  function padrao() {
    return clone({
      ...PADRAO,
      atalhos: ATALHOS,
      pacotesHoras: {},   // pacotes sob medida que você mudou, por serviço; os outros seguem dados.js
      semPessoais: false,   // true: hora de design e atalhos não vão para a nuvem (nuvem.js)
      mercado: Object.fromEntries(SERVICOS.map((s) => [s.id, s.mercado])),
      videos: Object.fromEntries(VIDEOS.map((v) => [v.id, { valor: null, edicao: v.edicao, mercado: v.mercado }])),
    });
  }

  // Listas são trocadas inteiras; objetos são mesclados campo a campo.
  // Um valor de outro tipo no lugar de uma lista ou de um grupo é ignorado, e nomes internos do JavaScript também.
  const RESERVADOS = ['__proto__', 'constructor', 'prototype'];
  const ehGrupo = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
  function mescla(base, salvo) {
    Object.keys(salvo || {}).forEach((k) => {
      if (RESERVADOS.includes(k)) return;
      const v = salvo[k];
      if (Array.isArray(base[k]) !== Array.isArray(v) && base[k] && typeof base[k] === 'object') return;
      if (Array.isArray(v)) base[k] = v;
      else if (ehGrupo(base[k])) { if (ehGrupo(v)) mescla(base[k], v); }
      else if (v !== undefined) base[k] = v;
    });
    return base;
  }

  // Limites dos números: fora deles (ou em branco) o valor não é aceito.
  const LIMITES = {
    'hora.s1': [1], 'hora.s2': [1], piso: [0], trabalhosMes: [1], atendimentoEntrega: [0], imposto: [0, 40], margem: [0, 80],
    'uber.base': [0], 'uber.porKm': [0], 'uber.porMin': [0], 'uber.minimo': [0], 'uber.comfort': [1], 'uber.velocidade': [1],
    'uber.noite': [0], 'uber.limiteViagem': [0],
    'fotoExtra.valor': [0], 'fotoExtra.lote': [1], 'fotoExtra.valorLote': [0],
    'pagamento.pixDesconto': [0, 20], 'pagamento.sinal': [0, 100], 'pagamento.maxParcelas': [1, PADRAO.pagamento.taxas.length],
    ...Object.fromEntries(PADRAO.pagamento.taxas.map((_, i) => [`pagamento.taxas.${i}`, [0, 30]])),
  };
  const LIMITES_LISTA = { vidaMeses: [1], meses: [1], mensal: [0], km: [0] };
  // podem ficar em branco: aí vale a margem padrão, o cálculo pelas horas ou os custos das Configurações
  const OPCIONAL = /^(margens\.\w+|videos\.\w+\.valor|tabela\.custos\.\w+)$/;
  const PRECO_TABELA = /^tabela\.(servicos\.\d+\.pacotes|extras)\.\d+\.preco(Cartao|Pix)$/;
  function limite(path) {
    const ks = path.split('.');
    if (PRECO_TABELA.test(path)) return [1];
    if (path === 'tabela.pagamento.parcelasMax') return [1, PADRAO.pagamento.taxas.length];
    if (/^tabela\.extras\.\d+\.horasMais$/.test(path)) return [0];
    if (OPCIONAL.test(path)) return { margens: [0, 80], tabela: [0], videos: [1] }[ks[0]];
    return LIMITES[path] || (/^(fixos|equipamentos|compras|atalhos)$/.test(ks[0]) && LIMITES_LISTA[ks[2]])
      || (/^(mercado|videos)$/.test(ks[0]) ? [0] : null);
  }
  function aceita(path, v) {
    if (v === null && OPCIONAL.test(path)) return true;
    const l = limite(path);
    if (!l) return true;   // texto e campos que podem ficar em branco (valor do item, hora de design)
    return typeof v === 'number' && Number.isFinite(v) && v >= l[0] && (l[1] === undefined || v <= l[1]);
  }
  // A tabela de pacotes vem de um arquivo: só entra inteira e com todos os preços.
  function tabelaValida(t) {
    const preco = (x) => x && typeof x.id === 'string' && [x.precoCartao, x.precoPix].every((v) => Number.isFinite(v) && v > 0);
    return !!t && Array.isArray(t.servicos) && Array.isArray(t.extras) && t.extras.every(preco)
      && t.servicos.every((s) => s && typeof s.id === 'string' && Array.isArray(s.pacotes) && s.pacotes.every(preco));
  }
  const objeto = (x) => (ehGrupo(x) ? x : {});
  const numero = (v) => (typeof v === 'string' && v.trim() ? +v : v);
  // Números de cada lista e o que vale quando o arquivo traz algo que não é número
  const NUMEROS_LISTA = {
    fixos: { mensal: 0 }, equipamentos: { valor: null, vidaMeses: 1 }, compras: { valor: null, meses: 1 }, atalhos: { km: 0 },
  };
  const parValido = (m) => Array.isArray(m) && m.length === 2 && m.every((v) => Number.isFinite(v) && v >= 0);
  const horasValidas = (l) => Array.isArray(l) && l.length > 0
    && l.every((p) => p && typeof p.nome === 'string' && Number.isFinite(p.captacao) && p.captacao > 0 && Number.isFinite(p.fotos) && p.fotos >= 0);
  // Conserta números inválidos que já estavam salvos ou vieram de um backup.
  function conserta(c) {
    const p = padrao();
    if (!tabelaValida(c.tabela)) c.tabela = null;
    else ['custos', 'pagamento'].forEach((k) => { c.tabela[k] = objeto(c.tabela[k]); });
    c.pacotesHoras = Object.fromEntries(Object.entries(objeto(c.pacotesHoras)).filter(([, l]) => horasValidas(l)));
    const tx = c.pagamento.taxas;
    if (!Array.isArray(tx) || tx.length !== p.pagamento.taxas.length) c.pagamento.taxas = p.pagamento.taxas;
    Object.keys(LIMITES).forEach((k) => { if (!aceita(k, lePath(c, k))) gravaPath(c, k, lePath(p, k)); });
    [...SERVICOS.map((s) => `margens.${s.id}`), ...VIDEOS.map((v) => `videos.${v.id}.valor`)].forEach((k) => {
      const v = lePath(c, k);
      if (v !== undefined && !aceita(k, v)) gravaPath(c, k, lePath(p, k) ?? null);
    });
    Object.entries(NUMEROS_LISTA).forEach(([lista, campos]) => {
      c[lista] = c[lista].filter(ehGrupo);
      c[lista].forEach((x) => Object.entries(campos).forEach(([k, reserva]) => {
        const v = numero(x[k]);
        x[k] = Number.isFinite(v) && aceita(`${lista}.0.${k}`, v) ? v : reserva;
      }));
    });
    SERVICOS.forEach((s) => { if (!parValido(c.mercado[s.id])) c.mercado[s.id] = p.mercado[s.id]; });
    VIDEOS.forEach((v) => {
      const x = c.videos[v.id];
      if (!parValido(x.mercado)) x.mercado = p.videos[v.id].mercado;
      if (!Number.isFinite(x.edicao) || x.edicao < 0) x.edicao = p.videos[v.id].edicao;
    });
    if (!['10', '50', 'final7'].includes(String(c.arredondar))) c.arredondar = p.arredondar;
    if (c.horaDesign !== null && !Number.isFinite(c.horaDesign)) c.horaDesign = null;
    c.semPessoais = c.semPessoais === true;
    return c;
  }

  // Até a 2.4.0 as taxas eram estimadas e o limite vinha em 6x: quem nunca mudou o limite passa a ter 12x.
  function atualiza(salvo) {
    const pg = salvo.pagamento;
    if (pg && !pg.taxas && pg.maxParcelas === 6) delete pg.maxParcelas;
    return salvo;
  }

  function carrega() {
    try { return conserta(mescla(padrao(), atualiza(JSON.parse(localStorage.getItem(CHAVE) || '{}')))); } catch (e) { return padrao(); }
  }

  let cfg = carrega();
  const ouvintes = [];
  const avisa = () => ouvintes.forEach((fn) => fn(cfg));
  const normaliza = (c) => conserta(mescla(padrao(), atualiza(clone(c))));
  // o app aberto em duas janelas divide o mesmo armazenamento: fica com o que foi salvo por último
  window.addEventListener('storage', (e) => { if (e.key === CHAVE) { cfg = carrega(); avisa(); document.dispatchEvent(new Event('config-trocada')); } });
  const salva = () => { try { localStorage.setItem(CHAVE, JSON.stringify(cfg)); } catch (e) { /* sem armazenamento */ } avisa(); };

  function lePath(o, path) { return path.split('.').reduce((a, k) => (a == null ? a : a[k]), o); }
  function gravaPath(o, path, val) {
    const ks = path.split('.');
    const last = ks.pop();
    const alvo = ks.reduce((a, k) => a[k], o);
    alvo[last] = val;
  }

  // Semestre da hora que vale hoje (antes de 2027, a do 1º)
  function semestre() {
    const d = new Date();
    return d.getFullYear() < 2027 || d.getMonth() < 6 ? 's1' : 's2';
  }
  const margemDe = (c, servico) => (c.margens || {})[servico] ?? c.margem;

  /* ---------- Custos usados na tela inicial e no editor de pacotes ---------- */
  const soma = (lista, fn) => lista.reduce((t, x) => t + fn(x), 0);
  // totais por mês
  const somas = () => ({
    fixos: soma(cfg.fixos, (f) => +f.mensal || 0),
    dep: soma(cfg.equipamentos, (e) => (e.valor ? e.valor / (e.vidaMeses || 1) : 0)),
    fundo: soma(cfg.compras, (x) => (x.valor ? x.valor / (x.meses || 1) : 0)),
  });
  // um trecho de Uber / 99 no pior cenário: média entre econômico e Comfort
  function corrida(km) {
    const u = cfg.uber;
    const minutos = (km / u.velocidade) * 60;
    const econ = Math.max(u.minimo, u.base + km * u.porKm + minutos * u.porMin);
    return { minutos, trecho: econ * (1 + u.comfort) / 2 };
  }

  /* ---------- Pacotes ---------- */
  const idTabela = (s) => s.tabela || s.id;
  const servicoTabela = (s) => (cfg.tabela && cfg.tabela.servicos.find((x) => x.id === idTabela(s))) || null;

  // Pacotes sob medida: os seus, ou os padrões de dados.js
  function pacotesHoras(s) {
    const meus = cfg.pacotesHoras[s.id];
    if (meus) return meus;
    return s.tipo === 'ensaio'
      ? PACOTES_ENSAIO.map((p, i) => ({ nome: p.nome, fotos: p.fotos, captacao: (s.captacao || [])[i] ?? p.captacao }))
      : PACOTES_EVENTO.map((nome, i) => ({ nome, fotos: s.cobertura[i] * FOTOS_POR_HORA_EVENTO, captacao: s.cobertura[i] }));
  }

  // Quem cria pacote ou adicional sem ter importado a tabela começa uma nova, só neste aparelho
  function garanteTabela() {
    if (!cfg.tabela) cfg.tabela = { vigencia: Math.max(2027, new Date().getFullYear()), moeda: 'BRL', pagamento: { parcelasMax: 3, precoTabela: 'cartao' }, servicos: [], extras: [], custos: {}, entrega: '' };
    return cfg.tabela;
  }
  function garanteServico(s) {
    const t = garanteTabela();
    let x = servicoTabela(s);
    if (!x) { x = { id: idTabela(s), nome: s.nome, venda: s.tipo === 'evento' ? 'horas' : 'fotos', nota: '', pacotes: [] }; t.servicos.push(x); }
    return x;
  }

  // O arquivo da tabela troca as listas inteiras: devolve o que foi criado neste aparelho
  function devolveCriados(antes, t) {
    const falta = (lista, x) => x.criado && !lista.some((y) => y.id === x.id);
    antes.servicos.forEach((s) => {
      const meus = s.pacotes.filter((p) => p.criado);
      if (!meus.length) return;
      const alvo = t.servicos.find((x) => x.id === s.id);
      if (alvo) alvo.pacotes.push(...meus.filter((p) => falta(alvo.pacotes, p)));
      else t.servicos.push({ ...s, pacotes: meus });
    });
    t.extras.push(...antes.extras.filter((x) => falta(t.extras, x)));
  }
  const itensTabela = () => (cfg.tabela ? [...cfg.tabela.servicos.flatMap((s) => s.pacotes), ...cfg.tabela.extras] : []);

  return {
    get: () => cfg,
    semestre, margemDe,
    // pacotes com preço fixo de um serviço, se houver tabela neste aparelho
    tabelaDe: (s) => { const x = servicoTabela(s); return x && x.pacotes.length ? x : null; },
    servicoTabela, garanteTabela, garanteServico, pacotesHoras, somas, corrida,
    temEdicao: () => itensTabela().some((x) => x.editado && !x.criado),
    aceita,
    le: (path) => lePath(cfg, path),
    grava(path, val) {
      gravaPath(cfg, path, val);
      const item = path.match(/^tabela\.(servicos\.\d+\.pacotes|extras)\.\d+(?=\.)/);
      if (item) lePath(cfg, item[0]).editado = true;
      salva();
    },
    muda(fn) { fn(cfg); salva(); },
    adiciona(lista, item) { lePath(cfg, lista).push(item); salva(); },
    remove(lista, i) { lePath(cfg, lista).splice(i, 1); salva(); },
    restaura() { cfg = padrao(); try { localStorage.removeItem(CHAVE); } catch (e) { /* ok */ } avisa(); },
    exporta: () => JSON.stringify({ app: 'calculadora-carlos-gatinho', versao: 1, data: new Date().toISOString(), config: cfg }, null, 2),
    importa(texto) {
      const dados = JSON.parse(texto);
      const c = dados.config || dados;
      if (!c || typeof c !== 'object' || !(c.hora || c.atalhos || c.horaDesign || c.tabela)) throw new Error('Arquivo não parece um backup desta calculadora.');
      if (c.tabela && !tabelaValida(c.tabela)) throw new Error('A tabela de pacotes do arquivo está incompleta. Nada foi mudado.');
      // arquivo parcial (a tabela do ano) entra por cima do que já está no aparelho
      const parcial = dados.tipo === 'parcial';
      const tabela = cfg.tabela && clone(cfg.tabela);
      const antes = cfg;
      try {
        cfg = conserta(mescla(parcial ? clone(cfg) : padrao(), atualiza(c)));
        if (!cfg.tabela) cfg.tabela = tabela;   // backup de antes da tabela não a apaga
        else if (parcial && tabela && c.tabela) devolveCriados(tabela, cfg.tabela);
        avisa();   // redesenha a tela antes de gravar: se o arquivo não servir, nada muda
      } catch (e) {
        cfg = antes;
        avisa();
        throw new Error('O arquivo tem dados que a calculadora não entende. Nada foi mudado.');
      }
      salva();
      return parcial;
    },
    // Nuvem: a cópia chega inteira e já juntada; passa pelos mesmos filtros do backup
    normaliza(c) {
      if (!ehGrupo(c) || (c.tabela && !tabelaValida(c.tabela))) throw new Error('Configuração inválida.');
      return normaliza(c);
    },
    recebe(c) {
      const antes = cfg;
      try { cfg = this.normaliza(c); avisa(); } catch (e) { cfg = antes; avisa(); throw e; }
      salva();
    },
    recarrega() {
      let salvo = null;
      try { salvo = localStorage.getItem(CHAVE); } catch (e) { /* sem armazenamento */ }
      if (salvo === null || salvo === JSON.stringify(cfg)) return;
      cfg = carrega(); avisa();
    },
    on: (fn) => ouvintes.push(fn),
  };
})();

/* ---------- Tela de Configurações ----------
   Menu por categoria; cada linha abre a sua página (#config/<página>), e Pacotes ainda abre
   por serviço e por pacote (ver pacotes.js). Em tela larga, menu e página ficam lado a lado. */
const TelaConfig = (() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const { brl, esc } = Texto;
  const arred = (v) => Math.round(v * 100) / 100;
  const meses = (n) => `${n} ${+n === 1 ? 'mês' : 'meses'}`;
  const virg = (v) => String(v).replace('.', ',');
  const svg = (d, n = 20, w = 1.6) => `<svg width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const SETA = svg('<path d="M9 6l6 6-6 6"/>', 14, 2);

  // quanto uma unidade de vídeo soma no preço quando é cobrada pelas horas, com a margem padrão
  const valorPorHoras = (c, x) => Math.round(((x.edicao * c.hora[Config.semestre()] * (1 + c.margem / 100)) / (1 - c.imposto / 100)) * (1 - c.pagamento.pixDesconto / 100));
  const inp = (p, rot, step = 10, dica = '') => `<input type="number" inputmode="decimal" step="${step}" data-p="${p}" data-esc="1" value="${esc(Config.le(p) ?? '')}" placeholder="${esc(dica)}" aria-label="${esc(rot)}">`;
  const porMes = (t, c) => `${brl(t)}/mês · ${brl(t / c.trabalhosMes)} por trabalho`;
  const temTabela = (c) => !!c.tabela;

  const GRUPOS = [
    {
      titulo: 'Pacotes e serviços',
      secoes: [
        {
          id: 'pacotes', titulo: 'Pacotes', pacotes: true,
          icone: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z"/><path d="M4 7.5l8 4.5 8-4.5M12 12v9"/>',
          busca: 'criar novo pacote fotos vídeos looks álbum itens',
          resumo: () => { const n = Pacotes.total(); return n ? `${n} com preço fixo · fotos, vídeos e itens` : 'fotos, vídeos, itens e preço de cada um'; },
        },
        {
          id: 'extras', titulo: 'Adicionais', lista: 'tabela.extras', icone: '<circle cx="12" cy="12" r="8.5"/><path d="M12 8.5v7M8.5 12h7"/>',
          colunas: [{ k: 'nome', rot: 'Adicional', texto: true }, { k: 'precoPix', rot: 'Pix (R$)' }, { k: 'precoCartao', rot: 'Cartão (R$)' }, { k: 'horasMais', rot: 'Seu trabalho (h)' }],
          novo: () => ({ id: `meu-${Date.now().toString(36)}`, criado: true, nome: 'Novo adicional', precoPix: 100, precoCartao: 110, horasMais: 0 }),
          dica: 'O que o cliente pode somar a um pacote com preço fixo. Aparece em Adicionais, na aba Trabalho.',
          linha: (x) => ({ sub: `cartão ${brl(x.precoCartao)}`, val: `${brl(x.precoPix)} no Pix` }),
          resumo: (c) => { const n = c.tabela ? c.tabela.extras.length : 0; return n ? `${n} ${n > 1 ? 'itens' : 'item'} para somar ao pacote` : 'nenhum ainda'; },
        },
        {
          id: 'precos', titulo: 'Tabela de preços', visivel: temTabela, icone: '<path d="M4 5h16v14H4zM4 10h16M4 14.5h16M12 10v9"/>',
          resumo: (c) => `todos os preços em uma tela · ${c.tabela.vigencia || ''}`,
          dica: (c) => `Só neste aparelho e nos seus backups: nada daqui vai para o site. Cartão é o total em até ${+c.tabela.pagamento.parcelasMax || 3}x.`,
          tabela: {
            cls: 'fx-3', cab: ['Pacote', 'Cartão (R$)', 'Pix (R$)'],
            linhas: (c) => {
              const linha = (p, x, sub) => [`${esc(x.nome)}<small>${esc(sub)}</small>`, inp(`${p}.precoCartao`, `${x.nome}, ${sub}, no cartão`), inp(`${p}.precoPix`, `${x.nome}, ${sub}, no Pix`)];
              const nome = (s) => (SERVICOS.find((x) => (x.tabela || x.id) === s.id) || s).nome;
              return [...c.tabela.servicos.flatMap((s, i) => s.pacotes.map((p, j) => linha(`tabela.servicos.${i}.pacotes.${j}`, p, nome(s)))),
                ...c.tabela.extras.map((x, i) => linha(`tabela.extras.${i}`, x, 'Adicional'))];
            },
          },
        },
        {
          id: 'tabela', titulo: 'Custos e entrega dos pacotes', visivel: temTabela, icone: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3z"/><path d="M9.5 8h5M9.5 12h5"/>',
          resumo: (c) => { const k = c.tabela.custos; return `Uber ${k.uberPorVisita == null ? 'calculado' : brl(k.uberPorVisita)} por visita · fixo ${k.fixoPorTrabalho == null ? 'calculado' : brl(k.fixoPorTrabalho)}`; },
          dica: 'Vale para todos os pacotes com preço fixo. Uber e custo fixo em branco: o app usa os valores de Deslocamento e de Custos do negócio.',
          campos: [
            { p: 'tabela.custos.uberPorVisita', rot: 'Uber por visita (R$)' },
            { p: 'tabela.custos.fixoPorTrabalho', rot: 'Custo fixo por trabalho (R$)' },
            { p: 'tabela.pagamento.parcelasMax', rot: 'Preço do cartão vale até (x)', largo: true },
            { p: 'tabela.entrega', rot: 'Entrega, no texto do WhatsApp', texto: true },
          ],
        },
        {
          id: 'margens', titulo: 'Margem por serviço', icone: '<path d="M6 18L18 6"/><circle cx="7.5" cy="7.5" r="2.5"/><circle cx="16.5" cy="16.5" r="2.5"/>',
          resumo: (c) => [`padrão ${c.margem}%`, ...SERVICOS.filter((s) => Config.margemDe(c, s.id) !== c.margem).map((s) => `${s.nome} ${Config.margemDe(c, s.id)}%`)].join(' · '),
          dica: 'Vale para trabalho sob medida. Em branco, o serviço usa a margem padrão (em cinza), que fica em Regras do preço.',
          tabela: { cls: 'fx-2', cab: ['Serviço', 'Margem (%)'], linhas: (c) => SERVICOS.map((s) => [esc(s.nome), inp(`margens.${s.id}`, `Margem de ${s.nome}`, 5, c.margem)]) },
        },
      ],
    },
    {
      titulo: 'Preço e pagamento',
      secoes: [
        {
          id: 'hora', titulo: 'Sua hora', icone: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
          resumo: (c) => `1º sem. ${brl(c.hora.s1)}/h · 2º sem. ${brl(c.hora.s2)}/h`,
          dica: 'A hora troca sozinha pela data: a do 1º semestre até junho, a do 2º a partir de julho.',
          campos: [
            { p: 'hora.s1', rot: 'Hora no 1º semestre (R$)' },
            { p: 'hora.s2', rot: 'Hora no 2º semestre (R$)' },
            { p: 'horaDesign', rot: 'Hora de design (R$, para comparar)', largo: true },
          ],
        },
        {
          id: 'regras', titulo: 'Regras do preço', icone: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
          resumo: (c) => `piso ${brl(c.piso)} · imposto ${virg(c.imposto)}% · margem ${virg(c.margem)}%`,
          campos: [
            { p: 'piso', rot: 'Piso por trabalho (R$)' },
            { p: 'trabalhosMes', rot: 'Trabalhos por mês' },
            { p: 'imposto', rot: 'Imposto padrão (%)' },
            { p: 'margem', rot: 'Margem padrão (%)', step: 5 },
            { p: 'atendimentoEntrega', rot: 'Atendimento + entrega (h)', step: 0.5, largo: true },
          ],
        },
        {
          id: 'pag', titulo: 'Pagamento', icone: '<rect x="3.5" y="6" width="17" height="12" rx="2"/><path d="M3.5 10h17M7 14.5h3"/>',
          busca: 'infinitepay taxa parcelas cartão pix sinal',
          dica: 'Taxas da InfinitePay, repassadas ao cliente. Nos pacotes com preço fixo, as primeiras parcelas já estão no preço da tabela.',
          resumo: (c) => `Pix −${virg(c.pagamento.pixDesconto)}% · sinal ${virg(c.pagamento.sinal)}% · até ${c.pagamento.maxParcelas}x`,
          campos: [
            { p: 'pagamento.pixDesconto', rot: 'Desconto no Pix (%)' },
            { p: 'pagamento.sinal', rot: 'Sinal (%)', step: 5 },
            { p: 'pagamento.maxParcelas', rot: 'Máximo de parcelas', largo: true },
            ...PADRAO.pagamento.taxas.map((_, i) => ({ p: `pagamento.taxas.${i}`, rot: `Taxa em ${i + 1}x (%)`, step: 0.01 })),
          ],
        },
        {
          id: 'fotoextra', titulo: 'Foto extra', icone: '<path d="M4 8h3l2-3h6l2 3h3v11H4V8z"/><circle cx="12" cy="13" r="3.5"/>',
          resumo: (c) => `${brl(c.fotoExtra.valor)} cada · a partir de ${c.fotoExtra.lote}, ${brl(c.fotoExtra.valorLote)}`,
          dica: 'Vale para trabalho sob medida. Nos pacotes com preço fixo, a foto extra é um adicional.',
          campos: [
            { p: 'fotoExtra.valor', rot: 'Foto extra (R$)', largo: true },
            { p: 'fotoExtra.lote', rot: 'Desconto a partir de (fotos)' },
            { p: 'fotoExtra.valorLote', rot: 'Foto extra no lote (R$)' },
          ],
        },
        {
          id: 'videos', titulo: 'Vídeos sob medida', icone: '<rect x="3.5" y="6" width="12" height="12" rx="2"/><path d="M15.5 10.5l5-3v9l-5-3"/>',
          resumo: (c) => (VIDEOS.every((v) => !c.videos[v.id].valor) ? 'cobrados pelas horas de edição' : VIDEOS.map((v) => { const x = c.videos[v.id]; return `${v.nome.split(' (')[0]} ${x.valor ? brl(x.valor) : 'por hora'}`; }).join(' · ')),
          dica: 'Vale para trabalho calculado pelas horas. Valor de cada é quanto uma unidade soma no preço do Pix, já com imposto e margem. Em branco, o app calcula pelas horas de edição (valor em cinza). A captação é cobrada à parte, pelo tempo.',
          tabela: {
            cls: 'fx-3', cab: ['Entrega', 'Valor no Pix (R$)', 'Edição de cada (h)'],
            linhas: (c) => VIDEOS.map((v) => {
              const x = c.videos[v.id];
              return [`${esc(v.nome)}<small>mercado ${brl(x.mercado[0])} a ${brl(x.mercado[1])}</small>`,
                inp(`videos.${v.id}.valor`, `Valor de cada ${v.nome}`, 10, valorPorHoras(c, x)),
                inp(`videos.${v.id}.edicao`, `Horas de edição de cada ${v.nome}`, 0.5)];
            }),
          },
        },
        { id: 'mercado', titulo: 'Faixas de mercado', mercado: true, icone: '<path d="M4 20V10M10 20V4M16 20v-7M21 20H3"/>', resumo: () => 'mín. e máx. por serviço, Belém' },
      ],
    },
    {
      titulo: 'Custos do negócio',
      secoes: [
        {
          id: 'fixos', titulo: 'Custos fixos mensais', lista: 'fixos', icone: '<path d="M5 5h14v15H5zM5 9.5h14M9 3v4M15 3v4"/>',
          colunas: [{ k: 'nome', rot: 'Item', texto: true }, { k: 'mensal', rot: 'R$ por mês' }],
          novo: () => ({ nome: 'Novo custo', mensal: 0 }),
          linha: (x) => ({ sub: '', val: `${brl(+x.mensal || 0)}/mês` }),
          totalRot: 'Custos fixos',
          resumo: (c) => porMes(Config.somas().fixos, c),
        },
        {
          id: 'equip', titulo: 'Equipamentos', lista: 'equipamentos', icone: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3.5"/><path d="M12 3.5v5M20 9.5l-4.6 1.4"/>',
          colunas: [{ k: 'nome', rot: 'Equipamento', texto: true }, { k: 'valor', rot: 'Valor (R$)' }, { k: 'vidaMeses', rot: 'Vida útil (meses)' }],
          novo: () => ({ nome: 'Novo equipamento', valor: 0, vidaMeses: 48 }),
          dica: 'Valor vazio deixa o item fora da conta. Compra feita do fundo vem para cá.',
          linha: (x) => (x.valor ? { sub: `${brl(x.valor)} · ${meses(x.vidaMeses || 1)}`, val: `${brl(x.valor / (x.vidaMeses || 1))}/mês` } : { sub: 'sem valor: fora da conta', val: '—' }),
          totalRot: 'Depreciação',
          resumo: (c) => porMes(Config.somas().dep, c),
        },
        {
          id: 'compras', titulo: 'Compras planejadas', lista: 'compras', icone: '<path d="M3 4h2.5l2 11h10l2-8H6.5"/><circle cx="9" cy="19" r="1.5"/><circle cx="16" cy="19" r="1.5"/>',
          colunas: [{ k: 'nome', rot: 'Compra', texto: true }, { k: 'valor', rot: 'Valor (R$)' }, { k: 'meses', rot: 'Meses para pagar' }],
          novo: () => ({ nome: 'Nova compra', valor: 0, meses: 12 }),
          dica: 'Use o número de parcelas sem juros (ou os meses até juntar o valor). Depois de comprado, mova o item para Equipamentos.',
          linha: (x) => (x.valor ? { sub: `${brl(x.valor)} · ${meses(x.meses || 1)}`, val: `${brl(x.valor / (x.meses || 1))}/mês` } : { sub: 'sem valor: fora da conta', val: '—' }),
          totalRot: 'Fundo de equipamentos',
          resumo: (c) => porMes(Config.somas().fundo, c),
        },
      ],
    },
    {
      titulo: 'Deslocamento',
      secoes: [
        {
          id: 'uber', titulo: 'Uber / 99', icone: '<path d="M4 16v-4l2-5h12l2 5v4H4z"/><path d="M4 12h16"/><circle cx="7.5" cy="16.5" r="1.8"/><circle cx="16.5" cy="16.5" r="1.8"/>',
          resumo: (c) => `${brl(c.uber.base)} + R$ ${virg(c.uber.porKm)}/km + R$ ${virg(c.uber.porMin)}/min`,
          dica: 'Calibrado com as suas corridas de nov–dez/2026. O app usa a média entre o econômico e o Comfort, sempre com trânsito de pico.',
          campos: [
            { p: 'uber.base', rot: 'Bandeirada (R$)', step: 0.1 },
            { p: 'uber.porKm', rot: 'Por km (R$)', step: 0.05 },
            { p: 'uber.porMin', rot: 'Por minuto (R$)', step: 0.05 },
            { p: 'uber.minimo', rot: 'Corrida mínima (R$)' },
            { p: 'uber.comfort', rot: 'Comfort (× econômico)', step: 0.05 },
            { p: 'uber.velocidade', rot: 'Velocidade no pico (km/h)' },
            { p: 'uber.noite', rot: 'Adicional após 22 h (%)', escala: 100 },
            { p: 'uber.limiteViagem', rot: 'Sugerir viagem acima de (km)' },
          ],
        },
        {
          id: 'atalhos', titulo: 'Atalhos de distância', lista: 'atalhos', icone: '<path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
          colunas: [{ k: 'nome', rot: 'Lugar', texto: true }, { k: 'km', rot: 'km (só ida)' }],
          novo: () => ({ nome: 'Novo lugar', km: 10 }),
          dica: 'Distância de casa até o local, só a ida.',
          linha: (x) => ({ sub: '', val: `${+x.km || 0} km` }),
          resumo: (c) => `${c.atalhos.length} ${c.atalhos.length === 1 ? 'lugar' : 'lugares'}`,
        },
      ],
    },
    {
      titulo: 'Aplicativo',
      secoes: [
        { id: 'nuvem', titulo: 'Sincronização', estatica: 'cfgNuvem', visivel: () => Nuvem.pronta, busca: 'nuvem conta google celular pc aparelhos histórico', icone: '<path d="M7 18a4 4 0 0 1-.6-7.95A6 6 0 0 1 18 11.5a3.3 3.3 0 0 1-.5 6.5H7z"/>', resumo: () => Nuvem.resumo() },
        { id: 'backup', titulo: 'Backup', estatica: 'cfgBackup', busca: 'exportar importar restaurar tabela arquivo', icone: '<path d="M12 4v11M7.5 11l4.5 4.5 4.5-4.5M4 20h16"/>', resumo: () => 'exportar, importar ou restaurar' },
        { id: 'versao', titulo: 'Versão do app', estatica: 'cfgVersao', busca: 'atualizar', icone: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 5v6h-6"/>', resumo: () => versao.txt },
      ],
    },
  ];
  const SECOES = GRUPOS.flatMap((g) => g.secoes);
  const versao = { txt: '', nova: false };

  let atual = SECOES[0];  // página aberta
  let aberto = -1;        // item aberto numa lista
  let abaMercado = 'foto';

  function campoHtml(f) {
    const { p, rot, step = 1, escala = 1, largo, texto } = f;
    const valor = Config.le(p);
    if (texto) return `<label class="campo largo"><span>${rot}</span><input type="text" data-p="${p}" data-texto="1" value="${esc(valor)}"></label>`;
    const v = valor == null || valor === '' ? '' : arred(valor * escala);
    return `<label class="campo${largo ? ' largo' : ''}"><span>${rot}</span><input type="number" inputmode="decimal" step="${step}" data-p="${p}" data-esc="${escala}" value="${v}"></label>`;
  }

  function itemHtml(sec, item, i) {
    const l = sec.linha(item);
    const cab = `<button type="button" class="item-cab" data-abre="${i}" aria-expanded="${i === aberto}">
      <span class="in-txt"><span data-nome="${i}">${esc(item.nome)}</span><small data-sub="${i}"${l.sub ? '' : ' hidden'}>${esc(l.sub)}</small></span>
      <b data-val="${i}">${esc(l.val)}</b></button>`;
    return `<div class="item${i === aberto ? ' aberto' : ''}">${cab}${i === aberto ? itemCorpo(sec, i) : ''}</div>`;
  }

  function itemCorpo(sec, i) {
    const [nome, ...campos] = sec.colunas.map((col) => campoHtml({ p: `${sec.lista}.${i}.${col.k}`, rot: col.rot, step: 'any', texto: col.texto }));
    return `<div class="item-corpo">${nome}<div class="grupo">${campos.join('')}</div>
      <div class="rodape-item"><button type="button" class="link perigo" data-del="${i}">Remover</button></div></div>`;
  }

  const itensDe = (sec) => Config.le(sec.lista) || [];

  function corpo(sec, c) {
    const dica = typeof sec.dica === 'function' ? sec.dica(c) : sec.dica;
    let h = dica ? `<p class="dica">${esc(dica)}</p>` : '';
    if (sec.campos) {
      h += `<div class="cartao"><div class="grupo">${sec.campos.map(campoHtml).join('')}</div></div>`;
    } else if (sec.lista) {
      if (sec.totalRot) h += `<div class="total-cfg"><span>${sec.totalRot}</span><b data-total="1">${sec.resumo(c)}</b></div>`;
      h += `<div class="cartao lista-itens">${itensDe(sec).map((it, i) => itemHtml(sec, it, i)).join('') || '<p class="dica vazio">Nenhum item ainda.</p>'}</div>`;
      h += `<button type="button" class="btn-add" data-add="1">+ Adicionar</button>`;
    } else if (sec.tabela) {
      const { cls, cab, linhas } = sec.tabela;
      h += `<div class="cartao tabela-faixas"><div class="fx ${cls} fx-cab">${cab.map((t) => `<span>${t}</span>`).join('')}</div>
        ${linhas(c).map(([nome, ...campos]) => `<div class="fx ${cls}"><span>${nome}</span>${campos.join('')}</div>`).join('')}</div>`;
    } else if (sec.mercado) {
      h += `<div class="seg seg-2" role="radiogroup" aria-label="Tipo de faixa">
        <button type="button" role="radio" data-aba="foto" aria-checked="${abaMercado === 'foto'}">Foto</button>
        <button type="button" role="radio" data-aba="video" aria-checked="${abaMercado === 'video'}">Vídeo</button></div>
        <p class="dica">Belém, capital do Pará, em R$. Outros estados e portes usam um fator sobre estes valores. Estimativas de 23/12/2026 (foto) e 04/12/2026 (vídeo): corrija quando pesquisar concorrentes.</p>`;
      if (abaMercado === 'foto') {
        h += `<div class="cartao tabela-faixas"><div class="fx fx-cab"><span>Serviço</span><span>Mín.</span><span>Máx.</span></div>
          ${SERVICOS.map((s) => `<div class="fx"><span>${esc(s.nome)}</span>${inp(`mercado.${s.id}.0`, s.nome + ' mínimo')}${inp(`mercado.${s.id}.1`, s.nome + ' máximo')}</div>`).join('')}</div>`;
      } else {
        h += `<div class="cartao tabela-faixas"><div class="fx fx-cab"><span>Entrega (cada)</span><span>Mín.</span><span>Máx.</span></div>
          ${VIDEOS.map((v) => `<div class="fx"><span>${esc(v.nome)}</span>${inp(`videos.${v.id}.mercado.0`, v.nome + ' mínimo')}${inp(`videos.${v.id}.mercado.1`, v.nome + ' máximo')}</div>`).join('')}</div>`;
      }
    }
    return h;
  }

  /* ---------- Menu ---------- */
  const semAcento = (t) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const visivel = (sec) => !sec.visivel || sec.visivel(Config.get());
  // a busca olha o nome da página e o dos campos dentro dela
  const indice = (sec) => semAcento([sec.titulo, sec.busca || '', ...(sec.campos || []).map((f) => f.rot), ...(sec.lista ? itensDe(sec).map((x) => String(x.nome ?? '')) : [])].join(' '));

  function linhaNav(href, titulo, sub, icone, extra = '') {
    return `<a class="item-nav" href="${esc(href)}"${extra}>${icone ? `<span class="in-icone">${svg(icone)}</span>` : ''}
      <span class="in-txt">${esc(titulo)}<small>${esc(sub)}</small></span>${SETA}</a>`;
  }

  function renderMenu() {
    const c = Config.get();
    const busca = semAcento($('cfgBusca').value.trim());
    let h = GRUPOS.map((g) => {
      const secs = g.secoes.filter((s) => visivel(s) && (!busca || indice(s).includes(busca)));
      return secs.length ? `<section class="cfg-grupo"><h2>${g.titulo}</h2><div class="cartao lista-nav">${secs.map((s) =>
        linhaNav(`#config/${s.id}`, s.titulo, s.resumo(c), s.icone, ` data-sec="${s.id}"${s === atual ? ' aria-current="page"' : ''}`)).join('')}</div></section>` : '';
    }).join('');
    if (busca) {
      const achados = Pacotes.busca((t) => semAcento(t).includes(busca));
      if (achados.length) h += `<section class="cfg-grupo"><h2>Pacotes encontrados</h2><div class="cartao lista-nav">${achados.map((a) => linhaNav(a.href, a.titulo, a.sub)).join('')}</div></section>`;
    }
    $('cfgLista').innerHTML = h || '<p class="dica">Nada encontrado com esse nome.</p>';
    avisos();
  }

  // Linhas do menu que pedem atenção
  function avisos() {
    [['versao', versao.nova], ['nuvem', Nuvem.atencao()]].forEach(([id, v]) => {
      const el = document.querySelector(`#cfgLista [data-sec="${id}"]`);
      if (el) el.classList.toggle('novidade', v);
    });
  }

  function atualizaResumos() {
    const c = Config.get();
    document.querySelectorAll('#cfgLista [data-sec]').forEach((el) => { el.querySelector('small').textContent = SECOES.find((s) => s.id === el.dataset.sec).resumo(c); });
    avisos();
  }

  /* ---------- Página ---------- */
  const renderSecao = () => { $('cfgSecao').innerHTML = corpo(atual, Config.get()); atualizaResumos(); };

  // Fecha um corpo com animação e tira do HTML no fim. Inerte, para não receber toque nem edição.
  function recolhe(corpoEl) {
    if (!corpoEl) return Promise.resolve();
    corpoEl.inert = true;
    return Anima.altura(corpoEl, false).then(() => corpoEl.remove());
  }

  // Abre ou fecha um item da lista (um por vez)
  function alternaItem(sec, i) {
    const itens = document.querySelectorAll('#cfgSecao .item');
    const marca = (el, abre) => { el.classList.toggle('aberto', abre); el.querySelector('.item-cab').setAttribute('aria-expanded', abre); };
    const topo = itens[i].getBoundingClientRect().top;
    const passos = [];
    if (aberto >= 0 && itens[aberto]) { marca(itens[aberto], false); passos.push(recolhe(itens[aberto].querySelector('.item-corpo:not([inert])'))); }
    aberto = aberto === i ? -1 : i;
    if (aberto >= 0) {
      itens[i].querySelectorAll('.item-corpo').forEach((el) => el.remove());
      marca(itens[i], true);
      itens[i].insertAdjacentHTML('beforeend', itemCorpo(sec, i));
      passos.push(Anima.altura(itens[i].querySelector('.item-corpo'), true));
    }
    Anima.segura(itens[i], topo, Promise.all(passos));
  }

  /* Entrada na tela, com o caminho depois de #config. Sem caminho, o celular mostra o menu e a tela
     larga mostra o menu com a primeira página. Devolve a altura da rolagem. */
  let noMenu = false;
  let rolagemMenu = 0;
  function guardaRolagem() { if (noMenu) rolagemMenu = window.scrollY; }
  function mostra([id, ...resto]) {
    const sec = SECOES.find((s) => s.id === id && visivel(s));
    const voltando = !sec && !noMenu;
    noMenu = !sec;
    atual = sec || SECOES[0];
    aberto = -1;
    const pag = atual.pacotes ? Pacotes.pagina(sec ? resto : []) : { titulo: atual.titulo, html: atual.estatica ? '' : corpo(atual, Config.get()) };
    $('vConfig').classList.toggle('dentro', !!sec);
    $('cfgTitulo').textContent = pag.titulo;
    $('cfgVolta').href = pag.volta || '#config';
    $('cfgVolta').classList.toggle('raiz', !pag.volta);
    $('cfgSecao').innerHTML = pag.html;
    SECOES.filter((s) => s.estatica).forEach((s) => { $(s.estatica).hidden = s !== atual; });
    $('cfgSalvo').hidden = true;
    renderMenu();
    if (atual.id === 'nuvem') Nuvem.abriu();
    Anima.surge($('cfgSecao'));
    return voltando ? rolagemMenu : 0;
  }

  let salvoTimer;
  function salvou() {
    atualizaResumos();
    const el = $('cfgSalvo');
    el.hidden = false;
    clearTimeout(salvoTimer);
    salvoTimer = setTimeout(() => { el.hidden = true; }, 2000);
  }

  function atualizaItem(sec, i) {
    const item = itensDe(sec)[i]; if (!item) return;
    const l = sec.linha(item);
    const q = (a) => document.querySelector(`#cfgSecao [${a}="${i}"]`);
    q('data-nome').textContent = item.nome;
    q('data-sub').textContent = l.sub; q('data-sub').hidden = !l.sub;
    q('data-val').textContent = l.val;
    const tot = document.querySelector('#cfgSecao [data-total]');
    if (tot) tot.textContent = sec.resumo(Config.get());
  }

  function liga() {
    $('cfgBusca').addEventListener('input', renderMenu);
    const box = $('cfgSecao');
    box.addEventListener('input', (e) => {
      const el = e.target; const p = el.dataset.p; if (!p) return;
      if (el.dataset.texto) Config.grava(p, el.value);
      else {
        const v = el.value === '' ? null : parseFloat(el.value) / (+el.dataset.esc || 1);
        if (Number.isNaN(v) || !Config.aceita(p, v)) return;   // vazio ou inválido: mantém o último valor
        Config.grava(p, v);
      }
      if (atual.lista) atualizaItem(atual, +p.slice(atual.lista.length + 1).split('.')[0]);
      salvou();
    });
    // Ao sair de um campo recusado, mostra de novo o valor que está valendo.
    box.addEventListener('change', (e) => {
      const el = e.target; const p = el.dataset.p; if (!p || el.dataset.texto) return;
      const k = +el.dataset.esc || 1;
      const v = el.value === '' ? null : parseFloat(el.value) / k;
      if (Config.aceita(p, v)) return;
      const atualV = Config.le(p);
      el.value = atualV == null ? '' : arred(atualV * k);
    });
    box.addEventListener('click', (e) => {
      const sec = atual;
      const ab = e.target.closest('[data-abre]');
      if (ab) { alternaItem(sec, +ab.dataset.abre); return; }
      if (e.target.closest('[data-add]')) {
        if (sec.lista.startsWith('tabela.')) Config.garanteTabela();
        Config.adiciona(sec.lista, sec.novo());
        aberto = itensDe(sec).length - 1; renderMenu(); renderSecao();
        const nome = box.querySelector('.item.aberto input[data-texto]');
        if (nome) { nome.focus(); nome.select(); }
        const novo = box.querySelector('.item.aberto');
        Anima.altura(novo, true).then(() => novo.scrollIntoView({ block: 'nearest' }));
        return;
      }
      const del = e.target.closest('[data-del]');
      if (del) {
        const item = del.closest('.item');
        Config.remove(sec.lista, +del.dataset.del); aberto = -1;
        box.inert = true;   // os números das linhas mudaram: nada de toque até redesenhar
        Anima.altura(item, false).then(() => {
          box.inert = false;
          if (atual === sec) renderSecao();
        });
        return;
      }
      const aba = e.target.closest('[data-aba]');
      if (aba) { abaMercado = aba.dataset.aba; renderSecao(); Anima.surge(box.querySelector('.tabela-faixas')); }
    });
    Pacotes.liga(box);

    $('cfgExportar').addEventListener('click', () => {
      const blob = new Blob([Config.exporta()], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `calculadora-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      status('Backup salvo.');
    });
    $('cfgImportar').addEventListener('change', async (e) => {
      const f = e.target.files[0]; if (!f) return;
      try {
        const texto = await f.text();
        let dados = {};
        try { dados = JSON.parse(texto) || {}; } catch (err) { throw new Error('Não foi possível ler o arquivo.'); }
        const trocaTabela = dados.tipo === 'parcial' && dados.config && dados.config.tabela;
        if (!trocaTabela || !Config.temEdicao() || confirm('Este arquivo troca os pacotes da tabela, e você mudou alguns neste aparelho. Essas mudanças serão perdidas; os pacotes que você criou ficam. Continuar?')) {
          Nuvem.guardaAntes();
          const parcial = Config.importa(texto);
          renderMenu();
          status(parcial ? 'Tabela carregada. O resto das configurações e os pacotes que você criou ficaram como estavam.' : 'Backup carregado.');
        }
      } catch (err) { status(err.message || 'Não foi possível ler o arquivo.', true); }
      e.target.value = '';
    });
    $('cfgRestaurar').addEventListener('click', () => {
      if (!confirm(Nuvem.ligada()
        ? 'Voltar todas as configurações para os valores padrão, em todos os aparelhos ligados à sua conta? A versão atual fica guardada no histórico da Sincronização. Para mudar só este aparelho, saia da conta antes.'
        : 'Voltar todas as configurações para os valores padrão? O que você mudou será perdido, inclusive os pacotes (exporte um backup antes, se quiser).')) return;
      Nuvem.guardaAntes();
      Config.restaura(); renderMenu(); status('Padrões restaurados.');
    });
  }

  let statusTimer;
  function status(msg, erro) {
    const el = $('cfgStatus');
    el.textContent = msg; el.classList.toggle('erro', !!erro);
    clearTimeout(statusTimer);
    statusTimer = setTimeout(() => { el.textContent = ''; }, 5000);
  }

  return {
    iniciar() { renderMenu(); liga(); },
    mostra, guardaRolagem, salvou, linhaNav, renderMenu, resumos: atualizaResumos,
    // a versão aparece no menu, para a atualização não ficar escondida na página
    versao(txt, nova) { versao.txt = txt; versao.nova = nova; renderMenu(); },
  };
})();
