/* Arquivos de backup estragados ou mal-intencionados: o app não pode quebrar nem executar o que vem neles. */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { inicia, TABELA } = require('./apoio');

let app;
before(async () => { app = await inicia(); });
after(() => app.fecha());

const PAGINAS = ['trabalho', 'preco', 'orcamento', 'texto', 'config', 'config/pacotes', 'config/pacotes/gestante', 'config/pacotes/gestante/f/b', 'config/pacotes/book', 'config/pacotes/book/h/0', 'config/pacotes/novo/gestante',
  ...['extras', 'precos', 'tabela', 'margens', 'hora', 'regras', 'pag', 'fotoextra', 'videos', 'mercado', 'fixos', 'equip', 'compras', 'uber', 'atalhos', 'backup', 'versao'].map((x) => `config/${x}`)];
const importa = (p, texto) => p.evaluate((t) => { try { Config.importa(t); return 'ok'; } catch (e) { return e.message; } }, texto);
async function visita(p) {
  for (const h of PAGINAS) { await p.evaluate((x) => { location.hash = '#' + x; }, h); await p.waitForTimeout(30); }
}

test('código escondido em textos de um backup vira texto comum', async () => {
  const ruim = '"><img src=x data-invasor onerror="window.invadido=1"><b data-invasor>\'';
  const troca = (v) => (typeof v === 'string' ? ruim : Array.isArray(v) ? v.map(troca) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === 'id' ? x : troca(x)])) : v);
  const p = await app.pagina();
  const base = await p.evaluate(() => JSON.parse(Config.exporta()).config);
  const cfg = troca({ ...base, ...TABELA, pacotesHoras: { book: [{ nome: 'x', captacao: 1, fotos: 5 }] } });
  cfg.tabela.pagamento = { parcelasMax: 3 };
  cfg.tabela.extras.push({ id: ruim, nome: ruim, precoPix: 10, precoCartao: 11 });
  assert.equal(await importa(p, JSON.stringify({ config: cfg })), 'ok');
  await p.reload();
  const achados = [];
  for (const h of PAGINAS) {
    await p.evaluate((x) => { location.hash = '#' + x; }, h);
    await p.waitForTimeout(30);
    await p.evaluate(() => document.querySelectorAll('#cfgSecao .item-cab').forEach((b) => b.click()));   // abre também a edição de cada item
    await p.waitForTimeout(20);
    if (await p.evaluate(() => !!document.querySelector('[data-invasor]') || !!window.invadido)) achados.push(h);
  }
  assert.deepEqual(achados, [], 'telas em que o texto virou elemento da página');
  assert.ok(!p.problemas.some((x) => !/Content Security/.test(x)), p.problemas.join('\n'));
});

test('backup não altera os objetos internos do JavaScript', async () => {
  const p = await app.pagina();
  for (const t of ['{"hora":{"s1":80},"__proto__":{"poluido":1}}', '{"hora":{"s1":80,"__proto__":{"poluido":1}}}', '{"hora":{"s1":80,"constructor":{"prototype":{"poluido":1}}}}']) {
    await importa(p, t);
    assert.equal(await p.evaluate(() => ({}).poluido), undefined, t);
  }
});

// cada campo da configuração, um por vez, com um valor do tipo errado
test('backup com dados estragados não quebra o app', async () => {
  const primeira = await app.pagina();
  const campos = Object.keys(await primeira.evaluate(() => Config.get()));
  const casos = campos.flatMap((k) => [null, 'texto', 5, [null], [{}], { a: 1 }, { reels: null, s1: null, gestante: 'x' }].map((v) => ({ hora: { s1: 80 }, [k]: v })));
  const falhas = [];
  await Promise.all(Array.from({ length: 4 }, async () => {
    const p = await app.pagina();
    while (casos.length) {
      const c = casos.shift();
      p.problemas.length = 0;
      const r = await importa(p, JSON.stringify({ config: c }));
      await p.reload();
      const preco = await p.texto('rPreco');
      if (!/^R\$ \d/.test(preco) || p.problemas.length || (r !== 'ok' && !/Nada foi mudado|não parece/.test(r))) falhas.push(`${JSON.stringify(c)}: preço "${preco}" ${r} ${p.problemas[0] || ''}`);
      await p.evaluate(() => localStorage.clear());
      await p.reload();
    }
  }));
  assert.deepEqual(falhas, []);
});

test('arquivo recusado não muda o que estava salvo', async () => {
  const p = await app.pagina();
  await p.evaluate(() => Config.grava('piso', 555));
  for (const t of ['{}', '[]', 'null', 'isto não é json', '{"tabela":{"servicos":[{"id":"x"}],"extras":[]}}']) {
    assert.notEqual(await importa(p, t), 'ok', t);
    assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('calc-cg-config-v1')).piso), 555, t);
  }
});

test('exportar e importar devolve a mesma configuração', async () => {
  const p = await app.pagina({ config: TABELA });
  const [antes, depois] = await p.evaluate(() => { const t = Config.exporta(); const a = JSON.stringify(Config.get()); Config.restaura(); Config.importa(t); return [a, JSON.stringify(Config.get())]; });
  assert.equal(depois, antes);
});

test('o app só fala com o próprio site e com as fontes do Google', async () => {
  const p = await app.pagina({ config: TABELA });
  await visita(p);
  assert.deepEqual([...new Set(p.fora)].filter((h) => !['fonts.googleapis.com', 'fonts.gstatic.com'].includes(h)), []);
  assert.deepEqual(p.problemas, []);
});
