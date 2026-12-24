/* Sincronização das configurações entre aparelhos, na conta Google do dono (Firebase, plano gratuito).
   Opcional: sem entrar, o app funciona como sempre, só com o que está no aparelho.
   O orçamento aberto (cliente, local, mensagem) nunca sai daqui: só as Configurações sincronizam.
   Entrar fica em entrar.html; a conta, em conta.js. */

/* ---------- Junção ----------
   Compara o que mudou em cada lado desde a última sincronização (base) e fica com as duas mudanças.
   Pacotes e itens de lista contam inteiros: se os dois lados mudaram o mesmo, vale o mais recente. */
const Junta = (() => {
  'use strict';
  const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
  const grupo = (x) => !!x && typeof x === 'object' && !Array.isArray(x);

  function igual(a, b) {
    if (a === b) return true;
    if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => igual(x, b[i]));
    if (!grupo(a) || !grupo(b)) return false;
    return [...new Set([...Object.keys(a), ...Object.keys(b)])].every((k) => igual(a[k], b[k]));
  }

  // O que identifica cada item das listas: o id ou, sem ele, o nome. Com nomes repetidos, a lista conta inteira.
  function chaveDe(listas) {
    return ['id', 'nome'].find((k) => listas.every((l) => {
      const v = l.map((x) => (grupo(x) ? x[k] : undefined));
      return v.every((x) => typeof x === 'string') && new Set(v).size === v.length;
    }));
  }

  function lista(base, meu, deles, meuVence, k) {
    const acha = (l, id) => l.find((x) => x[k] === id);
    const ids = (l) => l.map((x) => x[k]);
    const [primeira, segunda] = igual(ids(meu), ids(base)) ? [deles, meu] : [meu, deles];   // a ordem de quem mudou a ordem
    return [...new Set([...ids(primeira), ...ids(segunda)])].map((id) => {
      const [b, m, d] = [base, meu, deles].map((l) => acha(l, id));
      // um serviço da tabela tem pacotes dentro: junta pacote por pacote
      return m && d && Array.isArray(m.pacotes) && Array.isArray(d.pacotes) ? tudo(b, m, d, meuVence) : item(b, m, d, meuVence);
    }).filter((x) => x !== undefined);
  }

  function item(base, meu, deles, meuVence) {
    if (igual(meu, deles) || igual(deles, base)) return clone(meu);
    if (igual(meu, base)) return clone(deles);
    if (meu === undefined) return clone(deles);   // um apagou e o outro mudou: fica a mudança
    if (deles === undefined) return clone(meu);
    return clone(meuVence ? meu : deles);
  }

  function tudo(base, meu, deles, meuVence) {
    if (grupo(meu) && grupo(deles)) {
      const b = grupo(base) ? base : {};
      const r = {};
      [...new Set([...Object.keys(deles), ...Object.keys(meu)])].forEach((k) => {
        const v = tudo(b[k], meu[k], deles[k], meuVence);
        if (v !== undefined) r[k] = v;
      });
      return r;
    }
    if (Array.isArray(meu) && Array.isArray(deles) && !igual(meu, deles)) {
      const b = Array.isArray(base) ? base : [];
      const k = chaveDe([b, meu, deles]);
      if (k) return lista(b, meu, deles, meuVence, k);
    }
    return item(base, meu, deles, meuVence);
  }

  return { tudo, igual, clone, chaveDe };
})();

const Nuvem = (() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const { brl, esc } = Texto;
  const { igual, clone } = Junta;
  const { CHAVE, Falha, le, guarda, pedido, pronta } = Conta;
  const FORMATO = 1;              // aumentar quando uma versão antiga do app não puder mais gravar por cima
  const LIMITE = 200000;          // caracteres; o mesmo das regras do banco
  const HISTORICO = 30;           // versões guardadas
  const PESSOAIS = ['horaDesign', 'atalhos'];

  /* ---------- Situação ---------- */
  const TEXTOS = {
    desligada: 'só neste aparelho', enviando: 'sincronizando…', ok: 'em dia', offline: 'sem internet: envia quando voltar',
    entrar: 'entre de novo na sua conta', escolher: 'escolha o que vale', atualizar: 'atualize o app neste aparelho para sincronizar',
    permissao: 'esta conta não está liberada no banco', cota: 'a cota gratuita de hoje acabou: volta amanhã', erro: 'não deu para sincronizar agora',
  };
  const ATENCAO = ['entrar', 'escolher', 'atualizar', 'permissao', 'erro'];
  let situacao = 'desligada';
  let detalhe = '';
  function marca(s, txt = '') { situacao = s; detalhe = txt; pinta(); }

  // A chave de acesso dura 1 hora e fica só na memória; a de renovação fica no aparelho até sair.
  let acesso = { token: '', ate: 0, uid: '' };
  async function token() {
    const st = le();
    if (acesso.token && acesso.uid === st.uid && Date.now() < acesso.ate) return acesso.token;
    const r = await pedido(`https://securetoken.googleapis.com/v1/token?key=${encodeURIComponent(NUVEM.chave)}`, { grant_type: 'refresh_token', refresh_token: st.refresh });
    if (r.user_id !== st.uid) throw new Falha('entrar');
    acesso = { token: r.id_token, ate: Date.now() + (+r.expires_in - 60) * 1000, uid: r.user_id };
    if (r.refresh_token !== st.refresh) guarda({ refresh: r.refresh_token });
    return acesso.token;
  }

  const BANCO = `projects/${NUVEM.projeto}/databases/(default)/documents`;
  const API = `https://firestore.googleapis.com/v1/${BANCO}`;
  const pasta = () => `usuarios/${le().uid}`;
  const aparelho = () => (/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) ? 'celular' : 'PC');
  const hoje = () => new Date().toLocaleDateString('sv-SE');   // AAAA-MM-DD, no fuso do aparelho

  async function documento(caminho) {
    let d;
    try { d = await pedido(`${API}/${pasta()}/${caminho}`, null, { token: await token() }); } catch (e) { if (e.tipo === 'vazio') return null; throw e; }
    const f = d.fields || {};
    const doc = { tempo: d.updateTime, quando: Date.parse((f.quando || {}).timestampValue) || 0, aparelho: (f.aparelho || {}).stringValue || '' };
    if (+(f.formato || {}).integerValue > FORMATO) throw new Falha('atualizar');
    // passa pelo mesmo filtro do backup: o que não serve não entra
    try { doc.config = Config.normaliza(JSON.parse(f.config.stringValue)); } catch (e) { throw new Falha('erro', 'A cópia da nuvem tem dados que a calculadora não entende. Nada foi mudado.'); }
    return doc;
  }

  function escrita(caminho, c, trava) {
    const texto = JSON.stringify(c);
    if (texto.length >= LIMITE) throw new Falha('erro', 'As configurações passaram do tamanho que a nuvem aceita.');
    return {
      update: { name: `${BANCO}/${pasta()}/${caminho}`, fields: { config: { stringValue: texto }, formato: { integerValue: String(FORMATO) }, aparelho: { stringValue: aparelho() } } },
      updateTransforms: [{ fieldPath: 'quando', setToServerValue: 'REQUEST_TIME' }],
      ...(trava ? { currentDocument: trava } : {}),
    };
  }
  const grava = async (writes) => pedido(`${API}:commit`, { writes }, { token: await token() });

  // Envia só se a nuvem ainda está como foi lida; se mudou no meio, dá conflito e o ciclo recomeça.
  async function envia(c, tempo) {
    const st = le();
    const dia = hoje();
    const writes = [escrita('config/atual', c, tempo ? { updateTime: tempo } : { exists: false }), escrita(`historico/${dia}`, c)];
    if (st.antes) writes.push(escrita(`historico/${st.antes.id}`, st.antes.config));
    await grava(writes);
    guarda({ base: c, ultima: Date.now(), dia, antes: undefined, ...(le().mudouEm === st.mudouEm ? { mudouEm: 0 } : {}) });
    if (st.dia !== dia || st.antes) limpaHistorico().catch(() => {});
  }

  async function listaHistorico() {
    const r = await pedido(`${API}/${pasta()}/historico?pageSize=100&mask.fieldPaths=aparelho&mask.fieldPaths=quando`, null, { token: await token() });
    return (r.documents || []).map((d) => ({ id: d.name.split('/').pop(), aparelho: ((d.fields || {}).aparelho || {}).stringValue || '', quando: Date.parse(((d.fields || {}).quando || {}).timestampValue) || 0 }))
      .sort((a, b) => (a.id < b.id ? 1 : -1));
  }
  const apaga = (caminhos) => (caminhos.length ? grava(caminhos.map((x) => ({ delete: `${BANCO}/${pasta()}/${x}` }))) : null);
  async function limpaHistorico() { await apaga((await listaHistorico()).slice(HISTORICO).map((h) => `historico/${h.id}`)); }

  /* ---------- Ciclo ---------- */
  // Hora de design e atalhos de bairro podem ficar de fora (Configurações > Sincronização)
  const enxuga = (c, sem) => { const r = clone(c); if (sem) PESSOAIS.forEach((k) => delete r[k]); return r; };
  const local = () => Config.normaliza(Config.get());
  // Não troca nada debaixo do dedo: espera sair do campo
  const editando = () => { const el = document.activeElement; return !!el && el.matches('input:not([type=range]):not([type=checkbox]), textarea, select') && !el.closest('#vOrcamento, #vTexto, #folhaLocal'); };

  let recebendo = false;
  function aplica(c) {
    recebendo = true;
    try { Config.recebe(c); } finally { recebendo = false; }
    document.dispatchEvent(new Event('config-trocada'));
  }

  let escolha = null;   // primeira ligação com os dois lados diferentes

  async function ciclo() {
    const st = le();
    if (!st.refresh) return;
    recebendo = true;
    try { Config.recarrega(); } finally { recebendo = false; }   // outra janela do app pode ter mudado algo
    marca('enviando');
    const nuvem = await documento('config/atual');
    if (le().uid !== st.uid) return;   // saiu no meio

    if (!nuvem) {
      if (st.base) { sai(); marca('desligada', 'A cópia da nuvem foi apagada. As configurações continuam neste aparelho.'); return; }
      const c = local();
      await envia(enxuga(c, c.semPessoais), null);
      return;
    }

    const aqui = local();
    if (!st.base) {
      const daNuvem = { ...enxuga(aqui, false), ...nuvem.config, ...(nuvem.config.semPessoais ? Object.fromEntries(PESSOAIS.map((k) => [k, aqui[k]])) : {}) };
      if (igual(aqui, Config.normaliza({}))) aplica(daNuvem);
      else if (!igual(aqui, daNuvem)) { escolha = { nuvem: daNuvem, partes: diferencas(daNuvem, aqui) }; marca('escolher'); return; }
      escolha = null;
      guarda({ base: enxuga(nuvem.config, nuvem.config.semPessoais), ultima: Date.now(), mudouEm: 0 });
      return;
    }

    const meuVence = (st.mudouEm || 0) > nuvem.quando;
    const sem = Junta.tudo(st.base.semPessoais, aqui.semPessoais, nuvem.config.semPessoais, meuVence);
    const [b, m, d] = [st.base, aqui, nuvem.config].map((c) => enxuga(c, sem));
    const novo = Junta.tudo(b, m, d, meuVence);
    if (!igual(novo, m)) {
      if (editando()) { adiado = true; marca('ok', 'há novidades: entram quando você terminar de editar'); return; }
      aplica({ ...novo, ...(sem ? Object.fromEntries(PESSOAIS.map((k) => [k, aqui[k]])) : {}) });
    }
    guarda({ base: d });   // o que veio já está aqui, mesmo que o envio falhe
    const envio = enxuga(local(), sem);
    if (!igual(envio, d)) await envia(envio, nuvem.tempo);
    else guarda({ ultima: Date.now(), ...(le().mudouEm === st.mudouEm ? { mudouEm: 0 } : {}) });
  }

  // Um ciclo por vez, mesmo com o app aberto em duas janelas
  const travado = (fn) => (navigator.locks ? navigator.locks.request('calc-cg-nuvem', fn) : fn());
  let rodando = false;
  let repetir = false;
  let adiado = false;
  let relogio;
  let ultimoCiclo = 0;
  async function sincroniza() {
    if (!pronta || !le().refresh || escolha) return;
    if (rodando) { repetir = true; return; }
    rodando = true;
    clearTimeout(relogio);
    ultimoCiclo = Date.now();
    try {
      for (let i = 0; ; i += 1) {
        try { await travado(ciclo); break; } catch (e) { if (e.tipo !== 'conflito' || i >= 4) throw e; }
      }
      if (situacao === 'enviando') marca('ok');
    } catch (e) {
      if (e.tipo === 'entrar') { acesso = { token: '', ate: 0, uid: '' }; guarda({ refresh: '' }); }
      marca(TEXTOS[e.tipo] ? e.tipo : 'erro', e instanceof Falha && e.message !== e.tipo ? e.message : '');
    }
    rodando = false;
    if (repetir) { repetir = false; agenda(500); }
  }
  function agenda(ms) { clearTimeout(relogio); relogio = setTimeout(sincroniza, ms); }

  // Antes de uma troca grande (importar, restaurar, voltar versão), a atual vai para o histórico no próximo envio
  function guardaAntes() {
    const st = le();
    if (!pronta || !st.uid || !st.base || st.antes) return;
    const c = local();
    guarda({ antes: { id: `${hoje()}-antes-${new Date().toTimeString().slice(0, 8).replace(/:/g, '')}`, config: enxuga(c, c.semPessoais) } });
  }

  /* ---------- Sair ---------- */
  function sai() {
    acesso = { token: '', ate: 0, uid: '' };
    escolha = null; adiado = false;
    clearTimeout(relogio);
    Conta.limpa();
    marca('desligada');
  }

  async function apagaTudo() {
    marca('enviando');
    try {
      await travado(async () => {
        const h = await listaHistorico();
        await apaga(['config/atual', ...h.map((x) => `historico/${x.id}`)]);
        sai();
      });
      marca('desligada', 'Tudo foi apagado da nuvem. As configurações continuam neste aparelho.');
    } catch (e) { marca(TEXTOS[e.tipo] ? e.tipo : 'erro', 'Não deu para apagar. Nada mudou neste aparelho.'); }
  }

  /* ---------- Primeira ligação: o que é diferente ---------- */
  const PARTES = [
    ['Sua hora', ['hora', 'horaDesign']], ['Regras do preço', ['piso', 'trabalhosMes', 'imposto', 'margem', 'atendimentoEntrega', 'arredondar']],
    ['Margem por serviço', ['margens']], ['Pagamento', ['pagamento']], ['Foto extra', ['fotoExtra']], ['Vídeos sob medida', ['videos']], ['Faixas de mercado', ['mercado']],
    ['Pacotes sob medida', ['pacotesHoras']], ['Custos fixos mensais', ['fixos']], ['Equipamentos', ['equipamentos']], ['Compras planejadas', ['compras']],
    ['Uber / 99', ['uber']], ['Atalhos de distância', ['atalhos']],
  ];
  const NOMES = {
    s1: '1º semestre (R$/h)', s2: '2º semestre (R$/h)', horaDesign: 'Hora de design (R$)', piso: 'Piso (R$)', trabalhosMes: 'Trabalhos por mês', imposto: 'Imposto (%)', margem: 'Margem padrão (%)',
    atendimentoEntrega: 'Atendimento e entrega (h)', arredondar: 'Arredondar', pixDesconto: 'Desconto no Pix (%)', sinal: 'Sinal (%)', maxParcelas: 'Máximo de parcelas', parcelasMax: 'Preço do cartão até (x)', taxas: 'Taxas do cartão (%)',
    base: 'Bandeirada (R$)', porKm: 'Por km (R$)', porMin: 'Por minuto (R$)', minimo: 'Corrida mínima (R$)', comfort: 'Comfort (× econômico)', velocidade: 'Velocidade (km/h)', noite: 'Adicional após 22 h', limiteViagem: 'Viagem acima de (km)',
    valor: 'Valor (R$)', valorLote: 'Valor no lote (R$)', lote: 'Desconto a partir de', edicao: 'Edição (h)', uberPorVisita: 'Uber por visita (R$)', fixoPorTrabalho: 'Custo fixo por trabalho (R$)', entrega: 'Entrega', vigencia: 'Ano',
    nota: 'Observação para você', notaCliente: 'Observação no WhatsApp',
  };
  const pega = (c, ks) => Object.fromEntries(ks.map((k) => [k, (c || {})[k]]));
  const CAMPOS = [['conteudo', (v) => v], ['precoPix', (v) => `Pix ${brl(v)}`], ['precoCartao', (v) => `cartão ${brl(v)}`], ['mensal', (v) => `${brl(v)}/mês`], ['valor', brl], ['km', (v) => `${v} km`], ['captacao', (v) => `${v} h`], ['fotos', (v) => `${v} fotos`]];

  // Até três diferenças por parte, com o valor de cada lado
  function resumoDif(n, a, nome = '', achados = []) {
    if (achados.length >= 3 || igual(n, a)) return achados;
    const lista = [n, a].find(Array.isArray);
    const k = lista && Junta.chaveDe([n || [], a || []].map((l) => (Array.isArray(l) ? l : [])));
    if (k) {
      [...new Set([...(n || []), ...(a || [])].map((x) => x[k]))].forEach((id) => {
        const [x, y] = [n, a].map((l) => (l || []).find((i) => i[k] === id));
        if (achados.length >= 3 || igual(x, y)) return;
        const mudou = CAMPOS.filter(([c]) => (x && x[c] != null) || (y && y[c] != null)).filter(([c]) => !x || !y || !igual(x[c], y[c]));
        const ver = (i) => (!i ? 'não tem' : mudou.filter(([c]) => i[c] != null && i[c] !== '').map(([c, f]) => f(i[c])).join(' · ') || 'outros detalhes');
        achados.push([(x || y).nome || nome, ver(x), ver(y)]);
      });
      return achados;
    }
    if ([n, a].some((x) => x && typeof x === 'object' && !Array.isArray(x))) {
      [...new Set([...Object.keys(n || {}), ...Object.keys(a || {})])].forEach((c) => {
        const s = SERVICOS.find((x) => x.id === c) || VIDEOS.find((x) => x.id === c);
        resumoDif((n || {})[c], (a || {})[c], s ? s.nome : [nome, NOMES[c]].filter(Boolean).join(': '), achados);
      });
      return achados;
    }
    const ver = (v) => (v == null || v === '' ? 'em branco' : Array.isArray(v) ? v.join(v.length === 2 ? ' a ' : '; ').replace(/\./g, ',') : String(v).replace('.', ','));
    achados.push([nome, ver(n), ver(a)]);
    return achados;
  }

  function diferencas(n, a) {
    const padrao = Config.normaliza({});
    const partes = [];
    const poe = (rot, pegaParte, troca) => {
      const [x, y, p] = [n, a, padrao].map(pegaParte);
      if (igual(x, y)) return;
      // se a nuvem está no valor de fábrica, o que você mudou aqui é a melhor aposta
      partes.push({ rot, troca, vale: igual(x, p) && !igual(y, p) ? 'aqui' : 'nuvem', difs: resumoDif(x, y) });
    };
    PARTES.forEach(([rot, ks]) => poe(rot, (c) => pega(c, ks), (r) => ks.forEach((k) => { r[k] = clone(a[k]); })));
    if (!n.tabela || !a.tabela) poe('Pacotes com preço fixo', (c) => (c.tabela ? c.tabela.servicos.flatMap((s) => s.pacotes) : []), (r) => { r.tabela = clone(a.tabela); });
    else {
      const ids = [...new Set([...n.tabela.servicos, ...a.tabela.servicos].map((s) => s.id))];
      const acha = (c, id) => ((c.tabela || {}).servicos || []).find((s) => s.id === id);
      ids.forEach((id) => {
        const s = SERVICOS.find((x) => (x.tabela || x.id) === id) || acha(n, id) || acha(a, id);
        poe(s.nome || id, (c) => acha(c, id), (r) => {
          r.tabela.servicos = r.tabela.servicos.filter((x) => x.id !== id);
          const meu = acha(a, id);
          if (meu) r.tabela.servicos.push(clone(meu));
        });
      });
      poe('Adicionais', (c) => (c.tabela || {}).extras, (r) => { r.tabela.extras = clone(a.tabela.extras); });
      const resto = (c) => { const { servicos, extras, ...r } = c.tabela || {}; return r; };
      poe('Custos e entrega dos pacotes', resto, (r) => { r.tabela = { ...clone(resto(a)), servicos: r.tabela.servicos, extras: r.tabela.extras }; });
    }
    return partes;
  }

  function confirmaEscolha() {
    if (!escolha) return;
    const { nuvem, partes } = escolha;
    const novo = clone(nuvem);
    partes.filter((p) => p.vale === 'aqui').forEach((p) => p.troca(novo));
    const antes = local();
    // guarda no histórico como este aparelho estava, para dar para voltar
    guarda({ base: enxuga(nuvem, nuvem.semPessoais), mudouEm: Date.now() });
    guardaAntes();
    escolha = null;
    try { aplica(novo); } catch (e) { guarda({ base: undefined, antes: undefined, mudouEm: 0 }); if (!igual(local(), antes)) aplica(antes); marca('erro', 'Não deu para juntar. Nada foi mudado.'); return; }
    // envia mesmo que nada tenha mudado na nuvem, para a versão anterior deste aparelho entrar no histórico
    sincroniza().then(enviaAntes);
  }
  // o "antes" costuma ir junto com um envio; se não houve envio, vai sozinho
  async function enviaAntes() {
    const { antes } = le();
    if (!antes || situacao !== 'ok') return;
    try { await grava([escrita(`historico/${antes.id}`, antes.config)]); guarda({ antes: undefined }); } catch (e) { /* vai no próximo envio */ }
  }

  /* ---------- Lembrete na tela inicial ----------
     Aparece quando falta algo para sincronizar e leva direto para onde se resolve.
     Fechar adia: 7 dias para quem não entrou (sincronizar é opcional), 1 dia para o que interrompeu a sincronização. */
  const LEMBRETE = 'calc-cg-lembrete';
  const DIA = 86400000;
  const adia = (tipo, dias) => { try { localStorage.setItem(LEMBRETE, `${tipo}:${Date.now() + dias * DIA}`); } catch (e) { /* sem armazenamento */ } };
  const adiou = (tipo) => { try { const [t, ate] = (localStorage.getItem(LEMBRETE) || '').split(':'); return t === tipo && +ate > Date.now(); } catch (e) { return false; } };
  function lembreteAgora() {
    const st = le();
    if (!st.refresh) {
      if (!navigator.onLine) return null;   // entrar precisa de internet
      return st.uid
        ? { tipo: 'entrar', href: 'entrar.html', titulo: 'Entre de novo na sua conta', txt: st.mudouEm ? 'Há mudanças só neste aparelho' : 'A sincronização parou neste aparelho' }
        : { tipo: 'nova', href: 'entrar.html', titulo: 'Entre para sincronizar', txt: 'Suas configurações iguais no celular e no PC' };
    }
    return {
      escolher: { tipo: 'escolher', href: '#config/nuvem', titulo: 'Escolha o que vale', txt: 'Este aparelho e a nuvem estão diferentes' },
      atualizar: { tipo: 'atualizar', href: '#config/versao', titulo: 'Atualize o app', txt: 'Esta versão não consegue mais sincronizar' },
      permissao: { tipo: 'permissao', href: '#config/nuvem', titulo: 'Conta sem acesso', txt: 'Esta conta não está liberada para sincronizar' },
    }[situacao] || null;
  }
  function pintaLembrete() {
    // durante a sincronização fica como está, para não piscar
    if (situacao === 'enviando' && le().refresh) return;
    const l = lembreteAgora();
    const box = $('lembrete');
    box.hidden = !l || adiou(l.tipo);
    if (!l) return;
    box.dataset.tipo = l.tipo === 'nova' ? 'convite' : 'atencao';
    box.dataset.id = l.tipo;
    $('lembreteLink').setAttribute('href', l.href);
    $('lembreteTitulo').textContent = l.titulo;
    $('lembreteTxt').textContent = l.txt;
  }

  /* ---------- Página ---------- */
  const data = (ms) => new Date(ms).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const resumo = () => { const st = le(); return situacao === 'ok' && st.ultima ? `em dia · ${data(st.ultima)}` : TEXTOS[situacao]; };

  function pinta() {
    if (!pronta) return;
    const st = le();
    const dentro = !!st.refresh;
    $('nuvemFora').hidden = dentro;
    $('nuvemDentro').hidden = !dentro || !!escolha;
    $('nuvemEscolha').hidden = !escolha;
    $('nuvemMsg').hidden = !detalhe || dentro;
    $('nuvemMsg').textContent = detalhe;
    $('nuvemConta').textContent = st.email || '';
    $('nuvemEstado').textContent = [resumo(), detalhe].filter(Boolean).join('. ');
    $('nuvemEstado').classList.toggle('erro', ATENCAO.includes(situacao));
    $('nuvemPessoais').checked = !Config.get().semPessoais;
    $('nuvemCodigoBox').hidden = situacao !== 'permissao';
    $('nuvemCodigo').textContent = st.uid || '';
    $('cfgRodape').textContent = dentro ? 'Tudo fica salvo neste aparelho e na sua conta, e muda o cálculo na hora.' : 'Tudo fica salvo neste aparelho e muda o cálculo na hora.';
    if (escolha) pintaEscolha();
    TelaConfig.resumos();
    pintaLembrete();
  }

  function pintaEscolha() {
    $('nuvemPartes').innerHTML = escolha.partes.map((p, i) => `<div class="cartao"><h3 class="titulo-sec" id="np${i}">${esc(p.rot)}</h3>
      ${p.difs.map(([nome, n, a]) => `<p class="dica">${nome ? `<b>${esc(nome)}</b><br>` : ''}Nuvem: ${esc(n)}<br>Este aparelho: ${esc(a)}</p>`).join('')}
      <div class="seg seg-2" role="radiogroup" aria-labelledby="np${i}">
        <button type="button" role="radio" data-parte="${i}" data-v="nuvem" aria-checked="${p.vale === 'nuvem'}">Nuvem</button>
        <button type="button" role="radio" data-parte="${i}" data-v="aqui" aria-checked="${p.vale === 'aqui'}">Este aparelho</button>
      </div></div>`).join('');
  }

  async function pintaHistorico() {
    const box = $('nuvemVersoes');
    box.innerHTML = '<p class="dica">Buscando…</p>';
    try {
      const l = await listaHistorico();
      box.innerHTML = l.map((h) => `<div class="passo"><span class="ps-nome">${esc(data(h.quando))}<small>${esc(h.aparelho)}${h.id.includes('-antes-') ? ' · antes de uma troca' : ''}</small></span>
        <button type="button" class="btn-pilula" data-versao="${esc(h.id)}">Voltar a esta</button></div>`).join('') || '<p class="dica">Nenhuma versão ainda.</p>';
    } catch (e) { box.innerHTML = '<p class="dica">Não deu para buscar agora.</p>'; }
  }

  async function voltaVersao(id) {
    if (!confirm('Voltar as configurações para esta versão, em todos os aparelhos? A atual fica guardada no histórico.')) return;
    try {
      const v = await documento(`historico/${id}`);
      if (!v) throw new Falha('vazio');
      const aqui = local();
      guardaAntes();
      aplica(v.config.semPessoais || aqui.semPessoais ? { ...v.config, semPessoais: aqui.semPessoais, ...pega(aqui, PESSOAIS) } : v.config);
      guarda({ mudouEm: Date.now() });
      await sincroniza();
      if ($('nuvemHistorico').open) pintaHistorico();
    } catch (e) { marca(TEXTOS[e.tipo] ? e.tipo : 'erro', 'Não deu para voltar a esta versão. Nada foi mudado.'); }
  }

  function liga() {
    $('lembreteFechar').addEventListener('click', () => { const t = $('lembrete').dataset.id; adia(t, t === 'nova' ? 7 : 1); pintaLembrete(); });
    // sem internet a página de entrada não abre: avisa em vez de sair do app
    $('nuvemEntrar').addEventListener('click', (e) => { if (!navigator.onLine) { e.preventDefault(); marca(situacao, 'Sem internet. Tente de novo quando voltar.'); } });
    window.addEventListener('offline', pintaLembrete);
    $('nuvemAgora').addEventListener('click', sincroniza);
    $('nuvemSair').addEventListener('click', () => { if (confirm('Sair da conta neste aparelho? As configurações continuam aqui, mas param de sincronizar.')) { sai(); adia('nova', 7); pintaLembrete(); } });
    $('nuvemApagar').addEventListener('click', () => { if (confirm('Apagar a cópia da nuvem e todo o histórico? Não dá para desfazer. As configurações continuam em cada aparelho, e a sincronização para em todos.')) apagaTudo(); });
    $('nuvemPessoais').addEventListener('change', (e) => { Config.grava('semPessoais', !e.target.checked); });
    $('nuvemConfirma').addEventListener('click', confirmaEscolha);
    $('nuvemPartes').addEventListener('click', (e) => {
      const b = e.target.closest('[data-parte]'); if (!b || !escolha) return;
      escolha.partes[+b.dataset.parte].vale = b.dataset.v;
      b.parentElement.querySelectorAll('button').forEach((x) => x.setAttribute('aria-checked', x === b));
    });
    $('nuvemHistorico').addEventListener('toggle', () => { if ($('nuvemHistorico').open) pintaHistorico(); });
    $('nuvemVersoes').addEventListener('click', (e) => { const b = e.target.closest('[data-versao]'); if (b) voltaVersao(b.dataset.versao); });

    Config.on(() => {
      if (recebendo || !le().uid) return;
      guarda({ mudouEm: Date.now() });
      agenda(3000);
    });
    window.addEventListener('storage', (e) => {
      if (e.key === CHAVE) { escolha = null; marca(le().refresh ? 'ok' : 'desligada'); }
    });
    document.addEventListener('focusout', () => { if (adiado) { adiado = false; agenda(400); } });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { if (le().mudouEm) sincroniza(); } else if (Date.now() - ultimoCiclo > 10000) sincroniza();
    });
    window.addEventListener('online', () => { pintaLembrete(); agenda(500); });
    setInterval(() => { if (!document.hidden && !escolha) sincroniza(); }, 60000);   // com o app aberto, busca novidades a cada minuto
    marca(le().refresh ? 'ok' : le().uid ? 'entrar' : 'desligada');
    sincroniza();
  }

  return {
    pronta, resumo, guardaAntes,
    ligada: () => pronta && !!le().refresh,
    atencao: () => ATENCAO.includes(situacao),
    iniciar() { if (pronta) liga(); },
    abriu() { if (pronta) pinta(); },
  };
})();
