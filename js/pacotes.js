/* Pacotes: páginas de Configurações > Pacotes (lista por serviço, pacote e pacote novo).
   Preço fixo mora em Config.tabela, por id; sob medida, em Config.pacotesHoras, pela posição.
   Nada daqui vai para o site: os pacotes ficam no aparelho e nos backups. */
const Pacotes = (() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const { brl, esc } = Texto;
  const num = (v) => v.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
  const C = () => Config.get();
  const servicoDe = (id) => SERVICOS.find((s) => s.id === id);
  const fixosDe = (s) => (Config.servicoTabela(s) || { pacotes: [] }).pacotes;
  const total = () => SERVICOS.reduce((t, s) => t + fixosDe(s).length, 0);

  /* ---------- Texto do que vem no pacote ----------
     O texto é livre, mas acompanha os números: mudou para 40 fotos, "30 fotos" vira "40 fotos". */
  const plural = (n, um, varios) => `${n} ${+n === 1 ? um : varios}`;
  const ITENS = {
    fotos: { re: /\d+ fotos?\b/i, txt: (n) => plural(n, 'foto', 'fotos') },
    looks: { re: /\d+ looks?\b/i, txt: (n) => plural(n, 'look', 'looks') },
    locais: { re: /(?:até )?\d+ (?:local|locais)\b(?: próximos)?/i, txt: (n) => plural(n, 'local', 'locais') },
    itensAte: { re: /até \d+ pratos ou produtos/i, txt: (n) => `até ${n} pratos ou produtos` },
    reels: { re: /\d+ reels\b/i, txt: (n) => `${n} reels` },
    curto: { re: /\d+ vídeos? curtos?\b/i, txt: (n) => plural(n, 'vídeo curto', 'vídeos curtos') },
    longo: { re: /\d+ vídeos? longos?\b/i, txt: (n) => plural(n, 'vídeo longo', 'vídeos longos') },
    albumDigital: { re: /álbum digital/i, txt: () => 'álbum digital' },
  };
  const DURACAO = /(\d+) h(?: (\d{2})(?!\d))?(?![a-zà-ú])|(\d+) min\b/i;
  function fmtDur(h) {
    const hh = Math.floor(h + 1e-9), mm = Math.round((h - hh) * 60);
    return !hh ? `${mm} min` : mm ? `${hh} h ${String(mm).padStart(2, '0')}` : `${hh} h`;
  }

  function trocaItem(texto, { re, txt }, v) {
    const achou = texto.match(re);
    if (v) return achou ? texto.replace(re, () => txt(v)) : [texto.trim(), txt(v)].filter(Boolean).join(', ');
    if (!achou) return texto;
    // tira só o pedaço que fala do item; frase maior fica para corrigir à mão
    return texto.split(', ').filter((t) => !(re.test(t) && !t.includes('(') && t.length <= achou[0].length + 12)).join(', ');
  }
  function trocaDuracao(texto, antes, v, cobertura) {
    const m = texto.match(DURACAO);
    const noTexto = m && (m[3] ? +m[3] / 60 : +m[1] + (+m[2] || 0) / 60);
    if (m && Math.abs(noTexto - (antes || 0)) < 0.02) return v ? texto.replace(DURACAO, () => fmtDur(v)) : texto.split(', ').filter((t) => !new RegExp(`^${m[0]}(?: de cobertura)?$`).test(t)).join(', ');
    if (m || antes || !v) return texto;
    return [fmtDur(v) + (cobertura ? ' de cobertura' : ''), texto].filter(Boolean).join(', ');
  }
  // looks e locais de pacotes importados podem estar só no texto
  const valorDe = (p, k) => p[k] ?? (ITENS[k] && k !== 'albumDigital' ? +((String(p.conteudo || '').match(ITENS[k].re) || [''])[0].match(/\d+/) || [0])[0] : null);

  /* ---------- Contas ---------- */
  const horasVideo = (id) => {
    const x = C().tabela && C().tabela.extras.find((e) => VIDEO_DO_EXTRA[e.id] === id);
    return x && x.horasMais ? +x.horasMais : +C().videos[id].edicao;
  };
  const HORAS_ALBUM = 2;
  const porFotoPrevista = (s) => (s.edicaoPorHora || 1) / FOTOS_POR_HORA_EVENTO;

  // Muda um campo do pacote com preço fixo e leva junto o texto e as horas de trabalho
  function aplica(s, p0, k, v) {
    const p = { ...p0, [k]: v };
    const antes = valorDe(p0, k) || 0;
    const dif = (+v || 0) - antes;
    let horas = 0;
    if (k === 'duracaoH') {
      horas = dif;
      if (p0.fotosInternas && antes && v) {
        p.fotosInternas = Math.round((p0.fotosInternas * v) / antes / 10) * 10;
        horas += (p.fotosInternas - p0.fotosInternas) * porFotoPrevista(s);
      }
    } else if (k === 'fotos') horas = (dif * (s.minPorFoto || MIN_POR_FOTO)) / 60;
    else if (k === 'fotosInternas') horas = dif * porFotoPrevista(s);
    else if (k === 'albumDigital') horas = dif * HORAS_ALBUM;
    else if (VIDEOS.some((x) => x.id === k)) horas = dif * horasVideo(k);
    if (horas) p.horasTotais = Math.max(0, Math.round(((+p0.horasTotais || 0) + horas) * 10) / 10);

    ['conteudo', 'textoCliente'].forEach((t) => {
      if (k === t || (t === 'textoCliente' && !p0[t])) return;
      const txt = String(p0[t] || '');
      if (k === 'duracaoH') p[t] = trocaDuracao(txt, p0.duracaoH, v, s.tipo === 'evento');
      else if (ITENS[k]) p[t] = trocaItem(txt, ITENS[k], v);
    });
    return p;
  }

  function custosDe(p) {
    const c = C();
    const k = (c.tabela || {}).custos || {};
    const m = Config.somas();
    const uber = +(k.uberPorVisita ?? 2 * Config.corrida(KM_PADRAO).trecho) * (+p.visitas || 1);
    return uber + +(k.fixoPorTrabalho ?? (m.fixos + m.dep + m.fundo) / Math.max(1, +c.trabalhosMes || 1));
  }
  const sobraDe = (p) => p.precoPix * (1 - C().imposto / 100) - custosDe(p);
  const parcelasTabela = () => +((C().tabela || {}).pagamento || {}).parcelasMax || 3;
  const cartaoMinimo = (pix) => pix / (1 - C().pagamento.taxas[parcelasTabela() - 1] / 100);

  /* ---------- Criar ---------- */
  const novoId = () => `meu-${Date.now().toString(36)}`;
  // Em branco: um pacote simples, com o preço que paga a sua hora e respeita o piso
  function fixoEmBranco(s) {
    const c = C();
    const evento = s.tipo === 'evento';
    let p = { conteudo: '', textoCliente: '', duracaoH: null, fotos: null, fotosInternas: evento ? 100 : null, reels: 0, curto: 0, longo: 0, albumDigital: false, visitas: 1, horasTotais: 2 + (evento ? 100 * porFotoPrevista(s) : 0) };
    p = aplica(s, p, 'duracaoH', evento ? 2 : 1);
    if (!evento) p = aplica(s, p, 'fotos', 10);
    const pix = (p.horasTotais * c.hora[Config.semestre()] + custosDe(p)) / (1 - c.imposto / 100);
    p.precoPix = Math.ceil(Math.max(pix, +c.piso || 0, 10) / 10) * 10;
    p.precoCartao = Math.ceil(cartaoMinimo(p.precoPix) / 10) * 10;
    return p;
  }
  function acheFixo(chave) {
    const [sid, id] = chave.split('/');
    return ((C().tabela || { servicos: [] }).servicos.find((x) => x.id === sid) || { pacotes: [] }).pacotes.find((p) => p.id === id);
  }
  // Devolve o caminho do pacote criado
  function cria({ serv, tipo, nome, base }) {
    const s = servicoDe(serv);
    if (tipo === 'f') {
      const origem = base && acheFixo(base);
      const { inclui, editado, ...p } = JSON.parse(JSON.stringify(origem || fixoEmBranco(s)));
      Object.assign(p, { id: novoId(), criado: true, nome });
      Config.muda(() => Config.garanteServico(s).pacotes.push(p));
      return `#config/pacotes/${serv}/f/${p.id}`;
    }
    const lista = Config.pacotesHoras(s).map((x) => ({ ...x }));
    lista.push({ ...lista[Math.min(lista.length - 1, Math.max(0, +base || 0))], nome });
    Config.muda((c) => { c.pacotesHoras[s.id] = lista; });
    return `#config/pacotes/${serv}/h/${lista.length - 1}`;
  }

  /* ---------- Páginas ---------- */
  let aberta = null;   // pacote na tela: { s, tipo: 'f' | 'h', chave }
  let novo = null;     // formulário do pacote novo
  let foto = null;     // como o pacote estava ao entrar no campo: cada tecla recalcula a partir daqui

  const atual = () => (aberta.tipo === 'f' ? fixosDe(aberta.s).find((p) => p.id === aberta.chave) : Config.pacotesHoras(aberta.s)[aberta.chave]);
  function grava(p) {
    const { s, tipo, chave } = aberta;
    Config.muda((c) => {
      if (tipo === 'f') { const l = fixosDe(s); l[l.findIndex((x) => x.id === chave)] = { ...p, editado: true }; } else {
        const l = Config.pacotesHoras(s).map((x) => ({ ...x }));
        l[chave] = p;
        c.pacotesHoras[s.id] = l;
      }
    });
    TelaConfig.salvou();
  }

  const nav = (linhas) => `<div class="cartao lista-nav">${linhas.join('')}</div>`;
  const descHoras = (s, p) => (s.tipo === 'evento' ? `${fmtDur(p.captacao)} de cobertura · ~${p.fotos} fotos` : `${p.fotos} fotos · ${fmtDur(p.captacao)} de ensaio`);

  function pagina([a, b, d]) {
    aberta = null;
    if (a === 'novo') return paginaNovo(b);
    const s = servicoDe(a);
    if (!s) return paginaServicos();
    if (b === 'f' || b === 'h') {
      aberta = { s, tipo: b, chave: b === 'f' ? d : +d };
      if (atual()) return { titulo: atual().nome, volta: `#config/pacotes/${s.id}`, html: b === 'f' ? htmlFixo(s, atual()) : htmlHoras(s, atual()) };
      aberta = null;
    }
    return paginaServico(s);
  }

  function paginaServicos() {
    const linhas = SERVICOS.map((s) => {
      const f = fixosDe(s).length;
      return TelaConfig.linhaNav(`#config/pacotes/${s.id}`, s.nome, `${f ? `${f} com preço fixo · ` : ''}${Config.pacotesHoras(s).length} sob medida`);
    });
    return {
      titulo: 'Pacotes',
      html: `<p class="dica">Escolha o serviço para mudar fotos, vídeos, itens inclusos e preços. O que você cria aparece na tela inicial, na aba Trabalho.</p>
        <a class="btn btn-largo" href="#config/pacotes/novo">+ Novo pacote</a>
        ${nav(linhas)}
        ${total() ? '' : '<p class="dica">Nenhum pacote com preço fixo neste aparelho. Crie os seus aqui ou importe o arquivo da sua tabela em <a class="link" href="#config/backup">Backup</a>.</p>'}`,
    };
  }

  function paginaServico(s) {
    const t = Config.servicoTabela(s);
    const fixos = fixosDe(s);
    const raiz = `#config/pacotes/${s.id}`;
    return {
      titulo: s.nome,
      volta: '#config/pacotes',
      html: `<h3 class="titulo-sec">Preço fixo</h3>
        ${fixos.length ? nav(fixos.map((p) => TelaConfig.linhaNav(`${raiz}/f/${encodeURIComponent(p.id)}`, p.nome, `${p.conteudo ? p.conteudo + ' · ' : ''}Pix ${brl(p.precoPix)}`))) : '<p class="dica">Nenhum ainda. O preço é o que você definir, sem passar pela conta das horas.</p>'}
        <h3 class="titulo-sec">Sob medida</h3>
        ${nav(Config.pacotesHoras(s).map((p, i) => TelaConfig.linhaNav(`${raiz}/h/${i}`, p.nome, descHoras(s, p))))}
        <p class="dica">O preço sai das suas horas. Os vídeos são escolhidos em cada trabalho, na aba Trabalho.</p>
        <a class="btn btn-largo" href="#config/pacotes/novo/${s.id}">+ Novo pacote</a>
        ${C().pacotesHoras[s.id] ? '<button type="button" class="link" data-acao="padrao">Voltar os sob medida ao padrão</button>' : ''}
        ${t && fixos.length ? `<h3 class="titulo-sec">Observações do serviço</h3><div class="cartao">
          <label class="campo"><span>Na tela inicial, só para você</span><textarea rows="3" data-nota="nota">${esc(t.nota)}</textarea></label>
          <label class="campo"><span>No texto do WhatsApp</span><textarea rows="3" data-nota="notaCliente">${esc(t.notaCliente)}</textarea></label></div>` : ''}`,
      servico: s,
    };
  }

  function paginaNovo(serv) {
    novo = { serv: servicoDe(serv) ? serv : SERVICOS[0].id, tipo: 'f', nome: '', base: '' };
    return {
      titulo: 'Novo pacote',
      volta: servicoDe(serv) ? `#config/pacotes/${serv}` : '#config/pacotes',
      html: `<div class="cartao">
          <label class="campo"><span>Serviço</span><select data-novo="serv">${SERVICOS.map((s) => `<option value="${s.id}"${s.id === novo.serv ? ' selected' : ''}>${esc(s.nome)}</option>`).join('')}</select></label>
          <label class="campo"><span>Nome do pacote</span><input type="text" data-novo="nome" placeholder="Ex.: Premium" autocomplete="off" maxlength="60"></label>
          <div class="campo"><span>Como cobrar</span><div class="seg seg-2" role="radiogroup" aria-label="Como cobrar">
            <button type="button" role="radio" data-tipo="f" aria-checked="true">Preço fixo</button>
            <button type="button" role="radio" data-tipo="h" aria-checked="false">Sob medida</button></div></div>
          <label class="campo"><span>Começar de</span><select data-novo="base" id="novoBase">${opcoesBase()}</select></label>
          <p class="dica" id="novoDica">${dicaNovo()}</p>
        </div>
        <button type="button" class="btn btn-largo" data-acao="criar">Criar pacote</button>
        <p class="status erro" id="novoErro" role="alert"></p>`,
    };
  }
  const dicaNovo = () => (novo.tipo === 'f'
    ? 'Você define o preço no Pix e no cartão. Copiar um pacote traz fotos, vídeos, itens e preço, e você muda o que quiser.'
    : 'O preço é calculado pelas suas horas em cada trabalho.');
  function opcoesBase() {
    const s = servicoDe(novo.serv);
    if (novo.tipo === 'h') { novo.base = '0'; return Config.pacotesHoras(s).map((p, i) => `<option value="${i}">Copiar ${esc(p.nome)}</option>`).join(''); }
    novo.base = '';
    // primeiro os do próprio serviço
    const ordem = [s, ...SERVICOS.filter((x) => x !== s)].filter((x) => fixosDe(x).length);
    return `<option value="">Em branco</option>${ordem.map((x) => `<optgroup label="${esc(x.nome)}">${fixosDe(x).map((p) => `<option value="${esc((x.tabela || x.id) + '/' + p.id)}">Copiar ${esc(p.nome)}</option>`).join('')}</optgroup>`).join('')}`;
  }

  /* ---------- Editor ---------- */
  // limites: [mínimo, máximo, pode ficar em branco]
  const LIMITES = { precoPix: [1, 1e6], precoCartao: [1, 1e6], duracaoH: [0, 24, 1], fotos: [0, 5000, 1], fotosInternas: [0, 5000, 1], itensAte: [0, 500, 1], horasTotais: [0, 500], visitas: [1, 20], captacao: [0.5, 12] };
  const campo = (p, k, rot, step = 1, cls = '') => `<label class="campo ${cls}"><span>${rot}</span><input type="number" inputmode="decimal" step="${step}" min="${LIMITES[k][0]}" data-k="${k}" value="${esc(p[k] ?? '')}"></label>`;
  const texto = (p, k, rot, linhas) => (linhas
    ? `<label class="campo largo"><span>${rot}</span><textarea rows="${linhas}" data-k="${k}">${esc(p[k])}</textarea></label>`
    : `<label class="campo largo"><span>${rot}</span><input type="text" data-k="${k}" value="${esc(p[k])}" autocomplete="off" maxlength="60"></label>`);
  const passo = (p, k, rot) => `<div class="passo"><span class="ps-nome">${esc(rot)}</span>
    <button type="button" class="passo-btn" data-passo="${k}" data-d="-1" aria-label="Menos: ${esc(rot)}">−</button>
    <output data-out="${k}" aria-label="${esc(rot)}">${valorDe(p, k) || 0}</output>
    <button type="button" class="passo-btn" data-passo="${k}" data-d="1" aria-label="Mais: ${esc(rot)}">+</button></div>`;
  const previa = '<div class="pacote previa" id="pacPrevia"><span class="p-txt"><span class="p-nome"></span><span class="p-desc"></span></span><span class="p-preco"></span></div>';
  const acoes = (podeRemover) => `<button type="button" class="btn btn-largo" data-acao="ver">Ver na tela inicial</button>
    <div class="rodape-pacote"><button type="button" class="link" data-acao="duplicar">Duplicar</button>${podeRemover ? '<button type="button" class="link perigo" data-acao="remover">Remover pacote</button>' : ''}</div>`;

  function htmlFixo(s, p) {
    const evento = s.tipo === 'evento';
    const comercio = s.id === 'produto';
    setTimeout(pinta);
    return `${previa}<p class="dica" id="pacSobra"></p>
      <div class="cartao"><div class="grupo">${texto(p, 'nome', 'Nome')}${campo(p, 'precoPix', 'Pix ou dinheiro (R$)', 10)}${campo(p, 'precoCartao', `Cartão, até ${parcelasTabela()}x (R$)`, 10)}</div>
        <p class="aviso-caixa" id="pacCartao" hidden></p></div>
      <h3 class="titulo-sec">O que vem no pacote</h3>
      <div class="cartao"><div class="grupo">
        ${campo(p, 'duracaoH', evento ? 'Cobertura (h)' : 'Duração (h)', 0.5)}
        ${campo(p, 'fotos', evento ? 'Fotos prometidas ao cliente' : 'Fotos')}
        ${comercio ? campo(p, 'itensAte', 'Pratos ou produtos, até', 1, 'largo') : ''}</div></div>
      <div class="cartao lista-passos">
        ${evento || comercio ? '' : passo(p, 'looks', 'Looks') + passo(p, 'locais', 'Locais')}
        ${VIDEOS.map((v) => passo(p, v.id, v.nome)).join('')}
        <div class="passo"><label class="toggle"><input type="checkbox" data-k="albumDigital"${p.albumDigital ? ' checked' : ''}><span>Álbum digital incluso</span></label></div></div>
      <div class="cartao">${texto(p, 'conteudo', 'Texto do pacote', 3)}
        <p class="dica">Aparece na tela inicial e no WhatsApp. Os números acima entram aqui sozinhos; escreva o que mais for fixo no pacote, separado por vírgula: família, making of, retratos.</p></div>
      <h3 class="titulo-sec">Só para você</h3>
      <div class="cartao"><div class="grupo">
        ${campo(p, 'horasTotais', 'Horas de trabalho, no total', 0.1)}
        ${campo(p, 'visitas', 'Visitas (idas ao local)')}
        ${evento ? campo(p, 'fotosInternas', 'Fotos previstas', 10, 'largo') : ''}</div>
        <p class="dica">As horas acompanham as mudanças de fotos, vídeos e duração, e servem para calcular quanto sobra por hora.${p.inclui ? ' Este pacote junta outros dois: mudanças neles não passam para cá.' : ''}</p></div>
      <details class="cartao recolhe"${p.textoCliente || p.apresentacao ? ' open' : ''}><summary><span class="titulo-sec">Texto só para o WhatsApp</span><span class="resumo">opcional</span></summary>
        ${texto(p, 'textoCliente', 'No lugar do texto do pacote', 3)}${texto(p, 'apresentacao', 'Frase de apresentação, antes dos itens', 3)}</details>
      ${acoes(true)}`;
  }

  function htmlHoras(s, p) {
    const evento = s.tipo === 'evento';
    setTimeout(pinta);
    return `${previa}
      <div class="cartao"><div class="grupo">${texto(p, 'nome', 'Nome')}${campo(p, 'captacao', evento ? 'Cobertura (h)' : 'Duração (h)', 0.5)}${campo(p, 'fotos', evento ? 'Fotos previstas' : 'Fotos')}</div>
        <p class="dica">O preço sai das suas horas e muda com o trabalho. Os vídeos são escolhidos na aba Trabalho, em Mídia. Para fixar vídeos e preço, crie um pacote com preço fixo.</p></div>
      ${acoes(Config.pacotesHoras(s).length > 1)}`;
  }

  // Leva o pacote para a tela, sem mexer no campo em que se está digitando
  function pinta(tudo) {
    const p = aberta && atual();
    const box = $('cfgSecao');
    if (!p || !$('pacPrevia')) return;
    const fixo = aberta.tipo === 'f';
    $('cfgTitulo').textContent = p.nome;
    box.querySelector('.p-nome').textContent = p.nome;
    box.querySelector('.p-desc').textContent = fixo ? p.conteudo || '' : descHoras(aberta.s, p);
    box.querySelector('.p-preco').innerHTML = fixo ? `${brl(p.precoCartao)}<small>Pix ${brl(p.precoPix)}</small>` : '';
    box.querySelectorAll('[data-k]').forEach((el) => {
      if (el === document.activeElement && tudo !== true) return;
      if (el.type === 'checkbox') el.checked = !!p[el.dataset.k]; else el.value = p[el.dataset.k] ?? '';
    });
    box.querySelectorAll('[data-out]').forEach((el) => {
      const v = valorDe(p, el.dataset.out) || 0;
      Anima.valor(el, v);
      el.classList.toggle('apagado', !v);
      box.querySelector(`[data-passo="${el.dataset.out}"][data-d="-1"]`).disabled = !v;
      box.querySelector(`[data-passo="${el.dataset.out}"][data-d="1"]`).disabled = v >= MAX_VIDEOS;
    });
    if (!fixo) return;
    const sobra = sobraDe(p);
    const h = +p.horasTotais || 0;
    $('pacSobra').textContent = `Sobra ${brl(sobra)} no Pix, depois de imposto, Uber e custo fixo${h ? `: cerca de ${brl(sobra / h)} por hora, em ${num(h)} h` : ''}.`;
    const min = cartaoMinimo(p.precoPix);
    $('pacCartao').hidden = p.precoCartao >= min - 10;
    $('pacCartao').textContent = `Com a taxa de ${parcelasTabela()}x, o cartão precisa de ${brl(Math.ceil(min))} para render o mesmo que o Pix.`;
  }

  function mudaCampo(k, v) {
    const base = foto || { ...atual() };
    if (aberta.tipo === 'f') grava(aplica(aberta.s, base, k, v));
    else {
      const p = { ...base, [k]: v };
      // em cobertura, as fotos previstas acompanham as horas
      if (k === 'captacao' && aberta.s.tipo === 'evento') p.fotos = Math.round((base.fotos * v) / base.captacao);
      grava(p);
    }
    pinta();
  }

  function liga(box) {
    box.addEventListener('focusin', (e) => { foto = aberta && e.target.dataset.k ? { ...atual() } : null; });
    box.addEventListener('focusout', () => { foto = null; });
    box.addEventListener('input', (e) => {
      const el = e.target;
      const { k, novo: campoNovo, nota } = el.dataset;
      if (campoNovo) {
        novo[campoNovo] = el.value;
        if (campoNovo === 'serv') $('novoBase').innerHTML = opcoesBase();
        if (campoNovo === 'nome') $('novoErro').textContent = '';
        return;
      }
      if (nota) {
        const s = servicoDe(location.hash.split('/')[2]);
        Config.muda(() => { Config.servicoTabela(s)[nota] = el.value; });
        TelaConfig.salvou();
        return;
      }
      if (!k || !aberta) return;
      if (el.type === 'checkbox') { foto = null; mudaCampo(k, el.checked); return; }
      const l = LIMITES[k];
      if (!l) { if (k !== 'nome' || el.value.trim()) mudaCampo(k, el.value); return; }
      const v = el.value === '' ? null : parseFloat(el.value);
      const emBranco = v === null && l[2] && aberta.tipo === 'f';
      if (!emBranco && !(Number.isFinite(v) && v >= l[0] && v <= l[1])) return;   // recusado: fica o último valor
      mudaCampo(k, v);
    });
    // ao sair do campo, mostra o valor que ficou valendo
    box.addEventListener('change', (e) => { if (e.target.dataset.k && aberta) pinta(true); });
    box.addEventListener('click', (e) => {
      const ps = e.target.closest('[data-passo]');
      if (ps) {
        foto = null;
        mudaCampo(ps.dataset.passo, Math.min(MAX_VIDEOS, Math.max(0, (valorDe(atual(), ps.dataset.passo) || 0) + +ps.dataset.d)));
        return;
      }
      const tp = e.target.closest('[data-tipo]');
      if (tp) {
        novo.tipo = tp.dataset.tipo;
        box.querySelectorAll('[data-tipo]').forEach((b) => b.setAttribute('aria-checked', b === tp));
        $('novoBase').innerHTML = opcoesBase();
        $('novoDica').textContent = dicaNovo();
        return;
      }
      const ac = e.target.closest('[data-acao]');
      if (ac) ACOES[ac.dataset.acao](box);
    });
  }

  const ACOES = {
    criar(box) {
      novo.nome = novo.nome.trim();
      if (!novo.nome) { $('novoErro').textContent = 'Dê um nome ao pacote.'; box.querySelector('[data-novo="nome"]').focus(); return; }
      location.replace(cria(novo));   // o voltar do celular não cai de novo no formulário
    },
    duplicar() {
      const { s, tipo, chave } = aberta;
      const p = atual();
      location.hash = cria({ serv: s.id, tipo, nome: `${p.nome} (cópia)`, base: tipo === 'f' ? `${s.tabela || s.id}/${chave}` : String(chave) });
    },
    remover() {
      const { s, tipo, chave } = aberta;
      if (!confirm(`Remover o pacote "${atual().nome}" de ${s.nome}? Não dá para desfazer.`)) return;
      Config.muda((c) => {
        if (tipo === 'f') { const l = fixosDe(s); l.splice(l.findIndex((x) => x.id === chave), 1); } else c.pacotesHoras[s.id] = Config.pacotesHoras(s).filter((_, i) => i !== chave);
      });
      location.replace(`#config/pacotes/${s.id}`);
    },
    padrao(box) {
      const s = servicoDe(location.hash.split('/')[2]);
      if (!confirm(`Voltar os pacotes sob medida de ${s.nome} ao padrão? Os que você criou ou mudou serão perdidos.`)) return;
      Config.muda((c) => { delete c.pacotesHoras[s.id]; });
      box.innerHTML = paginaServico(s).html;
      TelaConfig.salvou();
    },
    ver() {
      const { s, tipo, chave } = aberta;
      document.dispatchEvent(new CustomEvent('ver-pacote', { detail: { servico: s.id, modo: tipo === 'f' ? 'tabela' : 'horas', pacote: tipo === 'f' ? fixosDe(s).findIndex((p) => p.id === chave) : chave } }));
    },
  };

  // Resultados da busca do menu: serviços e pacotes com preço fixo
  const busca = (casa) => SERVICOS.flatMap((s) => [
    ...(casa(s.nome) ? [{ href: `#config/pacotes/${s.id}`, titulo: s.nome, sub: 'todos os pacotes' }] : []),
    ...fixosDe(s).filter((p) => casa(p.nome)).map((p) => ({ href: `#config/pacotes/${s.id}/f/${encodeURIComponent(p.id)}`, titulo: p.nome, sub: s.nome })),
  ]).slice(0, 12);

  return { pagina, liga, busca, total };
})();
