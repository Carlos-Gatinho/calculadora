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
      videos: Object.fromEntries(VIDEOS.map((v) => [v.id, { edicao: v.edicao, mercado: v.mercado }])),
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

  function carrega() {
    try { return mescla(padrao(), JSON.parse(localStorage.getItem(CHAVE) || '{}')); } catch (e) { return padrao(); }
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

  return {
    get: () => cfg,
    le: (path) => lePath(cfg, path),
    grava(path, val) { gravaPath(cfg, path, val); salva(); },
    adiciona(lista, item) { cfg[lista].push(item); salva(); },
    remove(lista, i) { cfg[lista].splice(i, 1); salva(); },
    restaura() { cfg = padrao(); try { localStorage.removeItem(CHAVE); } catch (e) { /* ok */ } avisa(); },
    exporta: () => JSON.stringify({ app: 'calculadora-carlos-gatinho', versao: 1, data: new Date().toISOString(), config: cfg }, null, 2),
    importa(texto) {
      const dados = JSON.parse(texto);
      const c = dados.config || dados;
      if (!c || typeof c !== 'object' || !(c.hora || c.atalhos || c.horaDesign)) throw new Error('Arquivo não parece um backup desta calculadora.');
      cfg = mescla(padrao(), c);
      salva();
    },
    on: (fn) => ouvintes.push(fn),
  };
})();

/* ---------- Tela de Configurações ---------- */
const TelaConfig = (() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const brl = (v) => 'R$ ' + Math.round(v).toLocaleString('pt-BR');
  const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  const arred = (v) => Math.round(v * 100) / 100;

  const SECOES = [
    {
      id: 'regras', titulo: 'Sua hora e regras',
      resumo: (c) => `1º sem. ${brl(c.hora.s1)}/h · 2º sem. ${brl(c.hora.s2)}/h`,
      campos: [
        { p: 'hora.s1', rot: 'Sua hora no 1º semestre (R$)' },
        { p: 'hora.s2', rot: 'Sua hora no 2º semestre (R$)' },
        { p: 'horaDesign', rot: 'Hora de design (R$, para comparar)' },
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
      resumo: (c) => { const t = c.fixos.reduce((a, f) => a + (+f.mensal || 0), 0); return `${brl(t)}/mês · ${brl(t / c.trabalhosMes)} por trabalho`; },
    },
    {
      id: 'equip', titulo: 'Equipamentos (depreciação)', lista: 'equipamentos',
      colunas: [{ k: 'nome', rot: 'Equipamento', texto: true }, { k: 'valor', rot: 'Valor (R$)' }, { k: 'vidaMeses', rot: 'Vida útil (meses)' }],
      novo: { nome: 'Novo equipamento', valor: 0, vidaMeses: 48 },
      dica: 'Deixe o valor vazio se ainda não souber: o item fica fora da conta.',
      resumo: (c) => { const t = c.equipamentos.reduce((a, e) => a + (e.valor ? e.valor / (e.vidaMeses || 1) : 0), 0); return `${brl(t)}/mês · ${brl(t / c.trabalhosMes)} por trabalho`; },
    },
    {
      id: 'compras', titulo: 'Compras planejadas (fundo)', lista: 'compras',
      colunas: [{ k: 'nome', rot: 'Compra', texto: true }, { k: 'valor', rot: 'Valor (R$)' }, { k: 'meses', rot: 'Meses para pagar' }],
      novo: { nome: 'Nova compra', valor: 0, meses: 12 },
      dica: 'Use o número de parcelas sem juros (ou os meses até juntar o valor). Depois de comprado, mova o item para Equipamentos.',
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
      resumo: (c) => `${c.atalhos.length} lugares`,
    },
    { id: 'mercado', titulo: 'Faixas de mercado (Belém)', mercado: true, resumo: () => 'mín. e máx. por serviço' },
    {
      id: 'pag', titulo: 'Foto extra e pagamento',
      resumo: (c) => `extra R$ ${c.fotoExtra.valor} · Pix −${c.pagamento.pixDesconto}% · sinal ${c.pagamento.sinal}%`,
      campos: [
        { p: 'fotoExtra.valor', rot: 'Foto extra (R$)' },
        { p: 'fotoExtra.lote', rot: 'Desconto a partir de (fotos)' },
        { p: 'fotoExtra.valorLote', rot: 'Foto extra no lote (R$)' },
        { p: 'pagamento.pixDesconto', rot: 'Desconto no Pix (%)' },
        { p: 'pagamento.sinal', rot: 'Sinal (%)', step: 5 },
        { p: 'pagamento.maxParcelas', rot: 'Máximo de parcelas' },
        { p: 'pagamento.taxaBase', rot: 'Taxa do cartão à vista (%)', step: 0.1 },
        { p: 'pagamento.taxaPorParcela', rot: 'Taxa por parcela a mais (%)', step: 0.1 },
      ],
    },
  ];

  function campoNum(p, rot, valor, step = 1, escala = 1) {
    const v = valor == null || valor === '' ? '' : arred(valor * escala);
    return `<label class="campo"><span>${rot}</span><input type="number" inputmode="decimal" step="${step}" data-p="${p}" data-esc="${escala}" value="${v}"></label>`;
  }

  function corpo(sec, c) {
    if (sec.campos) {
      return `<div class="linha3">${sec.campos.map((f) => campoNum(f.p, f.rot, Config.le(f.p), f.step, f.escala)).join('')}</div>`;
    }
    if (sec.lista) {
      const cab = `<div class="lista-cab cols-${sec.colunas.length}">${sec.colunas.map((col) => `<span>${col.rot}</span>`).join('')}<span></span></div>`;
      const linhas = c[sec.lista].map((item, i) => `<div class="lista-linha cols-${sec.colunas.length}">${sec.colunas.map((col) => {
        const p = `${sec.lista}.${i}.${col.k}`;
        if (col.texto) return `<input type="text" data-p="${p}" data-texto="1" value="${esc(item[col.k] ?? '')}" aria-label="${col.rot}">`;
        const v = item[col.k] == null ? '' : arred(item[col.k]);
        return `<label class="mini"><span>${col.rot}</span><input type="number" inputmode="decimal" step="any" data-p="${p}" data-esc="1" value="${v}" aria-label="${col.rot}"></label>`;
      }).join('')}<button type="button" class="del" data-del="${sec.lista}" data-i="${i}" aria-label="Remover">×</button></div>`).join('');
      return cab + linhas + `<button type="button" class="link" data-add="${sec.id}">+ Adicionar</button>`;
    }
    if (sec.mercado) {
      const linha = (nome, pMin, pMax, extra = '') => `<div class="lista-linha cols-3 sem-del"><span class="nome-fixo">${nome}</span>
        <label class="mini"><span>Mín. (R$)</span><input type="number" inputmode="decimal" step="10" data-p="${pMin}" data-esc="1" value="${Config.le(pMin)}" aria-label="${nome} mínimo"></label>
        <label class="mini"><span>Máx. (R$)</span><input type="number" inputmode="decimal" step="10" data-p="${pMax}" data-esc="1" value="${Config.le(pMax)}" aria-label="${nome} máximo"></label>${extra}</div>`;
      const foto = SERVICOS.map((s) => linha(s.nome, `mercado.${s.id}.0`, `mercado.${s.id}.1`)).join('');
      const video = VIDEOS.map((v) => `<div class="lista-linha cols-4"><span class="nome-fixo">${v.nome}</span>
        <label class="mini"><span>Mín. (R$)</span><input type="number" inputmode="decimal" step="10" data-p="videos.${v.id}.mercado.0" data-esc="1" value="${Config.le(`videos.${v.id}.mercado.0`)}" aria-label="${v.nome} mínimo"></label>
        <label class="mini"><span>Máx. (R$)</span><input type="number" inputmode="decimal" step="10" data-p="videos.${v.id}.mercado.1" data-esc="1" value="${Config.le(`videos.${v.id}.mercado.1`)}" aria-label="${v.nome} máximo"></label>
        <label class="mini"><span>Edição (h)</span><input type="number" inputmode="decimal" step="1" data-p="videos.${v.id}.edicao" data-esc="1" value="${Config.le(`videos.${v.id}.edicao`)}" aria-label="${v.nome} horas de edição"></label></div>`).join('');
      return `<p class="dica">Valores de foto na capital do Pará. Outros estados e portes usam um fator sobre estes valores.</p>
        <div class="lista-cab cols-3 sem-del"><span>Foto</span><span>Mín. (R$)</span><span>Máx. (R$)</span></div>${foto}
        <div class="lista-cab cols-4 sep"><span>Vídeo</span><span>Mín. (R$)</span><span>Máx. (R$)</span><span>Edição (h)</span></div>${video}`;
    }
    return '';
  }

  function render() {
    const c = Config.get();
    $('cfgSecoes').innerHTML = SECOES.map((sec) => `
      <details class="cartao recolhe" data-sec="${sec.id}"${abertas.has(sec.id) ? ' open' : ''}>
        <summary><span class="rotulo">${sec.titulo}</span><span class="resumo" data-resumo="${sec.id}">${sec.resumo(c)}</span></summary>
        ${sec.dica ? `<p class="dica">${sec.dica}</p>` : ''}
        ${corpo(sec, c)}
      </details>`).join('');
  }

  function atualizaResumos() {
    const c = Config.get();
    SECOES.forEach((sec) => { const el = document.querySelector(`[data-resumo="${sec.id}"]`); if (el) el.textContent = sec.resumo(c); });
  }

  const abertas = new Set(['regras']);

  function liga() {
    const box = $('cfgSecoes');
    box.addEventListener('toggle', (e) => {
      const d = e.target.closest('details'); if (!d) return;
      if (d.open) abertas.add(d.dataset.sec); else abertas.delete(d.dataset.sec);
    }, true);
    box.addEventListener('input', (e) => {
      const el = e.target; const p = el.dataset.p; if (!p) return;
      if (el.dataset.texto) { Config.grava(p, el.value); return; }
      if (el.value === '') { Config.grava(p, null); return; }
      const v = parseFloat(el.value);
      if (!Number.isFinite(v)) return;
      Config.grava(p, v / (+el.dataset.esc || 1));
      atualizaResumos();
    });
    box.addEventListener('click', (e) => {
      const add = e.target.closest('[data-add]');
      if (add) { const sec = SECOES.find((s) => s.id === add.dataset.add); Config.adiciona(sec.lista, { ...sec.novo }); render(); return; }
      const del = e.target.closest('[data-del]');
      if (del) { Config.remove(del.dataset.del, +del.dataset.i); render(); }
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
      try { Config.importa(await f.text()); render(); status('Backup carregado.'); } catch (err) { status(err.message || 'Não foi possível ler o arquivo.', true); }
      e.target.value = '';
    });
    $('cfgRestaurar').addEventListener('click', () => {
      if (!confirm('Voltar todas as configurações para os valores padrão? O que você mudou será perdido (exporte um backup antes, se quiser).')) return;
      Config.restaura(); render(); status('Padrões restaurados.');
    });
  }

  function status(msg, erro) {
    const el = $('cfgStatus');
    el.textContent = msg; el.style.color = erro ? 'var(--bad)' : '';
    setTimeout(() => { el.textContent = ''; }, 3000);
  }

  return { iniciar() { render(); liga(); }, render };
})();
