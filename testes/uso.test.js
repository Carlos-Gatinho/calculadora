/* O caminho de um orçamento, no celular e no computador. */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { inicia, TABELA } = require('./apoio');

let app;
before(async () => { app = await inicia(); });
after(() => app.fecha());

const folha = (p, id) => p.click(`#linhas [data-folha="${id}"]`);
const fechou = (p) => p.waitForFunction(() => !document.querySelector('dialog[open]'));
const vai = async (p, h, seletor) => { await p.evaluate((x) => { location.hash = '#' + x; }, h); await p.waitForSelector(seletor); };
const limpo = (p) => assert.deepEqual(p.problemas, []);

test('celular: serviços', async () => {
  const p = await app.pagina();
  await p.click('#btnServico');
  assert.equal(await p.evaluate(() => document.activeElement.dataset.id), 'gestante');
  await p.keyboard.press('Escape');
  assert.equal(await p.evaluate(() => document.activeElement.id), 'btnServico');
  assert.ok(await p.isHidden('#servicosPainel'));
  await p.click('#btnServico');
  await p.click('#servicos [data-id="casamento"]');
  assert.equal(await p.texto('servicoNome'), 'Casamento tradicional');
  assert.equal(await p.texto('margemOut'), '40%', 'margem própria do serviço');
  limpo(p);
});

test('celular: folhas de ajuste', async () => {
  const p = await app.pagina();
  await folha(p, 'ajMargem');
  await p.fill('#margem', '60');
  assert.match(await p.texto('imDif'), /^\+ R\$/);
  await p.click('#voltaMargem');
  assert.equal(await p.texto('imDif'), '');
  await p.keyboard.press('Escape'); await fechou(p);
  await folha(p, 'ajDesl');
  await p.mouse.click(200, 15); await fechou(p);
  await folha(p, 'ajTempo');
  await p.click('#tempos [data-k="captacao"][data-d="1"]');
  assert.equal(await p.texto('imPreco').then((t) => t.startsWith('R$ ')), true);
  await p.setViewportSize({ width: 1300, height: 850 }); await fechou(p);
  assert.ok(await p.isVisible('#tempos'), 'em tela larga o ajuste fica à vista');
  limpo(p);
});

test('celular: preço, envio e dados salvos', async () => {
  const p = await app.pagina();
  await p.click('.dock-preco');
  await p.waitForSelector('#rPreco');
  await p.click('#compToggle');
  assert.equal(await p.locator('#composicao dt').count(), 8);
  await p.click('#vPreco .acao-fixa a');
  await p.fill('#cliente', 'Bia');
  assert.match(decodeURIComponent((await p.getAttribute('#abrirZap', 'href')).split('text=')[1]), /^Olá, Bia!/);
  await p.click('#copiar');
  await p.waitForSelector('#zapStatus:not([hidden])');
  assert.match(await p.evaluate(() => navigator.clipboard.readText()), /^Olá, Bia!/);
  await vai(p, 'texto', '#zap');
  await p.fill('#zap', 'texto meu');
  assert.ok((await p.getAttribute('#abrirZap', 'href')).endsWith('texto%20meu'));
  await vai(p, 'orcamento', '#cliente');
  await p.reload();
  assert.equal(await p.inputValue('#cliente'), 'Bia');
  limpo(p);
});

test('computador: preço fixo, adicionais e condições', async () => {
  const p = await app.pagina({ largura: 1366, altura: 850, config: TABELA });
  assert.ok(await p.isVisible('#ajExtras') && await p.isHidden('#ajMargem'));
  await p.selectOption('#modo', 'horas');
  assert.ok(await p.isHidden('#ajExtras') && await p.isVisible('#ajMargem'));
  await p.selectOption('#modo', 'tabela');
  await p.click('#extras [data-x="reels"] [data-d="1"]');
  await p.waitForFunction(() => document.getElementById('rPreco').textContent === 'R$ 990');
  await p.click('#valores summary');
  await p.fill('#sinal', '30');
  assert.match(await p.texto('zapPrevia'), /30%/);
  await vai(p, 'config', '#cfgLista');
  assert.ok(await p.isHidden('#palco'));
  limpo(p);
});

test('o aviso de duração acompanha os pacotes', async () => {
  const frase = 'A duração do ensaio ainda não foi definida.';
  const aviso = async (duracoes, nota = frase) => {
    const config = structuredClone(TABELA);
    const s = config.tabela.servicos[0];
    s.nota = nota;
    s.pacotes.forEach((x, i) => { x.duracaoH = duracoes[i]; });
    const p = await app.pagina({ config });
    const r = (await p.isVisible('#tabelaNota')) ? await p.texto('tabelaNota') : null;
    limpo(p);
    return r;
  };
  assert.equal(await aviso([null, null, null]), frase);
  assert.equal(await aviso([0.75, 1.5, null]), 'Falta definir a duração do ensaio: Completo.');
  assert.equal(await aviso([0.75, 1.5, 2]), null);
  assert.equal(await aviso([0.75, 1.5, 2], `${frase} Leve água.`), 'Leve água.');
});

test('computador: blocos alinhados e do mesmo tamanho', async () => {
  const p = await app.pagina({ largura: 1366, altura: 900 });
  const caixas = (s) => p.$$eval(s, (els) => els.filter((e) => e.offsetParent).map((e) => { const b = e.getBoundingClientRect(); return { e: Math.round(b.left), d: Math.round(b.right), h: Math.round(b.height) }; }));
  const cartoes = await caixas('.ajuste');
  assert.equal(cartoes.length, 4);
  assert.equal(new Set(cartoes.map((c) => c.h)).size, 1, 'os quatro cartões têm a mesma altura');
  assert.equal(new Set(cartoes.map((c) => c.d - c.e)).size, 1, 'e a mesma largura');
  const vaos = await p.$$eval('.ajuste', (els) => els.filter((e) => e.offsetParent).map((e) => { const f = [...e.children].filter((x) => x.offsetParent).map((x) => x.getBoundingClientRect()); return Math.round(Math.max(...f.slice(1).map((b, i) => b.top - f[i].bottom))); }));
  assert.ok(Math.max(...vaos) <= 44, `cartão com espaço vazio: ${vaos}`);
  const pacotes = await caixas('.pacote');
  const servicos = await caixas('#servicos .chip');
  assert.deepEqual([pacotes[0].e, pacotes[2].d, servicos[4].d], [cartoes[0].e, cartoes[1].d, cartoes[1].d], 'as bordas caem nas mesmas linhas');
  assert.equal(servicos[1].e, pacotes[1].e);
  await p.click('#midia [data-v="ambos"]');
  const [, tempo, desl] = await caixas('.ajuste');
  assert.equal(tempo.h, desl.h, 'lado a lado, a mesma altura mesmo com mais conteúdo');
  assert.ok(await p.$eval('.painel', (e) => e.scrollHeight <= e.clientHeight), 'o painel do preço cabe na tela');
  limpo(p);
});

test('nenhuma tela passa da largura do aparelho', async () => {
  for (const [largura, altura] of [[320, 568], [390, 844], [820, 1180], [980, 700], [1366, 850]]) {
    const p = await app.pagina({ largura, altura, config: TABELA });
    await p.evaluate(() => document.documentElement.style.setProperty('--font', 'Verdana, "DejaVu Sans"'));   // letra larga: o pior caso
    for (const h of ['trabalho', 'preco', 'orcamento', 'texto', 'config', 'config/pacotes']) {
      await p.evaluate((x) => { location.hash = '#' + x; }, h);
      await p.waitForTimeout(30);
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${h} em ${largura} px`);
    }
    limpo(p);
  }
});

test('funciona sem internet depois da primeira visita', async () => {
  const p = await app.pagina({ offline: true });
  await p.evaluate(() => navigator.serviceWorker.ready);
  await p.waitForFunction(() => !!navigator.serviceWorker.controller);
  await p.context().setOffline(true);
  await p.reload();
  assert.equal(await p.texto('rPreco'), 'R$ 770');
  // a página de entrada avisa e deixa voltar, sem tomar o lugar do app
  await p.goto(`${app.url}entrar.html`);
  await p.waitForFunction(() => /Verifique a internet/.test(document.getElementById('aviso').textContent));
  await p.click('.btn-volta');
  await p.waitForSelector('#rPreco', { state: 'attached' });
  await p.goto(app.url);
  assert.equal(await p.texto('rPreco'), 'R$ 770');
});
