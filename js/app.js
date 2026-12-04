/* Calculadora de Precificação · Carlos Gatinho
   Lógica da tela principal. Fórmula na seção 6 do PRD. */
(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const CHAVE = 'calc-cg-v1';

  /* ---------- Estado ---------- */
  const C = () => Config.get();
  const inicial = {
    estado: 'PA', porte: 'capital', servico: 'familia', midia: 'foto', videos: ['reels'],
    pacote: 1, ajustes: {}, km: 12, atalho: '', noite: false, viagem: false, vTransp: 0, vAlim: 0, vHosp: 0,
    margem: C().margem, semestre: 'auto', imposto: C().imposto, arredondar: String(C().arredondar),
    pix: C().pagamento.pixDesconto, sinal: C().pagamento.sinal,
    parcelas: 3, cliente: '', local: '', validade: 7,
  };
  let S = { ...inicial };
  try { S = { ...inicial, ...JSON.parse(localStorage.getItem(CHAVE) || '{}') }; } catch (e) { /* estado novo */ }
  let zapEditado = false;
  const salvar = () => { try { localStorage.setItem(CHAVE, JSON.stringify(S)); } catch (e) { /* sem armazenamento */ } };

  /* ---------- Formatação ---------- */
  const brl = (v) => 'R$ ' + Math.round(v).toLocaleString('pt-BR');
  // escapa textos vindos das Configurações ou de um backup antes de ir para o HTML
  const esc = (t) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const num = (v, d = 1) => v.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: d });
  const fmtH = (h) => {
    if (h <= 0) return '0h';
    const hh = Math.floor(h + 1e-9), mm = Math.round((h - hh) * 60);
    if (!hh) return mm + 'min';
    return mm ? `${hh}h${String(mm).padStart(2, '0')}` : `${hh}h`;
  };
  const servico = () => SERVICOS.find((s) => s.id === S.servico) || SERVICOS[0];
  // vídeos com horas de edição e faixa de mercado vindas das Configurações
  const videosSel = () => VIDEOS.filter((v) => S.videos.includes(v.id)).map((v) => ({ ...v, ...(C().videos[v.id] || {}) }));
  const mercadoServico = (s) => C().mercado[s.id] || s.mercado;

  /* ---------- Valor da hora ---------- */
  function periodo() {
    if (S.semestre !== 'auto') return S.semestre;
    const d = new Date();
    if (d.getFullYear() < 2027) return 's1';
    return d.getMonth() < 6 ? 's1' : 's2';
  }
  const horaAlvo = () => +C().hora[periodo()] || 0;

  /* ---------- Pacotes ---------- */
  function pacoteBase(i) {
    const s = servico();
    const temFoto = S.midia !== 'video';
    const temVideo = S.midia !== 'foto';
    const vids = temVideo ? videosSel() : [];
    let nome, captacao, fotos, edFoto;
    if (s.tipo === 'ensaio') {
      const p = PACOTES_ENSAIO[i];
      nome = p.nome;
      captacao = (s.captacao || [])[i] ?? p.captacao;
      fotos = p.fotos;
      edFoto = (fotos * (s.minPorFoto || MIN_POR_FOTO)) / 60;
    } else {
      nome = PACOTES_EVENTO[i];
      captacao = s.cobertura[i];
      fotos = captacao * FOTOS_POR_HORA_EVENTO;
      edFoto = captacao * (s.edicaoPorHora || 1);
    }
    if (!temFoto) { fotos = 0; edFoto = 0; }
    if (temFoto && temVideo) captacao *= FOTO_VIDEO_CAPTACAO;
    const edVideo = vids.reduce((t, v) => t + v.edicao, 0);
    return {
      nome, fotos, cobertura: s.tipo === 'evento' ? s.cobertura[i] : null, vids,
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
    const minutos = (S.km / u.velocidade) * 60;
    const econ = Math.max(u.minimo, u.base + S.km * u.porKm + minutos * u.porMin);
    const trecho = econ * (1 + u.comfort) / 2;
    const volta = trecho * (S.noite ? 1 + u.noite : 1);
    return { total: trecho + volta, minutos, trecho };
  }

  /* ---------- Cálculo ---------- */
  const somaFixos = () => C().fixos.reduce((t, f) => t + (+f.mensal || 0), 0);
  const somaDep = () => C().equipamentos.reduce((t, e) => t + (e.valor ? e.valor / (e.vidaMeses || 1) : 0), 0);
  const somaFundo = () => C().compras.reduce((t, c) => t + (c.valor ? c.valor / (c.meses || 1) : 0), 0);

  function arredonda(v) {
    if (S.arredondar === 'final7') return Math.ceil((v - 7) / 10) * 10 + 7;
    const m = +S.arredondar || 10;
    return Math.ceil(v / m) * m;
  }

  function calcula(i) {
    const p = pacoteEfetivo(i);
    const t = p.tempos;
    const horas = t.fixo + t.captacao + t.edFoto + t.edVideo;
    const hAlvo = horaAlvo();
    const mao = horas * hAlvo;
    const desl = deslocamento();
    const n = Math.max(1, +C().trabalhosMes || 1);
    const fixos = somaFixos() / n;
    const dep = somaDep() / n;
    const fundo = somaFundo() / n;
    const operacional = desl.total + fixos + dep + fundo;
    const custo = mao + operacional;
    const lucro = custo * (S.margem / 100);
    const imp = S.imposto / 100;
    const bruto = (custo + lucro) / (1 - imp);
    let preco = arredonda(bruto);
    const piso = +C().piso || 0;
    const pisoAplicado = preco < piso;
    if (pisoAplicado) preco = piso;
    const imposto = preco * imp;
    const recebe = preco - imposto - operacional;
    return { p, horas, hAlvo, mao, desl, fixos, dep, fundo, operacional, custo, lucro, bruto, preco, pisoAplicado, imposto, recebe, ajuste: preco - bruto };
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
  function faixaMercado() {
    const s = servico();
    const vids = videosSel();
    const fv = vids.reduce((a, v) => [a[0] + v.mercado[0], a[1] + v.mercado[1]], [0, 0]);
    let faixa;
    const ms = mercadoServico(s);
    if (S.midia === 'foto') faixa = ms;
    else if (S.midia === 'video') faixa = vids.length ? fv : null;
    else faixa = vids.length ? [(ms[0] + fv[0]) * FOTO_VIDEO_DESCONTO, (ms[1] + fv[1]) * FOTO_VIDEO_DESCONTO] : ms;
    if (!faixa) return null;
    const f = fatorLocal();
    const r = (v) => Math.round((v * f) / 10) * 10;
    return [r(faixa[0]), r(faixa[1])];
  }

  /* ---------- Montagem da interface ---------- */
  function montaSelects() {
    const est = $('estado');
    est.innerHTML = REGIOES.map((r) => `<optgroup label="${r.nome}">${r.estados.map((e) => `<option value="${e[0]}">${e[1]}</option>`).join('')}</optgroup>`).join('');
    $('porte').innerHTML = PORTES.map((p) => `<option value="${p.id}">${p.nome}</option>`).join('');
    const max = Math.max(1, Math.round(+C().pagamento.maxParcelas || 1));
    if (S.parcelas > max) S.parcelas = max;
    $('parcelas').innerHTML = Array.from({ length: max }, (_, k) => `<option value="${k + 1}">${k + 1}x</option>`).join('');
  }

  function montaServicos() {
    $('servicos').innerHTML = SERVICOS.map((s) => `<button type="button" class="chip" role="radio" data-id="${s.id}">${s.nome}</button>`).join('');
    $('videos').innerHTML = VIDEOS.map((v) => `<button type="button" class="chip" aria-pressed="false" data-id="${v.id}">${v.nome}</button>`).join('');
    $('atalhos').innerHTML = C().atalhos.map((a) => { const km = +a.km || 0; return `<button type="button" class="chip" data-km="${km}" data-nome="${esc(a.nome)}">${esc(a.nome)} · ${km} km</button>`; }).join('');
  }

  // Atendimento e entrega (0,5 h cada) entram na conta, mas não aparecem como slider.
  const CAMPOS_TEMPO = [
    { k: 'captacao', nome: 'Captação', max: 12, step: 0.5 },
    { k: 'edFoto', nome: 'Edição de foto', max: 20, step: 0.5, foto: true },
    { k: 'edVideo', nome: 'Edição de vídeo', max: 40, step: 1, video: true },
  ];

  function montaTempos() {
    const temFoto = S.midia !== 'video', temVideo = S.midia !== 'foto';
    const campos = CAMPOS_TEMPO.filter((c) => (!c.foto || temFoto) && (!c.video || temVideo));
    $('tempos').innerHTML = campos.map((c) => `
      <div class="cartao">
        <div class="slider-topo"><label for="t-${c.k}">${c.nome}</label><output id="o-${c.k}" class="valor-slider"></output></div>
        <input type="range" id="t-${c.k}" data-k="${c.k}" min="0" max="${c.max}" step="${c.step}">
      </div>`).join('');
  }

  function preencheSlider(el) {
    const p = ((el.value - el.min) / (el.max - el.min)) * 100;
    el.style.setProperty('--p', p + '%');
  }

  /* ---------- Render ---------- */
  function render() {
    const s = servico();
    const r = calcula(S.pacote);
    const sem = periodo() === 's1' ? '1º' : '2º';

    // Topo
    $('metaChip').innerHTML = `${sem} semestre · sua hora <b>${brl(r.hAlvo)}/h</b>`;
    $('premResumo').textContent = `${brl(r.hAlvo)}/h · imposto ${S.imposto}%`;

    // Seleções
    $('estado').value = S.estado;
    $('porte').value = S.porte;
    document.querySelectorAll('#servicos .chip').forEach((b) => b.setAttribute('aria-checked', b.dataset.id === S.servico));
    document.querySelectorAll('#midia button').forEach((b) => b.setAttribute('aria-checked', b.dataset.v === S.midia));
    $('videoBox').hidden = S.midia === 'foto';
    document.querySelectorAll('#videos .chip').forEach((b) => b.setAttribute('aria-pressed', S.videos.includes(b.dataset.id)));

    // Pacotes
    $('pacotes').innerHTML = [0, 1, 2].map((i) => {
      const c = calcula(i);
      const p = c.p;
      const partes = [];
      if (p.cobertura) partes.push(`${fmtH(p.cobertura)} de cobertura`);
      if (p.fotos) partes.push(p.cobertura ? `~${p.fotos} fotos` : `${p.fotos} fotos`);
      if (!p.cobertura) partes.push(`${fmtH(p.tempos.captacao)} de ensaio`);
      if (p.vids.length) partes.push(p.vids.map((v) => v.nome.split(' (')[0]).join(' + '));
      const ajustado = i === S.pacote && Object.keys(S.ajustes).length;
      return `<button type="button" class="pacote" role="radio" aria-checked="${i === S.pacote}" data-i="${i}">
        <span class="p-nome">${p.nome}</span>
        <span class="p-desc">${partes.join(' · ')}</span>
        <span class="p-preco">${brl(c.preco)}</span>
        ${ajustado ? '<span class="p-ajuste">tempos ajustados</span>' : ''}
      </button>`;
    }).join('');

    // Tempos
    const t = r.p.tempos;
    document.querySelectorAll('#tempos input[type=range]').forEach((el) => {
      el.value = t[el.dataset.k];
      $('o-' + el.dataset.k).textContent = fmtH(+el.value);
      preencheSlider(el);
    });
    $('restaurar').hidden = !Object.keys(S.ajustes).length;

    // Deslocamento
    $('km').value = S.km; preencheSlider($('km'));
    $('kmOut').textContent = S.viagem ? 'viagem' : `${S.km} km`;
    $('noite').checked = S.noite;
    $('viagem').checked = S.viagem;
    $('viagemBox').hidden = !S.viagem;
    $('km').disabled = S.viagem;
    $('avisoViagem').hidden = S.viagem || S.km <= C().uber.limiteViagem;
    $('avisoViagem').textContent = `Acima de ${C().uber.limiteViagem} km: considere o modo viagem.`;
    $('noiteRot').textContent = `Volta após 22 h (+${Math.round(C().uber.noite * 100)}%)`;
    $('atalhos').hidden = !C().atalhos.length;
    document.querySelectorAll('#atalhos .chip').forEach((b) => b.setAttribute('aria-pressed', !S.viagem && b.dataset.nome === S.atalho && +b.dataset.km === S.km));

    // Margem e premissas
    $('margem').value = S.margem; preencheSlider($('margem'));
    $('margemOut').textContent = S.margem + '%';
    $('semestre').value = S.semestre;
    $('imposto').value = S.imposto;
    $('arredondar').value = S.arredondar;
    $('horaRot').textContent = `Sua hora no ${sem} semestre (R$)`;
    if (document.activeElement !== $('horaValor')) $('horaValor').value = r.hAlvo;

    // Resultado
    $('rCusto').textContent = brl(r.operacional + r.imposto);
    $('rRecebe').textContent = brl(r.recebe);
    $('rPreco').textContent = brl(r.preco);
    $('bPreco').textContent = brl(r.preco);
    $('avisoPiso').hidden = !r.pisoAplicado;
    $('avisoPiso').textContent = r.pisoAplicado ? `O cálculo deu ${brl(r.bruto)}; aplicado o piso de ${brl(C().piso)}.` : '';

    // Indicadores
    const horaReal = r.horas ? r.recebe / r.horas : 0;
    $('iHora').textContent = brl(horaReal) + '/h';
    const hd = +C().horaDesign;
    $('iHoraSub').textContent = hd ? `· ${num(horaReal / hd)}× a sua hora de design` : '';

    // Régua
    const faixa = faixaMercado();
    const estadoNome = REGIOES.flatMap((x) => x.estados).find((e) => e[0] === S.estado)[1];
    const porteNome = PORTES.find((p) => p.id === S.porte).nome.split(' (')[0];
    const midiaNome = { foto: 'foto', video: 'vídeo', ambos: 'foto + vídeo' }[S.midia];
    $('reguaLocal').textContent = `${s.nome} (${midiaNome}) · ${estadoNome} · ${porteNome}`;
    const selo = $('selo');
    if (faixa) {
      const topo = Math.max(faixa[1] * 1.35, r.preco * 1.08);
      $('reguaFaixa').style.left = (faixa[0] / topo) * 100 + '%';
      $('reguaFaixa').style.width = ((faixa[1] - faixa[0]) / topo) * 100 + '%';
      $('reguaMarca').style.left = Math.min(100, (r.preco / topo) * 100) + '%';
      $('reguaMin').textContent = `mín. ${brl(faixa[0])}`;
      $('reguaMax').textContent = `máx. ${brl(faixa[1])}`;
      const pos = r.preco < faixa[0] ? ['abaixo', 'Abaixo da faixa'] : r.preco > faixa[1] ? ['acima', 'Acima da faixa'] : ['ok', 'Dentro da faixa'];
      selo.className = 'selo ' + pos[0];
      selo.textContent = pos[1];
      $('regua').hidden = false;
    } else {
      selo.className = 'selo'; selo.textContent = 'Escolha uma entrega de vídeo';
      $('regua').hidden = true; $('reguaMin').textContent = ''; $('reguaMax').textContent = '';
    }

    // Composição
    const d = r.desl;
    const deslTxt = d.viagem ? 'Viagem <small>transporte, alimentação e hospedagem</small>'
      : `Uber / 99 ida e volta <small>${S.km} km, ~${Math.round(d.minutos)} min por trecho${S.noite ? ', volta noturna' : ''}</small>`;
    const n = C().trabalhosMes;
    const nomes = (lista) => esc(lista.map((x) => String(x.nome ?? '').split(' (')[0]).join(', '));
    const linhas = [
      [`Mão de obra <small>${fmtH(r.horas)} × ${brl(r.hAlvo)}/h, inclui ${fmtH(r.p.tempos.fixo)} de atendimento e entrega</small>`, r.mao],
      [deslTxt, d.total],
      [`Custos fixos <small>${nomes(C().fixos)} ÷ ${n} trabalhos</small>`, r.fixos],
      [`Depreciação <small>${nomes(C().equipamentos.filter((e) => e.valor))} ÷ ${n}</small>`, r.dep],
      [`Fundo de equipamentos <small>${nomes(C().compras)} ÷ ${n}</small>`, r.fundo],
      // o arredondamento fica dentro da margem; só o ajuste ao piso aparece à parte
      [`Margem de lucro <small>${S.margem}% sobre o custo</small>`, r.pisoAplicado ? r.lucro : r.preco - r.custo - r.imposto],
      [`Imposto <small>${S.imposto}% do preço</small>`, r.imposto],
    ];
    if (r.pisoAplicado) linhas.push([`Ajuste para o piso <small>mínimo de ${brl(C().piso)}</small>`, r.preco - (r.custo + r.lucro + r.imposto)]);
    $('composicao').innerHTML = linhas.map(([a, v]) => `<dt>${a}</dt><dd>${brl(v)}</dd>`).join('')
      + `<dt class="total">Preço final</dt><dd class="total">${brl(r.preco)}</dd>`;

    // Pagamento
    const pg = pagamento(r.preco);
    $('pix').value = S.pix; $('sinal').value = S.sinal; $('parcelas').value = S.parcelas;
    $('pagamento').innerHTML = [
      ['Pix à vista', brl(pg.pix)],
      [`Sinal (${S.sinal}%)`, brl(pg.sinal)],
      ['Restante', brl(r.preco - pg.sinal)],
      [`Cartão ${S.parcelas}x <small>taxa repassada: ${num(pg.taxa * 100)}%</small>`, `${S.parcelas}x ${brl(pg.parcela)} <small>(${brl(pg.total)})</small>`],
    ].map(([a, v]) => `<dt>${a}</dt><dd>${v}</dd>`).join('');
    $('pagResumo').textContent = `Pix ${brl(pg.pix)} · ${S.parcelas}x ${brl(pg.parcela)}`;

    // WhatsApp
    $('cliente').value = S.cliente; $('local').value = S.local; $('validade').value = S.validade;
    if (!zapEditado) $('zap').value = textoZap(r, pg);

    salvar();
  }

  function pagamento(preco) {
    const P = C().pagamento;
    const n = +S.parcelas || 1;
    const taxa = (P.taxaBase + P.taxaPorParcela * (n - 1)) / 100;
    const total = Math.ceil(preco / (1 - taxa));
    return { pix: Math.round(preco * (1 - S.pix / 100)), sinal: Math.round((preco * S.sinal) / 100), taxa, total, parcela: total / n };
  }

  function textoZap(r, pg) {
    const s = servico();
    const p = r.p;
    const midia = { foto: 'fotografia', video: 'vídeo', ambos: 'fotografia e vídeo' }[S.midia];
    const L = [];
    L.push(S.cliente ? `Olá, ${S.cliente}! Tudo bem?` : 'Olá! Tudo bem?');
    L.push(`Segue o orçamento de ${midia} para ${s.nome.toLowerCase()}:`);
    L.push('');
    L.push(`Pacote ${p.nome}`);
    if (p.cobertura) L.push(`- ${fmtH(p.tempos.captacao)} de cobertura`);
    else L.push(`- ${fmtH(p.tempos.captacao)} de ensaio`);
    if (p.fotos) L.push(p.cobertura ? `- Cerca de ${p.fotos} fotos editadas` : `- ${p.fotos} fotos editadas`);
    if (p.vids.length) L.push(`- Vídeo: ${p.vids.map((v) => v.nome).join(', ')}`);
    if (S.local) L.push(`- Local: ${S.local}`);
    L.push('');
    L.push(`Investimento: ${brl(r.preco)}`);
    if (S.pix > 0) L.push(`Pix à vista: ${brl(pg.pix)}`);
    if (S.parcelas > 1) L.push(`Ou em até ${S.parcelas}x de ${brl(pg.parcela)} no cartão`);
    L.push('');
    const prazo = Math.max(s.prazo, p.vids.some((v) => v.id === 'longo') ? 30 : p.vids.length ? 20 : 0);
    L.push(`Entrega em até ${prazo} dias.`);
    if (p.fotos && !p.cobertura) {
      const fe = C().fotoExtra;
      L.push(`Foto extra: R$ ${fe.valor} cada (a partir de ${fe.lote} fotos: R$ ${fe.valorLote} cada).`);
    }
    L.push('');
    if (S.sinal > 0) L.push(`Para reservar a data, o sinal é de ${S.sinal}% (${brl(pg.sinal)}) via Pix.`);
    L.push(`Orçamento válido por ${S.validade} dias.`);
    return L.join('\n');
  }

  /* ---------- Eventos ---------- */
  function muda(fn, resetaAjustes = false) {
    fn();
    if (resetaAjustes) S.ajustes = {};
    render();
  }

  function liga() {
    $('estado').addEventListener('change', (e) => muda(() => { S.estado = e.target.value; }));
    $('porte').addEventListener('change', (e) => muda(() => { S.porte = e.target.value; }));

    $('servicos').addEventListener('click', (e) => {
      const b = e.target.closest('.chip'); if (!b) return;
      muda(() => { S.servico = b.dataset.id; }, true);
    });
    $('midia').addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      muda(() => { S.midia = b.dataset.v; if (S.midia !== 'foto' && !S.videos.length) S.videos = ['reels']; }, true);
      montaTempos(); render();
    });
    $('videos').addEventListener('click', (e) => {
      const b = e.target.closest('.chip'); if (!b) return;
      muda(() => {
        const id = b.dataset.id;
        S.videos = S.videos.includes(id) ? S.videos.filter((x) => x !== id) : [...S.videos, id];
      }, true);
    });
    $('pacotes').addEventListener('click', (e) => {
      const b = e.target.closest('.pacote'); if (!b) return;
      if (+b.dataset.i === S.pacote) return;
      muda(() => { S.pacote = +b.dataset.i; }, true);
    });
    $('tempos').addEventListener('input', (e) => {
      if (!e.target.dataset.k) return;
      muda(() => { S.ajustes = { ...S.ajustes, [e.target.dataset.k]: +e.target.value }; });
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
    $('semestre').addEventListener('change', (e) => muda(() => { S.semestre = e.target.value; }));
    $('imposto').addEventListener('input', (e) => muda(() => { S.imposto = Math.min(40, Math.max(0, +e.target.value || 0)); }));
    $('arredondar').addEventListener('change', (e) => muda(() => { S.arredondar = e.target.value; }));
    $('horaValor').addEventListener('input', (e) => {
      const v = parseFloat(e.target.value);
      if (Number.isFinite(v) && v > 0) Config.grava(`hora.${periodo()}`, v);
    });

    $('pix').addEventListener('input', (e) => muda(() => { S.pix = Math.min(20, Math.max(0, +e.target.value || 0)); }));
    $('sinal').addEventListener('input', (e) => muda(() => { S.sinal = Math.min(100, Math.max(0, +e.target.value || 0)); }));
    $('parcelas').addEventListener('change', (e) => muda(() => { S.parcelas = +e.target.value; }));

    ['cliente', 'local'].forEach((id) => $(id).addEventListener('input', (e) => { zapEditado = false; muda(() => { S[id] = e.target.value.trim(); }); }));
    $('validade').addEventListener('input', (e) => { zapEditado = false; muda(() => { S.validade = Math.max(1, +e.target.value || 7); }); });
    $('zap').addEventListener('input', () => { zapEditado = true; });
    $('regerar').addEventListener('click', () => { zapEditado = false; render(); });
    $('copiar').addEventListener('click', copiar);
    $('bCopiar').addEventListener('click', copiar);
  }

  async function copiar() {
    const txt = $('zap').value;
    let ok = false;
    try { await navigator.clipboard.writeText(txt); ok = true; } catch (e) {
      const ta = $('zap'); ta.focus(); ta.select();
      try { ok = document.execCommand('copy'); } catch (e2) { ok = false; }
    }
    $('zapStatus').textContent = ok ? 'Copiado. É só colar no WhatsApp.' : 'Não deu para copiar: selecione o texto e copie.';
    const b = $('bCopiar'); const orig = b.textContent;
    b.textContent = ok ? 'Copiado' : 'Falhou';
    setTimeout(() => { b.textContent = orig; $('zapStatus').textContent = ''; }, 2500);
  }

  /* ---------- Telas ---------- */
  function rota() {
    const cfg = location.hash === '#config';
    $('vCalc').hidden = cfg;
    $('vConfig').hidden = !cfg;
    $('barra').hidden = cfg;
    $('btnConfig').hidden = cfg;
    if (cfg) TelaConfig.render();
    window.scrollTo(0, 0);
  }

  /* ---------- Início ---------- */
  montaSelects();
  montaServicos();
  montaTempos();
  liga();
  render();
  TelaConfig.iniciar();
  Config.on(() => { montaSelects(); montaServicos(); render(); });
  window.addEventListener('hashchange', rota);
  rota();

  // app instalável e offline
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }
})();
