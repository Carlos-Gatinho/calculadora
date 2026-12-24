/* Peças comuns dos testes. Os preços da tabela abaixo são inventados: a tabela de verdade nunca entra aqui. */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const servidor = require('./servidor');

const CHAVE_CONFIG = 'calc-cg-config-v1';
const CHAVE_ESTADO = 'calc-cg-v1';

const extra = (id, nome, precoPix, precoCartao) => ({ id, nome, precoPix, precoCartao, horasMais: 1 });
const pacote = (id, nome, precoPix, precoCartao, fotos, reels = 0) => ({
  id, nome, conteudo: `${fotos} fotos editadas, 1h30 de ensaio, 2 looks`, precoPix, precoCartao, fotos, reels, horasTotais: 4, visitas: 1,
});
const TABELA = {
  tabela: {
    vigencia: 2027, moeda: 'BRL', pagamento: { parcelasMax: 3, precoTabela: 'cartao' },
    servicos: [{ id: 'gestante', nota: 'Nota de teste.', notaCliente: '', pacotes: [pacote('a', 'Pocket', 500, 550, 10), pacote('b', 'Clássico', 700, 770, 20), pacote('c', 'Completo', 990, 1090, 40, 1)] }],
    extras: [extra('reels', 'Reels', 200, 220), extra('video-curto', 'Vídeo curto', 500, 550), extra('album-digital', 'Álbum digital', 150, 165), extra('foto-extra', 'Foto extra', 15, 18), extra('hora-extra', 'Hora extra', 180, 200)],
    custos: { uberPorVisita: 50 }, entrega: 'galeria online',
  },
};

// Abre o navegador e o servidor; cada página começa sem dados salvos e sem acesso à internet.
async function inicia() {
  const srv = await servidor();
  const nav = await chromium.launch();
  return {
    url: srv.url,
    async pagina({ largura = 390, altura = 844, config, estado, offline = false, data = '2027-03-10T12:00:00', nuvem, conta } = {}) {
      const ctx = await nav.newContext({ viewport: { width: largura, height: altura }, serviceWorkers: offline ? 'allow' : 'block', permissions: ['clipboard-read', 'clipboard-write'], locale: 'pt-BR' });
      const problemas = [];
      const fora = [];
      await ctx.route((u) => !u.href.startsWith(srv.url), (r) => { fora.push(new URL(r.request().url()).hostname); return r.abort(); });
      if (nuvem) await nuvem.liga(ctx, conta);   // Firebase de mentira (firebase-falso.js)
      const p = await ctx.newPage();
      p.on('pageerror', (e) => problemas.push(e.message));
      p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) problemas.push(m.text()); });
      await p.addInitScript(([kc, ke, c, s, d]) => {
        // data fixa: a hora cobrada muda com o semestre
        const agora = new Date(d).getTime();
        const Real = Date;
        window.Date = class extends Real { constructor(...a) { super(...(a.length ? a : [agora])); } static now() { return agora; } };
        if (c && !localStorage.getItem(kc)) localStorage.setItem(kc, JSON.stringify(c));
        if (s && !localStorage.getItem(ke)) localStorage.setItem(ke, JSON.stringify(s));
      }, [CHAVE_CONFIG, CHAVE_ESTADO, config, estado, data]);
      await p.goto(srv.url);
      return Object.assign(p, { problemas, fora, texto: (id) => p.evaluate((i) => document.getElementById(i).textContent, id) });
    },
    async fecha() { await nav.close(); srv.fecha(); },
  };
}

const ler = (arq) => fs.readFileSync(path.join(__dirname, '..', arq), 'utf8');
module.exports = { inicia, ler, TABELA, CHAVE_CONFIG, CHAVE_ESTADO };
