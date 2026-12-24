/* Calculadora de Precificação · Carlos Gatinho
   Lógica da tela principal. Fórmula na seção 6 do PRD. */
(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  // versão que está mesmo rodando: vem do ?v= deste arquivo, sem outro número para manter
  const VERSAO_APP = new URL(document.currentScript.src).searchParams.get('v') || '0.0.0';
  const CHAVE = 'calc-cg-v1';

  /* ---------- Estado ---------- */
  const C = () => Config.get();
  const inicial = {
    estado: 'PA', porte: 'capital', servico: 'gestante', midia: 'foto',
    modo: 'tabela', extras: {}, pacote: 1, ajustes: {}, km: KM_PADRAO, atalho: '', noite: false, viagem: false, vTransp: 0, vAlim: 0, vHosp: 0,
    margem: C().margem, semestre: 'auto', imposto: C().imposto, arredondar: String(C().arredondar),
    pix: C().pagamento.pixDesconto, sinal: C().pagamento.sinal,
    parcelas: 3, cliente: '', local: '', validade: 7,
  };
  let S = { ...inicial };
  let salvo = {};
  try { salvo = JSON.parse(localStorage.getItem(CHAVE) || '{}') || {}; S = { ...inicial, ...salvo }; } catch (e) { /* estado novo */ }
  // quem ainda estava na distância padrão antiga (12 km até a 2.4.0) passa para a nova
  if (!S.atalho && S.km === (salvo.kmPadrao ?? 12)) S.km = KM_PADRAO;
  S.kmPadrao = KM_PADRAO;
  // até a v7 a captação ajustada em foto + vídeo já vinha multiplicada por 1,5
  if (!S.base && S.midia === 'ambos') S.ajustes = {};

  // Serviço ou vídeo que não existe mais na lista: troca pelo equivalente
  S.servico = SERVICOS_ANTIGOS[S.servico] || S.servico;
  if (!SERVICOS.some((s) => s.id === S.servico)) S.servico = inicial.servico;
  // S.qtd = quantos de cada vídeo; até a 2.1.1 era S.videos, uma lista sem quantidade
  const qtdSalva = S.qtd || Object.fromEntries((S.videos || ['reels']).map((id) => [id, 1]));
  delete S.videos;
  S.qtd = Object.fromEntries(VIDEOS.filter((v) => qtdSalva[v.id] > 0).map((v) => [v.id, qtdSalva[v.id]]));
  if (Object.keys(qtdSalva).some((id) => !VIDEOS.some((v) => v.id === id))) {
    if (!Object.keys(S.qtd).length) S.qtd = { reels: 1 };
    S.ajustes = {};   // as horas de edição ajustadas contavam o vídeo que saiu
  }

  // Quando um padrão muda nas Configurações (ou num backup), ele passa a valer no trabalho atual.
  // S.base guarda os últimos padrões vistos; sem ela (até a v7), compara com os de fábrica.
  const padroes = (c) => ({
    margem: Config.margemDe(c, S.servico), imposto: c.imposto, arredondar: String(c.arredondar),
    pix: c.pagamento.pixDesconto, sinal: c.pagamento.sinal,
  });
  function sincronizaPadroes() {
    const novo = padroes(C());
    const antes = S.base || { ...padroes(PADRAO), margem: PADRAO.margem };
    Object.keys(novo).forEach((k) => { if (novo[k] !== antes[k]) S[k] = novo[k]; });
    S.base = novo;
  }
  sincronizaPadroes();
  let zapEditado = false;
  const salvar = () => { try { localStorage.setItem(CHAVE, JSON.stringify(S)); } catch (e) { /* sem armazenamento */ } };

  /* ---------- Formatação ---------- */
  const brl = (v) => 'R$ ' + Math.round(v).toLocaleString('pt-BR');
  // escapa textos vindos das Configurações ou de um backup antes de ir para o HTML
  const esc = (t) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  // com centavos só quando precisa (parcelas)
  const brlc = (v) => (Math.abs(v - Math.round(v)) < 0.005 ? brl(v) : 'R$ ' + v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  const junto = (t) => t.replace(/R\$ /g, 'R$\u00a0');   // não separa o R$ do número na quebra de linha
  const num = (v, d = 1) => v.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: d });
  const fmtH = (h) => {
    if (h <= 0) return '0h';
    const hh = Math.floor(h + 1e-9), mm = Math.round((h - hh) * 60);
    if (!hh) return mm + 'min';
    return mm ? `${hh}h${String(mm).padStart(2, '0')}` : `${hh}h`;
  };
  const servico = () => SERVICOS.find((s) => s.id === S.servico) || SERVICOS[0];
  const nomeCurto = (s) => s.curto || s.nome.split(' / ')[0];
  // vídeos escolhidos, com a quantidade e o que vem das Configurações (valor, horas e faixa de cada um)
  const videosSel = () => VIDEOS.filter((v) => S.qtd[v.id] > 0).map((v) => ({ ...v, ...(C().videos[v.id] || {}), qtd: S.qtd[v.id] }));
  const nomeVideo = (v) => (v.qtd > 1 ? `${v.qtd} ${v.plural}` : v.nome);
  const nomeVideoCurto = (v) => nomeVideo(v).split(' (')[0];
  const somaVideos = (vids, fn) => vids.reduce((t, v) => t + v.qtd * fn(v), 0);
  const mercadoServico = (s) => C().mercado[s.id] || s.mercado;

  /* ---------- Valor da hora ---------- */
  function periodo() {
    if (S.semestre !== 'auto') return S.semestre;
    return Config.semestre();
  }
  const horaAlvo = () => +C().hora[periodo()] || 0;

  /* ---------- Pacotes com preço fixo ----------
     A tabela vem de um arquivo pessoal (ver config.js). O preço dela já é final: não passa pela
     fórmula das horas, pelo desconto do Pix nem pela taxa do cartão. */
  const tabelaDe = () => Config.tabelaDe(servico());
  const naTabela = () => S.modo !== 'horas' && !!tabelaDe();
  const nPacotes = () => (naTabela() ? tabelaDe() : { pacotes: Config.pacotesHoras(servico()) }).pacotes.length;
  const maxParcelas = () => Math.max(1, Math.round(+C().pagamento.maxParcelas || 1));
  // até quantas vezes vale o preço de cartão da tabela; daí em diante entra a taxa
  const parcelasTabela = () => +(C().tabela.pagamento || {}).parcelasMax || 3;
  const FOTOS_DO_EXTRA = { 'foto-extra': 1, 'fotos-extra-10': 10 };

  // Adicionais que fazem sentido no pacote: foto extra só onde a quantidade é vendida, hora extra só em cobertura.
  const extrasDe = (pac) => C().tabela.extras.filter((x) => (FOTOS_DO_EXTRA[x.id] ? pac.fotos : x.id === 'hora-extra' ? tabelaDe().venda === 'horas' : true));
  const albumIncluso = (x, pac) => x.id === 'album-digital' && !!pac.albumDigital;
  const maxExtra = (x) => (x.id === 'album-digital' ? 1 : MAX_VIDEOS);

  function calculaTabela(i) {
    const pac = tabelaDe().pacotes[i];
    const extras = extrasDe(pac).filter((x) => !albumIncluso(x, pac)).map((x) => ({ ...x, qtd: Math.min(maxExtra(x), +S.extras[x.id] || 0) })).filter((x) => x.qtd > 0);
    const soma = (doPacote, doExtra) => (+pac[doPacote] || 0) + extras.reduce((t, x) => t + x.qtd * (+x[doExtra] || 0), 0);
    const preco = soma('precoCartao', 'precoCartao');
    const pix = soma('precoPix', 'precoPix');
    const custos = C().tabela.custos || {};
    const visitas = +pac.visitas || 1;
    const desl = deslocamento();
    const uber = +(custos.uberPorVisita ?? desl.total) * visitas;
    const fixos = +(custos.fixoPorTrabalho ?? (somaFixos() + somaDep() + somaFundo()) / Math.max(1, +C().trabalhosMes || 1));
    const imposto = pix * (S.imposto / 100);
    // vídeos que o cliente recebe (inclusos + adicionais), para a régua
    const vids = VIDEOS.map((v) => ({ ...v, ...(C().videos[v.id] || {}), qtd: (+pac[v.id] || 0) + extras.reduce((t, x) => t + (VIDEO_DO_EXTRA[x.id] === v.id ? x.qtd : 0), 0) })).filter((v) => v.qtd > 0);
    return {
      tabela: true, pac, extras, vids, preco, pix, visitas, desl, uber, fixos, imposto,
      deslReal: desl.total * (desl.viagem ? 1 : visitas), horas: soma('horasTotais', 'horasMais'), hAlvo: horaAlvo(),
      recebe: pix - imposto - uber - fixos, custosTotal: imposto + uber + fixos,
    };
  }

  /* ---------- Pacotes pelas horas ---------- */
  function pacoteBase(i) {
    const s = servico();
    const temFoto = S.midia !== 'video';
    const temVideo = S.midia !== 'foto';
    const vids = temVideo ? videosSel() : [];
    const { nome, captacao, fotos: nFotos } = Config.pacotesHoras(s)[i];
    let fotos = nFotos;
    let edFoto = s.tipo === 'ensaio' ? (fotos * (s.minPorFoto || MIN_POR_FOTO)) / 60 : (fotos / FOTOS_POR_HORA_EVENTO) * (s.edicaoPorHora || 1);
    if (!temFoto) { fotos = 0; edFoto = 0; }
    const edVideo = somaVideos(vids, (v) => v.edicao);
    return {
      nome, fotos, cobertura: s.tipo === 'evento' ? captacao : null, vids,
      tempos: { fixo: +C().atendimentoEntrega || 0, captacao, edFoto, edVideo },
    };
  }

  function pacoteEfetivo(i) {
    const p = pacoteBase(i);
    if (i === S.pacote) p.tempos = { ...p.tempos, ...S.ajustes };
    if (S.midia === 'foto') p.tempos.edVideo = 0;
    if (S.midia === 'video') p.tempos.edFoto = 0;
    return p;
  }

  /* ---------- Deslocamento ---------- */
  function deslocamento() {
    const u = C().uber;
    if (S.viagem) {
      const total = +S.vTransp + +S.vAlim + +S.vHosp;
      return { total, minutos: 0, trecho: 0, viagem: true };
    }
    if (!S.km) return { total: 0, minutos: 0, trecho: 0 };
    const { minutos, trecho } = Config.corrida(S.km);
    const volta = trecho * (S.noite ? 1 + u.noite : 1);
    return { total: trecho + volta, minutos, trecho };
  }

  /* ---------- Cálculo ---------- */
  const somaFixos = () => Config.somas().fixos;
  const somaDep = () => Config.somas().dep;
  const somaFundo = () => Config.somas().fundo;

  function arredonda(v) {
    if (S.arredondar === 'final7') return Math.ceil((v - 7) / 10) * 10 + 7;
    const m = +S.arredondar || 10;
    return Math.ceil(v / m) * m;
  }

  // Menor preço cheio que, já com o desconto do Pix, ainda respeita o piso.
  function precoMinimo() {
    const piso = +C().piso || 0;
    return S.pix > 0 ? arredonda(piso / (1 - S.pix / 100)) : piso;
  }

  function calcula(i) {
    const p = pacoteEfetivo(i);
    const t = p.tempos;
    // foto + vídeo sozinho: a captação pesa mais no preço, mas o cliente vê a duração real
    const captacao = t.captacao * (S.midia === 'ambos' ? FOTO_VIDEO_CAPTACAO : 1);
    const horas = t.fixo + captacao + t.edFoto + t.edVideo;
    const hAlvo = horaAlvo();
    // vídeo com valor definido nas Configurações entra por esse valor; as horas dele não são cobradas de novo
    const edPadrao = somaVideos(p.vids, (v) => v.edicao);
    const edPorHora = somaVideos(p.vids, (v) => (v.valor ? 0 : v.edicao));
    // o valor de cada vídeo é o do Pix; no preço cheio ele sobe o necessário para o desconto
    const vidValor = somaVideos(p.vids, (v) => v.valor || 0) / (1 - S.pix / 100);
    const parte = edPadrao ? edPorHora / edPadrao : (vidValor ? 0 : 1);
    const horasCob = horas - t.edVideo * (1 - parte);
    const mao = horasCob * hAlvo;
    const desl = deslocamento();
    const n = Math.max(1, +C().trabalhosMes || 1);
    const fixos = somaFixos() / n;
    const dep = somaDep() / n;
    const fundo = somaFundo() / n;
    const operacional = desl.total + fixos + dep + fundo;
    const custo = mao + operacional;
    const lucro = custo * (S.margem / 100);
    const imp = S.imposto / 100;
    const bruto = (custo + lucro) / (1 - imp) + vidValor;
    let preco = arredonda(bruto);
    const piso = precoMinimo();
    const pisoAplicado = preco < piso;
    if (pisoAplicado) preco = piso;
    const imposto = preco * imp;
    const recebe = preco - imposto - operacional;
    return { p, horas, horasCob, vidValor, vidLiquido: vidValor * (1 - imp), hAlvo, mao, desl, fixos, dep, fundo, operacional, custo, lucro, bruto, preco, pisoAplicado, imposto, recebe, custosTotal: operacional + imposto };
  }

  /* ---------- Mercado ---------- */
  function fatorLocal() {
    let f = 1;
    for (const r of REGIOES) {
      const e = r.estados.find((x) => x[0] === S.estado);
      if (e) f = e[2] || r.fator;
    }
    const porte = PORTES.find((p) => p.id === S.porte);
    return f * (porte ? porte.fator : 1);
  }
  function faixaMercado(midia, vids) {
    const s = servico();
    const fv = [0, 1].map((k) => somaVideos(vids, (v) => v.mercado[k]));
    let faixa;
    const ms = mercadoServico(s);
    if (midia === 'foto') faixa = ms;
    else if (midia === 'video') faixa = vids.length ? fv : null;
    else faixa = vids.length ? [(ms[0] + fv[0]) * FOTO_VIDEO_DESCONTO, (ms[1] + fv[1]) * FOTO_VIDEO_DESCONTO] : ms;
    if (!faixa) return null;
    const f = fatorLocal();
    const r = (v) => Math.round((v * f) / 10) * 10;
    return [r(faixa[0]), r(faixa[1])];
  }

  /* ---------- Nomes ---------- */
  const estadoNome = () => (REGIOES.flatMap((x) => x.estados).find((e) => e[0] === S.estado) || [, S.estado])[1];
  const porteNome = () => (PORTES.find((p) => p.id === S.porte) || PORTES[0]).nome.split(' (')[0];
  const MIDIA = { foto: 'foto', video: 'vídeo', ambos: 'foto + vídeo' };
  const semestre = () => (periodo() === 's1' ? '1º' : '2º');

  /* ---------- Montagem da interface ---------- */
  function montaSelects() {
    const max = maxParcelas();
    if (S.parcelas > max) S.parcelas = max;
    $('parcelas').innerHTML = Array.from({ length: max }, (_, k) => `<option value="${k + 1}">${k + 1}x</option>`).join('');
  }

  function montaServicos() {
    $('servicos').innerHTML = GRUPOS.map(([g, nome]) => `<div class="sv-grupo" role="group" aria-labelledby="g-${g}"><h3 id="g-${g}">${nome}</h3><div class="sv-itens">${
      SERVICOS.filter((s) => s.grupo === g).map((s) => `<button type="button" class="chip" role="radio" data-id="${s.id}" title="${esc(s.nome)}">${esc(s.curto || s.nome)}</button>`).join('')}</div></div>`).join('');
    $('videos').innerHTML = VIDEOS.map((v) => `
      <div class="passo">
        <span class="ps-nome" id="nv-${v.id}">${esc(v.nome)}<small id="sv-${v.id}"></small></span>
        <button type="button" class="passo-btn" data-id="${v.id}" data-d="-1" aria-label="Menos 1 ${esc(v.nome)}">−</button>
        <output id="qv-${v.id}" aria-labelledby="nv-${v.id}"></output>
        <button type="button" class="passo-btn" data-id="${v.id}" data-d="1" aria-label="Mais 1 ${esc(v.nome)}">+</button>
      </div>`).join('');
    $('atalhos').innerHTML = C().atalhos.map((a) => { const km = +a.km || 0; return `<button type="button" class="chip" data-km="${km}" data-nome="${esc(a.nome)}">${esc(a.nome)} ${km}</button>`; }).join('');
  }

  // Os botões ficam sempre os mesmos (o render só troca o conteúdo), para a seleção mudar com transição.
  function montaPacotes() {
    $('pacotes').innerHTML = Array.from({ length: nPacotes() }, (_, i) => `<button type="button" class="pacote" role="radio" data-i="${i}">
      <span class="radio" aria-hidden="true"></span><span class="p-txt"></span><span class="p-preco"></span></button>`).join('');
  }

  // Adicionais do pacote: refaz a lista só quando ela muda, para o botão tocado não perder o foco.
  let extrasNaTela = '';
  function montaExtras(lista) {
    const marca = lista.map((x) => x.id + x.nome).join('|');
    if (marca === extrasNaTela) return;
    extrasNaTela = marca;
    $('extras').innerHTML = lista.map((x) => `
      <div class="passo" data-x="${esc(x.id)}">
        <span class="ps-nome">${esc(x.nome)}<small></small></span>
        <button type="button" class="passo-btn" data-d="-1" aria-label="Menos: ${esc(x.nome)}">−</button>
        <output aria-label="${esc(x.nome)}"></output>
        <button type="button" class="passo-btn" data-d="1" aria-label="Mais: ${esc(x.nome)}">+</button>
      </div>`).join('');
  }

  // Atendimento e entrega entram na conta como tempo fixo, sem botão.
  const CAMPOS_TEMPO = [
    { k: 'captacao', nome: 'Captação', max: 12, step: 0.5 },
    { k: 'edFoto', nome: 'Edição de foto', max: 20, step: 0.5, foto: true },
    { k: 'edVideo', nome: 'Edição de vídeo', max: 200, step: 1, video: true },
  ];
  const camposTempo = () => CAMPOS_TEMPO.filter((c) => (!c.foto || S.midia !== 'video') && (!c.video || S.midia !== 'foto'));

  function montaTempos() {
    $('tempos').innerHTML = camposTempo().map((c) => `
      <div class="passo">
        <span class="ps-nome" id="n-${c.k}">${c.nome}</span>
        <button type="button" class="passo-btn" data-k="${c.k}" data-d="-1" aria-label="Menos ${c.step === 1 ? '1 hora' : '30 minutos'} de ${c.nome.toLowerCase()}">−</button>
        <output id="o-${c.k}" aria-labelledby="n-${c.k}"></output>
        <button type="button" class="passo-btn" data-k="${c.k}" data-d="1" aria-label="Mais ${c.step === 1 ? '1 hora' : '30 minutos'} de ${c.nome.toLowerCase()}">+</button>
      </div>`).join('');
  }

  function preencheSlider(el) {
    const p = ((el.value - el.min) / (el.max - el.min)) * 100;
    el.style.setProperty('--p', p + '%');
  }

  /* ---------- Render ---------- */
  let compAberta = false;   // composição do preço: resumida por padrão

  // Linha de ajuste (celular): o que está valendo agora
  function linha(folha, sub, val) {
    const el = document.querySelector(`#linhas [data-folha="${folha}"]`);
    el.querySelector('small').textContent = sub;
    el.querySelector('b').textContent = val;
  }

  // As réguas (rodapé, tela Preço e folha de ajuste) mostram sempre a mesma coisa
  function pintaReguas(faixa, preco) {
    const topo = faixa ? Math.max(faixa[1] * 1.25, preco * 1.1) : 1;
    const pos = (v) => (v / topo) * 100;
    const preso = (v) => Math.min(92, Math.max(8, v));
    document.querySelectorAll('.regua').forEach((el) => {
      el.hidden = !faixa;
      if (!faixa) return;
      el.querySelector('.regua-faixa').style.left = pos(faixa[0]) + '%';
      el.querySelector('.regua-faixa').style.width = (pos(faixa[1]) - pos(faixa[0])) + '%';
      el.querySelector('.regua-marca').style.left = Math.min(98, pos(preco)) + '%';
      el.querySelectorAll('.regua-lim').forEach((l) => {
        l.style.left = preso(pos(faixa[l.dataset.lim])) + '%';
        l.textContent = faixa[l.dataset.lim].toLocaleString('pt-BR');
      });
    });
  }

  const ARREDONDA = { 10: 'múltiplo de 10', 50: 'múltiplo de 50', final7: 'final 7' };
  const marcaSeg = (id, v) => document.querySelectorAll(`#${id} button`).forEach((b) => b.setAttribute('aria-checked', b.dataset.v === v));

  function render() {
    const s = servico();
    const fixo = naTabela();
    S.pacote = Math.min(S.pacote, nPacotes() - 1);
    if ($('pacotes').children.length !== nPacotes()) montaPacotes();
    if ($('parcelas').options.length !== maxParcelas()) montaSelects();
    const r = fixo ? calculaTabela(S.pacote) : calcula(S.pacote);
    const sem = semestre();
    const vids = fixo ? r.vids : r.p.vids;
    const midia = fixo ? (vids.length ? 'ambos' : 'foto') : S.midia;
    const pg = pagamento(r);
    const adicionais = fixo ? r.extras.reduce((t, x) => t + x.qtd, 0) : 0;
    const mais = fixo ? (adicionais ? ` + ${adicionais} ${adicionais > 1 ? 'adicionais' : 'adicional'}` : '') : vids.map((v) => ' + ' + nomeVideoCurto(v)).join('');
    const nomePacote = fixo ? r.pac.nome : r.p.nome;
    const horaReal = r.horas ? r.recebe / r.horas : 0;

    // Preço fixo ou pelas horas: cada modo mostra só os controles que mudam o preço
    $('modo').hidden = !tabelaDe();
    $('modo').value = fixo ? 'tabela' : 'horas';
    $('blocoMidia').hidden = $('campoPix').hidden = fixo;
    $('deslPrevisto').hidden = !fixo;
    const usa = { ajVideos: !fixo && S.midia !== 'foto', ajExtras: fixo && extrasDe(r.pac).length > 0, ajTempo: !fixo, ajDesl: true, ajMargem: !fixo, ajPremissas: !fixo };
    Object.entries(usa).forEach(([id, v]) => { $(id).hidden = !v; document.querySelector(`#linhas [data-folha="${id}"]`).hidden = !v; });

    $('dicaTaxas').textContent = (fixo ? `Até ${parcelasTabela()}x vale o preço de cartão da tabela. Acima disso, a taxa da InfinitePay entra sobre o preço no Pix.` : 'Taxas da InfinitePay, repassadas ao cliente.') + ' Para mudar: Configurações > Pagamento.';
    $('localTxt').textContent = `${estadoNome()} · ${porteNome()}`;

    // Seleções
    $('servicoNome').textContent = nomeCurto(s);
    document.querySelectorAll('#servicos .chip').forEach((b) => b.setAttribute('aria-checked', b.dataset.id === S.servico));
    if ($('servicoDesc').textContent !== s.desc) { $('servicoDesc').textContent = s.desc; Anima.surge($('servicoDesc')); }
    marcaSeg('midia', S.midia);
    VIDEOS.forEach((v) => {
      const q = S.qtd[v.id] || 0;
      const x = C().videos[v.id];
      Anima.valor($('qv-' + v.id), q);
      $('qv-' + v.id).classList.toggle('apagado', !q);
      $('sv-' + v.id).textContent = x.valor ? `${brl(x.valor)} cada, no Pix` : `${fmtH(x.edicao)} de edição cada`;
      document.querySelector(`#videos [data-id="${v.id}"][data-d="-1"]`).disabled = !q;
      document.querySelector(`#videos [data-id="${v.id}"][data-d="1"]`).disabled = q >= MAX_VIDEOS;
    });
    const nv = vids.reduce((t, v) => t + v.qtd, 0);
    linha('ajVideos', nv ? vids.map(nomeVideoCurto).join(', ') : 'escolha o que você entrega', nv || 'nenhum');

    // três pacotes cabem lado a lado; com mais texto (preço fixo), um embaixo do outro
    $('pacotes').classList.toggle('grade', !fixo);
    if (fixo) renderPacotesFixos(r); else renderPacotesHoras(r);

    // Deslocamento
    const d = r.desl;
    $('km').value = S.km; preencheSlider($('km'));
    $('kmOut').textContent = `${S.km} km`;
    $('noite').checked = S.noite;
    $('viagem').checked = S.viagem;
    Anima.mostra($('viagemBox'), S.viagem);
    ['vTransp', 'vAlim', 'vHosp'].forEach((id) => { if (document.activeElement !== $(id)) $(id).value = S[id]; });
    $('km').disabled = S.viagem;
    $('kmOut').classList.toggle('apagado', S.viagem);
    const lim = C().uber.limiteViagem;
    Anima.mostra($('avisoViagem'), S.km > lim);
    $('avisoViagem').textContent = S.viagem
      ? `Modo viagem: o Uber sai da conta e entram os valores abaixo.`
      : `Acima de ${lim} km, fora da Grande Belém: considere o modo viagem.`;
    $('noite').setAttribute('aria-label', `Volta após 22 h (+${Math.round(C().uber.noite * 100)}%)`);
    $('noite').disabled = S.viagem;
    if (d.viagem) { $('deslTxt').textContent = 'Viagem no custo'; }
    else if (!S.km) { $('deslTxt').textContent = 'Sem deslocamento'; }
    else { $('deslTxt').textContent = `Ida e volta, pico · ~${Math.round(d.minutos)} min cada${S.noite ? ' · volta +' + Math.round(C().uber.noite * 100) + '%' : ''}`; }
    $('deslVal').textContent = brl(d.total);
    $('voltaDesl').hidden = S.km === KM_PADRAO && !S.noite && !S.viagem;
    $('voltaDesl').textContent = `Voltar aos ${KM_PADRAO} km`;
    linha('ajDesl', (S.viagem ? 'modo viagem' : !S.km ? 'sem deslocamento' : `${S.km} km, ida e volta no pico${S.noite ? ', noite' : ''}`) + (fixo ? ' · previsto no pacote' : ''), brl(d.total));
    $('atalhos').hidden = !C().atalhos.length || S.viagem;
    document.querySelectorAll('#atalhos .chip').forEach((b) => b.setAttribute('aria-pressed', !S.viagem && b.dataset.nome === S.atalho && +b.dataset.km === S.km));
    if (fixo) {
      const a_mais = r.deslReal - r.uber;
      $('deslPrevisto').textContent = `O pacote já conta com ${brl(r.uber)} de deslocamento${r.visitas > 1 ? ` (${r.visitas} visitas)` : ''}.`
        + (a_mais >= 1 ? ` Este trabalho pode custar ${brl(a_mais)} a mais: a diferença não entra no preço nem na sobra.` : '');
      if (a_mais >= 1) linha('ajDesl', `pode custar ${brl(a_mais)} a mais que o previsto`, brl(d.total));
    }

    // ===== Preço: rodapé, tela Preço e folha de ajuste =====
    $('dkRot').textContent = `Preço final · Pix ${brl(pg.pix)}`;
    Anima.numero($('dkPreco'), r.preco, brl);
    $('dkRecebe').textContent = `${brl(r.recebe)} · ${brl(horaReal)}/h`;
    $('precoCtx').textContent = `${nomeCurto(s)} · ${nomePacote}${fixo ? mais : ''} · ${MIDIA[midia]}`;
    Anima.numero($('rPreco'), r.preco, brl);
    $('rPixRot').textContent = fixo ? 'Pix ou dinheiro' : 'O cliente paga no Pix';
    $('rPix').textContent = brl(pg.pix);
    $('rCartaoRot').textContent = S.parcelas > 1 ? `No cartão, total ${brl(pg.total)}` : 'No cartão à vista';
    $('rCartao').textContent = S.parcelas > 1 ? `${S.parcelas}x ${brlc(pg.parcela)}` : brl(pg.total);
    $('avisoPiso').hidden = !r.pisoAplicado;
    $('avisoPiso').textContent = r.pisoAplicado ? `Subiu para respeitar o piso de ${brl(C().piso)}${S.pix > 0 ? ' no Pix' : ''}. O cálculo deu ${brl(r.bruto)}.` : '';

    const base = fixo ? r.pix : r.preco;
    const pRec = base ? Math.round((r.recebe / base) * 100) : 0;
    $('recebeRot').textContent = `Você recebe · ${pRec}%`;
    $('custoRot').textContent = `Custos · ${100 - pRec}%`;
    $('rRecebe').textContent = brl(r.recebe);
    $('rCusto').textContent = brl(r.custosTotal);
    $('custoSub').textContent = fixo ? 'imposto, Uber e custo fixo' : 'operação e imposto';
    $('iHora').textContent = brl(horaReal) + '/h';
    const hd = +C().horaDesign;
    $('iHoraSub').textContent = (fixo ? `Cerca de ${num(r.horas)} h no total${r.pac.fotosInternas ? ` · ${r.pac.fotos ? `${r.pac.fotos} + ` : ''}${r.pac.fotosInternas} fotos previstas` : ''} · base` : 'Base') + ` do ${sem} semestre: ${brl(r.hAlvo)}/h` + (hd ? ` · ${num(horaReal / hd)}× a hora de design` : '') + '.';
    const pct = r.hAlvo ? Math.round((horaReal / r.hAlvo - 1) * 100) : 0;
    $('iHoraPct').textContent = r.hAlvo ? `(${pct >= 0 ? '+' : '−'}${Math.abs(pct)}%)` : '';
    $('iHoraPct').className = pct >= 0 ? 'mais' : 'menos';

    // Mercado
    const faixa = faixaMercado(midia, vids);
    pintaReguas(faixa, r.preco);
    const est = !faixa ? 'vazio' : r.preco < faixa[0] ? 'abaixo' : r.preco > faixa[1] ? 'acima' : 'ok';
    const estTxt = { vazio: 'Sem faixa', abaixo: 'Abaixo da faixa', acima: 'Acima da faixa', ok: 'Dentro da faixa' }[est];
    document.querySelectorAll('.estado').forEach((el) => {
      el.dataset.est = est;
      el.textContent = r.pisoAplicado && el.closest('.dock') ? `No piso de ${brl(C().piso)}` : estTxt;
      if (r.pisoAplicado && el.closest('.dock')) el.dataset.est = 'abaixo';
    });
    $('dkMercado').textContent = faixa ? `Mercado: ${faixa.map((v) => v.toLocaleString('pt-BR')).join(' a ')}` : 'escolha um vídeo';
    $('reguaMsg').textContent = est === 'vazio' ? 'Escolha uma entrega de vídeo para ver a faixa de mercado.'
      : est === 'abaixo' ? `${brl(faixa[0] - r.preco)} abaixo do mínimo de ${estadoNome()}, ${porteNome().toLowerCase()}.`
      : est === 'acima' ? `${brl(r.preco - faixa[1])} acima do máximo. Vale explicar no texto o que está incluso.` : '';
    $('reguaMsg').hidden = est === 'ok';

    // Folha de ajuste aberta: quanto o preço mudou desde que ela abriu
    Anima.numero($('imPreco'), r.preco, brl);
    $('imRecebe').textContent = `${brl(r.recebe)} · ${brl(horaReal)}/h`;
    const dif = precoAntes === null ? 0 : r.preco - precoAntes;
    $('imDif').textContent = dif ? `${dif > 0 ? '+' : '−'} ${brl(Math.abs(dif))}` : '';
    precoAgora = r.preco;

    // Composição: resumida em até 5 partes, ou cada custo com a sua explicação
    const linhas = fixo ? linhasTabela(r) : linhasHoras(r);
    const partes = compAberta ? linhas : resume(linhas);
    $('composicao').innerHTML = partes.map(([k, a, v]) => `<dt><span class="amostra cor-${k}"></span><span>${a}</span></dt><dd>${brl(v)}</dd>`).join('')
      + (compAberta ? `<dt class="total">${fixo ? 'Preço no Pix' : 'Preço final'}</dt><dd class="total">${brl(base)}</dd>` : '');
    const vis = partes.filter(([, , v]) => v > 0.5);
    const barra = $('compBarra');
    barra.innerHTML = vis.map(([k]) => `<span class="cor-${k}"></span>`).join('');
    [...barra.children].forEach((el, i) => { el.style.flex = `${vis[i][2]} 1 0`; });
    barra.setAttribute('aria-label', `Você recebe ${brl(r.recebe)} de ${brl(base)}; custos e imposto ${brl(r.custosTotal)}`);
    $('compMais').hidden = !compAberta;
    $('compToggle').setAttribute('aria-expanded', compAberta);
    $('compToggle').textContent = compAberta ? 'Ver resumo' : 'Ver cada custo';

    // ===== Enviar =====
    $('orcCtx').textContent = `${nomeCurto(s)} · ${nomePacote}${mais}`;
    $('orcPreco').textContent = brl(r.preco);
    if (document.activeElement !== $('pix')) $('pix').value = S.pix;
    if (document.activeElement !== $('sinal')) $('sinal').value = S.sinal;
    $('parcelas').value = S.parcelas;
    $('condResumo').textContent = `${!fixo && S.pix > 0 ? `Pix −${num(S.pix)}% · ` : ''}sinal ${num(S.sinal)}% · ${S.parcelas}x · ${S.validade} ${S.validade > 1 ? 'dias' : 'dia'}`;
    const sinalDe = (v, total) => `${brl(v)} + ${brl(total - v)}`;
    const cartao = S.parcelas > 1 ? `${S.parcelas}x ${brlc(pg.parcela)}` : brl(pg.total);
    $('pagamento').innerHTML = [
      [fixo ? 'Pix ou dinheiro' : 'Pix à vista', brl(pg.pix)],
      [`Sinal ${S.sinal}% no Pix <small>o restante no dia</small>`, sinalDe(pg.sinal, pg.pix)],
      [S.parcelas > 1 ? `Cartão em ${S.parcelas}x <small>${pg.taxa ? `taxa de ${num(pg.taxa * 100, 2)}% repassada · ` : ''}total ${brl(pg.total)}</small>` : `Cartão à vista${pg.taxa ? ` <small>taxa de ${num(pg.taxa * 100, 2)}% repassada</small>` : ''}`, cartao],
      [`Sinal ${S.sinal}% no cartão <small>o restante no dia</small>`, sinalDe(pg.sinalCartao, pg.total)],
    ].map(([a, v]) => `<dt><span>${a}</span></dt><dd>${v}</dd>`).join('');

    if (document.activeElement !== $('cliente')) $('cliente').value = S.cliente;
    if (document.activeElement !== $('local')) $('local').value = S.local;
    if (document.activeElement !== $('validade')) $('validade').value = S.validade;
    if (!zapEditado) $('zap').value = textoZap(r, pg);
    mostraTexto();
    salvar();
  }

  // Junta os custos do negócio em uma linha só e tira as explicações
  function resume(linhas) {
    const JUNTA = { dep: 'fixos', fundo: 'fixos' };
    const NOMES = { fixos: 'Custos fixos e equipamento' };
    const out = [];
    linhas.forEach(([k, a, v]) => {
      const para = JUNTA[k] || k;
      const ja = out.find((x) => x[0] === para);
      if (ja) { ja[1] = NOMES[para] || ja[1]; ja[2] += v; } else out.push([para, a.replace(/ <small>.*<\/small>$/, ''), v]);
    });
    return out;
  }

  // O texto que o cliente lê e o link do WhatsApp andam juntos
  function mostraTexto() {
    const txt = $('zap').value;
    $('zapPrevia').textContent = txt;
    $('zapEditadoAviso').hidden = !zapEditado;
    $('abrirZap').href = 'https://wa.me/?text=' + encodeURIComponent(txt);
  }

  // Modo pelas horas: preço de cada pacote, tempos, margem e premissas
  function renderPacotesHoras(r) {
    const s = servico();
    const p = r.p;
    const sem = semestre();
    $('tabelaNota').hidden = true;
    // Pacotes (lista vertical, preço de cada um)
    document.querySelectorAll('#pacotes .pacote').forEach((b, i) => {
      const c = calcula(i);
      const q = c.p;
      const partes = [];
      if (q.cobertura) partes.push(fmtH(q.tempos.captacao));
      if (q.fotos) partes.push(q.cobertura ? `~${q.fotos} fotos` : `${q.fotos} fotos`);
      if (q.vids.length) partes.push(q.vids.map(nomeVideoCurto).join(' + '));
      if (!q.cobertura) partes.push(fmtH(q.tempos.captacao));
      const ajustado = i === S.pacote && Object.keys(S.ajustes).length;
      b.setAttribute('aria-checked', i === S.pacote);
      b.querySelector('.p-txt').innerHTML = `<span class="p-nome">${esc(q.nome)}</span><span class="p-desc">${partes.join(' · ')}</span>${ajustado ? '<span class="p-ajuste">ajustado</span>' : ''}`;
      b.querySelector('.p-preco').textContent = brl(c.preco);
    });

    // Tempos
    const t = p.tempos;
    camposTempo().forEach((c) => {
      Anima.valor($('o-' + c.k), fmtH(t[c.k]));
      document.querySelector(`#tempos [data-k="${c.k}"][data-d="-1"]`).disabled = t[c.k] <= 0;
      document.querySelector(`#tempos [data-k="${c.k}"][data-d="1"]`).disabled = t[c.k] >= c.max;
    });
    $('restaurar').hidden = !Object.keys(S.ajustes).length;
    const total = t.fixo + t.captacao + t.edFoto + t.edVideo;
    linha('ajTempo', [`${fmtH(t.captacao)} de captação`, t.edFoto + t.edVideo ? `${fmtH(t.edFoto + t.edVideo)} de edição` : ''].filter(Boolean).join(' + '), fmtH(total));
    $('tempoRot').textContent = t.fixo ? `Total, com ${fmtH(t.fixo)} de atendimento e entrega` : 'Total';
    $('tempoTotal').textContent = fmtH(total);
    $('tempoNota').textContent = [S.midia === 'ambos' ? `Em foto + vídeo, a captação conta ${num(FOTO_VIDEO_CAPTACAO)}× no preço.` : '', r.vidValor ? 'Vídeo com valor definido não muda de preço com as horas.' : ''].filter(Boolean).join(' ');
    $('tempoNota').hidden = !$('tempoNota').textContent;

    // Margem e premissas
    $('margem').value = S.margem; preencheSlider($('margem'));
    $('margemOut').textContent = S.margem + '%';
    const mPadrao = Config.margemDe(C(), S.servico);
    $('margemPadrao').textContent = `Padrão de ${nomeCurto(s)}`;
    $('margemPadraoVal').textContent = mPadrao + '%';
    $('margemVal').textContent = brl(linhasHoras(r).find((x) => x[0] === 'margem')[2]);
    $('voltaMargem').hidden = S.margem === mPadrao;
    $('voltaMargem').textContent = `Voltar a ${mPadrao}%`;
    linha('ajMargem', S.margem === mPadrao ? `padrão de ${nomeCurto(s)}` : 'ajustada neste trabalho', S.margem + '%');
    marcaSeg('semestre', S.semestre);
    marcaSeg('arredondar', S.arredondar);
    if (document.activeElement !== $('imposto')) $('imposto').value = S.imposto;
    $('horaRot').textContent = `Sua hora, ${sem} sem. (R$)`;
    if (document.activeElement !== $('horaValor')) $('horaValor').value = r.hAlvo;
    $('voltaPremissas').hidden = S.semestre === 'auto' && S.imposto === C().imposto && S.arredondar === String(C().arredondar);
    linha('ajPremissas', `imposto ${num(S.imposto)}% · ${ARREDONDA[S.arredondar] || ''}`, `${brl(r.hAlvo)}/h`);
  }

  // A tabela pode trazer esta frase nas observações. Ela acompanha os pacotes: diz quais faltam e some quando todos têm duração.
  const SEM_DURACAO = 'A duração do ensaio ainda não foi definida.';
  function notaDe(t) {
    const nota = t.nota || '';
    if (!nota.includes(SEM_DURACAO)) return nota;
    const faltam = t.pacotes.filter((p) => !p.duracaoH).map((p) => p.nome);
    const aviso = !faltam.length ? '' : faltam.length === t.pacotes.length ? SEM_DURACAO : `Falta definir a duração do ensaio: ${faltam.join(', ')}.`;
    return nota.replace(SEM_DURACAO, () => aviso).trim();
  }

  // Modo preço fixo: os pacotes da tabela e os adicionais
  function renderPacotesFixos(r) {
    const t = tabelaDe();
    document.querySelectorAll('#pacotes .pacote').forEach((b, i) => {
      const q = t.pacotes[i];
      b.setAttribute('aria-checked', i === S.pacote);
      b.querySelector('.p-txt').innerHTML = `<span class="p-nome">${esc(q.nome)}</span><span class="p-desc">${esc(q.conteudo)}</span>`;
      b.querySelector('.p-preco').innerHTML = `${brl(q.precoCartao)}<small>Pix ${brl(q.precoPix)}</small>`;
    });
    $('tabelaNota').textContent = notaDe(t);
    $('tabelaNota').hidden = !$('tabelaNota').textContent;
    const lista = extrasDe(r.pac);
    montaExtras(lista);
    const n = r.extras.reduce((a, x) => a + x.qtd, 0);
    linha('ajExtras', n ? r.extras.map(nomeExtra).join(', ') : 'vídeo, álbum, foto extra e mais', n ? `+ ${brl(r.pix - r.pac.precoPix)}` : 'nenhum');
    $('limpaExtras').hidden = !n;
    lista.forEach((x, i) => {
      const el = $('extras').children[i];
      const q = (r.extras.find((e) => e.id === x.id) || { qtd: 0 }).qtd;
      const incluso = albumIncluso(x, r.pac);
      const jaVem = +r.pac[VIDEO_DO_EXTRA[x.id]] || 0;
      const [menos, mais] = el.querySelectorAll('.passo-btn');
      el.querySelector('small').textContent = incluso ? 'já vem no pacote'
        : junto(`Pix ${brl(x.precoPix)} · cartão ${brl(x.precoCartao)}`) + `${jaVem ? ` · além ${jaVem > 1 ? `dos ${jaVem} inclusos` : 'do incluso'}` : ''}`;
      Anima.valor(el.querySelector('output'), q);
      el.querySelector('output').classList.toggle('apagado', !q);
      menos.disabled = !q;
      mais.disabled = incluso || q >= maxExtra(x);
    });
  }

  function linhasTabela(r) {
    return [
      ['mao', `Sobra para você <small>cerca de ${num(r.horas)} h de trabalho</small>`, r.recebe],
      ['desl', `Deslocamento previsto <small>${r.visitas} ${r.visitas > 1 ? 'visitas' : 'visita'}</small>`, r.uber],
      ['fixos', 'Custo fixo <small>parte deste trabalho</small>', r.fixos],
      ['imposto', `Imposto <small>${num(S.imposto)}% do preço no Pix</small>`, r.imposto],
    ];
  }

  function linhasHoras(r) {
    const p = r.p;
    const d = r.desl;
    const n = C().trabalhosMes;
    const nomes = (lista) => esc(lista.map((x) => String(x.nome ?? '').split(' (')[0]).join(', '));
    const margemVal = r.pisoAplicado ? r.lucro : r.preco - r.custo - r.imposto - r.vidLiquido;
    const linhas = [
      ['mao', `Mão de obra <small>${fmtH(r.horasCob)} × ${brl(r.hAlvo)}, com ${fmtH(p.tempos.fixo)} de atendimento e entrega</small>`, r.mao],
      ['margem', `Margem de lucro <small>${S.margem}% sobre o custo, com o arredondamento</small>`, margemVal],
      ['desl', d.viagem ? 'Viagem <small>transporte, alimentação e hospedagem</small>'
        : `Uber / 99 ida e volta <small>${S.km} km, pico, ~${Math.round(d.minutos)} min por trecho${S.noite ? ', volta noturna' : ''}</small>`, d.total],
      ['fixos', `Custos fixos <small>${nomes(C().fixos)} ÷ ${n} trabalhos</small>`, r.fixos],
      ['dep', `Depreciação <small>${nomes(C().equipamentos.filter((e) => e.valor))} ÷ ${n}</small>`, r.dep],
      ['fundo', `Fundo de equipamentos <small>${nomes(C().compras)} ÷ ${n}</small>`, r.fundo],
      ['imposto', `Imposto <small>${S.imposto}% do preço</small>`, r.imposto],
    ];
    if (r.vidValor) linhas.splice(1, 0, ['video', `Vídeo <small>${esc(p.vids.filter((v) => v.valor).map((v) => `${v.qtd} ${v.nome.split(' (')[0]} × ${brl(v.valor)} no Pix`).join(', '))}${S.imposto > 0 ? ', com o imposto somado abaixo' : ''}</small>`, r.vidLiquido]);
    if (r.pisoAplicado) linhas.push(['piso', `Ajuste para o piso <small>mínimo de ${brl(C().piso)}${S.pix > 0 ? ', já com o desconto do Pix' : ''}</small>`, r.preco - (r.custo + r.lucro + r.imposto + r.vidLiquido)]);
    return linhas;
  }

  // O sinal é sempre sobre o preço da forma de pagamento escolhida.
  function pagamento(r) {
    const n = +S.parcelas || 1;
    // pacote com preço fixo: o preço de cartão da tabela já cobre as primeiras parcelas
    const coberto = r.tabela && n <= parcelasTabela();
    const taxa = coberto ? 0 : C().pagamento.taxas[n - 1] / 100;
    const total = coberto ? r.preco : r.tabela ? Math.max(r.preco, Math.ceil(r.pix / (1 - taxa))) : Math.ceil(r.preco / (1 - taxa));
    const pix = r.tabela ? r.pix : Math.round(r.preco * (1 - S.pix / 100));
    const sinal = (v) => Math.round((v * S.sinal) / 100);
    return { pix, taxa, total, parcela: total / n, sinal: sinal(pix), sinalCartao: sinal(total) };
  }

  const TEXTO_COBERTURA = 'Você recebe todas as fotos selecionadas e tratadas do período contratado.';
  const nomeExtra = (x) => (x.qtd > 1 ? `${x.qtd} × ` : '') + x.nome.replace(/ \([^)]*\)$/, '').replace(', junto com as fotos', '');

  function textoZap(r, pg) {
    const s = servico();
    const temVideo = r.tabela ? r.vids.length > 0 : S.midia !== 'foto';
    const midia = !r.tabela && S.midia === 'video' ? 'vídeo' : temVideo ? 'fotografia e vídeo' : 'fotografia';
    const L = [];
    L.push(S.cliente ? `Olá, ${S.cliente}! Tudo bem?` : 'Olá! Tudo bem?');
    L.push(`Segue o orçamento de ${midia} para ${s.cliente || s.nome.toLowerCase()}:`);
    L.push('');
    if (r.tabela) textoPacoteFixo(L, r); else textoPacoteHoras(L, r.p);
    if (S.local) L.push(`- Local: ${S.local}`);
    L.push('');
    const cartao = r.tabela || S.parcelas > 1;
    if (r.tabela) {
      const t = tabelaDe();
      if (t.notaCliente) L.push(t.notaCliente, '');
      L.push(`Pix ou dinheiro: ${brl(pg.pix)}`);
      const n = Math.min(S.parcelas, parcelasTabela());
      L.push(`Cartão: ${brl(r.preco)}${n > 1 ? ` em até ${n}x de ${brlc(r.preco / n)}` : ''}`);
      if (S.parcelas > n) L.push(`Ou em ${S.parcelas}x de ${brlc(pg.parcela)} (total ${brl(pg.total)})`);
    } else {
      L.push(`Investimento: ${brl(r.preco)}`);
      if (S.pix > 0) L.push(`Pix à vista: ${brl(pg.pix)}`);
      if (cartao) L.push(`Ou em até ${S.parcelas}x de ${brlc(pg.parcela)} no cartão`);
    }
    L.push('');
    const antes = L.length;
    if (r.tabela) {
      if (r.pac.albumDigital || r.extras.some((x) => x.id === 'album-digital')) L.push('Álbum digital em até 7 dias depois que você escolher as fotos.');
      const [uma, dez] = Object.keys(FOTOS_DO_EXTRA).map((id) => C().tabela.extras.find((x) => x.id === id));
      if (r.pac.fotos && uma) L.push(`Foto extra: ${brl(uma.precoPix)} cada${dez ? ` (10 fotos: ${brl(dez.precoPix)})` : ''}, no Pix.`);
    } else if (r.p.fotos && !r.p.cobertura) {
      const fe = C().fotoExtra;
      L.push(`Foto extra: R$ ${fe.valor} cada (a partir de ${fe.lote} fotos: R$ ${fe.valorLote} cada).`);
    }
    if (L.length > antes) L.push('');
    if (S.sinal > 0) L.push(`Para reservar a data, o sinal é de ${S.sinal}%: ${brl(pg.sinal)} no Pix${cartao ? ` ou ${brl(pg.sinalCartao)} no cartão${pg.total > r.preco && r.tabela ? ` em ${S.parcelas}x` : ''}` : ''}.`);
    L.push(`Orçamento válido por ${S.validade} dias.`);
    return L.join('\n');
  }

  function textoPacoteHoras(L, p) {
    L.push(`Pacote ${p.nome}`);
    L.push(`- ${fmtH(p.tempos.captacao)} de ${p.cobertura ? 'cobertura' : 'ensaio'}`);
    if (p.fotos) L.push(p.cobertura ? `- ${TEXTO_COBERTURA}` : `- ${p.fotos} fotos editadas`);
    if (p.vids.length) L.push(`- Vídeo: ${p.vids.map(nomeVideo).join(', ')}`);
  }

  function textoPacoteFixo(L, { pac, extras }) {
    L.push(pac.apresentacao ? pac.nome : `Pacote ${pac.nome}`);
    if (pac.apresentacao) L.push(pac.apresentacao);
    if (pac.textoCliente || pac.conteudo) L.push(`- ${pac.textoCliente || pac.conteudo}`);
    if (tabelaDe().venda === 'horas') L.push(`- ${TEXTO_COBERTURA}`);
    const fotos = extras.reduce((t, x) => t + x.qtd * (FOTOS_DO_EXTRA[x.id] || 0), 0);
    const nomes = extras.filter((x) => !FOTOS_DO_EXTRA[x.id]).map(nomeExtra);
    if (fotos) nomes.push(`${fotos} ${fotos > 1 ? 'fotos extras' : 'foto extra'}`);
    nomes.forEach((n) => L.push(`- Adicional: ${n}`));
    if (C().tabela.entrega) L.push(`- Entrega: ${C().tabela.entrega}`);
  }

  /* ---------- Copiar e WhatsApp ---------- */
  function limpaAviso() { $('zapStatus').hidden = true; }

  async function copiar() {
    const txt = $('zap').value;
    let ok = false;
    try { await navigator.clipboard.writeText(txt); ok = true; } catch (e) {
      const ta = $('zap');
      const tela = $('vTexto').hidden;
      if (tela) $('vTexto').hidden = false;
      ta.focus(); ta.select();
      try { ok = document.execCommand('copy'); } catch (e2) { ok = false; }
      if (tela) $('vTexto').hidden = true;
    }
    const st = $('zapStatus');
    st.hidden = false;
    st.classList.toggle('erro', !ok);
    st.textContent = ok
      ? `Texto copiado. Cole na conversa ${S.cliente ? 'com ' + S.cliente : 'do cliente'}.`
      : 'Não deu para copiar. Abra Editar, selecione o texto e copie.';
    if (location.hash === '#texto') location.hash = '#orcamento';
  }

  /* ---------- Folha de localização ---------- */
  const CHECK = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7"/></svg>';
  const fmtFator = (f) => f.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  function renderFolha() {
    $('portes').innerHTML = PORTES.map((p) => {
      const [nome, sub] = p.nome.replace(')', '').split(' (');
      return `<button type="button" class="porte" role="radio" aria-checked="${p.id === S.porte}" data-porte="${p.id}">${nome}<small>${sub || 'régua × ' + fmtFator(p.fator)}</small></button>`;
    }).join('');
    const busca = $('buscaUf').value.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    const casa = (t) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').includes(busca);
    $('ufs').innerHTML = REGIOES.map((r) => {
      const ufs = r.estados.filter((e) => !busca || casa(e[1]) || casa(e[0]));
      if (!ufs.length) return '';
      return `<p class="reg">${r.nome} · régua × ${fmtFator(r.fator)}</p>` + ufs.map((e) =>
        `<button type="button" class="uf" role="radio" aria-checked="${e[0] === S.estado}" data-uf="${e[0]}"><span>${e[1]}${e[2] ? ` <small class="dica-sm">× ${fmtFator(e[2])}</small>` : ''}</span>${CHECK}</button>`).join('');
    }).join('') || '<p class="dica">Nenhum estado com esse nome.</p>';
  }

  /* ---------- Folhas ----------
     No celular os ajustes abrem como folhas; em tela larga são cartões sempre à vista. */
  const largo = window.matchMedia('(min-width: 980px)');
  let precoAgora = 0;
  let precoAntes = null;   // preço quando a folha de ajuste abriu

  function abre(dlg) {
    dlg.classList.remove('saindo');
    if (dlg.classList.contains('ajuste')) {
      precoAntes = precoAgora;
      dlg.insertBefore($('impacto'), dlg.querySelector('.folha-pronto'));
      $('impacto').hidden = false;
      render();
    }
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
  }
  function fechaJa(dlg) {
    dlg.classList.remove('saindo');
    if (!dlg.open) return;
    if (dlg.close) dlg.close(); else dlg.removeAttribute('open');
    if (dlg.classList.contains('ajuste')) { precoAntes = null; $('impacto').hidden = true; }
  }
  async function fecha(dlg) {
    if (dlg.classList.contains('saindo')) return;
    dlg.classList.add('saindo');   // desce antes de fechar
    await Anima.fim(dlg);
    fechaJa(dlg);
  }
  function abreLocal() {
    $('buscaUf').value = '';
    renderFolha();
    abre($('folhaLocal'));
  }

  // Lista de serviços: painel sobre a tela no celular, sempre à vista em tela larga
  function listaServicos(abrir, foco) {
    $('servicoBox').classList.toggle('aberto', abrir);
    $('btnServico').setAttribute('aria-expanded', abrir);
    $('servicoAcao').textContent = abrir ? 'fechar' : `ver os ${SERVICOS.length}`;
    if (abrir) window.scrollTo({ top: 0 });
    if (foco) (abrir ? document.querySelector('#servicos [aria-checked="true"]') : $('btnServico')).focus({ preventScroll: true });
  }

  /* ---------- Eventos ---------- */
  function muda(fn, resetaAjustes = false) {
    fn();
    if (resetaAjustes) S.ajustes = {};
    limpaAviso();
    render();
  }

  function liga() {
    $('btnLocal').addEventListener('click', abreLocal);
    $('folhaPronto').addEventListener('click', () => fecha($('folhaLocal')));
    document.querySelectorAll('dialog.folha').forEach((dlg) => {
      dlg.addEventListener('cancel', (e) => { e.preventDefault(); fecha(dlg); });   // tecla Esc e botão voltar
      dlg.addEventListener('click', (e) => {
        if (e.target !== dlg || !dlg.open) return;
        const b = dlg.getBoundingClientRect();
        if (e.clientY < b.top || e.clientY > b.bottom || e.clientX < b.left || e.clientX > b.right) fecha(dlg);
      });
      const pronto = dlg.querySelector('.folha-pronto');
      if (pronto) pronto.addEventListener('click', () => fecha(dlg));
    });
    $('linhas').addEventListener('click', (e) => {
      const b = e.target.closest('[data-folha]');
      if (b) abre($(b.dataset.folha));
    });
    const papel = () => {
      document.querySelectorAll('.ajuste').forEach((dlg) => { if (largo.matches) { fechaJa(dlg); dlg.setAttribute('role', 'group'); } else dlg.removeAttribute('role'); });
      listaServicos(false);
    };
    largo.addEventListener('change', papel);
    papel();

    $('btnServico').addEventListener('click', () => listaServicos($('btnServico').getAttribute('aria-expanded') !== 'true', true));
    $('servicosFundo').addEventListener('click', () => listaServicos(false, true));
    $('servicoBox').addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('servicoBox').classList.contains('aberto')) listaServicos(false, true); });

    $('folhaLocal').addEventListener('click', (e) => {
      const po = e.target.closest('[data-porte]');
      if (po) { muda(() => { S.porte = po.dataset.porte; }); renderFolha(); return; }
      const uf = e.target.closest('[data-uf]');
      if (uf) { muda(() => { S.estado = uf.dataset.uf; }); renderFolha(); }
    });
    $('buscaUf').addEventListener('input', renderFolha);

    $('servicos').addEventListener('click', (e) => {
      const b = e.target.closest('.chip'); if (!b) return;
      muda(() => { S.servico = b.dataset.id; S.margem = S.base.margem = Config.margemDe(C(), S.servico); S.extras = {}; }, true);
      if (!largo.matches) listaServicos(false, true);
    });
    $('modo').addEventListener('change', (e) => muda(() => { S.modo = e.target.value; }, true));
    $('limpaExtras').addEventListener('click', () => muda(() => { S.extras = {}; }));
    $('extras').addEventListener('click', (e) => {
      const b = e.target.closest('.passo-btn'); if (!b) return;
      const id = b.closest('[data-x]').dataset.x;
      const x = C().tabela.extras.find((y) => y.id === id);
      muda(() => { S.extras = { ...S.extras, [id]: Math.min(maxExtra(x), Math.max(0, (+S.extras[id] || 0) + +b.dataset.d)) }; });
    });
    $('midia').addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      S.midia = b.dataset.v;
      if (S.midia !== 'foto' && !videosSel().length) S.qtd = { reels: 1 };
      montaTempos();
      muda(() => {}, true);
    });
    $('videos').addEventListener('click', (e) => {
      const b = e.target.closest('.passo-btn'); if (!b) return;
      const { id, d } = b.dataset;
      muda(() => {
        S.qtd = { ...S.qtd, [id]: Math.min(MAX_VIDEOS, Math.max(0, (S.qtd[id] || 0) + +d)) };
        delete S.ajustes.edVideo;   // a quantidade refaz as horas de edição de vídeo; o resto do ajuste fica
      });
    });
    $('pacotes').addEventListener('click', (e) => {
      const b = e.target.closest('.pacote'); if (!b) return;
      if (+b.dataset.i === S.pacote) return;
      muda(() => { S.pacote = +b.dataset.i; }, true);
    });
    $('tempos').addEventListener('click', (e) => {
      const b = e.target.closest('.passo-btn'); if (!b) return;
      const c = CAMPOS_TEMPO.find((x) => x.k === b.dataset.k);
      const atual = pacoteEfetivo(S.pacote).tempos[c.k];
      // arredonda para o passo antes de somar (ex.: 1h15 vira 1h30 ou 1h)
      const base = +b.dataset.d > 0 ? Math.floor(atual / c.step + 1e-9) * c.step : Math.ceil(atual / c.step - 1e-9) * c.step;
      const novo = Math.min(c.max, Math.max(0, base + c.step * +b.dataset.d));
      muda(() => { S.ajustes = { ...S.ajustes, [c.k]: novo }; });
    });
    $('restaurar').addEventListener('click', () => muda(() => {}, true));

    $('km').addEventListener('input', (e) => muda(() => { S.km = +e.target.value; S.atalho = ''; }));
    $('atalhos').addEventListener('click', (e) => {
      const b = e.target.closest('.chip'); if (!b) return;
      muda(() => { S.km = +b.dataset.km; S.atalho = b.dataset.nome; S.viagem = false; });
    });
    $('noite').addEventListener('change', (e) => muda(() => { S.noite = e.target.checked; }));
    $('viagem').addEventListener('change', (e) => muda(() => { S.viagem = e.target.checked; }));
    ['vTransp', 'vAlim', 'vHosp'].forEach((id) => $(id).addEventListener('input', (e) => muda(() => { S[id] = Math.max(0, +e.target.value || 0); })));

    $('margem').addEventListener('input', (e) => muda(() => { S.margem = +e.target.value; }));
    $('voltaDesl').addEventListener('click', () => muda(() => { S.km = KM_PADRAO; S.atalho = ''; S.noite = S.viagem = false; }));
    $('voltaMargem').addEventListener('click', () => muda(() => { S.margem = Config.margemDe(C(), S.servico); }));
    $('voltaPremissas').addEventListener('click', () => muda(() => { S.semestre = 'auto'; S.imposto = C().imposto; S.arredondar = String(C().arredondar); }));
    ['semestre', 'arredondar'].forEach((id) => $(id).addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (b) muda(() => { S[id] = b.dataset.v; });
    }));
    $('imposto').addEventListener('input', (e) => muda(() => { S.imposto = Math.min(40, Math.max(0, +e.target.value || 0)); }));
    $('horaValor').addEventListener('input', (e) => {
      const v = parseFloat(e.target.value);
      if (Number.isFinite(v) && v > 0) Config.grava(`hora.${periodo()}`, v);
    });

    // Configurações > Pacotes > Ver na tela inicial
    document.addEventListener('ver-pacote', (e) => {
      const { servico: id, modo, pacote } = e.detail;
      muda(() => {
        if (id !== S.servico) { S.servico = id; S.margem = S.base.margem = Config.margemDe(C(), id); S.extras = {}; }
        S.modo = modo; S.pacote = pacote;
      }, true);
      window.addEventListener('hashchange', () => $('pacotes').children[S.pacote].scrollIntoView({ block: 'center' }), { once: true });
      location.hash = '';
    });

    $('compToggle').addEventListener('click', () => { compAberta = !compAberta; render(); });

    $('pix').addEventListener('input', (e) => muda(() => { S.pix = Math.min(20, Math.max(0, +e.target.value || 0)); }));
    $('sinal').addEventListener('input', (e) => muda(() => { S.sinal = Math.min(100, Math.max(0, +e.target.value || 0)); }));
    $('parcelas').addEventListener('change', (e) => muda(() => { S.parcelas = +e.target.value; }));

    ['cliente', 'local'].forEach((id) => $(id).addEventListener('input', (e) => { muda(() => { S[id] = e.target.value.trim(); }); }));
    $('validade').addEventListener('input', (e) => { muda(() => { S.validade = Math.max(1, +e.target.value || 7); }); });
    $('zap').addEventListener('input', () => { zapEditado = true; limpaAviso(); mostraTexto(); });
    $('regerar').addEventListener('click', () => { zapEditado = false; limpaAviso(); render(); });
    $('msgVer').addEventListener('click', () => {
      const v = $('mensagem').classList.toggle('aberta');
      $('msgVer').textContent = v ? 'Fechar' : 'Ver';
      $('msgVer').setAttribute('aria-expanded', v);
    });
    $('copiar').addEventListener('click', copiar);
    $('copiarTexto').addEventListener('click', copiar);
  }

  /* ---------- Versão ---------- */
  // SemVer: compara MAIOR, MENOR e CORREÇÃO como números (2.1.10 é mais nova que 2.1.9)
  function maisNova(a, b) {
    const x = a.split('.').map(Number), y = b.split('.').map(Number);
    const i = [0, 1, 2].find((k) => x[k] !== y[k]);
    return i !== undefined && x[i] > y[i];
  }

  // Compara a versão aberta com a publicada (lida do sw.js, sem passar pelo cache).
  async function confereVersao() {
    const msg = $('versaoMsg');
    msg.textContent = 'Conferindo se é a mais nova…';
    $('versaoAtualizar').hidden = true;
    try {
      const res = await fetch('sw.js', { cache: 'no-store' });
      const site = res.ok && ((await res.text()).match(/calc-cg-(\d+\.\d+\.\d+)/) || [])[1];
      if (!site) throw new Error('sem versão');
      const antiga = maisNova(site, VERSAO_APP);
      msg.textContent = antiga ? `Há uma versão mais nova no site: ${site}.` : 'Você está na versão mais nova.';
      $('versaoAtualizar').hidden = !antiga;
      TelaConfig.versao(antiga ? `${VERSAO_APP} · há uma mais nova: ${site}` : `${VERSAO_APP} · a mais nova`, antiga);
    } catch (e) {
      msg.textContent = 'Não deu para conferir agora. Verifique a internet.';
    }
  }

  /* ---------- Telas ----------
     Orçar, Preço e Enviar: uma por vez no celular (classe .fora esconde as outras), juntas em tela larga. */
  const JUNTAS = ['trabalho', 'preco', 'orcamento'];
  const TELAS = { trabalho: 'vTrabalho', preco: 'vPreco', orcamento: 'vOrcamento', texto: 'vTexto', config: 'vConfig' };
  let telaAtual = null;
  function rota() {
    const h = location.hash.replace('#', '');
    const [nome, ...sub] = h.split('/').map((x) => { try { return decodeURIComponent(x); } catch (e) { return x; } });
    const tela = TELAS[nome] ? nome : 'trabalho';
    const junta = JUNTAS.includes(tela);
    $('palco').hidden = !junta;
    $('topo').hidden = !junta;
    $('topo').classList.toggle('fora', tela !== 'trabalho');
    JUNTAS.forEach((k) => $(TELAS[k]).classList.toggle('fora', k !== tela));
    ['texto', 'config'].forEach((k) => { $(TELAS[k]).hidden = k !== tela; });
    document.body.classList.toggle('na-config', tela === 'config');
    document.body.classList.toggle('tela-inteira', !junta);
    if (tela !== telaAtual) { document.querySelectorAll('.ajuste[open]').forEach(fechaJa); listaServicos(false); }
    let rolagem = 0;
    if (tela === 'config') {
      rolagem = TelaConfig.mostra(sub);
      if (telaAtual !== 'config') { rolagem = 0; confereVersao(); }
    }
    if (tela !== 'orcamento' && tela !== 'texto') limpaAviso();
    if (tela !== telaAtual || tela === 'config') window.scrollTo(0, rolagem);
    telaAtual = tela;
  }

  /* ---------- Início ---------- */
  montaSelects();
  montaServicos();
  montaPacotes();
  montaTempos();
  document.querySelectorAll('details.recolhe').forEach(Anima.details);
  liga();
  render();
  TelaConfig.iniciar();
  Nuvem.iniciar();
  $('versaoRodape').textContent = `Versão ${VERSAO_APP}`;
  $('versaoNum').textContent = VERSAO_APP;
  TelaConfig.versao(VERSAO_APP, false);
  $('cfgLista').addEventListener('click', TelaConfig.guardaRolagem);
  $('versaoAtualizar').addEventListener('click', () => location.reload());
  Config.on(() => { sincronizaPadroes(); montaSelects(); montaServicos(); render(); });
  // configuração vinda da nuvem ou de outra janela: redesenha a página de Configurações que estiver aberta
  document.addEventListener('config-trocada', () => { if (telaAtual === 'config') { const y = window.scrollY; rota(); window.scrollTo(0, y); } });
  window.addEventListener('hashchange', rota);
  rota();

  // app instalável e offline
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }
})();
