/* Preço, custos, pagamento e mensagem iguais aos resultados conferidos. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { inicia } = require('./apoio');
const { calcula } = require('./cenarios');
const esperado = require('./esperado.json');

test('os orçamentos conferidos continuam com o mesmo resultado', async () => {
  const app = await inicia();
  try {
    const r = await calcula(app);
    assert.equal(r.length, esperado.length, 'a lista de cenários mudou: rode npm run test:gravar');
    const erros = [];
    r.forEach((x, i) => Object.keys(esperado[i]).forEach((k) => {
      const [antes, agora] = [esperado[i][k], x[k]].map((v) => JSON.stringify(v));
      if (antes !== agora) erros.push(`${esperado[i].nome} | ${k}: era ${antes}, agora ${agora}`);
    }));
    assert.equal(erros.length, 0, `${erros.length} diferença(s). As primeiras:\n${erros.slice(0, 10).join('\n')}\nSe a mudança foi de propósito, rode npm run test:gravar.`);
  } finally { await app.fecha(); }
});

test('a hora muda sozinha com o semestre', async () => {
  const app = await inicia();
  try {
    for (const [data, preco] of [['2027-06-30T12:00:00', 'R$ 770'], ['2027-07-01T12:00:00', 'R$ 870']]) {
      const p = await app.pagina({ data });
      assert.equal(await p.texto('rPreco'), preco, data);
    }
  } finally { await app.fecha(); }
});
