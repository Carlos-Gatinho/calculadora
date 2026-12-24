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

test('nenhuma tela passa da largura do aparelho', async () => {
  for (const [largura, altura] of [[320, 568], [390, 844], [820, 1180], [980, 700], [1366, 850]]) {
    const p = await app.pagina({ largura, altura, config: TABELA });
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
});
