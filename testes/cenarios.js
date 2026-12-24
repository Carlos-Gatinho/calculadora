/* Orçamentos conferidos: cada um tem o resultado certo em esperado.json. */
const { TABELA, CHAVE_CONFIG, CHAVE_ESTADO } = require('./apoio');

const SERVICOS = ['gestante', 'newborn', 'prewedding', 'book', 'formatura', 'colacao', 'eventos', 'corporativo', 'civil', 'casamento', 'produto'];
const lista = [];
const junta = (nome, estado, tabela = false) => lista.push({ nome, estado, tabela });

// todos os serviços, em cada mídia, no menor e no maior pacote
SERVICOS.forEach((servico) => [['foto', { reels: 1 }], ['video', { reels: 2, curto: 1 }], ['ambos', { reels: 1 }]].forEach(([midia, qtd]) => [0, 2].forEach((pacote) => {
  junta(`${servico}, ${midia}, pacote ${pacote + 1}`, { servico, midia, qtd, pacote, cliente: 'Ana', local: 'Docas' });
})));

// cada ajuste, sob medida e no preço fixo
[{ km: 30 }, { km: 0 }, { noite: true }, { viagem: true, vTransp: 200, vAlim: 80, vHosp: 150 }, { margem: 0 }, { margem: 80 }, { semestre: 's2' }, { arredondar: '50' },
  { arredondar: 'final7' }, { imposto: 0 }, { pix: 0 }, { parcelas: 1 }, { parcelas: 12 }, { sinal: 0 }, { ajustes: { captacao: 4, edFoto: 0.5 } }, { estado: 'SP', porte: 'pequeno' }]
  .forEach((x) => ['horas', 'tabela'].forEach((modo) => junta(`${modo}: ${JSON.stringify(x)}`, { qtd: { reels: 1 }, ...x, modo }, modo === 'tabela')));

// adicionais do preço fixo, com parcelas além da tabela
[0, 1, 2].forEach((pacote) => [{}, { reels: 2, 'foto-extra': 3 }, { 'album-digital': 1 }]
  .forEach((extras) => junta(`tabela: pacote ${pacote + 1}, adicionais ${JSON.stringify(extras)}`, { qtd: { reels: 1 }, modo: 'tabela', pacote, extras, parcelas: 6 }, true)));

// abre o app em cada cenário e lê o que ele mostra
async function calcula(app) {
  const fila = lista.map((c, i) => [c, i]);
  const saida = [];
  await Promise.all(Array.from({ length: 4 }, async () => {
    const p = await app.pagina();
    while (fila.length) {
      const [c, i] = fila.shift();
      await p.evaluate(([kc, ke, tabela, estado]) => {
        localStorage.clear();
        if (tabela) localStorage.setItem(kc, JSON.stringify(tabela));
        localStorage.setItem(ke, JSON.stringify({ kmPadrao: 10, ...estado, base: { margem: 25, imposto: 10, arredondar: '10', pix: 5, sinal: 50 } }));
      }, [CHAVE_CONFIG, CHAVE_ESTADO, c.tabela && TABELA, c.estado]);
      await p.reload();
      saida[i] = await p.evaluate((nome) => {
        const t = (id) => document.getElementById(id).textContent.replace(/\u00a0/g, ' ');
        return {
          nome, preco: t('rPreco'), recebe: t('rRecebe'), custos: t('rCusto'), hora: t('iHora'), deslocamento: t('deslVal'),
          pacotes: [...document.querySelectorAll('.p-preco')].map((x) => x.textContent.replace(/\u00a0/g, ' ')),
          pagamento: [...document.querySelectorAll('#pagamento dd')].map((x) => x.textContent.replace(/\u00a0/g, ' ')),
          mensagem: document.getElementById('zap').value,
        };
      }, c.nome);
    }
    if (p.problemas.length) throw new Error(p.problemas.join('\n'));
  }));
  return saida;
}
module.exports = { calcula };
