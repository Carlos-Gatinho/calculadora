/* Um Firebase de mentira, na memória, para testar a sincronização sem conta nem internet.
   Imita o que o app usa: entrada, renovação da chave, leitura e gravação com trava, e as regras de firestore.rules. */
const { ler } = require('./apoio');

const PROJETO = "const NUVEM = { chave: 'chave-de-teste', projeto: 'teste', cliente: 'cliente-de-teste' };";
const RAIZ = 'projects/teste/databases/(default)/documents/';
const DONO = 'dono';

module.exports = () => {
  const f = {
    docs: new Map(),
    contas: { dono: DONO, outra: 'outra' },   // quem entra em cada aparelho
    agora: Date.parse('2027-03-10T15:00:00Z'),
    foraDoAr: false, falha: null, revogada: false,
    gravacoes: 0, antesDeGravar: null,
    config: (caminho = 'config/atual') => { const d = f.docs.get(`usuarios/${DONO}/${caminho}`); return d && JSON.parse(d.fields.config.stringValue); },
    historico: () => [...f.docs.keys()].filter((k) => k.includes('/historico/')).map((k) => k.split('/').pop()).sort(),
    poe(caminho, config, extra = {}) { f.docs.set(`usuarios/${DONO}/${caminho}`, { fields: { config: { stringValue: typeof config === 'string' ? config : JSON.stringify(config) }, formato: { integerValue: '1' }, aparelho: { stringValue: 'PC' }, quando: { timestampValue: new Date(f.agora).toISOString() }, ...extra }, updateTime: `t${(serie += 1)}` }); },
    async liga(ctx, conta = 'dono') {
      const json = (r, status, corpo) => r.fulfill({ status, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(corpo) });
      const erro = (r, status, nome) => json(r, status, { error: { code: status, status: nome, message: nome } });
      await ctx.route(/\/js\/conta\.js/, (r) => r.fulfill({ contentType: 'text/javascript', body: ler('js/conta.js').replace(/^const NUVEM = .*$/m, PROJETO) }));
      await ctx.addInitScript((c) => { window.contaDeTeste = c; }, conta);
      await ctx.route('https://accounts.google.com/gsi/client', (r) => r.fulfill({ contentType: 'text/javascript', body: `window.google = { accounts: { id: { initialize(o) { this.o = o; }, renderButton(el) { const b = document.createElement('button'); b.id = 'googleFalso'; b.textContent = 'Fazer login com o Google'; b.onclick = () => this.o.callback({ credential: window.contaDeTeste }); el.replaceChildren(b); } } } };` }));
      await ctx.route(/^https:\/\/(identitytoolkit|securetoken|firestore)\.googleapis\.com\//, async (r) => {
        const req = r.request();
        const url = new URL(req.url());
        if (f.foraDoAr) return r.abort();
        if (req.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' } });
        if (f.falha) return erro(r, ...f.falha);
        const corpo = req.postDataJSON();
        if (url.hostname.startsWith('identitytoolkit')) {
          const quem = f.contas[new URLSearchParams(corpo.postBody).get('id_token')];
          return json(r, 200, { localId: quem, email: `${quem}@exemplo.com`, idToken: `acesso-${quem}`, refreshToken: `renova-${quem}`, expiresIn: '3600' });
        }
        if (url.hostname.startsWith('securetoken')) {
          if (f.revogada) return erro(r, 400, 'TOKEN_EXPIRED');
          const quem = corpo.refresh_token.replace('renova-', '');
          return json(r, 200, { id_token: `acesso-${quem}`, refresh_token: corpo.refresh_token, user_id: quem, expires_in: '3600' });
        }
        // Firestore, com as mesmas permissões das regras: só o dono, só na pasta dele, só com estes campos
        const quem = (req.headers().authorization || '').replace('Bearer acesso-', '');
        const pode = (nome) => quem === DONO && new RegExp(`^usuarios/${DONO}/(config/atual|historico/[\\w-]+)$`).test(nome);
        if (!url.pathname.endsWith(':commit')) {
          const nome = decodeURIComponent(url.pathname).replace(`/v1/${RAIZ}`, '');
          if (nome.endsWith('/historico')) {
            if (quem !== DONO) return erro(r, 403, 'PERMISSION_DENIED');
            return json(r, 200, { documents: [...f.docs].filter(([k]) => k.startsWith(`${nome}/`)).map(([k, d]) => ({ name: RAIZ + k, fields: { aparelho: d.fields.aparelho, quando: d.fields.quando } })) });
          }
          if (!pode(nome)) return erro(r, 403, 'PERMISSION_DENIED');
          const d = f.docs.get(nome);
          return d ? json(r, 200, { name: RAIZ + nome, ...d }) : erro(r, 404, 'NOT_FOUND');
        }
        if (f.antesDeGravar) { const fn = f.antesDeGravar; f.antesDeGravar = null; fn(); }
        const nomeDe = (w) => (w.delete || w.update.name).replace(RAIZ, '');
        for (const w of corpo.writes) {
          const atual = f.docs.get(nomeDe(w));
          if (!pode(nomeDe(w))) return erro(r, 403, 'PERMISSION_DENIED');
          if (w.update) {
            const campos = w.update.fields;
            const valido = Object.keys(campos).sort().join() === 'aparelho,config,formato' && campos.config.stringValue.length < 200000 && campos.aparelho.stringValue.length < 40 && /^\d+$/.test(campos.formato.integerValue)
              && w.updateTransforms.length === 1 && w.updateTransforms[0].fieldPath === 'quando' && w.updateTransforms[0].setToServerValue === 'REQUEST_TIME';
            if (!valido) return erro(r, 403, 'PERMISSION_DENIED');
          }
          const t = w.currentDocument;
          if (t && t.exists === false && atual) return erro(r, 409, 'ALREADY_EXISTS');
          if (t && t.updateTime && (!atual || atual.updateTime !== t.updateTime)) return erro(r, 400, 'FAILED_PRECONDITION');
        }
        corpo.writes.forEach((w) => { if (w.delete) f.docs.delete(nomeDe(w)); else f.poe(nomeDe(w).replace(`usuarios/${DONO}/`, ''), w.update.fields.config.stringValue, { aparelho: w.update.fields.aparelho }); });
        f.gravacoes += 1;
        return json(r, 200, { commitTime: new Date(f.agora).toISOString() });
      });
    },
  };
  let serie = 0;
  return f;
};
