/* Sincronização entre aparelhos, com um Firebase de mentira. */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { inicia, ler, TABELA } = require('./apoio');
const falso = require('./firebase-falso');

let app;
before(async () => { app = await inicia(); });
after(() => app.fecha());

const HORA = 3600000;
const abre = async (nuvem, op = {}) => { const p = await app.pagina({ nuvem, ...op }); p.setDefaultTimeout(8000); p.on('dialog', (d) => d.accept()); return p; };
const estado = (p) => p.evaluate(() => Nuvem.resumo());
const espera = (p, re, msg) => p.waitForFunction((r) => new RegExp(r).test(Nuvem.resumo()), re.source, { timeout: 8000 }).catch(async () => { throw new Error(`${msg || ''} esperava ${re}, está em "${await estado(p)}"`); });
const entra = async (p) => { await p.evaluate(() => { location.hash = '#config/nuvem'; }); await p.click('#nuvemEntrar'); await p.click('#googleFalso'); await p.waitForURL(/#config\/nuvem$/); await espera(p, /em dia|escolha|liberada/); };
const sincroniza = async (p) => { await p.evaluate(() => { document.getElementById('nuvemAgora').click(); }); await p.waitForTimeout(150); await espera(p, /em dia/, 'sincronizar:'); };
const pega = (p, k) => p.evaluate((x) => Config.le(x), k);
const grava = (p, k, v) => p.evaluate(([a, b]) => Config.grava(a, b), [k, v]);
// dois aparelhos já ligados à mesma conta, iguais
async function dois(nuvem = falso(), config = TABELA) {
  const cel = await abre(nuvem, { config });
  await entra(cel);
  const pc = await abre(nuvem, { largura: 1366, altura: 850 });
  await entra(pc);
  await espera(pc, /em dia/);
  return { nuvem, cel, pc };
}

test('sem entrar, nada vai para fora', async () => {
  const nuvem = falso();
  const p = await abre(nuvem, { config: TABELA });
  await grava(p, 'piso', 500);
  await p.waitForTimeout(3300);
  assert.equal(nuvem.gravacoes, 0);
  assert.equal(nuvem.docs.size, 0);
  assert.deepEqual([...new Set(p.fora)].filter((h) => !/^fonts\./.test(h)), []);
});

test('sem os dados do projeto, a sincronização nem aparece', async () => {
  const p = await app.pagina();
  await p.evaluate(() => { if (!Nuvem.pronta) location.hash = '#config'; });
  if (!/^const NUVEM = \{ chave: ''/m.test(ler('js/conta.js'))) return;   // projeto já preenchido
  assert.equal(await p.locator('#cfgLista [data-sec="nuvem"]').count(), 0);
});

test('o que muda em um aparelho aparece no outro, sem nada do cliente', async () => {
  const { nuvem, cel, pc } = await dois();
  assert.equal(await pega(pc, 'tabela.servicos.0.pacotes.0.nome'), 'Pocket', 'o PC vazio recebe tudo');
  await cel.evaluate(() => { location.hash = '#orcamento'; });
  await cel.fill('#cliente', 'Cliente Secreta');
  await grava(cel, 'tabela.servicos.0.pacotes.0.precoPix', 640);
  await cel.waitForTimeout(3400);   // envia sozinho, sem botão
  await espera(cel, /em dia/);
  await sincroniza(pc);
  assert.equal(await pega(pc, 'tabela.servicos.0.pacotes.0.precoPix'), 640);
  assert.ok(!JSON.stringify([...nuvem.docs]).includes('Secreta'));
  assert.deepEqual([...cel.problemas, ...pc.problemas], []);
});

test('mudanças diferentes nos dois lados se somam', async () => {
  const { cel, pc } = await dois();
  await grava(cel, 'tabela.servicos.0.pacotes.0.precoPix', 640);
  await grava(pc, 'tabela.servicos.0.pacotes.2.precoPix', 1200);
  await grava(pc, 'hora.s1', 95);
  await pc.evaluate(() => Config.adiciona('fixos', { nome: 'Nuvem de fotos', mensal: 30 }));
  await cel.evaluate(() => Config.remove('fixos', 0));
  await sincroniza(cel); await sincroniza(pc); await sincroniza(cel);
  const ver = (p) => p.evaluate(() => [Config.le('tabela.servicos.0.pacotes').map((x) => x.precoPix), Config.le('hora.s1'), Config.le('fixos').map((x) => x.nome)]);
  assert.deepEqual(await ver(cel), [[640, 700, 1200], 95, ['Site Wfolio', 'Domínio', 'Nuvem de fotos']]);
  assert.deepEqual(await ver(pc), await ver(cel));
});

test('no mesmo item, vale a mudança mais recente', async () => {
  for (const [adianta, vale] of [[-HORA, 555], [HORA, 640]]) {
    const { nuvem, cel, pc } = await dois();
    const base = await pc.evaluate(() => Date.now());
    nuvem.agora = base + adianta;   // quando a mudança do celular chegou à nuvem
    await grava(pc, 'tabela.servicos.0.pacotes.0.precoPix', 555);
    await grava(cel, 'tabela.servicos.0.pacotes.0.precoPix', 640);
    await sincroniza(cel); await sincroniza(pc);
    assert.equal(await pega(pc, 'tabela.servicos.0.pacotes.0.precoPix'), vale);
    assert.equal(nuvem.config().tabela.servicos[0].pacotes[0].precoPix, vale);
  }
});

test('aparelho parado há tempo não apaga o que os outros mudaram', async () => {
  const { nuvem, cel, pc } = await dois();
  await grava(cel, 'tabela.servicos.0.pacotes.0.precoPix', 640);
  await sincroniza(cel);
  await grava(pc, 'piso', 500);   // o PC ainda não viu a mudança do celular
  await sincroniza(pc);
  assert.equal(nuvem.config().tabela.servicos[0].pacotes[0].precoPix, 640);
  assert.equal(nuvem.config().piso, 500);
});

test('se a nuvem muda no meio do envio, junta de novo', async () => {
  const { nuvem, cel } = await dois();
  await grava(cel, 'piso', 500);
  nuvem.antesDeGravar = () => { const c = nuvem.config(); c.trabalhosMes = 6; nuvem.poe('config/atual', c); };
  await sincroniza(cel);
  assert.equal(nuvem.config().piso, 500);
  assert.equal(nuvem.config().trabalhosMes, 6);
  assert.equal(await pega(cel, 'trabalhosMes'), 6);
});

test('sem internet guarda e envia depois, mesmo fechando o app', async () => {
  const { nuvem, cel } = await dois();
  nuvem.foraDoAr = true;
  await grava(cel, 'piso', 510);
  await cel.evaluate(() => document.getElementById('nuvemAgora').click());
  await espera(cel, /sem internet/);
  assert.equal(await pega(cel, 'piso'), 510);
  nuvem.foraDoAr = false;
  await cel.reload();
  await espera(cel, /em dia/);
  assert.equal(nuvem.config().piso, 510);
});

test('primeira ligação com os dois lados diferentes: pergunta e guarda o que saiu', async () => {
  const nuvem = falso();
  const cel = await abre(nuvem, { config: TABELA });
  await grava(cel, 'hora.s1', 90);
  await entra(cel);
  const outra = structuredClone(TABELA);
  outra.tabela.servicos[0].pacotes[0].precoPix = 520;
  const pc = await abre(nuvem, { largura: 1366, altura: 850, config: { ...outra, piso: 600 } });
  await entra(pc);
  await espera(pc, /escolha/);
  assert.equal(await pega(pc, 'piso'), 600, 'nada muda antes de escolher');
  const partes = await pc.locator('#nuvemPartes .titulo-sec').allTextContents();
  assert.deepEqual(partes, ['Sua hora', 'Regras do preço', 'Gestante']);
  assert.match(await pc.locator('#nuvemPartes').innerText(), /Pocket\s+Nuvem: Pix R\$\s500\s+Este aparelho: Pix R\$\s520/);
  assert.equal(await pc.getAttribute('[data-parte="1"][data-v="aqui"]', 'aria-checked'), 'true', 'piso de fábrica na nuvem: sugere o deste aparelho');
  await pc.click('[data-parte="2"][data-v="aqui"]');
  await pc.click('#nuvemConfirma');
  await espera(pc, /em dia/);
  assert.deepEqual([await pega(pc, 'hora.s1'), await pega(pc, 'piso'), await pega(pc, 'tabela.servicos.0.pacotes.0.precoPix')], [90, 600, 520]);
  assert.deepEqual([nuvem.config().hora.s1, nuvem.config().piso], [90, 600]);
  const antes = nuvem.historico().find((x) => x.includes('-antes-'));
  assert.equal(nuvem.config(`historico/${antes}`).hora.s1, 80, 'como o PC estava fica no histórico');
});

test('restaurar padrões vale para todos e dá para voltar pelo histórico', async () => {
  const { nuvem, cel, pc } = await dois();
  await cel.evaluate(() => { location.hash = '#config/backup'; });
  await cel.click('#cfgRestaurar');
  await sincroniza(cel); await sincroniza(pc);
  assert.equal(await pega(pc, 'tabela'), null);
  const antes = nuvem.historico().find((x) => x.includes('-antes-'));
  await pc.evaluate(() => { location.hash = '#config/nuvem'; });
  await pc.click('#nuvemHistorico summary');
  await pc.click(`[data-versao="${antes}"]`);
  await pc.waitForFunction(() => Config.le('tabela') !== null);
  await espera(pc, /em dia/);
  await sincroniza(cel);
  assert.equal(await pega(cel, 'tabela.servicos.0.pacotes.1.nome'), 'Clássico');
});

test('o histórico guarda só as 30 versões mais novas', async () => {
  const nuvem = falso();
  for (let i = 1; i <= 40; i += 1) nuvem.poe(`historico/2026-${String(1 + Math.floor(i / 28)).padStart(2, '0')}-${String(1 + (i % 28)).padStart(2, '0')}`, {});
  const p = await abre(nuvem, { config: TABELA });
  await entra(p);
  await p.waitForTimeout(400);
  assert.equal(nuvem.historico().length, 30);
  assert.equal(nuvem.historico().pop(), '2027-03-10');
});

test('hora de design e atalhos podem ficar de fora', async () => {
  const { nuvem, cel, pc } = await dois(falso(), { ...TABELA, horaDesign: 45, atalhos: [{ nome: 'Bairro A', km: 7 }] });
  assert.equal(await pega(pc, 'horaDesign'), 45);
  await cel.evaluate(() => { location.hash = '#config/nuvem'; });
  await cel.click('#nuvemPessoais');
  await sincroniza(cel); await sincroniza(pc);
  assert.ok(!('horaDesign' in nuvem.config()) && !('atalhos' in nuvem.config()));
  await grava(pc, 'horaDesign', 99);
  await sincroniza(pc); await sincroniza(cel);
  assert.deepEqual([await pega(cel, 'horaDesign'), await pega(pc, 'horaDesign')], [45, 99], 'cada aparelho com o seu');
  assert.equal(await pega(pc, 'atalhos.0.nome'), 'Bairro A');
  assert.ok(!JSON.stringify(nuvem.config()).includes('99,"'));
});

test('cópia estragada, de formato novo ou maliciosa não muda o aparelho', async () => {
  const { nuvem, pc } = await dois();
  const antes = await pc.evaluate(() => JSON.stringify(Config.get()));
  for (const [config, extra, re] of [['isto não é json', {}, /não deu/], ['[]', {}, /não deu/], [{ hora: { s1: 1 }, tabela: { servicos: 'x' } }, {}, /não deu/], [{ piso: 1 }, { formato: { integerValue: '2' } }, /atualize o app/]]) {
    nuvem.poe('config/atual', config, extra);
    const n = nuvem.gravacoes;
    await pc.evaluate(() => document.getElementById('nuvemAgora').click());
    await espera(pc, re);
    assert.equal(await pc.evaluate(() => JSON.stringify(Config.get())), antes);
    assert.equal(nuvem.gravacoes, n, 'e não grava por cima');
  }
  const ruim = '"><img src=x data-invasor onerror="window.invadido=1">';
  const c = JSON.parse(antes);
  c.tabela.servicos[0].pacotes[0].nome = ruim; c.fixos[0].nome = ruim;
  nuvem.poe('config/atual', c, { aparelho: { stringValue: ruim } });
  nuvem.poe('historico/2027-03-09', c, { aparelho: { stringValue: ruim } });
  await sincroniza(pc);
  await pc.evaluate(() => { location.hash = '#config/nuvem'; });
  await pc.click('#nuvemHistorico summary');
  await pc.waitForSelector('[data-versao]');
  for (const h of ['config/nuvem', 'config/pacotes/gestante', 'config/fixos', 'trabalho']) { await pc.evaluate((x) => { location.hash = '#' + x; }, h); await pc.waitForTimeout(30); assert.ok(!await pc.evaluate(() => !!document.querySelector('[data-invasor]') || !!window.invadido), h); }
});

test('na escolha da primeira ligação, texto malicioso continua texto', async () => {
  const nuvem = falso();
  const ruim = '"><img src=x data-invasor onerror="window.invadido=1">';
  const c = structuredClone(TABELA);
  c.tabela.servicos[0].pacotes[0].conteudo = ruim; c.tabela.servicos[0].pacotes[0].nome = ruim; c.tabela.servicos.push({ id: ruim, nome: ruim, pacotes: [] });
  nuvem.poe('config/atual', c);
  const p = await abre(nuvem, { config: TABELA });
  await entra(p);
  await espera(p, /escolha/);
  assert.ok((await p.locator('#nuvemPartes').innerText()).includes('data-invasor'));
  assert.ok(!await p.evaluate(() => !!document.querySelector('[data-invasor]') || !!window.invadido));
});

test('outra conta é recusada e vê o código para liberar', async () => {
  const nuvem = falso();
  const p = await abre(nuvem, { config: TABELA, conta: 'outra' });
  await entra(p);
  assert.match(await estado(p), /não está liberada/);
  assert.equal(await p.texto('nuvemCodigo'), 'outra');
  assert.ok(await p.isVisible('#nuvemCodigoBox'));
  assert.equal(nuvem.docs.size, 0);
});

test('sair, acesso cancelado e apagar da nuvem não mexem no aparelho', async () => {
  const { nuvem, cel, pc } = await dois();
  nuvem.revogada = true;
  await pc.reload();
  await espera(pc, /entre de novo/);
  assert.equal(await pega(pc, 'tabela.servicos.0.pacotes.0.nome'), 'Pocket');
  nuvem.revogada = false;
  await entra(pc);
  await espera(pc, /em dia/);
  await cel.evaluate(() => { location.hash = '#config/nuvem'; });
  await cel.click('#nuvemApagar');
  await espera(cel, /só neste aparelho/);
  assert.equal(nuvem.docs.size, 0);
  await pc.evaluate(() => document.getElementById('nuvemAgora').click());
  await espera(pc, /só neste aparelho/);
  assert.equal(nuvem.docs.size, 0, 'o outro aparelho não recria a cópia');
  for (const p of [cel, pc]) {
    assert.equal(await pega(p, 'tabela.servicos.0.pacotes.0.nome'), 'Pocket');
    assert.equal(await p.evaluate(() => localStorage.getItem('calc-cg-nuvem-v1')), null, 'nenhuma chave fica guardada');
  }
});

test('novidade não troca o campo que está sendo editado', async () => {
  const { cel, pc } = await dois();
  await grava(cel, 'trabalhosMes', 7);
  await sincroniza(cel);
  await pc.evaluate(() => { location.hash = '#config/regras'; });
  await pc.fill('[data-p="piso"]', '530');
  await pc.evaluate(() => document.getElementById('nuvemAgora').click());
  await pc.waitForTimeout(400);
  assert.equal(await pega(pc, 'trabalhosMes'), 4);
  await pc.evaluate(() => document.activeElement.blur());
  await pc.waitForFunction(() => Config.le('trabalhosMes') === 7);
  assert.equal(await pc.inputValue('[data-p="trabalhosMes"]'), '7', 'a página aberta mostra o valor novo');
  assert.equal(await pega(pc, 'piso'), 530);
});

test('duas janelas do app no mesmo aparelho não desfazem uma à outra', async () => {
  const { nuvem, pc } = await dois();
  const b = await pc.context().newPage();
  await b.goto(app.url);
  await grava(b, 'piso', 540);
  await pc.waitForFunction(() => Config.le('piso') === 540);
  await grava(pc, 'trabalhosMes', 5);
  await sincroniza(pc);
  assert.deepEqual([nuvem.config().piso, nuvem.config().trabalhosMes], [540, 5]);
});

test('a página cabe em todas as larguras', async () => {
  const { nuvem } = await dois();
  for (const largura of [320, 390, 820, 1366]) {
    const p = await abre(nuvem, { largura, altura: 800, config: { ...TABELA, piso: 700 + largura, fixos: [{ nome: 'Um custo com um nome bem comprido para testar', mensal: 10 }] } });
    await p.evaluate(() => document.documentElement.style.setProperty('--font', 'Verdana, "DejaVu Sans"'));
    await entra(p);
    const cabe = () => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
    assert.ok(await cabe(), `escolha em ${largura}`);
    await p.click('#nuvemConfirma');
    await espera(p, /em dia/);
    await p.click('#nuvemHistorico summary');
    await p.waitForSelector('[data-versao]');
    assert.ok(await cabe(), `ligada em ${largura}`);
  }
});

const lembrete = async (p) => ((await p.isVisible('#lembrete')) ? p.texto('lembreteTitulo') : null);

test('lembrete: sem conta, leva à entrada e some depois de entrar', async () => {
  for (const [largura, altura] of [[390, 844], [1366, 850]]) {
    const p = await abre(falso(), { largura, altura });
    assert.equal(await lembrete(p), 'Entre para sincronizar');
    await p.click('#lembreteLink');
    await p.waitForURL(/entrar\.html$/);
    await p.click('#googleFalso');
    await p.waitForURL(/#config\/nuvem$/);
    await espera(p, /em dia/);
    await p.evaluate(() => { location.hash = ''; });
    assert.equal(await lembrete(p), null);
    assert.deepEqual(p.problemas, []);
  }
});

test('lembrete: fechar adia por 7 dias, e sair de propósito também', async () => {
  const p = await abre(falso());
  await p.click('#lembreteFechar');
  assert.equal(await lembrete(p), null);
  await p.reload();
  assert.equal(await lembrete(p), null);
  const dias = await p.evaluate(() => (+localStorage.getItem('calc-cg-lembrete').split(':')[1] - Date.now()) / 86400000);
  assert.equal(Math.round(dias), 7);
  await p.evaluate(() => localStorage.setItem('calc-cg-lembrete', `nova:${Date.now() - 1}`));
  await p.reload();
  assert.equal(await lembrete(p), 'Entre para sincronizar');
  await entra(p);
  await p.click('#nuvemSair');
  await p.evaluate(() => { location.hash = ''; });
  assert.equal(await lembrete(p), null);
});

test('lembrete: entrada vencida avisa das mudanças guardadas, que vão ao entrar de novo', async () => {
  const { nuvem, cel } = await dois();
  await cel.evaluate(() => localStorage.setItem('calc-cg-lembrete', `nova:${Date.now() + 9e8}`));   // ter adiado o convite não esconde o problema
  nuvem.revogada = true;
  await cel.evaluate(() => { location.hash = ''; });
  await cel.reload();
  await espera(cel, /entre de novo/);
  assert.equal(await lembrete(cel), 'Entre de novo na sua conta');
  await grava(cel, 'piso', 515);
  await cel.reload();
  assert.equal(await cel.texto('lembreteTxt'), 'Há mudanças só neste aparelho');
  nuvem.revogada = false;
  await cel.click('#lembreteLink');
  await cel.click('#googleFalso');
  await cel.waitForURL(/#config\/nuvem$/);
  await espera(cel, /em dia/);
  assert.equal(nuvem.config().piso, 515);
});

test('lembrete: escolha pendente abre a página certa', async () => {
  const nuvem = falso();
  const cel = await abre(nuvem, { config: TABELA });
  await entra(cel);
  const pc = await abre(nuvem, { largura: 1366, altura: 850, config: { ...TABELA, piso: 600 } });
  await entra(pc);
  await espera(pc, /escolha/);
  await pc.evaluate(() => { location.hash = ''; });
  assert.equal(await lembrete(pc), 'Escolha o que vale');
  await pc.click('#lembreteLink');
  await pc.waitForSelector('#nuvemConfirma');
});

test('lembrete: sem internet não oferece entrar', async () => {
  const p = await abre(falso());
  await p.context().setOffline(true);
  await p.waitForSelector('#lembrete', { state: 'hidden' });
  await p.evaluate(() => { location.hash = '#config/nuvem'; });
  await p.click('#nuvemEntrar');
  assert.match(p.url(), /#config\/nuvem$/, 'não sai do app');
  assert.match(await p.texto('nuvemMsg'), /Sem internet/);
  await p.context().setOffline(false);
  await p.evaluate(() => { location.hash = ''; });
  await p.waitForSelector('#lembrete', { state: 'visible' });
});
