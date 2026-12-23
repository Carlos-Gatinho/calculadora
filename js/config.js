/* Configurações: valores editáveis, salvos no aparelho, com backup em arquivo.
   Os padrões vêm de dados.js; o que você muda fica por cima deles. */
const Config = (() => {
  'use strict';
  const CHAVE = 'calc-cg-config-v1';
  const clone = (o) => JSON.parse(JSON.stringify(o));

  function padrao() {
    return clone({
      ...PADRAO,
      atalhos: ATALHOS,
      mercado: Object.fromEntries(SERVICOS.map((s) => [s.id, s.mercado])),
      videos: Object.fromEntries(VIDEOS.map((v) => [v.id, { valor: null, edicao: v.edicao, mercado: v.mercado }])),
    });
  }

  // Listas são trocadas inteiras; objetos são mesclados campo a campo.
  function mescla(base, salvo) {
    Object.keys(salvo || {}).forEach((k) => {
      const v = salvo[k];
      if (Array.isArray(v)) base[k] = v;
      else if (v && typeof v === 'object' && base[k] && typeof base[k] === 'object' && !Array.isArray(base[k])) mescla(base[k], v);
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
  // podem ficar em branco: aí vale a margem padrão, ou o cálculo pelas horas
  const OPCIONAL = /^(margens\.\w+|videos\.\w+\.valor)$/;
  const PRECO_TABELA = /^tabela\.(servicos\.\d+\.pacotes|extras)\.\d+\.preco(Cartao|Pix)$/;
  function limite(path) {
    const ks = path.split('.');
    if (PRECO_TABELA.test(path)) return [1];
    if (OPCIONAL.test(path)) return ks[0] === 'margens' ? [0, 80] : [1];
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
      && t.servicos.every((s) => s && typeof s.id === 'string' && Array.isArray(s.pacotes) && s.pacotes.length > 0 && s.pacotes.every(preco));
  }
  // Conserta números inválidos que já estavam salvos ou vieram de um backup.
  function conserta(c) {
    const p = padrao();
    if (!tabelaValida(c.tabela)) c.tabela = null;
    const tx = c.pagamento.taxas;
    if (!Array.isArray(tx) || tx.length !== p.pagamento.taxas.length) c.pagamento.taxas = p.pagamento.taxas;
    Object.keys(LIMITES).forEach((k) => { if (!aceita(k, lePath(c, k))) gravaPath(c, k, lePath(p, k)); });
    [...SERVICOS.map((s) => `margens.${s.id}`), ...VIDEOS.map((v) => `videos.${v.id}.valor`)].forEach((k) => {
      const v = lePath(c, k);
      if (v !== undefined && !aceita(k, v)) gravaPath(c, k, lePath(p, k) ?? null);
    });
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

  return {
    get: () => cfg,
    semestre, margemDe,
    // pacotes com preço fixo de um serviço, se houver tabela neste aparelho
    tabelaDe: (s) => (cfg.tabela && cfg.tabela.servicos.find((x) => x.id === (s.tabela || s.id))) || null,
    aceita,
    le: (path) => lePath(cfg, path),
    grava(path, val) { gravaPath(cfg, path, val); salva(); },
    adiciona(lista, item) { cfg[lista].push(item); salva(); },
    remove(lista, i) { cfg[lista].splice(i, 1); salva(); },
    restaura() { cfg = padrao(); try { localStorage.removeItem(CHAVE); } catch (e) { /* ok */ } avisa(); },
    exporta: () => JSON.stringify({ app: 'calculadora-carlos-gatinho', versao: 1, data: new Date().toISOString(), config: cfg }, null, 2),
    importa(texto) {
      const dados = JSON.parse(texto);
      const c = dados.config || dados;
      if (!c || typeof c !== 'object' || !(c.hora || c.atalhos || c.horaDesign || c.tabela)) throw new Error('Arquivo não parece um backup desta calculadora.');
      if (c.tabela && !tabelaValida(c.tabela)) throw new Error('A tabela de pacotes do arquivo está incompleta. Nada foi mudado.');
      // arquivo parcial (a tabela do ano) entra por cima do que já está no aparelho
      const parcial = dados.tipo === 'parcial';
      const tabela = cfg.tabela;
      cfg = conserta(mescla(parcial ? clone(cfg) : padrao(), atualiza(c)));
      if (!cfg.tabela) cfg.tabela = tabela;   // backup de antes da tabela não a apaga
      salva();
      return parcial;
    },
    on: (fn) => ouvintes.push(fn),
  };
})();

/* ---------- Tela de Configurações ----------
   Cada tópico abre e fecha no lugar, um por vez. #config/<tópico> já abre naquele tópico. */
const TelaConfig = (() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const brl = (v) => 'R$ ' + Math.round(v).toLocaleString('pt-BR');
  const esc = (t) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const arred = (v) => Math.round(v * 100) / 100;
  const meses = (n) => `${n} ${+n === 1 ? 'mês' : 'meses'}`;
  const SETA = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
  const CHECK = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7"/></svg>';

  // quanto uma unidade de vídeo soma no preço quando é cobrada pelas horas, com a margem padrão
  const valorPorHoras = (c, x) => Math.round(((x.edicao * c.hora[Config.semestre()] * (1 + c.margem / 100)) / (1 - c.imposto / 100)) * (1 - c.pagamento.pixDesconto / 100));
  const inp = (p, rot, step = 10, dica = '') => `<input type="number" inputmode="decimal" step="${step}" data-p="${p}" data-esc="1" value="${esc(Config.le(p) ?? '')}" placeholder="${esc(dica)}" aria-label="${esc(rot)}">`;

  const SECOES = [
    {
      id: 'pacotes', titulo: 'Pacotes com preço fixo',
      resumo: (c) => (c.tabela ? `tabela ${c.tabela.vigencia || ''} · ${c.tabela.servicos.length} serviços` : 'nenhuma tabela neste aparelho'),
      dica: (c) => (c.tabela
        ? 'Só neste aparelho e nos seus backups: nada daqui vai para o site. Cartão é o total em até ' + (+(c.tabela.pagamento || {}).parcelasMax || 3) + 'x.'
        : 'Os preços não ficam no site, que é público. Importe o seu arquivo pessoal da tabela em Backup, no fim desta tela. Sem ele, o app calcula pelas horas.'),
      vazio: (c) => !c.tabela,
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
      id: 'regras', titulo: 'Sua hora e regras',
      resumo: (c) => `1º sem. ${brl(c.hora.s1)}/h · 2º sem. ${brl(c.hora.s2)}/h`,
      dica: 'A hora troca sozinha pela data: a do 1º semestre até junho, a do 2º a partir de julho.',
      campos: [
        { p: 'hora.s1', rot: 'Hora no 1º semestre (R$)' },
        { p: 'hora.s2', rot: 'Hora no 2º semestre (R$)' },
        { p: 'horaDesign', rot: 'Hora de design (R$, para comparar)', largo: true },
        { p: 'piso', rot: 'Piso por trabalho (R$)' },
        { p: 'trabalhosMes', rot: 'Trabalhos por mês' },
        { p: 'atendimentoEntrega', rot: 'Atendimento + entrega (h)', step: 0.5 },
        { p: 'imposto', rot: 'Imposto padrão (%)' },
        { p: 'margem', rot: 'Margem padrão (%)', step: 5 },
      ],
    },
    {
      id: 'fixos', titulo: 'Custos fixos mensais', lista: 'fixos',
      colunas: [{ k: 'nome', rot: 'Item', texto: true }, { k: 'mensal', rot: 'R$ por mês' }],
      novo: { nome: 'Novo custo', mensal: 0 },
      linha: (x) => ({ sub: '', val: `${brl(+x.mensal || 0)}/mês` }),
      totalRot: 'Custos fixos',
      resumo: (c) => { const t = c.fixos.reduce((a, f) => a + (+f.mensal || 0), 0); return `${brl(t)}/mês · ${brl(t / c.trabalhosMes)} por trabalho`; },
    },
    {
      id: 'equip', titulo: 'Equipamentos', lista: 'equipamentos',
      colunas: [{ k: 'nome', rot: 'Equipamento', texto: true }, { k: 'valor', rot: 'Valor (R$)' }, { k: 'vidaMeses', rot: 'Vida útil (meses)' }],
      novo: { nome: 'Novo equipamento', valor: 0, vidaMeses: 48 },
      dica: 'Valor vazio deixa o item fora da conta. Compra feita do fundo vem para cá.',
      linha: (x) => (x.valor ? { sub: `${brl(x.valor)} · ${meses(x.vidaMeses || 1)}`, val: `${brl(x.valor / (x.vidaMeses || 1))}/mês` } : { sub: 'sem valor: fora da conta', val: '—' }),
      totalRot: 'Depreciação',
      resumo: (c) => { const t = c.equipamentos.reduce((a, e) => a + (e.valor ? e.valor / (e.vidaMeses || 1) : 0), 0); return `${brl(t)}/mês · ${brl(t / c.trabalhosMes)} por trabalho`; },
    },
    {
      id: 'compras', titulo: 'Compras planejadas', lista: 'compras',
      colunas: [{ k: 'nome', rot: 'Compra', texto: true }, { k: 'valor', rot: 'Valor (R$)' }, { k: 'meses', rot: 'Meses para pagar' }],
      novo: { nome: 'Nova compra', valor: 0, meses: 12 },
      dica: 'Use o número de parcelas sem juros (ou os meses até juntar o valor). Depois de comprado, mova o item para Equipamentos.',
      linha: (x) => (x.valor ? { sub: `${brl(x.valor)} · ${meses(x.meses || 1)}`, val: `${brl(x.valor / (x.meses || 1))}/mês` } : { sub: 'sem valor: fora da conta', val: '—' }),
      totalRot: 'Fundo de equipamentos',
      resumo: (c) => { const t = c.compras.reduce((a, x) => a + (x.valor ? x.valor / (x.meses || 1) : 0), 0); return `${brl(t)}/mês · ${brl(t / c.trabalhosMes)} por trabalho`; },
    },
    {
      id: 'uber', titulo: 'Uber / 99',
      resumo: (c) => `${brl(c.uber.base)} + R$ ${String(c.uber.porKm).replace('.', ',')}/km + R$ ${String(c.uber.porMin).replace('.', ',')}/min`,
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
      id: 'atalhos', titulo: 'Atalhos de distância', lista: 'atalhos',
      colunas: [{ k: 'nome', rot: 'Lugar', texto: true }, { k: 'km', rot: 'km (só ida)' }],
      novo: { nome: 'Novo lugar', km: 10 },
      dica: 'Distância de casa até o local, só a ida.',
      linha: (x) => ({ sub: '', val: `${+x.km || 0} km` }),
      resumo: (c) => `${c.atalhos.length} ${c.atalhos.length === 1 ? 'lugar' : 'lugares'}`,
    },
    {
      id: 'margens', titulo: 'Margem por serviço',
      resumo: (c) => [`padrão ${c.margem}%`, ...SERVICOS.filter((s) => Config.margemDe(c, s.id) !== c.margem).map((s) => `${s.nome} ${Config.margemDe(c, s.id)}%`)].join(' · '),
      dica: 'Em branco, o serviço usa a margem padrão (em cinza), que fica em Sua hora e regras.',
      tabela: { cls: 'fx-2', cab: ['Serviço', 'Margem (%)'], linhas: (c) => SERVICOS.map((s) => [esc(s.nome), inp(`margens.${s.id}`, `Margem de ${s.nome}`, 5, c.margem)]) },
    },
    {
      id: 'videos', titulo: 'Vídeos',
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
    { id: 'mercado', titulo: 'Faixas de mercado', mercado: true, resumo: () => 'mín. e máx. por serviço, Belém' },
    {
      id: 'pag', titulo: 'Foto extra e pagamento',
      dica: 'Taxas da InfinitePay, repassadas ao cliente. Nos pacotes com preço fixo, até 3x vale o preço da tabela.',
      resumo: (c) => `extra R$ ${c.fotoExtra.valor} · Pix −${c.pagamento.pixDesconto}% · sinal ${c.pagamento.sinal}%`,
      campos: [
        { p: 'fotoExtra.valor', rot: 'Foto extra (R$)' },
        { p: 'fotoExtra.lote', rot: 'Desconto a partir de (fotos)' },
        { p: 'fotoExtra.valorLote', rot: 'Foto extra no lote (R$)' },
        { p: 'pagamento.pixDesconto', rot: 'Desconto no Pix (%)' },
        { p: 'pagamento.sinal', rot: 'Sinal (%)', step: 5 },
        { p: 'pagamento.maxParcelas', rot: 'Máximo de parcelas' },
        ...PADRAO.pagamento.taxas.map((_, i) => ({ p: `pagamento.taxas.${i}`, rot: `Taxa em ${i + 1}x (%)`, step: 0.01 })),
      ],
    },
  ];

  let atual = null;       // tópico aberto (null = todos fechados)
  let aberto = -1;        // item aberto numa lista
  let abaMercado = 'foto';

  function campoNum(p, rot, valor, step = 1, escala = 1, largo = false) {
    const v = valor == null || valor === '' ? '' : arred(valor * escala);
    return `<label class="campo${largo ? ' largo' : ''}"><span>${rot}</span><input type="number" inputmode="decimal" step="${step}" data-p="${p}" data-esc="${escala}" value="${v}"></label>`;
  }

  function itemHtml(sec, item, i) {
    const l = sec.linha(item);
    const cab = `<button type="button" class="item-cab" data-abre="${i}" aria-expanded="${i === aberto}">
      <span class="in-txt"><span data-nome="${i}">${esc(item.nome)}</span><small data-sub="${i}"${l.sub ? '' : ' hidden'}>${esc(l.sub)}</small></span>
      <b data-val="${i}">${esc(l.val)}</b></button>`;
    return `<div class="item${i === aberto ? ' aberto' : ''}">${cab}${i === aberto ? itemCorpo(sec, item, i) : ''}</div>`;
  }

  function itemCorpo(sec, item, i) {
    const campos = sec.colunas.map((col) => {
      const p = `${sec.lista}.${i}.${col.k}`;
      if (col.texto) return `<label class="campo largo"><span>${col.rot}</span><input type="text" data-p="${p}" data-texto="1" value="${esc(item[col.k])}"></label>`;
      return campoNum(p, col.rot, item[col.k], 'any');
    });
    const nome = campos.shift();
    return `<div class="item-corpo">${nome}<div class="grupo">${campos.join('')}</div>
      <div class="rodape-item"><button type="button" class="link perigo" data-del="${i}">Remover</button></div></div>`;
  }

  function corpo(sec, c) {
    const dica = typeof sec.dica === 'function' ? sec.dica(c) : sec.dica;
    let h = dica ? `<p class="dica">${esc(dica)}</p>` : '';
    if (sec.vazio && sec.vazio(c)) return h;
    if (sec.campos) {
      h += `<div class="cartao"><div class="grupo">${sec.campos.map((f) => campoNum(f.p, f.rot, Config.le(f.p), f.step, f.escala, f.largo)).join('')}</div></div>`;
    } else if (sec.lista) {
      if (sec.totalRot) h += `<div class="total-cfg"><span>${sec.totalRot}</span><b data-total="1">${sec.resumo(c)}</b></div>`;
      h += `<div class="cartao lista-itens">${c[sec.lista].map((it, i) => itemHtml(sec, it, i)).join('') || '<p class="dica vazio">Nenhum item ainda.</p>'}</div>`;
      h += `<button type="button" class="btn-add" data-add="1">+ Adicionar</button>`;
    } else if (sec.tabela) {
      const { cls, cab, linhas } = sec.tabela;
      h += `<div class="cartao tabela-faixas"><div class="fx ${cls} fx-cab">${cab.map((t) => `<span>${t}</span>`).join('')}</div>
        ${linhas(c).map(([nome, ...campos]) => `<div class="fx ${cls}"><span>${nome}</span>${campos.join('')}</div>`).join('')}</div>`;
    } else if (sec.mercado) {
      h += `<div class="seg seg-2" role="radiogroup" aria-label="Tipo de faixa">
        <button type="button" role="radio" data-aba="foto" aria-checked="${abaMercado === 'foto'}">Foto</button>
        <button type="button" role="radio" data-aba="video" aria-checked="${abaMercado === 'video'}">Vídeo</button></div>
        <p class="dica">Belém, capital do Pará, em R$. Outros estados e portes usam um fator sobre estes valores. Estimativa de 04/12/2026: corrija quando pesquisar concorrentes.</p>`;
      if (abaMercado === 'foto') {
        h += `<div class="cartao tabela-faixas"><div class="fx fx-cab"><span>Serviço</span><span>Mín.</span><span>Máx.</span></div>
          ${SERVICOS.map((s) => `<div class="fx"><span>${esc(s.nome)}</span>${inp(`mercado.${s.id}.0`, s.nome + ' mínimo')}${inp(`mercado.${s.id}.1`, s.nome + ' máximo')}</div>`).join('')}</div>`;
      } else {
        h += `<div class="cartao tabela-faixas"><div class="fx fx-cab"><span>Entrega (cada)</span><span>Mín.</span><span>Máx.</span></div>
          ${VIDEOS.map((v) => `<div class="fx"><span>${esc(v.nome)}</span>${inp(`videos.${v.id}.mercado.0`, v.nome + ' mínimo')}${inp(`videos.${v.id}.mercado.1`, v.nome + ' máximo')}</div>`).join('')}</div>`;
      }
    }
    return h + `<p class="salvo" id="cfgSalvo" hidden>${CHECK} Salvo neste aparelho</p>`;
  }

  function renderLista() {
    const c = Config.get();
    $('cfgLista').innerHTML = SECOES.map((sec) => {
      const abre = sec.id === atual;
      return `<div class="topico${abre ? ' aberto' : ''}">
        <h2><button type="button" class="item-nav" data-sec="${sec.id}" aria-expanded="${abre}">
          <span class="in-txt">${sec.titulo}<small data-resumo="${sec.id}">${esc(sec.resumo(c))}</small></span>${SETA}</button></h2>
        ${abre ? `<div class="topico-corpo" id="cfgSecao">${corpo(sec, c)}</div>` : ''}</div>`;
    }).join('');
  }

  function atualizaResumos() {
    const c = Config.get();
    SECOES.forEach((sec) => { document.querySelector(`#cfgLista [data-resumo="${sec.id}"]`).textContent = sec.resumo(c); });
  }

  function renderSecao() {
    const sec = SECOES.find((s) => s.id === atual);
    if (!sec) return;
    $('cfgSecao').innerHTML = corpo(sec, Config.get());
    atualizaResumos();
  }

  const botao = (id) => document.querySelector(`#cfgLista [data-sec="${id}"]`);

  // Fecha um corpo com animação e tira do HTML no fim. Sem id e inerte, para não receber toque nem edição.
  function recolhe(corpoEl) {
    if (!corpoEl) return Promise.resolve();
    corpoEl.inert = true;
    [corpoEl, ...corpoEl.querySelectorAll('[id]')].forEach((el) => el.removeAttribute('id'));
    return Anima.altura(corpoEl, false).then(() => corpoEl.remove());
  }

  // Abre ou fecha um tópico sem tirar do lugar a linha tocada.
  function alterna(id) {
    const btn = botao(id);
    const topo = btn.getBoundingClientRect().top;
    const marca = (b, abre) => { b.setAttribute('aria-expanded', abre); b.closest('.topico').classList.toggle('aberto', abre); };
    const passos = [];
    const antigo = atual;
    if (antigo) { marca(botao(antigo), false); passos.push(recolhe($('cfgSecao'))); }
    atual = antigo === id ? null : id;
    aberto = -1;
    if (atual) {
      const topico = btn.closest('.topico');
      const resto = topico.querySelector('.topico-corpo'); if (resto) resto.remove();   // ainda estava fechando
      marca(btn, true);
      const novo = document.createElement('div');
      novo.className = 'topico-corpo';
      novo.id = 'cfgSecao';
      topico.append(novo);
      renderSecao();
      passos.push(Anima.altura(novo, true));
    }
    Anima.segura(btn, topo, Promise.all(passos));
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
      itens[i].insertAdjacentHTML('beforeend', itemCorpo(sec, Config.get()[sec.lista][i], i));
      passos.push(Anima.altura(itens[i].querySelector('.item-corpo'), true));
    }
    Anima.segura(itens[i], topo, Promise.all(passos));
  }

  // Entrada na tela: tudo fechado, ou já no tópico do endereço
  function mostra(id) {
    atual = SECOES.some((s) => s.id === id) ? id : null;
    aberto = -1;
    renderLista();
    if (atual) requestAnimationFrame(() => botao(id).scrollIntoView({ block: 'start' }));
  }

  let salvoTimer;
  function avisaSalvo() {
    const el = $('cfgSalvo'); if (!el) return;
    el.hidden = false;
    clearTimeout(salvoTimer);
    salvoTimer = setTimeout(() => { el.hidden = true; }, 2000);
  }

  function atualizaItem(sec, i) {
    const item = Config.get()[sec.lista][i]; if (!item) return;
    const l = sec.linha(item);
    const q = (a) => document.querySelector(`#cfgSecao [${a}="${i}"]`);
    q('data-nome').textContent = item.nome;
    q('data-sub').textContent = l.sub; q('data-sub').hidden = !l.sub;
    q('data-val').textContent = l.val;
    const tot = document.querySelector('#cfgSecao [data-total]');
    if (tot) tot.textContent = sec.resumo(Config.get());
  }

  function liga() {
    const box = $('cfgLista');
    box.addEventListener('input', (e) => {
      const el = e.target; const p = el.dataset.p; if (!p) return;
      if (el.dataset.texto) Config.grava(p, el.value);
      else {
        const v = el.value === '' ? null : parseFloat(el.value) / (+el.dataset.esc || 1);
        if (Number.isNaN(v) || !Config.aceita(p, v)) return;   // vazio ou inválido: mantém o último valor
        Config.grava(p, v);
      }
      const sec = SECOES.find((s) => s.id === atual);
      if (sec && sec.lista) atualizaItem(sec, +p.split('.')[1]);
      atualizaResumos();
      avisaSalvo();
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
      const topico = e.target.closest('[data-sec]');
      if (topico) { alterna(topico.dataset.sec); return; }
      const sec = SECOES.find((s) => s.id === atual); if (!sec) return;
      const ab = e.target.closest('[data-abre]');
      if (ab) { alternaItem(sec, +ab.dataset.abre); return; }
      if (e.target.closest('[data-add]')) {
        Config.adiciona(sec.lista, { ...sec.novo });
        aberto = Config.get()[sec.lista].length - 1; renderSecao();
        const nome = box.querySelector('.item.aberto input[data-texto]');
        if (nome) { nome.focus(); nome.select(); }
        const novo = box.querySelector('.item.aberto');
        Anima.altura(novo, true).then(() => novo.scrollIntoView({ block: 'nearest' }));
        return;
      }
      const del = e.target.closest('[data-del]');
      if (del) {
        const corpoEl = $('cfgSecao');
        const item = del.closest('.item');
        Config.remove(sec.lista, +del.dataset.del); aberto = -1;
        corpoEl.inert = true;   // os números das linhas mudaram: nada de toque até redesenhar
        Anima.altura(item, false).then(() => {
          item.remove();
          if ($('cfgSecao') === corpoEl) { corpoEl.inert = false; renderSecao(); }
        });
        return;
      }
      const aba = e.target.closest('[data-aba]');
      if (aba) { abaMercado = aba.dataset.aba; renderSecao(); Anima.surge(box.querySelector('.tabela-faixas')); }
    });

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
      try { const parcial = Config.importa(await f.text()); renderLista(); status(parcial ? 'Tabela carregada. O resto das configurações ficou como estava.' : 'Backup carregado.'); } catch (err) { status(err.message || 'Não foi possível ler o arquivo.', true); }
      e.target.value = '';
    });
    $('cfgRestaurar').addEventListener('click', () => {
      if (!confirm('Voltar todas as configurações para os valores padrão? O que você mudou será perdido, inclusive a tabela de pacotes (exporte um backup antes, se quiser).')) return;
      Config.restaura(); renderLista(); status('Padrões restaurados.');
    });
  }

  function status(msg, erro) {
    const el = $('cfgStatus');
    el.textContent = msg; el.classList.toggle('erro', !!erro);
    setTimeout(() => { el.textContent = ''; }, 3000);
  }

  return { iniciar() { renderLista(); liga(); }, mostra };
})();
